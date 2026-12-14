'use client';

import React, { useEffect, useRef, useState } from 'react';

interface LiveBackdropProps {
  daemonUrl: string;
  preferDslr: boolean;
  cameraDeviceId?: string;
  mirror: boolean;
  /** Shown when no camera is available */
  fallbackImageUrl?: string;
}

/**
 * Full-bleed camera picture behind the start screen. Uses the daemon's Canon
 * stream when it reports a camera, else a webcam, else the fallback image, else
 * nothing (the stage colour shows through). Never throws on a missing camera.
 */
export function LiveBackdrop({ daemonUrl, preferDslr, cameraDeviceId, mirror, fallbackImageUrl }: LiveBackdropProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [dslr, setDslr] = useState(false);
  const [dslrFailed, setDslrFailed] = useState(false);
  const [webcam, setWebcam] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!preferDslr) return;
    let active = true;
    const check = async () => {
      let connected = false;
      try {
        const res = await fetch(`${daemonUrl}/camera/status`, { signal: AbortSignal.timeout(4000) });
        connected = res.ok && !!(await res.json()).connected;
      } catch {
        connected = false;
      }
      if (!active) return;
      setDslr(connected);
      if (!connected) setDslrFailed(false);
    };
    void check();
    const id = setInterval(check, 4000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [daemonUrl, preferDslr]);

  const useDslr = preferDslr && dslr && !dslrFailed;

  useEffect(() => {
    if (useDslr || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    (async () => {
      try {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: cameraDeviceId ? { deviceId: { exact: cameraDeviceId } } : { width: { ideal: 1920 }, height: { ideal: 1080 } },
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
        }
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) videoRef.current.srcObject = stream;
        setWebcam(true);
        stream.getVideoTracks()[0]?.addEventListener('ended', () => {
          setWebcam(false);
          setNonce((n) => n + 1);
        });
      } catch {
        if (!cancelled) setWebcam(false);
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
      setWebcam(false);
    };
  }, [useDslr, cameraDeviceId, nonce]);

  useEffect(() => {
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!md?.addEventListener) return;
    const bump = () => setNonce((n) => n + 1);
    md.addEventListener('devicechange', bump);
    return () => md.removeEventListener('devicechange', bump);
  }, []);

  const flip = { transform: mirror ? 'scaleX(-1)' : 'none' };
  return (
    <div className="absolute inset-0 bg-black overflow-hidden" aria-hidden="true">
      {!useDslr && !webcam && fallbackImageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={fallbackImageUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />
      )}
      {useDslr && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`${daemonUrl}/camera/stream`}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
          style={flip}
          onError={() => setDslrFailed(true)}
        />
      )}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 w-full h-full object-cover ${!useDslr && webcam ? '' : 'hidden'}`}
        style={flip}
      />
    </div>
  );
}
