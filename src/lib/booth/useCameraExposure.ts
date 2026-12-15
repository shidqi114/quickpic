'use client';

import { useEffect, useRef, useState } from 'react';
import { reportCamera, type BoothDoc, type LocalPairing } from './repo';
import type { BoothConfig } from './settings';
import { exposureBody, fetchCameraExposure, needsResend, NO_EXPOSURE, sameExposure, sendCameraExposure, type CameraExposure } from '@/lib/hardware/exposure';

const POLL_MS = 60_000;

/**
 * Booth: finds what the DSLR offers, sends the chosen exposure to it (used from
 * the next photo), and reports the choices so the dashboard can offer the same.
 */
export function useCameraExposure(pairing: LocalPairing, booth: BoothDoc | null, config: BoothConfig): CameraExposure {
  const [exposure, setExposure] = useState<CameraExposure | null>(null);
  const { daemonUrl, preferDslr, iso, shutterSpeed, aperture, whiteBalance } = config;
  const wanted = useRef(exposureBody(config));
  wanted.current = exposureBody({ iso, shutterSpeed, aperture, whiteBalance });

  useEffect(() => {
    if (!preferDslr) {
      setExposure(NO_EXPOSURE);
      return;
    }
    let alive = true;
    const check = () =>
      fetchCameraExposure(daemonUrl).then((e) => {
        if (!alive) return;
        setExposure((prev) => (prev && sameExposure(prev, e) ? prev : e));
        if (needsResend(e, wanted.current)) void sendCameraExposure(daemonUrl, wanted.current);
      });
    void check();
    const id = setInterval(check, POLL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [daemonUrl, preferDslr]);

  useEffect(() => {
    if (!exposure?.available) return;
    void sendCameraExposure(daemonUrl, exposureBody({ iso, shutterSpeed, aperture, whiteBalance }));
  }, [exposure?.available, daemonUrl, iso, shutterSpeed, aperture, whiteBalance]);

  const reported = useRef<CameraExposure | undefined>(undefined);
  useEffect(() => {
    if (!booth || !exposure) return;
    const last = reported.current ?? booth.camera;
    if (sameExposure(last, exposure)) return;
    reported.current = exposure;
    const { current: _held, ...report } = exposure;
    if (navigator.onLine) reportCamera(pairing.boothId, pairing.source, report).catch(() => {});
  }, [booth, exposure, pairing]);

  return exposure ?? NO_EXPOSURE;
}
