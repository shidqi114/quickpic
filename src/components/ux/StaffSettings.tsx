'use client';

import { useEffect, useState } from 'react';
import { Loader2, Minus, Plus } from 'lucide-react';
import { PushButton, Screen, Tabs } from '@/components/ui/kiosk';
import { LiveBackdrop } from '@/components/ui/LiveBackdrop';
import { MAX_ROLL, MAX_SHOTS, type BoothConfig, type BoothField } from '@/lib/booth/settings';
import { fetchPrinterStatus, printTestSheet, type PrinterState, type PrinterStatus } from '@/lib/hardware/daemon-client';
import { addSheets, printFailureText } from '@/lib/booth/sessionNotes';
import { EXPOSURE_KEYS, exposureLabel, NO_EXPOSURE, optionsFor, type CameraExposure } from '@/lib/hardware/exposure';

type Tab = 'session' | 'camera' | 'printer';

interface StaffSettingsProps {
  boothId: string;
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
  driver: 'Needs its driver',
};

const card = 'min-h-[5.5rem] px-6 py-3 rounded-3xl bg-stage-2 flex items-center justify-between gap-5 text-[1.5rem] font-medium';
const select = 'h-14 max-w-[60%] px-4 rounded-2xl bg-stage-3 text-[1.35rem] text-stage-ink cursor-pointer';

function Stepper({ label, value, min, max, step = 1, unit, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  const button = 'w-14 h-14 rounded-2xl bg-stage-3 grid place-items-center cursor-pointer disabled:opacity-40 disabled:cursor-default';
  return (
    <div className={card}>
      {label}
      <div className="flex items-center gap-3">
        <button type="button" aria-label={`${label} down`} className={button} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>
          <Minus className="w-7 h-7" />
        </button>
        <span className="poster w-24 text-center text-[2.25rem] tabular-nums">
          {value}
          {unit && <span className="text-stage-muted text-[1.5rem]"> {unit}</span>}
        </span>
        <button type="button" aria-label={`${label} up`} className={button} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>
          <Plus className="w-7 h-7" />
        </button>
      </div>
    </div>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={value} onClick={() => onChange(!value)} className={`${card} w-full cursor-pointer text-left`}>
      {label}
      <span className={`w-[4.75rem] h-11 rounded-full p-1.5 ${value ? 'bg-accent' : 'bg-stage-3'}`}>
        <span className={`block w-8 h-8 rounded-full bg-white transition-transform ${value ? 'translate-x-8' : ''}`} />
      </span>
    </button>
  );
}

export function StaffSettings({ boothId, config, update, onBack, exposure = NO_EXPOSURE }: StaffSettingsProps) {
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
    if (res.ok) addSheets(boothId, res.sheets);
    setPrintMsg(res.ok ? 'Test print sent' : printFailureText(res.reason));
    setPrinting(false);
    void probe();
  };

  return (
    <div className="absolute inset-0 z-[100]">
      <Screen
        title="Settings"
        tools={
          <Tabs
            value={tab}
            options={[
              ['session', 'Session'],
              ['camera', 'Camera'],
              ['printer', 'Printer'],
            ]}
            onChange={setTab}
          />
        }
        back={<PushButton onClick={onBack}>Back</PushButton>}
      >
        <div className="h-full overflow-y-auto">
          <div className="w-full max-w-[46rem] mx-auto grid gap-3">
            {tab === 'session' && (
              <>
                {config.flow !== 'unlimited' && <Stepper label="Shots" value={config.shotCount} min={1} max={MAX_SHOTS} onChange={(v) => update('shotCount', v)} />}
                <Stepper label="Countdown" value={config.countdownSeconds} min={1} max={15} unit="s" onChange={(v) => update('countdownSeconds', v)} />
                <Stepper label="Session timer" value={config.sessionSeconds} min={30} max={900} step={30} unit="s" onChange={(v) => update('sessionSeconds', v)} />
                <Stepper label="Review" value={config.reviewSeconds} min={0} max={15} unit="s" onChange={(v) => update('reviewSeconds', v)} />
                <Toggle label="Sounds" value={config.playAudio} onChange={(v) => update('playAudio', v)} />
                <Toggle label="Then & now (match an old photo)" value={config.thenNow} onChange={(v) => update('thenNow', v)} />
                <Toggle label="Smart pick (mark the sharpest photo)" value={config.smartPick} onChange={(v) => update('smartPick', v)} />
              </>
            )}

            {tab === 'camera' && (
              <>
                <div className="relative w-full h-[20rem] rounded-3xl overflow-hidden">
                  <LiveBackdrop daemonUrl={config.daemonUrl} preferDslr={config.preferDslr} cameraDeviceId={config.cameraDeviceId} mirror={config.mirror} />
                </div>
                <Toggle label="Use DSLR" value={config.preferDslr} onChange={(v) => update('preferDslr', v)} />
                <label className={card}>
                  Webcam
                  <select
                    value={config.cameraDeviceId}
                    onChange={(e) => update('cameraDeviceId', e.target.value)}
                    className={select}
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
                        {EXPOSURE_NAMES[key]}
                        <select
                          value={config[key]}
                          onChange={(e) => update(key, e.target.value)}
                          className={`${select} tabular-nums`}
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
                  Printer
                  <select
                    value={config.printerName}
                    onChange={(e) => update('printerName', e.target.value)}
                    className={select}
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
                    {printer ? PRINTER_STATE[printer.state] : 'Checking…'}
                    {printer?.label && <div className="text-[1.2rem] font-normal text-stage-muted">{printer.label}</div>}
                  </div>
                  <button type="button" onClick={() => void probe()} disabled={probing} className="h-14 min-w-28 px-5 rounded-2xl bg-stage-3 grid place-items-center cursor-pointer">
                    {probing ? <Loader2 className="w-6 h-6 animate-spin" /> : 'Check'}
                  </button>
                </div>
                <Toggle label="Print" value={config.printEnabled} onChange={(v) => update('printEnabled', v)} />
                <Stepper label="Copies" value={config.printCopies} min={1} max={10} onChange={(v) => update('printCopies', v)} />
                <Stepper label="Sheets per roll (0 = off)" value={config.rollSize} min={0} max={MAX_ROLL} step={50} onChange={(v) => update('rollSize', v)} />
                <PushButton tone="main" onClick={testPrint} disabled={printing}>
                  {printing && <Loader2 className="w-7 h-7 animate-spin" />}
                  Test print
                </PushButton>
                {printMsg && (
                  <p role="status" className="text-[1.4rem] text-center">
                    {printMsg}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </Screen>
    </div>
  );
}
