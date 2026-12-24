'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, Minus, Plus, Loader2 } from 'lucide-react';
import { LiveBackdrop } from '@/components/ui/LiveBackdrop';
import type { BoothConfig, BoothField } from '@/lib/booth/settings';
import { fetchPrinterStatus, printTestSheet, type PrinterState, type PrinterStatus } from '@/lib/hardware/daemon-client';
import { printFailureText } from '@/lib/booth/failedPrints';
import { EXPOSURE_KEYS, exposureLabel, NO_EXPOSURE, optionsFor, type CameraExposure } from '@/lib/hardware/exposure';

type Tab = 'session' | 'camera' | 'printer';

interface StaffSettingsProps {
  config: BoothConfig;
  update: <K extends BoothField>(key: K, value: BoothConfig[K]) => void;
  onBack: () => void;
  exposure?: CameraExposure;
}

const EXPOSURE_NAMES = { iso: 'ISO', shutterSpeed: 'Shutter', aperture: 'Aperture', whiteBalance: 'White balance' } as const;

const PRINTER_STATE: Record<PrinterState, string> = {
  ready: 'Ready',
  offline: 'Offline',
  paper: 'Out of paper',
  stopped: 'Stopped',
  missing: 'No printer',
};

const card = 'rounded border border-stage-line bg-stage-2 px-5 py-4 flex items-center justify-between gap-4';

function Stepper({ label, value, min, max, step = 1, unit, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  const btn = 'w-12 h-12 rounded border border-stage-line bg-stage-3 flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-default';
  return (
    <div className={card}>
      <span className="text-[20px]">{label}</span>
      <div className="flex items-center gap-3">
        <button type="button" aria-label={`${label} down`} className={btn} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>
          <Minus className="w-5 h-5" />
        </button>
        <span className="w-24 text-center text-[22px] font-semibold tabular-nums">
          {value}
          {unit && <span className="text-stage-muted text-[16px] font-normal"> {unit}</span>}
        </span>
        <button type="button" aria-label={`${label} up`} className={btn} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>
          <Plus className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={value} onClick={() => onChange(!value)} className={`${card} w-full cursor-pointer text-left`}>
      <span className="text-[20px]">{label}</span>
      <span className={`w-14 h-8 rounded-full p-1 transition-colors ${value ? 'bg-accent' : 'bg-stage-3'}`}>
        <span className={`block w-6 h-6 rounded-full bg-white transition-transform ${value ? 'translate-x-6' : ''}`} />
      </span>
    </button>
  );
}

export function StaffSettings({ config, update, onBack, exposure = NO_EXPOSURE }: StaffSettingsProps) {
  const [tab, setTab] = useState<Tab>('session');
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [printer, setPrinter] = useState<PrinterStatus | null>(null);
  const [probing, setProbing] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [printMsg, setPrintMsg] = useState<string | null>(null);

  useEffect(() => {
    if (tab !== 'camera' || !navigator.mediaDevices?.enumerateDevices) return;
    const load = () =>
      navigator.mediaDevices
        .enumerateDevices()
        .then((all) => setCameras(all.filter((d) => d.kind === 'videoinput')))
        .catch(() => setCameras([]));
    load();
    navigator.mediaDevices.addEventListener?.('devicechange', load);
    return () => navigator.mediaDevices.removeEventListener?.('devicechange', load);
  }, [tab]);

  const probe = async (name = config.printerName) => {
    setProbing(true);
    setPrinter(await fetchPrinterStatus(config.daemonUrl, name));
    setProbing(false);
  };

  useEffect(() => {
    if (tab === 'printer') void probe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, config.printerName]);

  const testPrint = async () => {
    setPrinting(true);
    setPrintMsg(null);
    const res = await printTestSheet(config.daemonUrl, config.printerName);
    setPrintMsg(res.ok ? 'Test print sent' : printFailureText(res.reason));
    setPrinting(false);
    void probe();
  };

  const tabBtn = (t: Tab, label: string) => (
    <button
      key={t}
      type="button"
      onClick={() => setTab(t)}
      className={`h-12 px-6 rounded text-[18px] font-medium cursor-pointer border ${tab === t ? 'bg-accent border-accent text-white' : 'bg-stage-2 border-stage-line hover:bg-stage-3'}`}
    >
      {label}
    </button>
  );

  return (
    <div className="fixed inset-0 z-[100] bg-stage text-stage-ink font-display flex flex-col select-none">
      <div className="flex items-center gap-4 p-6 border-b border-stage-line">
        <button type="button" onClick={onBack} aria-label="Back" className="w-12 h-12 rounded border border-stage-line flex items-center justify-center cursor-pointer hover:bg-stage-2">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h2 className="text-[28px] font-semibold mr-auto">Settings</h2>
        {tabBtn('session', 'Session')}
        {tabBtn('camera', 'Camera')}
        {tabBtn('printer', 'Printer')}
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-2xl mx-auto grid gap-3">
          {tab === 'session' && (
            <>
              {config.flow !== 'unlimited' && (
                <>
                  <Stepper label="Shots" value={config.shotCount} min={1} max={config.shotMax} onChange={(v) => update('shotCount', v)} />
                  <p className="text-stage-muted text-[16px] -mt-1 px-1">Max {config.shotMax}, set in the dashboard</p>
                </>
              )}
              <Stepper label="Countdown" value={config.countdownSeconds} min={1} max={15} unit="s" onChange={(v) => update('countdownSeconds', v)} />
              <Stepper label="Session timer" value={config.sessionSeconds} min={30} max={900} step={30} unit="s" onChange={(v) => update('sessionSeconds', v)} />
              <Stepper label="Review" value={config.reviewSeconds} min={0} max={15} unit="s" onChange={(v) => update('reviewSeconds', v)} />
              <Toggle label="Sounds" value={config.playAudio} onChange={(v) => update('playAudio', v)} />
            </>
          )}

          {tab === 'camera' && (
            <>
              <div className="relative w-full aspect-video rounded overflow-hidden border border-stage-line">
                <LiveBackdrop daemonUrl={config.daemonUrl} preferDslr={config.preferDslr} cameraDeviceId={config.cameraDeviceId} mirror={config.mirror} />
              </div>
              <Toggle label="Use DSLR" value={config.preferDslr} onChange={(v) => update('preferDslr', v)} />
              <label className={card}>
                <span className="text-[20px]">Webcam</span>
                <select
                  value={config.cameraDeviceId}
                  onChange={(e) => update('cameraDeviceId', e.target.value)}
                  className="h-12 max-w-[60%] px-3 rounded bg-stage-3 border border-stage-line text-[18px] text-stage-ink cursor-pointer"
                >
                  <option value="">Default</option>
                  {cameras.map((c, i) => (
                    <option key={c.deviceId || i} value={c.deviceId}>
                      {c.label || `Camera ${i + 1}`}
                    </option>
                  ))}
                </select>
              </label>
              <Toggle label="Mirror" value={config.mirror} onChange={(v) => update('mirror', v)} />
              {config.preferDslr && exposure.available &&
                EXPOSURE_KEYS.map(({ key, field }) => {
                  const options = optionsFor(exposure.choices, field, config[key]);
                  if (!options.length) return null;
                  return (
                    <label key={key} className={card}>
                      <span className="text-[20px]">{EXPOSURE_NAMES[key]}</span>
                      <select
                        value={config[key]}
                        onChange={(e) => update(key, e.target.value)}
                        className="h-12 max-w-[60%] px-3 rounded bg-stage-3 border border-stage-line text-[18px] text-stage-ink cursor-pointer tabular-nums"
                      >
                        <option value="">Auto</option>
                        {options.map((v) => (
                          <option key={v} value={v}>{exposureLabel(field, v)}</option>
                        ))}
                      </select>
                    </label>
                  );
                })}
            </>
          )}

          {tab === 'printer' && (
            <>
              <label className={card}>
                <span className="text-[20px]">Printer</span>
                <select
                  value={config.printerName}
                  onChange={(e) => update('printerName', e.target.value)}
                  className="h-12 max-w-[60%] px-3 rounded bg-stage-3 border border-stage-line text-[18px] text-stage-ink cursor-pointer"
                >
                  <option value="">Auto (DNP, Citizen)</option>
                  {(printer?.printers ?? []).map((p) => (
                    <option key={p.name} value={p.name}>{p.label}</option>
                  ))}
                  {config.printerName && !printer?.printers.some((p) => p.name === config.printerName) && (
                    <option value={config.printerName}>{config.printerName}</option>
                  )}
                </select>
              </label>
              <div className={card}>
                <div>
                  <div className="text-[20px]">{printer ? PRINTER_STATE[printer.state] : 'Checking…'}</div>
                  {printer?.label && <div className="text-[16px] text-stage-muted">{printer.label}</div>}
                </div>
                <button type="button" onClick={() => void probe()} disabled={probing} className="h-12 px-5 rounded border border-stage-line bg-stage-3 text-[18px] cursor-pointer disabled:opacity-60">
                  {probing ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Check'}
                </button>
              </div>
              <Toggle label="Print" value={config.printEnabled} onChange={(v) => update('printEnabled', v)} />
              <Stepper label="Copies" value={config.printCopies} min={1} max={10} onChange={(v) => update('printCopies', v)} />
              <button type="button" onClick={testPrint} disabled={printing} className="h-[64px] rounded bg-accent hover:bg-accent-press text-white text-[20px] font-semibold cursor-pointer disabled:opacity-60 flex items-center justify-center gap-3">
                {printing && <Loader2 className="w-5 h-5 animate-spin" />}
                Test print
              </button>
              {printMsg && <p className="text-stage-muted text-[16px] text-center">{printMsg}</p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
