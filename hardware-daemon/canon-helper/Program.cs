// quickpic-canon.exe — the hardware daemon's Canon driver on Windows.
//
// Talks to the camera through FC.SDK over Windows' built-in MTP/WPD driver, so the
// kiosk needs no Canon EDSDK and no Zadig/WinUSB driver swap.
//
//   quickpic-canon.exe list
//       Prints {"cameras":[{"id":"...","name":"..."}]} and exits.
//
//   quickpic-canon.exe serve [deviceId]
//       Opens the first Canon (or deviceId), starts live view and prints
//       {"ok":true,"model":"..."} once ready ({"ok":false,"error":"..."} and exit 1 if not).
//       Then reads one JSON command per line on stdin and answers one JSON line on stdout:
//         {"cmd":"preview"}                            -> {"ok":true,"jpeg":"<base64>"}
//         {"cmd":"set","key":"iso","value":"1600"}     -> {"ok":true|false}
//         {"cmd":"trigger"}                            -> {"ok":true} | {"ok":false,"error":"..."}
//         {"cmd":"download","wait_ms":30,"dest":"C:\\...\\shot.jpg"}
//                                                      -> {"ok":true,"saved":true|false}
//         {"cmd":"close"}                              -> {"ok":true}, then exit
//       End of stdin closes the camera the same way as "close".
//
// Diagnostics go to stderr; stdout carries only the protocol.
using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Threading.Channels;
using FC.SDK;
using FC.SDK.Canon;

var stdout = Console.OpenStandardOutput();
var stdin = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
bool closed = false;

if (!OperatingSystem.IsWindows())
{
    Send(w => { w.WriteBoolean("ok", false); w.WriteString("error", "quickpic-canon runs on Windows only"); });
    return 1;
}

string mode = args.Length > 0 ? args[0] : "serve";
if (mode == "list") return List();
if (mode == "serve") return await ServeAsync(args.Length > 1 ? args[1] : null);

Log($"Unknown command '{mode}'. Use 'list' or 'serve [deviceId]'.");
return 2;

// ---------------------------------------------------------------------------

int List()
{
    var cameras = new List<(string Id, string Name)>();
    try
    {
        foreach (var cam in CanonCamera.EnumerateWpdCameras()) cameras.Add(cam);
    }
    catch (Exception ex)
    {
        Log($"WPD enumeration failed: {ex.Message}");
    }
    Send(w =>
    {
        w.WriteStartArray("cameras");
        foreach (var (id, name) in cameras)
        {
            w.WriteStartObject();
            w.WriteString("id", id);
            w.WriteString("name", name);
            w.WriteEndObject();
        }
        w.WriteEndArray();
    });
    return 0;
}

async Task<int> ServeAsync(string? wantedId)
{
    string? deviceId = wantedId;
    string friendlyName = "Canon Camera";
    try
    {
        foreach (var (id, name) in CanonCamera.EnumerateWpdCameras())
        {
            if (deviceId is null || string.Equals(id, deviceId, StringComparison.OrdinalIgnoreCase))
            {
                deviceId = id;
                friendlyName = name;
                break;
            }
        }
    }
    catch (Exception ex)
    {
        return Fail($"Could not list cameras: {ex.Message}");
    }
    if (deviceId is null) return Fail("No Canon camera found");

    CanonCamera camera;
    try
    {
        camera = await CanonCamera.ConnectWpdAutoAsync(deviceId);
    }
    catch (Exception ex)
    {
        return Fail($"Could not connect to {friendlyName}: {ex.Message}");
    }

    var objects = Channel.CreateUnbounded<uint>();
    bool lost = false;
    camera.ObjectAdded += (_, e) => objects.Writer.TryWrite(e.ObjectHandle);
    camera.ConnectionLost += (_, _) => { lost = true; Log("Camera connection lost"); };

    var err = await camera.OpenSessionAsync();
    if (err is not EdsError.OK)
    {
        await camera.DisposeAsync();
        return Fail($"Could not open a session with {friendlyName}: {err}");
    }

    // The event pump must run all session long: Canon bodies only report property values and
    // new photos through it, and leave writes refused (DeviceBusy) while events are queued.
    camera.StartEventPolling(TimeSpan.FromMilliseconds(100));

    // Photos come straight to this PC, not the memory card.
    err = await camera.SetSaveToAsync(EdsSaveTo.Host);
    if (err is not EdsError.OK) Log($"SaveTo=Host: {err}");

    err = await camera.StartLiveViewAsync();
    if (err is not EdsError.OK)
    {
        await CloseAsync(camera);
        return Fail($"{friendlyName} refused live view: {err}");
    }

    string model = camera.Model is { Length: > 0 } m ? m : friendlyName;
    Log($"Session open: {model} over {camera.TransportName}");
    Send(w => { w.WriteBoolean("ok", true); w.WriteString("model", model); w.WriteString("transport", camera.TransportName); });

    try
    {
        string? line;
        while ((line = await stdin.ReadLineAsync()) is not null)
        {
            if (line.Length == 0) continue;
            string cmd = "";
            try
            {
                using var doc = JsonDocument.Parse(line);
                var root = doc.RootElement;
                cmd = root.TryGetProperty("cmd", out var c) ? c.GetString() ?? "" : "";
                if (lost)
                {
                    SendError("The camera was disconnected");
                    if (cmd == "close") break;
                    continue;
                }
                switch (cmd)
                {
                    case "preview":
                        await PreviewAsync(camera);
                        break;
                    case "set":
                        {
                            string key = root.GetProperty("key").GetString() ?? "";
                            string value = root.GetProperty("value").GetString() ?? "";
                            bool ok = await SetConfigAsync(camera, key, value);
                            Send(w => w.WriteBoolean("ok", ok));
                            break;
                        }
                    case "trigger":
                        {
                            var shot = await camera.TakePictureAsync();
                            if (shot is EdsError.OK) Send(w => w.WriteBoolean("ok", true));
                            else SendError($"The shutter did not fire ({shot})");
                            break;
                        }
                    case "download":
                        {
                            int waitMs = root.TryGetProperty("wait_ms", out var wm) ? wm.GetInt32() : 30;
                            string dest = root.GetProperty("dest").GetString() ?? "";
                            bool saved = await DownloadAsync(camera, objects.Reader, waitMs, dest);
                            Send(w => { w.WriteBoolean("ok", true); w.WriteBoolean("saved", saved); });
                            break;
                        }
                    case "close":
                        await CloseAsync(camera);
                        Send(w => w.WriteBoolean("ok", true));
                        return 0;
                    default:
                        SendError($"Unknown command '{cmd}'");
                        break;
                }
            }
            catch (Exception ex)
            {
                Log($"{cmd}: {ex}");
                SendError(ex.Message);
            }
        }
    }
    finally
    {
        await CloseAsync(camera);
    }
    return 0;
}

async Task PreviewAsync(CanonCamera camera)
{
    // A read can land between two frames and come back empty; keep asking briefly.
    var deadline = DateTime.UtcNow.AddMilliseconds(1500);
    EdsError last = EdsError.OK;
    while (DateTime.UtcNow < deadline)
    {
        var (frameErr, jpeg) = await camera.GetLiveViewFrameAsync();
        last = frameErr;
        if (frameErr is EdsError.OK && jpeg is [0xFF, 0xD8, ..])
        {
            Send(w => { w.WriteBoolean("ok", true); w.WriteBase64String("jpeg", jpeg); });
            return;
        }
        await Task.Delay(10);
    }
    SendError($"No live view frame ({last})");
}

async Task<bool> DownloadAsync(CanonCamera camera, ChannelReader<uint> objects, int waitMs, string dest)
{
    using var cts = new CancellationTokenSource(Math.Max(1, waitMs));
    while (true)
    {
        uint handle;
        try
        {
            handle = await objects.ReadAsync(cts.Token);
        }
        catch (OperationCanceledException)
        {
            return false;
        }

        var (_, fileName) = await camera.GetObjectFileNameAsync(handle);
        string ext = Path.GetExtension(fileName ?? "").ToLowerInvariant();
        bool saved = false;
        if (ext is ".jpg" or ".jpeg")
        {
            string tmp = dest + ".part";
            EdsError dl;
            await using (var fs = File.Create(tmp))
            {
                dl = await camera.DownloadAsync(handle, fs);
            }
            if (dl is EdsError.OK && JpegComplete(tmp))
            {
                File.Move(tmp, dest, overwrite: true);
                saved = true;
            }
            else
            {
                Log($"Download of {fileName} failed: {dl}");
                TryDelete(tmp);
            }
        }
        // Done with it either way (a RAW companion file is not used): the camera keeps every
        // host-bound photo in its RAM until told, and refuses new shots once that fills up.
        await camera.TransferCompleteAsync(handle);
        if (saved) return true;
    }
}

async Task<bool> SetConfigAsync(CanonCamera camera, string key, string value)
{
    EdsError err;
    switch (key)
    {
        case "iso":
            if (value.Equals("auto", StringComparison.OrdinalIgnoreCase)) err = await camera.SetISOAsync(EdsISOSpeed.Auto);
            else if (FindByName<EdsISOSpeed>("ISO_" + value.Trim()) is { } iso) err = await camera.SetISOAsync(iso);
            else return false;
            break;
        case "shutterspeed":
            if (ParseSeconds(value) is not { } seconds || Closest<EdsTv>(seconds, TvSeconds) is not { } tv) return false;
            err = await camera.SetShutterSpeedAsync(tv);
            break;
        case "aperture":
            if (!double.TryParse(value.Trim().TrimStart('f', 'F', '/'), NumberStyles.Float, CultureInfo.InvariantCulture, out var fnum)
                || Closest<EdsAv>(fnum, AvNumber) is not { } av) return false;
            err = await camera.SetApertureAsync(av);
            break;
        case "whitebalance":
            if (WhiteBalance(value) is not { } wb) return false;
            err = await camera.SetWhiteBalanceAsync(wb);
            break;
        case "drivemode":
            if (DriveMode(value) is not { } drive) return false;
            err = await camera.SetDriveModeAsync(drive);
            break;
        default:
            return false;
    }
    if (err is not EdsError.OK) Log($"set {key}={value}: {err}");
    return err is EdsError.OK;
}

// --- value mapping (the daemon sends gphoto2-style values) --------------------------

static T? FindByName<T>(string name) where T : struct, Enum
{
    foreach (var v in Enum.GetValues<T>())
        if (string.Equals(v.ToString(), name, StringComparison.OrdinalIgnoreCase)) return v;
    return null;
}

// Picks the enum value whose number is within 4% of the wanted one.
static T? Closest<T>(double wanted, Func<T, double?> number) where T : struct, Enum
{
    T? best = null;
    double bestDiff = double.MaxValue;
    foreach (var v in Enum.GetValues<T>())
    {
        if (number(v) is not { } n || n <= 0) continue;
        double diff = Math.Abs(Math.Log(n / wanted));
        if (diff < bestDiff) { bestDiff = diff; best = v; }
    }
    return bestDiff < 0.04 ? best : null;
}

// "1/60" -> 0.01667, "0.5" -> 0.5, "2" or "2s" -> 2
static double? ParseSeconds(string value)
{
    string v = value.Trim().TrimEnd('s', 'S', '"');
    var parts = v.Split('/');
    if (parts.Length == 2
        && double.TryParse(parts[0], NumberStyles.Float, CultureInfo.InvariantCulture, out var num)
        && double.TryParse(parts[1], NumberStyles.Float, CultureInfo.InvariantCulture, out var den) && den > 0)
        return num / den;
    return double.TryParse(v, NumberStyles.Float, CultureInfo.InvariantCulture, out var s) && s > 0 ? s : null;
}

// Tv_1_60 -> 1/60, Tv_30s -> 30, Tv_0s3 -> 0.3, Tv_2s5 -> 2.5
static double? TvSeconds(EdsTv tv)
{
    string name = tv.ToString();
    if (!name.StartsWith("Tv_", StringComparison.Ordinal)) return null;
    string body = name[3..];
    if (body.StartsWith("1_", StringComparison.Ordinal)
        && double.TryParse(body[2..], NumberStyles.Float, CultureInfo.InvariantCulture, out var den))
        return 1 / den;
    var parts = body.Split('s');
    if (parts.Length == 2 && double.TryParse(parts[0], NumberStyles.Float, CultureInfo.InvariantCulture, out var whole))
        return parts[1].Length == 0 ? whole
            : double.TryParse($"{parts[0]}.{parts[1]}", NumberStyles.Float, CultureInfo.InvariantCulture, out var frac) ? frac : null;
    return null;
}

// Av_4_0 -> 4.0, Av_10 -> 10
static double? AvNumber(EdsAv av)
{
    string name = av.ToString();
    if (!name.StartsWith("Av_", StringComparison.Ordinal)) return null;
    return double.TryParse(name[3..].Replace('_', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out var f) ? f : null;
}

static EdsWhiteBalance? WhiteBalance(string value)
{
    string v = value.Trim().ToLowerInvariant();
    if (v.Contains("auto")) return EdsWhiteBalance.Auto;
    if (v.Contains("daylight") || v.Contains("sun")) return EdsWhiteBalance.Daylight;
    if (v.Contains("cloud")) return EdsWhiteBalance.Cloudy;
    if (v.Contains("tungsten") || v.Contains("incandescent")) return EdsWhiteBalance.Tungsten;
    if (v.Contains("fluorescent")) return EdsWhiteBalance.Fluorescent;
    if (v.Contains("flash")) return EdsWhiteBalance.Flash;
    if (v.Contains("shade")) return EdsWhiteBalance.Shade;
    if (v.Contains("manual") || v.Contains("custom")) return EdsWhiteBalance.Manual;
    if (v.Contains("temperature") || v.Contains("kelvin")) return EdsWhiteBalance.ColorTemperature;
    return null;
}

static EdsDriveMode? DriveMode(string value)
{
    string v = value.Trim().ToLowerInvariant();
    if (v.Contains("single")) return EdsDriveMode.SingleShooting;
    if (v.Contains("continuous")) return EdsDriveMode.ContinuousShooting;
    if (v.Contains("2 sec") || v.Contains("2s")) return EdsDriveMode.Timer_2sec;
    if (v.Contains("10 sec") || v.Contains("10s")) return EdsDriveMode.Timer_10sec;
    return null;
}

// --- helpers ------------------------------------------------------------------------

static bool JpegComplete(string path)
{
    try
    {
        using var f = File.OpenRead(path);
        if (f.Length < 1024) return false;
        f.Seek(-2, SeekOrigin.End);
        return f.ReadByte() == 0xFF && f.ReadByte() == 0xD9;
    }
    catch (IOException)
    {
        return false;
    }
}

static void TryDelete(string path)
{
    try { File.Delete(path); } catch (IOException) { } catch (UnauthorizedAccessException) { }
}

async Task CloseAsync(CanonCamera camera)
{
    if (closed) return;
    closed = true;
    try { await camera.StopLiveViewAsync(); } catch (Exception ex) { Log($"StopLiveView: {ex.Message}"); }
    try { await camera.StopEventPollingAsync(); } catch (Exception ex) { Log($"StopEventPolling: {ex.Message}"); }
    try { await camera.CloseSessionAsync(); } catch (Exception ex) { Log($"CloseSession: {ex.Message}"); }
    try { await camera.DisposeAsync(); } catch (Exception ex) { Log($"Dispose: {ex.Message}"); }
}

int Fail(string message)
{
    Log(message);
    SendError(message);
    return 1;
}

void SendError(string message) =>
    Send(w => { w.WriteBoolean("ok", false); w.WriteString("error", message); });

void Send(Action<Utf8JsonWriter> body)
{
    using var buffer = new MemoryStream();
    using (var w = new Utf8JsonWriter(buffer))
    {
        w.WriteStartObject();
        body(w);
        w.WriteEndObject();
    }
    buffer.WriteByte((byte)'\n');
    lock (stdout)
    {
        buffer.Position = 0;
        buffer.CopyTo(stdout);
        stdout.Flush();
    }
}

static void Log(string message) => Console.Error.WriteLine($"[quickpic-canon] {message}");
