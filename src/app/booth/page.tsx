'use client';

import { byOrder, frameIsLive } from '@/lib/booth/customFrames';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Camera,
  Settings,
  Maximize,
  Sparkles,
  RefreshCw,
  Layers,
  ArrowLeft,
  Heart,
  Check,
  QrCode,
  Printer,
  Undo2,
  RotateCcw,
  X,
  Sliders,
  Play,
  Gift,
  CreditCard,
  Eye,
  Clock,
} from 'lucide-react';
import { PackagePaymentModal } from '@/components/Payment/PackagePaymentModal';
import { ConsentModal } from '@/components/ConsentModal';
import { ResultModal } from '@/components/ResultModal';
import { ProcessingScreen, ProcessingStage } from '@/components/ux/ProcessingScreen';
import { dueUploads, enqueue, markDone, markFailed, parseQueue, QueuedUpload, UPLOAD_QUEUE_KEY } from '@/lib/booth/uploadQueue';
import { deleteMedia, getMedia, putMedia } from '@/lib/booth/mediaStore';
import { uploadSession } from '@/lib/booth/sessionUpload';
import { HardwareStatusBar } from '@/components/ui/HardwareStatusBar';
import type { WelcomeLanguage } from '@/components/ux/WelcomeScreen';
import { StartScreen } from '@/components/ux/StartScreen';
import { CameraSessionPanel } from '@/components/ux/CameraSessionPanel';
import { PhotoPickSlots } from '@/components/ux/PhotoPickSlots';
import { FramePicker } from '@/components/ux/FramePicker';
import { SplitFrameEditor } from '@/components/ux/SplitFrameEditor';
import { StickerItem } from '@/components/ui/StickerCanvasLayer';
import {
  BoothSettings,
  PhotoFilter,
  PhotoSession,
  PhotoboothPackage,
  PaymentDetails,
  FrameTemplate,
  SlotAdjustment,
  SocialConsent,
  LivePhotoMedia,
  ExtendedOperatorSettings,
} from '@/types/photobooth';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { framesFor } from '@/lib/booth/eventLook';
import { mergeFrames } from '@/lib/booth/customFrames';
import { useOwnerFrames } from '@/lib/booth/frameRepo';
import { useOwnerFilters } from '@/lib/booth/filterRepo';
import { countVoucherUse, useOwnerVouchers } from '@/lib/booth/voucherRepo';
import { useOwnerSharing } from '@/lib/booth/sharingRepo';
import { renderCustomFrameSlotComposite, FRAME_THEMES } from '@/lib/compositor';
import { photoboothAudio } from '@/lib/audio';
import {
  savePhotoSession,
  ExtendedPhotoSession,
} from '@/lib/firebase';
import { livePhotoRecorder } from '@/lib/livephoto';
import { recordPrint } from '@/lib/booth/failedPrints';
import { printPicture, triggerHardwareDslrCapture } from '@/lib/hardware/daemon-client';
import Link from 'next/link';
import { useBoothPairing } from '@/lib/booth/useBoothPairing';
import type { BoothDoc, LocalPairing } from '@/lib/booth/repo';
import { useBoothSettings } from '@/lib/booth/useBoothSettings';
import { useBoothHealth } from '@/lib/booth/useBoothHealth';
import { useCameraExposure } from '@/lib/booth/useCameraExposure';
import { useBoothUpdate } from '@/lib/booth/useBoothUpdate';
import { boothPackages, needsPayment, paymentTotal, sessionsIn } from '@/lib/booth/pricing';
import { firstStep, shotsAllowed, stepAfter, stepBefore } from '@/lib/booth/flow';
import { makeTransaction, type Customer } from '@/lib/booth/transaction';
import { flushTransactions, logTransaction } from '@/lib/booth/repo';
import { useOwnerStaff } from '@/lib/booth/staffRepo';
import { pressColor } from '@/lib/booth/welcomeStyles';
import { CustomerForm } from '@/components/ux/CustomerForm';
import { secondsLeft } from '@/lib/booth/sessionClock';
import { fillSlotDefaults, timeoutConsent } from '@/lib/booth/timeout';
import { SessionClock } from '@/components/ux/SessionClock';
import { makeBypassEntry } from '@/lib/booth/bypass';
import { logBypass } from '@/lib/booth/repo';
import { BoothPairingScreen } from '@/components/ux/BoothPairingScreen';
import { StaffCorner, StaffPinPad, StaffMenu } from '@/components/ux/StaffAccess';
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

const DEFAULT_OPERATOR_SETTINGS: ExtendedOperatorSettings = {
  eventName: 'Summer Gala 2026',
  eventDate: 'OCT 2026',
  eventHashtag: '#QuickPicBooth',
  layout: 'strip-3',
  countdownSeconds: 5,
  showFlashEffect: true,
  playAudioCues: true,
  selectedFilter: 'none',
  selectedThemeId: 'classic-white',
  welcomeTheme: 'neon_cyber',
  mirrorCamera: true,
  printEnabled: true,
  hardwareDaemonUrl: 'http://localhost:8000',
  operatingMode: 'event', // Default to seamless Event mode
  activeCaptureModes: ['photo', 'boomerang'],
  delayBetweenShots: 2,
  reviewDurationSeconds: 5,
};

const todayKey = () => new Date().toISOString().slice(0, 10);

export default function BoothPage() {
  const { pairing, booth, setPairing } = useBoothPairing();
  if (pairing === undefined) return <main className="min-h-screen bg-stage" />;
  if (!pairing) return <BoothPairingScreen onPaired={setPairing} />;
  return <PhotoboothKiosk key={pairing.boothId} pairing={pairing} booth={booth} />;
}

const IDLE_STEPS: KioskStep[] = ['WELCOME'];
const CLOCK_STEPS: KioskStep[] = ['CAMERA_SESSION', 'FRAME_PICK', 'PHOTO_PICK_SLOTS', 'SPLIT_FRAME_EDITOR', 'CONSENT_MODAL'];

function PhotoboothKiosk({ pairing, booth }: { pairing: LocalPairing; booth: BoothDoc | null }) {
  const [currentStep, setCurrentStep] = useState<KioskStep>('WELCOME');
  const [guestLanguage, setGuestLanguage] = useState<WelcomeLanguage>('en');

  const [baseSettings, setOperatorSettings] =
    useState<ExtendedOperatorSettings>(DEFAULT_OPERATOR_SETTINGS);

  // Dashboard-synced booth settings win over the local defaults. Cloud edits
  // made during a guest session wait until the booth is idle again.
  const boothSettings = useBoothSettings(pairing, booth, !IDLE_STEPS.includes(currentStep));
  const [staff, setStaff] = useState<null | 'pin' | 'menu' | 'sessions' | 'settings'>(null);
  const { config: boothConfig } = boothSettings;
  // Each guest starts in the booth's language; transactions saved offline go up when idle.
  useEffect(() => {
    if (currentStep === 'WELCOME') {
      setGuestLanguage(boothConfig.language);
      void flushTransactions(pairing.ownerId).catch(() => {});
    }
  }, [currentStep, boothConfig.language, pairing.ownerId]);
  const cameraExposure = useCameraExposure(pairing, booth, boothConfig);
  useBoothHealth(pairing, booth, boothConfig);
  const appUpdate = useBoothUpdate(currentStep, staff !== null);
  const ownerFrames = useOwnerFrames(pairing, IDLE_STEPS.includes(currentStep));
  const ownerFilters = useOwnerFilters(pairing, IDLE_STEPS.includes(currentStep));
  const ownerVouchers = useOwnerVouchers(pairing, IDLE_STEPS.includes(currentStep));
  const { items: ownerStaff, reload: reloadStaff } = useOwnerStaff(pairing, IDLE_STEPS.includes(currentStep));
  const ownerSharing = useOwnerSharing(pairing, IDLE_STEPS.includes(currentStep));
  const operatorSettings = useMemo<ExtendedOperatorSettings>(
    () => ({
      ...baseSettings,
      countdownSeconds: boothConfig.countdownSeconds,
      reviewDurationSeconds: boothConfig.reviewSeconds,
      mirrorCamera: boothConfig.mirror,
      printEnabled: boothConfig.printEnabled,
      hardwareDaemonUrl: boothConfig.daemonUrl,
      playAudioCues: boothConfig.playAudio,
      operatingMode: boothConfig.mode,
      useDslr: boothConfig.preferDslr,
      cameraDeviceId: boothConfig.cameraDeviceId || baseSettings.cameraDeviceId,
    }),
    [baseSettings, boothConfig]
  );

  // Selected package & payment details
  const packages = useMemo(() => boothPackages(boothConfig), [boothConfig]);
  const [selectedPackage, setSelectedPackage] = useState<PhotoboothPackage>(packages[0]);
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetails | null>(null);
  const [extraPrintsCount, setExtraPrintsCount] = useState(0);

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

  // Customer details and the sessions left in a bundle.
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [sessionsLeft, setSessionsLeft] = useState(0);
  const [bundleGross, setBundleGross] = useState(0);
  const [txWritten, setTxWritten] = useState(false);
  const [bypassStaff, setBypassStaff] = useState('');

  const [capturedPhotos, setCapturedPhotos] = useState<(string | null)[]>(() =>
    Array(totalShotsRequired).fill(null)
  );
  const capturedPhotosRef = useRef<(string | null)[]>(Array(totalShotsRequired).fill(null));
  capturedPhotosRef.current = capturedPhotos;

  const [livePhotos, setLivePhotos] = useState<(LivePhotoMedia | null)[]>(() =>
    Array(totalShotsRequired).fill(null)
  );

  // Monotonically tracked allowed retake slot
  const [allowedRetakeSlot, setAllowedRetakeSlot] = useState<number | null>(null);
  const allowedRetakeSlotRef = useRef<number | null>(null);

  // Review Duration Countdown state
  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewCountdown, setReviewCountdown] = useState<number | null>(null);
  const reviewIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Consent & Output state
  const [socialConsent, setSocialConsent] = useState<SocialConsent>({ granted: false, timestamp: 0 });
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

  // Initialize default slot mapping whenever template changes
  useEffect(() => {
    setSlotAdjustments((prev) => {
      const updated = { ...prev };
      selectedTemplate.slots.forEach((slot, idx) => {
        if (!updated[slot.id]) {
          updated[slot.id] = {
            slotId: slot.id,
            photoIndex: idx % totalShotsRequired,
            zoom: 1.0,
            panX: 0,
            panY: 0,
            filter: 'none',
          };
        }
      });
      return updated;
    });
  }, [selectedTemplate, totalShotsRequired]);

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

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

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

      if (operatorSettings.mirrorCamera) {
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

    if (operatorSettings.mirrorCamera) {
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
      if (operatorSettings.mirrorCamera) {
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

    if (operatorSettings.playAudioCues) {
      photoboothAudio.playCountdownBeep(false);
    }

    countdownIntervalRef.current = setInterval(async () => {
      count -= 1;
      if (count > 0) {
        setCountdown(count);
        if (operatorSettings.playAudioCues) {
          photoboothAudio.playCountdownBeep(false);
        }
      } else if (count === 0) {
        setCountdown(0);
        if (operatorSettings.playAudioCues) {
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

        // Update allowed retake slot
        const nextAllowed = destinationSlot;
        allowedRetakeSlotRef.current = nextAllowed;
        setAllowedRetakeSlot(nextAllowed);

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
    allowedRetakeSlotRef.current = null;
    setAllowedRetakeSlot(null);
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
  const beginSession = () => {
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

  // Start Kiosk Experience from Welcome Screen
  const handleStartFromWelcome = () => {
    setCustomer(null);
    if (boothConfig.customerForm) setCurrentStep('CUSTOMER_FORM');
    else afterDetails();
  };

  const afterDetails = () => {
    if (needsPayment(boothConfig.mode)) {
      setCurrentStep('PACKAGE_PAYMENT');
    } else {
      beginSession();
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

  const queueUpload = async (session: ExtendedPhotoSession) => {
    await putMedia(session.id, session);
    const q = enqueue(parseQueue(localStorage.getItem(UPLOAD_QUEUE_KEY)), session.id, Date.now());
    localStorage.setItem(UPLOAD_QUEUE_KEY, JSON.stringify(q));
  };

  const handleFinalizeSession = async (consent: SocialConsent) => {
    setSocialConsent(consent);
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
        operatorSettings.eventName,
        operatorSettings.eventDate,
        ownerFilters
      );

      const sessionId = 'session_' + crypto.randomUUID().replace(/-/g, '');
      const session: ExtendedPhotoSession = {
        id: sessionId,
        createdAt: Date.now(),
        eventId: boothConfig.activeEventId || operatorSettings.eventName.toLowerCase().replace(/[^a-z0-9]/g, '-'),
        boothId: boothId,
        ...(booth?.name ? { boothName: booth.name } : {}),
        ownerId: pairing.ownerId,
        outletId: pairing.outletId,
        packageId: selectedPackage.id,
        rawPhotos: validPhotos,
        livePhotos: livePhotos.filter((lp): lp is LivePhotoMedia => Boolean(lp)),
        compositeUrl,
        layout: selectedTemplate.layout,
        filter: operatorSettings.selectedFilter,
        themeId: selectedTemplate.id,
        selectedTemplateId: selectedTemplate.id,
        payment: paymentDetails || {
          method: 'cash_bypass',
          amount: operatorSettings.operatingMode === 'event' ? 0 : selectedPackage.price,
          transactionId: 'DIRECT_' + sessionId,
          status: 'settled',
        },
        consent,
        expiresAt: Date.now() + boothConfig.retentionDays * 24 * 60 * 60 * 1000,
        printStatus: operatorSettings.printEnabled ? 'queued' : 'not_requested',
        prints: operatorSettings.printEnabled ? selectedPackage.physicalPrintsCount + extraPrintsCount : 0,
      };

      // Print first: a guest who paid gets the strip even if the upload is slow.
      if (operatorSettings.printEnabled) {
        setProcessing('print');
        const printed = await printPicture({
          daemonUrl: boothConfig.daemonUrl,
          printer: boothConfig.printerName,
          image: compositeUrl,
          copies: selectedPackage.physicalPrintsCount + extraPrintsCount,
        });
        if (!printed.ok) {
          console.warn('Print failed:', printed.reason);
          session.printStatus = 'failed';
        }
        recordPrint(sessionId, printed.ok);
      }

      setProcessing('upload');
      const up = await uploadSession({ ...session, assets: [] }, boothId, boothConfig.retentionDays);
      setCurrentSession(session);
      currentSessionIdRef.current = session.id;

      if (up.stripUrl) setGuestUrl(withGuestParams(up.guestUrl, up.stripUrl));
      // Anything left (offline, a failed shot, the GIF) retries in the background.
      if (!up.complete) await queueUpload(up.session);

      // One transaction per purchase; later sessions of a bundle are free.
      if (!txWritten) {
        setTxWritten(true);
        void logTransaction(
          pairing.source,
          makeTransaction({
            pairing,
            sessionId,
            mode: boothConfig.mode,
            payment: paymentDetails,
            gross: bundleGross,
            frame: { id: selectedTemplate.id, name: selectedTemplate.name },
            pkg: selectedPackage,
            extraPrints: extraPrintsCount,
            extraPrintPrice: boothConfig.extraPrintPrice,
            staffId: bypassStaff || undefined,
            customer,
            consent: consent.granted,
          })
        ).catch(() => {});
      }

      if (operatorSettings.playAudioCues) {
        photoboothAudio.playSuccessChime();
      }
    } catch (err) {
      console.error('Finalize session error:', err);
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
          const session = await getMedia<ExtendedPhotoSession>(item.sessionId);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    void handleFinalizeSession(timeoutConsent());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clockRunning, clockLeft]);

  const handleResetKiosk = () => {
    clearAllActiveTimers();
    setCurrentStep('WELCOME');
    allowedRetakeSlotRef.current = null;
    setAllowedRetakeSlot(null);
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
    setStickersBySlot({});
  };

  const handleGoBack = () => {
    if (currentStep === 'PACKAGE_PAYMENT') {
      setCurrentStep('WELCOME');
    } else if (currentStep === 'CAMERA_SESSION') {
      clearAllActiveTimers();
      handleResetKiosk();
      setCurrentStep('WELCOME');
    } else if (currentStep === 'FRAME_PICK') {
      const prev = stepBefore(boothConfig.flow, 'FRAME_PICK');
      if (prev === 'WELCOME') {
        handleResetKiosk();
        setCurrentStep('WELCOME');
      } else setCurrentStep(prev);
    } else if (currentStep === 'PHOTO_PICK_SLOTS') {
      setCurrentStep(stepBefore(boothConfig.flow, 'PHOTO_PICK_SLOTS') as 'FRAME_PICK' | 'CAMERA_SESSION');
    } else if (currentStep === 'SPLIT_FRAME_EDITOR') {
      setCurrentStep('PHOTO_PICK_SLOTS');
    } else if (currentStep === 'CONSENT_MODAL') {
      setCurrentStep('SPLIT_FRAME_EDITOR');
    } else if (currentStep === 'RESULT_QR') {
      handleResetKiosk();
      setCurrentStep('WELCOME');
    }
  };

  // Frames guests can pick today: the owner's order, live ones only, limited to the package's category.
  type Pickable = FrameTemplate & { order?: number; active?: boolean; activeFrom?: string; activeUntil?: string };
  const guestFrames = framesFor(byOrder(mergeFrames(FRAME_TEMPLATES, ownerFrames) as Pickable[]), boothConfig.frameIds)
    .filter((f) => frameIsLive(f, todayKey()))
    .filter((f) => !selectedPackage.category || (f.group || f.category) === selectedPackage.category)
    .filter((f) => !paymentDetails?.voucherApplied?.frameId || f.id === paymentDetails.voucherApplied.frameId);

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
        <StaffSessions pairing={pairing} pin={boothConfig.pin} staff={ownerStaff} reloadStaff={reloadStaff} copies={boothConfig.printCopies} daemonUrl={boothConfig.daemonUrl} printer={boothConfig.printerName} onBack={() => setStaff('menu')} />
      )}
      {staff === 'settings' && (
        <StaffSettings config={boothConfig} update={boothSettings.update} exposure={cameraExposure} onBack={() => setStaff('menu')} />
      )}

      {/* ========================================================================= */}
      {/* 2. WELCOME SCREEN (Discrete UX Component with 5 Visual Themes) */}
      {/* ========================================================================= */}
      {currentStep === 'WELCOME' && (
        <StartScreen
          title={boothConfig.eventTitle || operatorSettings.customWelcomeHeadline || operatorSettings.eventName}
          subtitle={boothConfig.eventTitle ? boothConfig.eventSubtitle : [operatorSettings.eventDate, operatorSettings.eventHashtag].filter(Boolean).join(' · ')}
          logoUrl={boothConfig.logoUrl || undefined}
          startLabel={boothConfig.startLabel || undefined}
          backgroundUrl={boothConfig.backgroundUrl || operatorSettings.customWelcomeImageUrl}
          price={needsPayment(boothConfig.mode) ? boothConfig.price : undefined}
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

      {/* ========================================================================= */}
      {/* 3. CAMERA SESSION (With Retake Auto-Start & Review Duration Countdown) */}
      {/* ========================================================================= */}
      {currentStep === 'CAMERA_SESSION' && (
        <CameraSessionPanel
          language={guestLanguage}
          countdown={countdown}
          shutterFiring={shutterFiring}
          isCapturing={isCapturing}
          isReviewing={isReviewing}
          reviewCountdown={reviewCountdown}
          filter={operatorSettings.selectedFilter}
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
          onToggleAudio={() => setOperatorSettings((s) => ({ ...s, playAudioCues: !s.playAudioCues }))}
          onToggleMirror={() => setOperatorSettings((s) => ({ ...s, mirrorCamera: !s.mirrorCamera }))}
          onStart={startCaptureSequence}
          onTakeNext={() => triggerUniversalCapture()}
          onTakeSlot={(idx) => triggerUniversalCapture(idx)}
          onRemovePhoto={handleRemovePhoto}
          onProceed={afterCapture}
          onContinueReview={afterCapture}
        />
      )}

      {/* ========================================================================= */}
      {/* 4. POST-CAPTURE STEP 1: PHOTO PICK SLOTS */}
      {/* ========================================================================= */}
      {currentStep === 'FRAME_PICK' && (
        <FramePicker
          language={guestLanguage}
          frames={guestFrames}
          selectedId={selectedTemplate.id}
          capturedPhotos={capturedPhotos}
          eventName={boothConfig.eventTitle || operatorSettings.eventName}
          eventDate={operatorSettings.eventDate}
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
          onBackToCamera={() => {
            const prev = stepBefore(boothConfig.flow, 'FRAME_PICK');
            if (prev === 'WELCOME') handleGoBack();
            else setCurrentStep(prev);
          }}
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
          eventName={operatorSettings.eventName}
          eventDate={operatorSettings.eventDate}
          onProceedToEditor={() => setCurrentStep('SPLIT_FRAME_EDITOR')}
          onBackToCamera={() => setCurrentStep(stepBefore(boothConfig.flow, 'PHOTO_PICK_SLOTS') as 'FRAME_PICK' | 'CAMERA_SESSION')}
        />
      )}

      {/* ========================================================================= */}
      {/* 5. POST-CAPTURE STEP 2: 35/65 UNEVEN SPLIT-SCREEN EDITOR */}
      {/* ========================================================================= */}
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
          eventName={operatorSettings.eventName}
          eventDate={operatorSettings.eventDate}
          onBackToStep1={() => setCurrentStep('PHOTO_PICK_SLOTS')}
          onConfirm={() => setCurrentStep('CONSENT_MODAL')}
          customFilters={ownerFilters}
          filterIds={boothConfig.filterIds}
        />
      )}

      {/* ========================================================================= */}
      {/* CUSTOMER DETAILS (when the booth collects them) */}
      {/* ========================================================================= */}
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

      {/* ========================================================================= */}
      {/* PACKAGE & PAYMENT MODAL (Only when Operating Mode === 'regular') */}
      {/* ========================================================================= */}
      <PackagePaymentModal
        isOpen={currentStep === 'PACKAGE_PAYMENT'}
        language={guestLanguage}
        packages={packages}
        extraPrintPrice={boothConfig.extraPrintPrice}
        pin={boothConfig.pin}
        staff={ownerStaff}
        reloadStaff={reloadStaff}
        outletId={pairing.outletId}
        location={booth ? booth.location ?? '' : undefined}
        vouchers={ownerVouchers}
        onBack={() => setCurrentStep(boothConfig.customerForm ? 'CUSTOMER_FORM' : 'WELCOME')}
        onPaymentSuccess={(pkg, payment, extraCopies, staffId) => {
          if (payment.status === 'bypassed') {
            const entry = makeBypassEntry(pairing, 'payment', payment.amount, { packageId: pkg.id });
            void logBypass(pairing.source, staffId ? { ...entry, by: staffId } : entry);
          }
          setBypassStaff(staffId ?? '');
          const used = ownerVouchers.find((v) => v.code === payment.voucherApplied?.code);
          if (used) void countVoucherUse(used).catch(() => {});
          setSelectedPackage(pkg);
          setPaymentDetails(payment);
          setExtraPrintsCount(extraCopies);
          setSessionsLeft(sessionsIn(pkg) - 1);
          setBundleGross(paymentTotal(pkg.price, extraCopies, boothConfig.extraPrintPrice));
          setTxWritten(false);
          beginSession();
        }}
      />

      {/* ========================================================================= */}
      {/* SOCIAL MEDIA CONSENT MODAL */}
      {/* ========================================================================= */}
      <ConsentModal
        isOpen={currentStep === 'CONSENT_MODAL'}
        language={guestLanguage}
        onConfirmConsent={handleFinalizeSession}
        body={ownerSharing?.consentText}
      />

      {/* ========================================================================= */}
      {/* 6. RESULT & INSTANT QR SHARE MODAL */}
      {/* ========================================================================= */}
      {currentStep === 'RESULT_QR' && processing && (
        <ProcessingScreen
          stage={processing}
          steps={operatorSettings.printEnabled ? ['compose', 'print', 'upload'] : ['compose', 'upload']}
          language={guestLanguage}
        />
      )}
      <ResultModal
        session={processing ? null : currentSession}
        guestUrl={guestUrl}
        language={guestLanguage}
        onReset={() => {
          if (sessionsLeft > 0) {
            // The rest of a bundle: straight to the next session, no new payment.
            setSessionsLeft((n) => n - 1);
            handleResetKiosk();
            setSessionStartedAt(null);
            beginSession();
          } else {
            setCustomer(null);
            handleResetKiosk();
          }
        }}
      />

    </main>
  );
}
