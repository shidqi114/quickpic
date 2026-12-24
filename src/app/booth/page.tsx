'use client';

import { frameCategories, framesToPick } from '@/lib/booth/frames';
import { byOrder, frameIsLive, mergeFrames } from '@/lib/booth/customFrames';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { PackagePaymentModal } from '@/components/Payment/PackagePaymentModal';
import { ConsentModal } from '@/components/ConsentModal';
import { ResultModal } from '@/components/ResultModal';
import { ProcessingScreen, ProcessingStage } from '@/components/ux/ProcessingScreen';
import { dueUploads, enqueue, markDone, markFailed, parseQueue, QueuedUpload, UPLOAD_QUEUE_KEY } from '@/lib/booth/uploadQueue';
import { deleteMedia, getMedia, putMedia } from '@/lib/booth/mediaStore';
import { uploadSession } from '@/lib/booth/sessionUpload';
import { StartScreen } from '@/components/ux/StartScreen';
import { CameraSessionPanel } from '@/components/ux/CameraSessionPanel';
import { PhotoPickSlots } from '@/components/ux/PhotoPickSlots';
import { FramePicker } from '@/components/ux/FramePicker';
import { SplitFrameEditor } from '@/components/ux/SplitFrameEditor';
import { StickerItem } from '@/components/ui/StickerCanvasLayer';
import {
  PhotoSession,
  FrameTemplate,
  SlotAdjustment,
  SocialConsent,
  LivePhotoMedia,
  WelcomeLanguage,
} from '@/types/photobooth';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { framesFor } from '@/lib/booth/eventLook';
import { useOwnerFrames } from '@/lib/booth/frameRepo';
import { useOwnerFilters } from '@/lib/booth/filterRepo';
import { useOwnerVouchers } from '@/lib/booth/voucherRepo';
import { useOwnerSharing } from '@/lib/booth/sharingRepo';
import { renderCustomFrameSlotComposite } from '@/lib/compositor';
import { photoboothAudio } from '@/lib/audio';
import type { SavedSession } from '@/lib/sessions';
import { dayKey } from '@/lib/day';
import { livePhotoRecorder } from '@/lib/livephoto';
import { recordPrint } from '@/lib/booth/sessionNotes';
import { printPicture, triggerHardwareDslrCapture } from '@/lib/hardware/daemon-client';
import { useBoothPairing } from '@/lib/booth/useBoothPairing';
import type { BoothDoc, LocalPairing } from '@/lib/booth/repo';
import { useBoothSettings } from '@/lib/booth/useBoothSettings';
import { useBoothHealth } from '@/lib/booth/useBoothHealth';
import { useCameraExposure } from '@/lib/booth/useCameraExposure';
import { useBoothUpdate } from '@/lib/booth/useBoothUpdate';
import { boothPackages, needsPayment, startPrice } from '@/lib/booth/pricing';
import { freeSession, paidSession, printsNow, typedSession, type Purchase } from '@/lib/booth/purchase';
import { firstStep, shotsAllowed, stepAfter, stepBefore } from '@/lib/booth/flow';
import { makeTransaction, type Customer } from '@/lib/booth/transaction';
import { countVoucherUse, flushUnsent, logBypass, logTransaction } from '@/lib/booth/repo';
import { readStaff, useOwnerStaff } from '@/lib/booth/staffRepo';
import { pressColor } from '@/lib/color';
import { CustomerForm } from '@/components/ux/CustomerForm';
import { secondsLeft } from '@/lib/booth/sessionClock';
import { fillSlotDefaults, timeoutConsent } from '@/lib/booth/timeout';
import { SessionClock } from '@/components/ux/SessionClock';
import { makeBypassEntry } from '@/lib/booth/bypass';
import { BoothPairingScreen } from '@/components/ux/BoothPairingScreen';
import { StaffCorner, StaffPinPad, StaffMenu } from '@/components/ux/StaffAccess';
import { PayStaff } from '@/components/ux/StaffPrice';
import { StaffSessions } from '@/components/ux/StaffSessions';
import { StaffSettings } from '@/components/ux/StaffSettings';

export type KioskStep =
  | 'WELCOME'
  | 'CUSTOMER_FORM'
  | 'PACKAGE_PAYMENT'
  | 'CAMERA_SESSION'
  | 'FRAME_PICK'
  | 'PHOTO_PICK_SLOTS'
  | 'SPLIT_FRAME_EDITOR'
  | 'CONSENT_MODAL'
  | 'RESULT_QR';

export default function BoothPage() {
  const { pairing, booth, setPairing } = useBoothPairing();
  if (pairing === undefined) return <main className="min-h-screen bg-stage" />;
  if (!pairing) return <BoothPairingScreen onPaired={setPairing} />;
  return <PhotoboothKiosk key={pairing.boothId} pairing={pairing} booth={booth} />;
}

/** A built-in frame, or one of the Owner's with its place and dates. */
type Pickable = FrameTemplate & { order?: number; active?: boolean; activeFrom?: string; activeUntil?: string };
const CLOCK_STEPS: KioskStep[] = ['CAMERA_SESSION', 'FRAME_PICK', 'PHOTO_PICK_SLOTS', 'SPLIT_FRAME_EDITOR', 'CONSENT_MODAL'];

function PhotoboothKiosk({ pairing, booth }: { pairing: LocalPairing; booth: BoothDoc | null }) {
  const [currentStep, setCurrentStep] = useState<KioskStep>('WELCOME');
  const [guestLanguage, setGuestLanguage] = useState<WelcomeLanguage>('en');

  /** The guest's own choice on the camera screen. The next guest starts with the booth's setting again. */
  const [choice, setChoice] = useState<{ mirror?: boolean; audio?: boolean }>({});

  // Dashboard-synced booth settings win over the local defaults. Cloud edits
  // made during a guest session wait until the booth is idle again.
  const idle = currentStep === 'WELCOME';
  const boothSettings = useBoothSettings(pairing, booth, !idle);
  const [staff, setStaff] = useState<null | 'pin' | 'menu' | 'sessions' | 'settings'>(null);
  const { config: boothConfig } = boothSettings;
  // Each guest starts in the booth's language; sales saved offline go up when idle.
  useEffect(() => {
    if (currentStep === 'WELCOME') {
      setGuestLanguage(boothConfig.language);
      setChoice({});
      void flushUnsent(pairing);
    }
  }, [currentStep, boothConfig.language, pairing]);
  const cameraExposure = useCameraExposure(pairing, booth, boothConfig);
  useBoothHealth(pairing, booth, boothConfig);
  const appUpdate = useBoothUpdate(currentStep, staff !== null);
  const ownerFrames = useOwnerFrames(pairing, idle);
  const ownerFilters = useOwnerFilters(pairing, idle);
  const ownerVouchers = useOwnerVouchers(pairing, idle);
  const ownerStaff = useOwnerStaff(pairing, idle);
  const ownerSharing = useOwnerSharing(pairing, idle);
  const reloadStaff = () => readStaff(pairing);
  const operatorSettings = useMemo(
    () => ({
      countdownSeconds: boothConfig.countdownSeconds,
      reviewDurationSeconds: boothConfig.reviewSeconds,
      delayBetweenShots: 2,
      mirrorCamera: choice.mirror ?? boothConfig.mirror,
      printEnabled: boothConfig.printEnabled,
      hardwareDaemonUrl: boothConfig.daemonUrl,
      playAudioCues: choice.audio ?? boothConfig.playAudio,
      operatingMode: boothConfig.mode,
      useDslr: boothConfig.preferDslr,
      cameraDeviceId: boothConfig.cameraDeviceId || undefined,
    }),
    [choice, boothConfig]
  );
  // The poses run on by themselves. Mirror and sound are looked up at each shot, so a guest can change them in between.
  const settingsNow = useRef(operatorSettings);
  settingsNow.current = operatorSettings;

  // Frames guests can pick today, in the Owner's order. Built-in frames are always live, so the list is never empty.
  const today = dayKey();
  // Printed at the bottom of the built-in frames.
  const footer = {
    title: (boothConfig.eventTitle || 'QuickPic').toUpperCase(),
    date: new Date(`${today}T12:00:00`).toLocaleDateString(guestLanguage === 'id' ? 'id-ID' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
  };
  const liveFrames = useMemo(() => {
    const live = byOrder(mergeFrames<Pickable>(FRAME_TEMPLATES, ownerFrames)).filter((f) => frameIsLive(f, today));
    return framesFor(live, boothConfig.frameIds);
  }, [ownerFrames, boothConfig.frameIds, today]);

  const packages = useMemo(() => boothPackages(boothConfig, frameCategories(liveFrames)), [boothConfig, liveFrames]);
  const [purchase, setPurchase] = useState<Purchase>(() => freeSession(boothConfig));
  const [customer, setCustomer] = useState<Customer | null>(null);
  const framesOnOffer = (p: Purchase) => framesToPick(liveFrames, p.pkg.category, p.payment?.voucherApplied?.frameId);

  // Kiosk Machine Identification (booth_id)
  const boothId = pairing.boothId;

  // Frame Template & Slot Editor state
  const [selectedTemplate, setSelectedTemplate] = useState<FrameTemplate>(FRAME_TEMPLATES[0]);
  const [slotAdjustments, setSlotAdjustments] = useState<Record<string, SlotAdjustment>>({});
  const [stickersBySlot, setStickersBySlot] = useState<Record<string, StickerItem[]>>({});

  // Camera session state
  const [isCapturing, setIsCapturing] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  // True from the moment the Canon is asked for its photo until the photo is
  // back: its live view freezes for that whole stretch (~0.8 s before "0" to
  // ~1 s after), so the viewfinder covers it.
  const [shutterFiring, setShutterFiring] = useState(false);
  const [currentShotIndex, setCurrentShotIndex] = useState(0);

  const totalShotsRequired = shotsAllowed(boothConfig);

  const [capturedPhotos, setCapturedPhotos] = useState<(string | null)[]>(() =>
    Array(totalShotsRequired).fill(null)
  );
  const capturedPhotosRef = useRef<(string | null)[]>(Array(totalShotsRequired).fill(null));
  capturedPhotosRef.current = capturedPhotos;

  const [livePhotos, setLivePhotos] = useState<(LivePhotoMedia | null)[]>(() =>
    Array(totalShotsRequired).fill(null)
  );

  // Review Duration Countdown state
  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewCountdown, setReviewCountdown] = useState<number | null>(null);
  const reviewIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Consent & Output state
  const [processing, setProcessing] = useState<ProcessingStage | null>(null);
  const [currentSession, setCurrentSession] = useState<PhotoSession | null>(null);
  const [guestUrl, setGuestUrl] = useState<string>('');

  // Active timers & sequence control
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const sequenceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const dslrShutterTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isAutoSequenceRef = useRef<boolean>(false);
  // Bumped whenever a capture starts or timers are cleared, so a slow Canon shot
  // that finishes after the guest cancelled or retook doesn't land in a slot.
  const captureTokenRef = useRef(0);

  // Helper to sync slot array length with required shots
  useEffect(() => {
    setCapturedPhotos((prev) => {
      const next = [...prev];
      while (next.length < totalShotsRequired) next.push(null);
      const res = next.slice(0, totalShotsRequired);
      capturedPhotosRef.current = res;
      return res;
    });
    setLivePhotos((prev) => {
      const next = [...prev];
      while (next.length < totalShotsRequired) next.push(null);
      return next.slice(0, totalShotsRequired);
    });
  }, [totalShotsRequired]);

  // One session clock from the first shot to the QR.
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(null);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const clockRunning = CLOCK_STEPS.includes(currentStep);
  useEffect(() => {
    if (currentStep === 'WELCOME') setSessionStartedAt(null);
    else if (clockRunning) setSessionStartedAt((t) => t ?? Date.now());
  }, [currentStep, clockRunning]);
  useEffect(() => {
    if (!clockRunning) return;
    const id = setInterval(() => setClockNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [clockRunning]);
  const clockLeft = sessionStartedAt === null ? boothConfig.sessionSeconds : secondsLeft(sessionStartedAt, boothConfig.sessionSeconds, clockNow);

  const clearAllActiveTimers = () => {
    captureTokenRef.current += 1;
    setShutterFiring(false);
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    if (sequenceTimeoutRef.current) {
      clearTimeout(sequenceTimeoutRef.current);
      sequenceTimeoutRef.current = null;
    }
    if (dslrShutterTimeoutRef.current) {
      clearTimeout(dslrShutterTimeoutRef.current);
      dslrShutterTimeoutRef.current = null;
    }
    if (reviewIntervalRef.current) {
      clearInterval(reviewIntervalRef.current);
      reviewIntervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearAllActiveTimers();
  }, []);

  // Helper to capture single frame from video / DSLR stream
  const captureFrameFromVideo = (): string | null => {
    const dslrImg = document.getElementById('dslr-liveview-stream') as HTMLImageElement | null;
    if (dslrImg && dslrImg.complete && dslrImg.naturalWidth > 0) {
      const width = dslrImg.naturalWidth;
      const height = dslrImg.naturalHeight;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      if (settingsNow.current.mirrorCamera) {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(dslrImg, 0, 0, width, height);
      return canvas.toDataURL('image/jpeg', 0.95);
    }

    const video = document.querySelector('video') as HTMLVideoElement | null;
    // Before the first frame arrives the canvas would come out blank.
    if (!video || video.readyState < 2 || !video.videoWidth) return null;

    const width = video.videoWidth;
    const height = video.videoHeight;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    if (settingsNow.current.mirrorCamera) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.95);
  };

  // Longest side of a full-size Canon photo kept for the strip. 2400 px covers a
  // 4x6" print slot at 300 dpi while keeping each photo around 1 MB in memory.
  const DSLR_PHOTO_MAX_EDGE = 2400;

  // Measured on an EOS R100: the daemon fires the shutter inside the running
  // live view session, ~0.8 s after it is asked for a photo (focus, then
  // release). The request goes out this long before the countdown reaches 0 so
  // the shot lands on "0"; live view keeps running until then.
  const DSLR_SHUTTER_LEAD_MS = 800;

  const isDslrStreamActive = (): boolean => {
    const dslrImg = document.getElementById('dslr-liveview-stream') as HTMLImageElement | null;
    return Boolean(dslrImg && dslrImg.complete && dslrImg.naturalWidth > 0);
  };

  // Fire the Canon's real shutter through the hardware daemon and return the
  // full-resolution photo (scaled to DSLR_PHOTO_MAX_EDGE, mirrored like the
  // preview). Returns null if the daemon or camera fails, so the caller can keep
  // the live-view frame instead.
  const captureFullSizeDslrPhoto = async (): Promise<string | null> => {
    const daemonUrl = operatorSettings.hardwareDaemonUrl || 'http://localhost:8000';
    const result = await triggerHardwareDslrCapture(20000, daemonUrl);
    if (!result.success || !result.base64) {
      console.warn('[Capture] Full-size Canon photo failed, using live view frame:', result.error);
      return null;
    }
    try {
      const img = new Image();
      img.src = result.base64;
      await img.decode();
      const scale = Math.min(1, DSLR_PHOTO_MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      if (settingsNow.current.mirrorCamera) {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.92);
    } catch (err) {
      console.warn('[Capture] Could not decode Canon photo:', err);
      return null;
    }
  };

  const earliestEmptySlot = capturedPhotos.findIndex((p) => !p);
  const filledPhotosCount = capturedPhotos.filter((p): p is string => Boolean(p)).length;
  const isAllShotsCompleted = filledPhotosCount === totalShotsRequired;

  // Review Duration Countdown Sequence
  const startReviewDurationCountdown = () => {
    clearAllActiveTimers();
    setIsReviewing(true);
    let secondsLeft = operatorSettings.reviewDurationSeconds || 5;
    setReviewCountdown(secondsLeft);

    reviewIntervalRef.current = setInterval(() => {
      secondsLeft -= 1;
      if (secondsLeft > 0) {
        setReviewCountdown(secondsLeft);
      } else {
        if (reviewIntervalRef.current) {
          clearInterval(reviewIntervalRef.current);
          reviewIntervalRef.current = null;
        }
        setIsReviewing(false);
        setReviewCountdown(null);
        // Automatically advance to the next picking screen
        afterCapture();
      }
    }, 1000);
  };

  // UNIVERSAL PICTURE TAKING ENGINE
  const runUniversalCapture = (preferredSlot: number, autoAdvance: boolean) => {
    clearAllActiveTimers();
    const captureToken = captureTokenRef.current;
    setIsReviewing(false);
    setReviewCountdown(null);
    // Unlimited photos: the guest takes one at a time, so the sequence never runs on by itself.
    isAutoSequenceRef.current = autoAdvance && boothConfig.flow !== 'unlimited';
    setIsCapturing(true);

    const currentRefPhotos = [...capturedPhotosRef.current];
    while (currentRefPhotos.length < totalShotsRequired) currentRefPhotos.push(null);
    const topEmpty = currentRefPhotos.findIndex((p) => !p);
    const activeSlot = topEmpty !== -1 ? topEmpty : preferredSlot;
    setCurrentShotIndex(activeSlot);

    let count = operatorSettings.countdownSeconds || 5;
    setCountdown(count);

    // Live view keeps running through the countdown; the Canon is asked for its
    // photo DSLR_SHUTTER_LEAD_MS before 0 so the shutter fires on "0". The
    // photo itself comes back ~1 s after 0. Whether the Canon is in use is
    // checked when the shutter is due, not now: on the first pose the live view
    // is often still loading at this point.
    const pendingDslrPhoto: Promise<string | null> = new Promise((resolve) => {
      dslrShutterTimeoutRef.current = setTimeout(() => {
        dslrShutterTimeoutRef.current = null;
        if (!isDslrStreamActive()) return resolve(null);
        setShutterFiring(true);
        captureFullSizeDslrPhoto().then(resolve, () => resolve(null));
      }, Math.max(0, count * 1000 - DSLR_SHUTTER_LEAD_MS));
    });

    const video = document.querySelector('video') as HTMLVideoElement | null;
    if (video && video.srcObject) {
      livePhotoRecorder.startRecording(video.srcObject as MediaStream);
    }

    if (settingsNow.current.playAudioCues) {
      photoboothAudio.playCountdownBeep(false);
    }

    countdownIntervalRef.current = setInterval(async () => {
      count -= 1;
      if (count > 0) {
        setCountdown(count);
        if (settingsNow.current.playAudioCues) {
          photoboothAudio.playCountdownBeep(false);
        }
      } else if (count === 0) {
        setCountdown(0);
        if (settingsNow.current.playAudioCues) {
          photoboothAudio.playShutterSound();
        }

        if (countdownIntervalRef.current) {
          clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }

        // The live-view frame is grabbed at the shutter sound and kept as the
        // fallback if the Canon photo fails.
        const liveFrame = captureFrameFromVideo();
        const [fullSizeFrame, liveUrl] = await Promise.all([
          pendingDslrPhoto,
          livePhotoRecorder.stopRecording(),
        ]);
        if (captureTokenRef.current !== captureToken) return; // cancelled meanwhile
        setShutterFiring(false);
        let newFrame = fullSizeFrame || liveFrame;
        // The first pose often fires while the camera is still warming up: wait up to 5 s for a frame.
        for (let i = 0; i < 25 && !newFrame; i++) {
          await new Promise((r) => setTimeout(r, 200));
          if (captureTokenRef.current !== captureToken) return;
          newFrame = captureFrameFromVideo();
        }
        if (!newFrame) {
          // Still nothing: keep the slot empty and shoot it again.
          setCountdown(null);
          sequenceTimeoutRef.current = setTimeout(() => runUniversalCapture(activeSlot, autoAdvance), 500);
          return;
        }

        const currentPhotos = [...capturedPhotosRef.current];
        while (currentPhotos.length < totalShotsRequired) currentPhotos.push(null);
        const topEmptyAfter = currentPhotos.findIndex((p) => !p);
        const destinationSlot = topEmptyAfter !== -1 ? topEmptyAfter : activeSlot;

        currentPhotos[destinationSlot] = newFrame;
        capturedPhotosRef.current = currentPhotos;
        setCapturedPhotos(currentPhotos);
        setCurrentShotIndex(destinationSlot);

        setLivePhotos((prev) => {
          const next = [...prev];
          while (next.length < totalShotsRequired) next.push(null);
          next[destinationSlot] = {
            photoIndex: destinationSlot,
            gifUrl: liveUrl,
            durationSeconds: 5,
          };
          return next;
        });

        // 500ms post-shutter display before next shot or review countdown
        sequenceTimeoutRef.current = setTimeout(() => {
          setCountdown(null);

          const latestPhotos = [...capturedPhotosRef.current];
          const nextEmpty = latestPhotos.findIndex((p) => !p);

          if (isAutoSequenceRef.current && nextEmpty !== -1) {
            setCurrentShotIndex(nextEmpty);
            sequenceTimeoutRef.current = setTimeout(() => {
              if (isAutoSequenceRef.current) {
                runUniversalCapture(nextEmpty, true);
              }
            }, (operatorSettings.delayBetweenShots || 2) * 1000);
          } else {
            isAutoSequenceRef.current = false;
            setIsCapturing(false);

            // Check if all shots have now been taken -> trigger Review Countdown!
            const allDone = latestPhotos.filter(Boolean).length === totalShotsRequired;
            if (allDone) {
              startReviewDurationCountdown();
            }
          }
        }, 500);
      }
    }, 1000);
  };

  const triggerUniversalCapture = (specificSlot?: number) => {
    const target =
      typeof specificSlot === 'number' && specificSlot >= 0 && specificSlot < totalShotsRequired
        ? specificSlot
        : capturedPhotosRef.current.findIndex((p) => !p);

    if (target === -1) return;
    runUniversalCapture(target, true);
  };

  const startCaptureSequence = () => {
    clearAllActiveTimers();
    setIsReviewing(false);
    setReviewCountdown(null);
    const emptyArr = Array(totalShotsRequired).fill(null);
    capturedPhotosRef.current = emptyArr;
    setCapturedPhotos(emptyArr);
    setLivePhotos(Array(totalShotsRequired).fill(null));
    setCurrentShotIndex(0);
    runUniversalCapture(0, true);
  };

  // RETAKE AUTO-START:
  // When guest clicks 'X' on an image slot:
  // 1. Clear photo from slot
  // 2. Reset countdown / timers
  // 3. IMMEDIATELY auto-start countdown for earliest empty slot!
  const handleRemovePhoto = (indexToRemove: number) => {
    clearAllActiveTimers();
    setIsReviewing(false);
    setReviewCountdown(null);

    // 1. Clear slot in state & ref
    const current = [...capturedPhotosRef.current];
    while (current.length < totalShotsRequired) current.push(null);
    current[indexToRemove] = null;
    capturedPhotosRef.current = current;
    setCapturedPhotos(current);

    setLivePhotos((prev) => {
      const next = [...prev];
      while (next.length < totalShotsRequired) next.push(null);
      next[indexToRemove] = null;
      return next;
    });

    // 2. Determine earliest empty slot
    const topEmpty = current.findIndex((p) => !p);
    const slotToShoot = topEmpty !== -1 ? topEmpty : indexToRemove;

    // 3. Immediately auto-start countdown sequence for that slot!
    runUniversalCapture(slotToShoot, true);
  };

  // Where a session begins once payment (if any) is done.
  const beginSession = (bought: Purchase) => {
    setPurchase(bought);
    // What a guest gets who runs out of time before picking one.
    setSelectedTemplate(framesOnOffer(bought)[0]);
    if (firstStep(boothConfig.flow) === 'FRAME_PICK') {
      setCurrentStep('FRAME_PICK');
    } else {
      setCurrentStep('CAMERA_SESSION');
      startCaptureSequence();
    }
  };

  // Photos are taken: go on to the screen the flow says. Unlimited drops the empty slots first.
  const afterCapture = () => {
    clearAllActiveTimers();
    setIsReviewing(false);
    if (boothConfig.flow === 'unlimited') {
      const kept = capturedPhotosRef.current.filter(Boolean);
      capturedPhotosRef.current = kept;
      setCapturedPhotos(kept);
    }
    const next = stepAfter(boothConfig.flow, 'CAMERA_SESSION');
    if (next === 'PHOTO_PICK_SLOTS') {
      setSlotAdjustments(
        fillSlotDefaults(selectedTemplate.slots.map((sl) => sl.id), capturedPhotosRef.current) as Record<string, SlotAdjustment>
      );
    }
    setCurrentStep(next);
  };

  // Back for another try. Unlimited photos has dropped its empty places by now, so it gets them again.
  const backToCamera = () => {
    const shots = capturedPhotosRef.current;
    capturedPhotosRef.current = Array.from({ length: totalShotsRequired }, (_, i) => shots[i] ?? null);
    setCapturedPhotos(capturedPhotosRef.current);
    setCurrentStep('CAMERA_SESSION');
  };

  const handleStartFromWelcome = () => {
    if (boothConfig.customerForm) setCurrentStep('CUSTOMER_FORM');
    else afterDetails();
  };

  /** A Bypass and a voucher are noted at once; the sale itself when the session is done. */
  const beginPaid = (bought: Purchase) => {
    const { payment, pkg, staffId } = bought;
    if (payment?.status === 'bypassed') void logBypass(makeBypassEntry(pairing, 'payment', payment.amount, { packageId: pkg.id, by: staffId }));
    if (payment?.voucherApplied) void countVoucherUse(pairing, payment.voucherApplied.code);
    beginSession(bought);
  };

  const afterDetails = () => {
    if (needsPayment(boothConfig.mode)) {
      setCurrentStep('PACKAGE_PAYMENT');
    } else {
      beginSession(freeSession(boothConfig));
    }
  };

  // Post-Capture Step 1: Slot Mapping updates
  const handleUpdateSlotPhoto = (slotId: string, photoIndex: number) => {
    setSlotAdjustments((prev) => ({
      ...prev,
      [slotId]: {
        ...(prev[slotId] || {
          slotId,
          photoIndex: 0,
          zoom: 1,
          panX: 0,
          panY: 0,
          filter: 'none',
        }),
        photoIndex,
      },
    }));
  };

  const handleAutoFillInOrder = () => {
    setSlotAdjustments((prev) => {
      const cleared: Record<string, SlotAdjustment> = {};
      selectedTemplate.slots.forEach((slot) => {
        if (prev[slot.id]) cleared[slot.id] = { ...prev[slot.id], photoIndex: -1 };
      });
      return {
        ...prev,
        ...(fillSlotDefaults(selectedTemplate.slots.map((slot) => slot.id), capturedPhotos, cleared) as Record<string, SlotAdjustment>),
      };
    });
  };

  // Finalize Session, Render Strip with Filters & Stickers, Spool Print, Save Cloud
  const guestLanguageRef = useRef(guestLanguage);
  guestLanguageRef.current = guestLanguage;
  const withGuestParams = (base: string, imageUrl?: string) => {
    let url = base;
    if (imageUrl) url = `${url}${url.includes('?') ? '&' : '?'}img=${encodeURIComponent(imageUrl)}`;
    return `${url}${url.includes('?') ? '&' : '?'}lang=${guestLanguageRef.current}`;
  };

  const queueUpload = async (session: SavedSession) => {
    await putMedia(session.id, session);
    const q = enqueue(parseQueue(localStorage.getItem(UPLOAD_QUEUE_KEY)), session.id, Date.now());
    localStorage.setItem(UPLOAD_QUEUE_KEY, JSON.stringify(q));
  };

  const handleFinalizeSession = async (consent: SocialConsent) => {
    setCurrentStep('RESULT_QR');
    setGuestUrl('');
    setProcessing('compose');

    try {
      const validPhotos = capturedPhotos.map((p) => p || '');
      // Merge per-slot stickers into slotAdjustments so compositor prints all placed stickers
      const mergedAdjustments: Record<string, SlotAdjustment> = {};
      const filled = fillSlotDefaults(
        selectedTemplate.slots.map((slot) => slot.id),
        capturedPhotos,
        slotAdjustments
      ) as Record<string, SlotAdjustment>;
      selectedTemplate.slots.forEach((slot) => {
        const adj = filled[slot.id];
        const slotStkList = stickersBySlot[slot.id] || [];
        mergedAdjustments[slot.id] = {
          ...adj,
          stickers: slotStkList.map((s) => ({
            id: s.id,
            emojiOrUrl: s.content || '',
            x: s.x,
            y: s.y,
            scale: s.scale,
            rotation: s.rotation,
          })),
        };
      });

      const compositeUrl = await renderCustomFrameSlotComposite(
        validPhotos,
        selectedTemplate,
        mergedAdjustments,
        footer,
        ownerFilters
      );

      const sessionId = 'session_' + crypto.randomUUID().replace(/-/g, '');
      const prints = printsNow(purchase);
      const session: SavedSession = {
        id: sessionId,
        createdAt: Date.now(),
        eventId: boothConfig.activeEventId || 'quickpic',
        boothId: boothId,
        ...(booth?.name ? { boothName: booth.name } : {}),
        ...(boothConfig.eventTitle ? { eventTitle: boothConfig.eventTitle } : {}),
        ownerId: pairing.ownerId,
        outletId: pairing.outletId,
        packageId: purchase.pkg.id,
        rawPhotos: validPhotos,
        livePhotos: livePhotos.filter((lp): lp is LivePhotoMedia => Boolean(lp)),
        compositeUrl,
        layout: selectedTemplate.layout,
        filter: 'none',
        themeId: selectedTemplate.id,
        selectedTemplateId: selectedTemplate.id,
        payment: purchase.payment ?? { method: 'cash_bypass', amount: 0, transactionId: 'DIRECT_' + sessionId, status: 'settled' },
        consent,
        expiresAt: Date.now() + boothConfig.retentionDays * 24 * 60 * 60 * 1000,
        printStatus: prints ? 'queued' : 'not_requested',
        prints,
      };

      // Print first: a guest who paid gets the strip even if the upload is slow.
      if (prints) {
        setProcessing('print');
        const printed = await printPicture({
          daemonUrl: boothConfig.daemonUrl,
          printer: boothConfig.printerName,
          image: compositeUrl,
          copies: prints,
        });
        if (!printed.ok) {
          console.warn('Print failed:', printed.reason);
          session.printStatus = 'failed';
        }
        recordPrint(sessionId, printed.ok, prints);
      }

      setCurrentSession(session);
      currentSessionIdRef.current = session.id;

      // One sale per purchase; later sessions of a bundle are free.
      if (!purchase.recorded) {
        setPurchase({ ...purchase, recorded: true });
        void logTransaction(
          makeTransaction({
            ...purchase,
            pairing,
            sessionId,
            mode: boothConfig.mode,
            frame: { id: selectedTemplate.id, name: selectedTemplate.name },
            extraPrintPrice: boothConfig.extraPrintPrice,
            customer,
            consent: consent.granted,
          })
        );
      }

      setProcessing('upload');
      const up = await uploadSession({ ...session, assets: [] }, boothId, boothConfig.retentionDays);
      if (up.stripUrl) setGuestUrl(withGuestParams(up.guestUrl, up.stripUrl));
      // Anything left (offline, a failed shot, the GIF) retries in the background.
      if (!up.complete) await queueUpload(up.session);

      if (operatorSettings.playAudioCues) {
        photoboothAudio.playSuccessChime();
      }
    } catch (err) {
      console.error('Finalize session error:', err);
      // Without a picture there is nothing to show.
      if (!currentSessionIdRef.current) handleResetKiosk();
    } finally {
      setProcessing(null);
    }
  };

  // Retry queued uploads every 15 s and as soon as the network returns.
  const currentSessionIdRef = useRef<string | null>(null);
  const retentionRef = useRef(boothConfig.retentionDays);
  retentionRef.current = boothConfig.retentionDays;
  const retryingRef = useRef(false);
  useEffect(() => {
    const read = () => parseQueue(localStorage.getItem(UPLOAD_QUEUE_KEY));
    const write = (q: QueuedUpload[]) => localStorage.setItem(UPLOAD_QUEUE_KEY, JSON.stringify(q));
    const retry = async () => {
      if (retryingRef.current || !navigator.onLine) return;
      retryingRef.current = true;
      try {
        for (const item of dueUploads(read(), Date.now())) {
          const session = await getMedia<SavedSession>(item.sessionId);
          if (!session) {
            write(markDone(read(), item.sessionId));
            continue;
          }
          const up = await uploadSession(session, session.boothId, retentionRef.current).catch(() => null);
          if (up?.stripUrl && currentSessionIdRef.current === item.sessionId) {
            setGuestUrl(withGuestParams(up.guestUrl, up.stripUrl));
          }
          if (up?.complete) {
            write(markDone(read(), item.sessionId));
            await deleteMedia(item.sessionId);
          } else {
            if (up) await putMedia(item.sessionId, up.session);
            write(markFailed(read(), item.sessionId, Date.now()));
          }
        }
      } finally {
        retryingRef.current = false;
      }
    };
    void retry();
    const t = setInterval(retry, 15_000);
    window.addEventListener('online', retry);
    return () => {
      clearInterval(t);
      window.removeEventListener('online', retry);
    };
  }, []);

  // Clock ran out: finish with whatever the guest has, defaults for the rest.
  const expiredRef = useRef(false);
  useEffect(() => {
    if (!clockRunning) {
      expiredRef.current = false;
      return;
    }
    if (clockLeft > 0 || expiredRef.current) return;
    expiredRef.current = true;
    clearAllActiveTimers();
    setIsReviewing(false);
    setIsCapturing(false);
    // Someone tapped Start and left. Nothing was paid, so there is nothing to print or keep.
    if (!purchase.payment && !capturedPhotosRef.current.some(Boolean)) return handleResetKiosk();
    void handleFinalizeSession(timeoutConsent());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clockRunning, clockLeft]);

  const handleResetKiosk = () => {
    clearAllActiveTimers();
    setCurrentStep('WELCOME');
    setIsReviewing(false);
    setReviewCountdown(null);
    const emptyArr = Array(totalShotsRequired).fill(null);
    capturedPhotosRef.current = emptyArr;
    setCapturedPhotos(emptyArr);
    setLivePhotos(Array(totalShotsRequired).fill(null));
    setCurrentShotIndex(0);
    setIsCapturing(false);
    setCountdown(null);
    setCurrentSession(null);
    currentSessionIdRef.current = null;
    setGuestUrl('');
    setCustomer(null);
    setSlotAdjustments({});
    setStickersBySlot({});
  };

  const beforePayment = () => setCurrentStep(boothConfig.customerForm ? 'CUSTOMER_FORM' : 'WELCOME');
  const isAfterCamera = (step: 'FRAME_PICK' | 'PHOTO_PICK_SLOTS') => stepBefore(boothConfig.flow, step) === 'CAMERA_SESSION';

  // Per screen background and title set from the dashboard.
  const lookKey: Partial<Record<KioskStep, string>> = {
    PACKAGE_PAYMENT: 'payment',
    FRAME_PICK: 'frame',
    CAMERA_SESSION: 'camera',
    PHOTO_PICK_SLOTS: 'pick',
    SPLIT_FRAME_EDITOR: 'editor',
    RESULT_QR: 'result',
  };
  const lk = lookKey[currentStep];
  const look = { bg: lk ? boothConfig.screenLook[`${lk}.backgroundUrl`] : undefined, title: lk ? boothConfig.screenLook[`${lk}.title`] : undefined };

  return (
    <main
      className="h-screen w-screen bg-zinc-950 text-zinc-100 flex flex-col justify-between select-none relative overflow-hidden"
      data-orientation={boothConfig.orientation}
      data-look={look.bg ? 'bg' : undefined}
      style={{
        ...(boothConfig.accentColor ? { '--color-accent': boothConfig.accentColor, '--color-accent-press': pressColor(boothConfig.accentColor) } : {}),
        ...(boothConfig.backdropColor ? { '--color-stage': boothConfig.backdropColor, backgroundColor: boothConfig.backdropColor } : {}),
        ...(boothConfig.inkColor ? { '--color-stage-ink': boothConfig.inkColor, color: boothConfig.inkColor } : {}),
        ...(look.bg ? { backgroundImage: `url(${look.bg})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}),
      } as React.CSSProperties}
    >
      {look.title && (
        <p className="absolute top-[3vh] inset-x-0 z-[55] text-center text-[clamp(24px,2.4vw,44px)] font-semibold tracking-[-0.02em] pointer-events-none">{look.title}</p>
      )}
      {clockRunning && <SessionClock left={clockLeft} total={boothConfig.sessionSeconds} />}
      {staff === 'pin' && (
        <StaffPinPad pin={boothConfig.pin} staff={ownerStaff} reloadStaff={reloadStaff} onSuccess={() => setStaff('menu')} onCancel={() => setStaff(null)} />
      )}
      {staff === 'menu' && (
        <StaffMenu
          boothName={booth?.name}
          syncing={boothSettings.syncing}
          offline={boothSettings.offline}
          update={appUpdate}
          onSync={boothSettings.sync}
          onSettings={() => setStaff('settings')}
          onSessions={() => setStaff('sessions')}
          onClose={() => setStaff(null)}
        />
      )}
      {staff === 'sessions' && (
        <StaffSessions pairing={pairing} config={boothConfig} staff={ownerStaff} reloadStaff={reloadStaff} onBack={() => setStaff('menu')} />
      )}
      {staff === 'settings' && (
        <StaffSettings config={boothConfig} update={boothSettings.update} exposure={cameraExposure} onBack={() => setStaff('menu')} />
      )}

      {currentStep === 'WELCOME' && (
        <StartScreen
          title={boothConfig.eventTitle || 'QuickPic'}
          subtitle={boothConfig.eventSubtitle}
          logoUrl={boothConfig.logoUrl || undefined}
          startLabel={boothConfig.startLabel || undefined}
          backgroundUrl={boothConfig.backgroundUrl || undefined}
          price={startPrice(boothConfig, packages)}
          daemonUrl={operatorSettings.hardwareDaemonUrl || 'http://localhost:8000'}
          preferDslr={operatorSettings.useDslr !== false}
          cameraDeviceId={operatorSettings.cameraDeviceId}
          mirror={operatorSettings.mirrorCamera}
          language={guestLanguage}
          onLanguageChange={setGuestLanguage}
          styleId={boothConfig.welcomeStyle}
          liveCamera={boothConfig.welcomeLiveCamera}
          hideLogo={boothConfig.hideLogo}
          hideStart={boothConfig.hideStartButton}
          startImageUrl={boothConfig.startImageUrl || undefined}
          idleAdUrl={boothConfig.idleAdUrl || undefined}
          onStart={handleStartFromWelcome}
          corner={<StaffCorner onOpen={() => setStaff('pin')} />}
        />
      )}

      {currentStep === 'CAMERA_SESSION' && (
        <CameraSessionPanel
          language={guestLanguage}
          countdown={countdown}
          shutterFiring={shutterFiring}
          isCapturing={isCapturing}
          isReviewing={isReviewing}
          reviewCountdown={reviewCountdown}
          filter="none"
          mirror={operatorSettings.mirrorCamera}
          playAudio={operatorSettings.playAudioCues}
          cameraDeviceId={operatorSettings.cameraDeviceId}
          useDslr={operatorSettings.useDslr !== false}
          hardwareDaemonUrl={operatorSettings.hardwareDaemonUrl || 'http://localhost:8000'}
          capturedPhotos={capturedPhotos}
          totalShots={totalShotsRequired}
          currentShotIndex={currentShotIndex}
          earliestEmptySlot={earliestEmptySlot}
          filledCount={filledPhotosCount}
          allShotsCompleted={isAllShotsCompleted}
          onToggleAudio={() => setChoice((c) => ({ ...c, audio: !operatorSettings.playAudioCues }))}
          onToggleMirror={() => setChoice((c) => ({ ...c, mirror: !operatorSettings.mirrorCamera }))}
          onStart={startCaptureSequence}
          onTakeNext={() => triggerUniversalCapture()}
          onTakeSlot={(idx) => triggerUniversalCapture(idx)}
          onRemovePhoto={handleRemovePhoto}
          onProceed={afterCapture}
          onContinueReview={afterCapture}
        />
      )}

      {currentStep === 'FRAME_PICK' && (
        <FramePicker
          language={guestLanguage}
          frames={framesOnOffer(purchase)}
          selectedId={selectedTemplate.id}
          capturedPhotos={capturedPhotos}
          footer={footer}
          onPick={(frame) => {
            setSelectedTemplate(frame);
            setSlotAdjustments(
              fillSlotDefaults(frame.slots.map((sl) => sl.id), capturedPhotos) as Record<string, SlotAdjustment>
            );
            setStickersBySlot({});
            const next = stepAfter(boothConfig.flow, 'FRAME_PICK');
            if (next === 'CAMERA_SESSION') {
              setCurrentStep('CAMERA_SESSION');
              startCaptureSequence();
            } else {
              setCurrentStep(next);
            }
          }}
          onBack={isAfterCamera('FRAME_PICK') ? backToCamera : purchase.payment ? undefined : handleResetKiosk}
        />
      )}

      {currentStep === 'PHOTO_PICK_SLOTS' && (
        <PhotoPickSlots
          language={guestLanguage}
          capturedPhotos={capturedPhotos.map((p) => p || '')}
          template={selectedTemplate}
          slotAdjustments={slotAdjustments}
          onUpdateSlotPhoto={handleUpdateSlotPhoto}
          onAutoFillInOrder={handleAutoFillInOrder}
          footer={footer}
          onProceedToEditor={() => setCurrentStep('SPLIT_FRAME_EDITOR')}
          afterCamera={isAfterCamera('PHOTO_PICK_SLOTS')}
          onBack={isAfterCamera('PHOTO_PICK_SLOTS') ? backToCamera : () => setCurrentStep('FRAME_PICK')}
        />
      )}

      {currentStep === 'SPLIT_FRAME_EDITOR' && (
        <SplitFrameEditor
          language={guestLanguage}
          capturedPhotos={capturedPhotos.map((p) => p || '')}
          selectedTemplate={selectedTemplate}
          slotAdjustments={slotAdjustments}
          onUpdateSlotAdjustment={(slotId, adj) =>
            setSlotAdjustments((prev) => ({
              ...prev,
              [slotId]: {
                ...(prev[slotId] || {
                  slotId,
                  photoIndex: 0,
                  zoom: 1,
                  panX: 0,
                  panY: 0,
                  filter: 'none',
                }),
                ...adj,
              },
            }))
          }
          stickersBySlot={stickersBySlot}
          onUpdateSlotStickers={(slotId, stickers) =>
            setStickersBySlot((prev) => ({ ...prev, [slotId]: stickers }))
          }
          footer={footer}
          onBackToStep1={() => setCurrentStep('PHOTO_PICK_SLOTS')}
          onConfirm={() => setCurrentStep('CONSENT_MODAL')}
          customFilters={ownerFilters}
          filterIds={boothConfig.filterIds}
        />
      )}

      {currentStep === 'CUSTOMER_FORM' && (
        <CustomerForm
          language={guestLanguage}
          onBack={() => setCurrentStep('WELCOME')}
          onSubmit={(c) => {
            setCustomer(c);
            afterDetails();
          }}
        />
      )}

      {currentStep === 'PACKAGE_PAYMENT' && boothConfig.priceFrom === 'staff' && (
        <PayStaff
          language={guestLanguage}
          pin={boothConfig.pin}
          staff={ownerStaff}
          reloadStaff={reloadStaff}
          onPaid={(price, who) => beginPaid(typedSession(boothConfig, price, true, who?.userId))}
          onSkip={(price, who) => beginPaid(typedSession(boothConfig, price, false, who?.userId))}
          onBack={beforePayment}
        />
      )}

      {currentStep === 'PACKAGE_PAYMENT' && boothConfig.priceFrom !== 'staff' && (
        <PackagePaymentModal
          language={guestLanguage}
          packages={packages}
          extraPrintPrice={boothConfig.printEnabled ? boothConfig.extraPrintPrice : 0}
          pin={boothConfig.pin}
          staff={ownerStaff}
          reloadStaff={reloadStaff}
          outletId={pairing.outletId}
          location={booth ? booth.location ?? '' : undefined}
          vouchers={ownerVouchers}
          onBack={beforePayment}
          onPaymentSuccess={(pkg, payment, extraPrints, staffId) => beginPaid(paidSession(pkg, payment, extraPrints, boothConfig.extraPrintPrice, staffId))}
        />
      )}

      {currentStep === 'CONSENT_MODAL' && (
        <ConsentModal language={guestLanguage} onConfirmConsent={handleFinalizeSession} body={ownerSharing?.consentText} prints={printsNow(purchase) > 0} />
      )}

      {currentStep === 'RESULT_QR' && processing && (
        <ProcessingScreen
          stage={processing}
          steps={operatorSettings.printEnabled ? ['compose', 'print', 'upload'] : ['compose', 'upload']}
          language={guestLanguage}
        />
      )}

      {currentSession && !processing && (
        <ResultModal
          session={currentSession}
          guestUrl={guestUrl}
          language={guestLanguage}
          onReset={() => {
            handleResetKiosk();
            // The rest of a bundle: straight to the next session, no new payment.
            if (purchase.sessionsLeft > 0) {
              setSessionStartedAt(null);
              beginSession({ ...purchase, sessionsLeft: purchase.sessionsLeft - 1 });
            }
          }}
        />
      )}
    </main>
  );
}
