'use client';

import { frameCategories, framesToPick, windowPhotos } from '@/lib/booth/frames';
import { byOrder, frameIsLive, mergeFrames } from '@/lib/booth/customFrames';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { PackagePaymentModal } from '@/components/Payment/PackagePaymentModal';
import { ConsentModal } from '@/components/ConsentModal';
import { ResultModal } from '@/components/ResultModal';
import { ProcessingScreen } from '@/components/ux/ProcessingScreen';
import { useDeletedSessions } from '@/lib/booth/deletedSessions';
import { expiresAt } from '@/lib/booth/sessionAssets';
import { useUploads } from '@/lib/booth/useUploads';
import { StartScreen, startLook } from '@/components/ux/StartScreen';
import { SettingsWait } from '@/components/ux/SettingsWait';
import { SetupCheck } from '@/components/ux/SetupCheck';
import { CameraSessionPanel } from '@/components/ux/CameraSessionPanel';
import { PhotoPickSlots } from '@/components/ux/PhotoPickSlots';
import { FramePicker } from '@/components/ux/FramePicker';
import { SplitFrameEditor } from '@/components/ux/SplitFrameEditor';
import { FramePreview } from '@/components/ui/FramePreview';
import { Kiosk, OwnLook } from '@/components/ui/kiosk';
import type { FrameTemplate, SlotAdjustment, SocialConsent, LivePhotoMedia, WelcomeLanguage } from '@/types/photobooth';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { framesFor } from '@/lib/booth/eventLook';
import { useOwnerFrames } from '@/lib/booth/frameRepo';
import { useOwnerFilters } from '@/lib/booth/filterRepo';
import { freshVoucher, useOwnerVouchers } from '@/lib/booth/voucherRepo';
import { useOwnerSharing } from '@/lib/booth/sharingRepo';
import { renderStrip } from '@/lib/compositor';
import { frameAspect } from '@/lib/booth/printSize';
import { DEFAULT_BOOTH_CONFIG } from '@/lib/booth/settings';
import { photoboothAudio } from '@/lib/audio';
import type { SavedSession } from '@/lib/sessionRecord';
import { checkClock, timeNow } from '@/lib/clock';
import { dayKey } from '@/lib/day';
import { guestGalleryUrl } from '@/lib/routes';
import { livePhotoRecorder } from '@/lib/livephoto';
import { addSheets, recordJob, recordPrint } from '@/lib/booth/sessionNotes';
import { printPicture, type PrintResult } from '@/lib/hardware/daemon-client';
import { useBoothPairing } from '@/lib/booth/useBoothPairing';
import type { BoothNow } from '@/lib/booth/fixes';
import type { BoothDoc, LocalPairing } from '@/lib/booth/repo';
import { useBoothSettings } from '@/lib/booth/useBoothSettings';
import { useBoothHealth } from '@/lib/booth/useBoothHealth';
import { useCameraExposure } from '@/lib/booth/useCameraExposure';
import { useBoothUpdate } from '@/lib/booth/useBoothUpdate';
import { isFromUs, sampleStamp } from '@/lib/booth/genuine';
import { useFirstStart, useLatePrinter } from '@/lib/booth/useFirstStart';
import { useHelp } from '@/lib/booth/useHelp';
import { useLeftAlone, WAIT_SECONDS } from '@/lib/booth/useLeftAlone';
import { usePass } from '@/lib/booth/pass';
import { useSelfRepair } from '@/lib/booth/useSelfRepair';
import { useSpeed } from '@/lib/booth/useSpeed';
import { boothPackages, needsPayment } from '@/lib/booth/pricing';
import { freeSession, nextSession, paidSession, printsNow, typedSession, type Purchase } from '@/lib/booth/purchase';
import { canonOnScreen, canonPhoto, liveFrame } from '@/lib/booth/capture';
import { firstStep, shotsAllowed, stepAfter, stepBefore } from '@/lib/booth/flow';
import { makeTransaction, type Customer, type TxInput } from '@/lib/booth/transaction';
import { countVoucherUse, flushUnsent, logBypass, logTransaction, noteSale, saveNotedSale } from '@/lib/booth/repo';
import { makePickup, type Pickup } from '@/lib/booth/pickup';
import { tellPickups, usePickups } from '@/lib/booth/pickupRepo';
import { repeat } from '@/lib/booth/repeat';
import { readStaff, useOwnerStaff } from '@/lib/booth/staffRepo';
import { CollectPrint } from '@/components/ux/CollectPrint';
import { CustomerForm } from '@/components/ux/CustomerForm';
import { secondsLeft } from '@/lib/booth/sessionClock';
import { labelThenNow, POSE_SECONDS, showsBoth, THEN_NOW } from '@/lib/booth/thenNow';
import { fillSlotDefaults, timeoutConsent } from '@/lib/booth/timeout';
import { SessionClock } from '@/components/ux/SessionClock';
import { makeBypassEntry } from '@/lib/booth/bypass';
import { NoPhotos } from '@/components/ux/NoPhotos';
import { OldPhotoStep } from '@/components/ux/OldPhotoStep';
import { Repairing } from '@/components/ux/Repairing';
import { BoothPairingScreen } from '@/components/ux/BoothPairingScreen';
import { StaffCorner, StaffPinPad, StaffMenu } from '@/components/ux/StaffAccess';
import { PayStaff } from '@/components/ux/StaffPrice';
import { StaffSessions } from '@/components/ux/StaffSessions';
import { StaffSettings } from '@/components/ux/StaffSettings';
import { StaffTroubleshoot } from '@/components/ux/StaffTroubleshoot';

type KioskStep =
  | 'WELCOME'
  | 'CUSTOMER_FORM'
  | 'PACKAGE_PAYMENT'
  | 'COLLECT_PRINT'
  | 'OLD_PHOTO'
  | 'CAMERA_SESSION'
  | 'FRAME_PICK'
  | 'PHOTO_PICK_SLOTS'
  | 'SPLIT_FRAME_EDITOR'
  | 'CONSENT_MODAL'
  | 'NO_PHOTOS'
  | 'RESULT_QR';

const HOUR_MS = 3_600_000;

export default function Photobooth() {
  const { pairing, booth, revoked, leave, setPairing } = useBoothPairing();
  usePass(pairing);
  useEffect(() => repeat(HOUR_MS, checkClock), []);
  // Photos that still wait to be uploaded must not be cleared to make room.
  useEffect(() => void navigator.storage?.persist?.().catch(() => {}), []);
  if (pairing) return <PhotoboothKiosk key={pairing.boothId} pairing={pairing} booth={booth} onLeave={revoked ? leave : undefined} />;
  return <Kiosk colors={DEFAULT_BOOTH_CONFIG}>{pairing === null && <BoothPairingScreen onPaired={setPairing} />}</Kiosk>;
}

/** A built-in frame, or one of the Owner's with its place and dates. */
type Pickable = FrameTemplate & { order?: number; active?: boolean; activeFrom?: string; activeUntil?: string };
const CLOCK_STEPS: KioskStep[] = ['CAMERA_SESSION', 'FRAME_PICK', 'PHOTO_PICK_SLOTS', 'SPLIT_FRAME_EDITOR', 'CONSENT_MODAL'];
/** Before the session clock starts. */
const EARLY_STEPS: KioskStep[] = ['CUSTOMER_FORM', 'PACKAGE_PAYMENT'];
/** From here on the guest has seen the strip with its stickers. */
const EDITED_STEPS: KioskStep[] = ['SPLIT_FRAME_EDITOR', 'CONSENT_MODAL'];

interface PhotoboothKioskProps {
  pairing: LocalPairing;
  booth: BoothDoc | null;
  /** Given once the dashboard has unpaired this booth. A guest who is busy can still finish. */
  onLeave?: () => void;
}

function PhotoboothKiosk({ pairing, booth, onLeave }: PhotoboothKioskProps) {
  const [currentStep, setCurrentStep] = useState<KioskStep>('WELCOME');
  const [guestLanguage, setGuestLanguage] = useState<WelcomeLanguage>('en');

  /** A copy of these files on somebody else's server. Asked once: from here on the page is what it is. */
  const [copied] = useState(() => !isFromUs(document.cookie));

  /** The guest's own choice on the camera screen. The next guest starts with the booth's setting again. */
  const [choice, setChoice] = useState<{ mirror?: boolean; audio?: boolean }>({});

  // Dashboard-synced booth settings win over the local defaults. Cloud edits
  // made during a guest session wait until the booth is idle again.
  const idle = currentStep === 'WELCOME';
  const boothSettings = useBoothSettings(pairing, booth, !idle);
  const [staff, setStaff] = useState<null | 'pin' | 'menu' | 'sessions' | 'settings' | 'troubleshoot'>(null);
  const { config: boothConfig } = boothSettings;
  // Each guest starts in the booth's language; sales saved offline go up when idle.
  useEffect(() => {
    if (currentStep === 'WELCOME') {
      setGuestLanguage(boothConfig.language);
      setChoice({});
      void saveNotedSale().then(() => flushUnsent(pairing));
    }
  }, [currentStep, boothConfig.language, pairing]);
  useEffect(() => {
    if (idle) onLeave?.();
  }, [idle, onLeave]);
  const cameraExposure = useCameraExposure(pairing, booth, boothConfig);
  const [settingUp, setupDone] = useFirstStart();
  const appUpdate = useBoothUpdate(currentStep, staff !== null || settingUp !== false);
  const ownerFrames = useOwnerFrames(pairing, idle);
  const ownerFilters = useOwnerFilters(pairing, idle);
  const ownerVouchers = useOwnerVouchers(pairing, idle);
  const ownerStaff = useOwnerStaff(pairing, idle);
  const ownerSharing = useOwnerSharing(pairing, idle);
  const pickups = usePickups(pairing, boothConfig);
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
    watermark: copied ? sampleStamp(guestLanguage) : undefined,
  };
  const liveFrames = useMemo(() => {
    const live = byOrder(mergeFrames<Pickable>(FRAME_TEMPLATES, ownerFrames)).filter((f) => frameIsLive(f, today));
    return framesFor(live, boothConfig.frameIds);
  }, [ownerFrames, boothConfig.frameIds, today]);

  const packages = useMemo(() => boothPackages(boothConfig, frameCategories(liveFrames)), [boothConfig, liveFrames]);
  const [purchase, setPurchase] = useState<Purchase>(() => freeSession(boothConfig));
  const [customer, setCustomer] = useState<Customer | null>(null);
  const framesOnOffer = (p: Purchase) => framesToPick(liveFrames, p.pkg.category, p.payment?.voucherApplied?.frameId);
  /** Then & now: the photo that a guest held up to the camera. */
  const [oldPhoto, setOldPhoto] = useState<string | null>(null);

  // Kiosk Machine Identification (booth_id)
  const boothId = pairing.boothId;

  // Frame Template & Slot Editor state
  const [selectedTemplate, setSelectedTemplate] = useState<FrameTemplate>(FRAME_TEMPLATES[0]);
  const [slotAdjustments, setSlotAdjustments] = useState<Record<string, SlotAdjustment>>({});

  // Camera session state
  const [isCapturing, setIsCapturing] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [countFrom, setCountFrom] = useState(1);
  // True from the moment the Canon is asked for its photo until the photo is
  // back: its live view freezes for that whole stretch (~0.8 s before "0" to
  // ~1 s after), so the viewfinder covers it.
  const [shutterFiring, setShutterFiring] = useState(false);

  const totalShotsRequired = shotsAllowed(boothConfig);

  const [capturedPhotos, setCapturedPhotos] = useState<(string | null)[]>(() =>
    Array(totalShotsRequired).fill(null)
  );
  const capturedPhotosRef = useRef<(string | null)[]>(Array(totalShotsRequired).fill(null));
  capturedPhotosRef.current = capturedPhotos;
  /** Every photo that can go in a frame. An old one comes first; the camera knows nothing of it. */
  const photos = useMemo(() => (oldPhoto ? [oldPhoto, ...capturedPhotos] : capturedPhotos), [oldPhoto, capturedPhotos]);

  const [livePhotos, setLivePhotos] = useState<(LivePhotoMedia | null)[]>(() =>
    Array(totalShotsRequired).fill(null)
  );

  // Review Duration Countdown state
  const [reviewCountdown, setReviewCountdown] = useState<number | null>(null);
  const reviewIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Consent & Output state
  /** The strip is being drawn. */
  const [processing, setProcessing] = useState(false);
  const [currentSession, setCurrentSession] = useState<SavedSession | null>(null);
  /** For a print that didn't come out. */
  const [pickup, setPickup] = useState<Pickup | null>(null);
  const uploads = useUploads(pairing, boothConfig.retentionDays);
  const startWait = useSpeed(capturedPhotos, currentSession !== null);
  /** What Troubleshoot looks at. */
  const boothNow: BoothNow = { pairing, config: boothConfig, uploads, sync: boothSettings.sync, updateReady: appUpdate?.status === 'ready' };
  const repairing = useHelp(booth, boothNow, idle && staff === null && settingUp === false);
  /** Nobody uses the booth, and nobody works on it. */
  const free = idle && staff === null && !repairing && settingUp === false;
  const trouble = useSelfRepair(boothNow, free);
  useBoothHealth(pairing, booth, boothConfig, trouble, free);
  const printsChosen = boothSettings.fields.printEnabled !== undefined;
  useLatePrinter(boothConfig.daemonUrl, printsChosen, free, () => boothSettings.update('printEnabled', true));
  // Also after a power cut, and after the printer's queue was emptied or staff printed one again.
  useEffect(() => {
    if (free) tellPickups(pairing, boothConfig);
  }, [free, pairing, boothConfig]);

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
  const [clockNow, setClockNow] = useState(() => performance.now());
  const clockRunning = CLOCK_STEPS.includes(currentStep);
  useEffect(() => {
    if (currentStep === 'WELCOME') setSessionStartedAt(null);
    else if (clockRunning) setSessionStartedAt((t) => t ?? performance.now());
  }, [currentStep, clockRunning]);
  useEffect(() => {
    if (!clockRunning) return;
    const id = setInterval(() => setClockNow(performance.now()), 250);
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

  // Measured on an EOS R100: the daemon fires the shutter inside the running
  // live view session, ~0.8 s after it is asked for a photo (focus, then
  // release). The request goes out this long before the countdown reaches 0 so
  // the shot lands on "0"; live view keeps running until then.
  const DSLR_SHUTTER_LEAD_MS = 800;

  // The shots are taken by timers that started before the guest's last tap, so they call the newest one.
  const afterCaptureNow = useRef<() => void>(() => {});

  // Review Duration Countdown Sequence
  const startReviewDurationCountdown = () => {
    clearAllActiveTimers();
    let secondsLeft = operatorSettings.reviewDurationSeconds;
    if (!secondsLeft) return afterCaptureNow.current();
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
        setReviewCountdown(null);
        // Automatically advance to the next picking screen
        afterCaptureNow.current();
      }
    }, 1000);
  };

  // UNIVERSAL PICTURE TAKING ENGINE
  const runUniversalCapture = (preferredSlot: number, autoAdvance: boolean, seconds = operatorSettings.countdownSeconds || 5) => {
    clearAllActiveTimers();
    const captureToken = captureTokenRef.current;
    setReviewCountdown(null);
    // Unlimited photos: the guest takes one at a time, so the sequence never runs on by itself.
    isAutoSequenceRef.current = autoAdvance && boothConfig.flow !== 'unlimited';
    setIsCapturing(true);

    const currentRefPhotos = [...capturedPhotosRef.current];
    while (currentRefPhotos.length < totalShotsRequired) currentRefPhotos.push(null);
    const topEmpty = currentRefPhotos.findIndex((p) => !p);
    const activeSlot = topEmpty !== -1 ? topEmpty : preferredSlot;

    let count = seconds;
    setCountFrom(count);
    setCountdown(count);

    // Live view keeps running through the countdown; the Canon is asked for its
    // photo DSLR_SHUTTER_LEAD_MS before 0 so the shutter fires on "0". The
    // photo itself comes back ~1 s after 0. Whether the Canon is in use is
    // checked when the shutter is due, not now: on the first pose the live view
    // is often still loading at this point.
    const pendingDslrPhoto: Promise<string | null> = new Promise((resolve) => {
      dslrShutterTimeoutRef.current = setTimeout(() => {
        dslrShutterTimeoutRef.current = null;
        if (!canonOnScreen()) return resolve(null);
        setShutterFiring(true);
        canonPhoto(operatorSettings.hardwareDaemonUrl, { mirror: settingsNow.current.mirrorCamera }).then(resolve, () => resolve(null));
      }, Math.max(0, count * 1000 - DSLR_SHUTTER_LEAD_MS));
    });

    const startClip = () => {
      const video = document.querySelector('video') as HTMLVideoElement | null;
      if (video && video.srcObject) {
        livePhotoRecorder.startRecording(video.srcObject as MediaStream);
      }
    };
    startClip();

    if (settingsNow.current.playAudioCues) {
      photoboothAudio.playCountdownBeep(false);
    }

    countdownIntervalRef.current = setInterval(async () => {
      count -= 1;
      if (count > 0) {
        setCountdown(count);
        // The first pose counts down while this screen's camera is still starting.
        if (!livePhotoRecorder.recording) startClip();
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

        startWait('photo');
        const topEmptyNow = capturedPhotosRef.current.findIndex((p) => !p);
        const destinationSlot = topEmptyNow !== -1 ? topEmptyNow : activeSlot;
        const keep = (photos: (string | null)[]) => {
          capturedPhotosRef.current = photos;
          setCapturedPhotos(photos);
        };
        const place = (photo: string) => keep(Array.from({ length: totalShotsRequired }, (_, i) => (i === destinationSlot ? photo : (capturedPhotosRef.current[i] ?? null))));

        // The guest sees the live-view frame of this moment at once. The Canon's
        // full-size photo takes its place about a second later; if that fails, the frame stays.
        const seen = liveFrame({ mirror: settingsNow.current.mirrorCamera });
        if (seen) place(seen);
        const [fullSizeFrame, liveUrl] = await Promise.all([
          pendingDslrPhoto,
          livePhotoRecorder.stopRecording(),
        ]);
        // A guest who has cleared this shot meanwhile doesn't get it back.
        if (seen && fullSizeFrame && capturedPhotosRef.current.includes(seen)) {
          keep(capturedPhotosRef.current.map((p) => (p === seen ? fullSizeFrame : p)));
        }
        if (captureTokenRef.current !== captureToken) return; // cancelled meanwhile
        setShutterFiring(false);
        if (!seen) {
          let newFrame = fullSizeFrame;
          // The first pose often fires while the camera is still warming up: wait up to 5 s for a frame.
          for (let i = 0; i < 25 && !newFrame; i++) {
            await new Promise((r) => setTimeout(r, 200));
            if (captureTokenRef.current !== captureToken) return;
            newFrame = liveFrame({ mirror: settingsNow.current.mirrorCamera });
          }
          if (!newFrame) {
            // Still nothing: keep the slot empty and shoot it again.
            setCountdown(null);
            sequenceTimeoutRef.current = setTimeout(() => runUniversalCapture(activeSlot, autoAdvance), 500);
            return;
          }
          place(newFrame);
        }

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

  const triggerUniversalCapture = () => {
    const target = capturedPhotosRef.current.findIndex((p) => !p);
    if (target !== -1) runUniversalCapture(target, true);
  };

  const startCaptureSequence = (seconds?: number) => {
    clearAllActiveTimers();
    setReviewCountdown(null);
    const emptyArr = Array(totalShotsRequired).fill(null);
    capturedPhotosRef.current = emptyArr;
    setCapturedPhotos(emptyArr);
    setLivePhotos(Array(totalShotsRequired).fill(null));
    runUniversalCapture(0, true, seconds);
  };

  // RETAKE AUTO-START:
  // When a guest wants another try at one photo:
  // 1. Clear photo from slot
  // 2. Reset countdown / timers
  // 3. IMMEDIATELY auto-start countdown for earliest empty slot!
  const handleRemovePhoto = (indexToRemove: number) => {
    clearAllActiveTimers();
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
    setOldPhoto(null);
    const offered = framesOnOffer(bought);
    // What a guest gets who runs out of time before picking one.
    setSelectedTemplate(offered[0]);
    if (firstStep(boothConfig.flow) === 'FRAME_PICK') setCurrentStep('FRAME_PICK');
    else toCamera(offered);
  };

  /** On to the camera. A guest whose frame has room for an old photo is asked for one first. */
  const toCamera = (frames: FrameTemplate[]) => (boothConfig.thenNow && frames.some(showsBoth) ? setCurrentStep('OLD_PHOTO') : startCamera(null));

  const startCamera = (old: string | null) => {
    setOldPhoto(old);
    if (old) setSelectedTemplate((now) => (showsBoth(now) ? now : (framesOnOffer(purchase).find(showsBoth) ?? now)));
    setCurrentStep('CAMERA_SESSION');
    startCaptureSequence(old ? Math.max(POSE_SECONDS, operatorSettings.countdownSeconds) : undefined);
  };

  // Photos are taken: go on to the screen the flow says. Unlimited drops the empty slots first.
  const afterCapture = () => {
    clearAllActiveTimers();
    setReviewCountdown(null);
    if (boothConfig.flow === 'unlimited') {
      const kept = capturedPhotosRef.current.filter(Boolean);
      capturedPhotosRef.current = kept;
      setCapturedPhotos(kept);
    }
    const next = stepAfter(boothConfig.flow, 'CAMERA_SESSION');
    if (next === 'PHOTO_PICK_SLOTS') {
      const now = capturedPhotosRef.current;
      setSlotAdjustments(fillSlotDefaults(windowIds, oldPhoto ? [oldPhoto, ...now] : now));
    }
    setCurrentStep(next);
  };
  afterCaptureNow.current = afterCapture;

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

  const saleOf = (bought: Purchase, picked: Pick<TxInput, 'frame' | 'consent'> = {}) =>
    makeTransaction({ ...bought, ...picked, pairing, mode: boothConfig.mode, extraPrintPrice: boothConfig.extraPrintPrice, customer });

  /** A Bypass and a voucher count at once. The sale is saved when the session is done, with what the guest picked. */
  const beginPaid = (bought: Purchase) => {
    const { payment, pkg, staffId } = bought;
    if (payment?.status === 'bypassed') void logBypass(makeBypassEntry(pairing, 'payment', payment.amount, { packageId: pkg.id, by: staffId }));
    if (payment?.voucherApplied) void countVoucherUse(pairing, payment.voucherApplied.code);
    noteSale(saleOf(bought));
    beginSession(bought);
  };

  const afterDetails = () => {
    if (needsPayment(boothConfig.mode)) {
      setCurrentStep('PACKAGE_PAYMENT');
    } else {
      beginSession(freeSession(boothConfig));
    }
  };

  const windowIds = selectedTemplate.slots.map((slot) => slot.id);
  const adjust = (slotIds: string[], change: Partial<SlotAdjustment>) =>
    setSlotAdjustments((prev) => ({
      ...prev,
      ...Object.fromEntries(slotIds.map((slotId) => [slotId, { ...(prev[slotId] ?? { slotId, photoIndex: 0, filter: 'none' }), ...change }])),
    }));

  /** One photo in each window, and again from the first when there are more windows. */
  const fillWindows = (order: number[]) => order.length > 0 && windowIds.forEach((id, i) => adjust([id], { photoIndex: order[i % order.length] }));

  /** The guest's link works at once, and shows the photos as they come online. With the strip's address it works without the database too. */
  const guestLink = (sessionId: string) => {
    const link = new URL(guestGalleryUrl(sessionId, uploads.newest.id === sessionId ? uploads.newest.strip : ''));
    link.searchParams.set('lang', guestLanguage);
    return link.toString();
  };

  /** Prints behind the QR code. The same screen says so when nothing comes out. */
  const printStrip = async (session: SavedSession, copies: number) => {
    // Owed until the printer has it, also when the power goes before that.
    recordPrint(session.id, false, copies);
    const printed: PrintResult = session.compositeUrl
      ? await printPicture({ daemonUrl: boothConfig.daemonUrl, printer: boothConfig.printerName, image: session.compositeUrl, copies })
      : { ok: false, reason: 'image' };
    if (printed.ok) {
      recordPrint(session.id, true, copies);
      recordJob(printed.jobId, session.id, copies);
      addSheets(boothId, printed.sheets);
    } else {
      console.warn('Print failed:', printed.reason);
      tellPickups(pairing, boothConfig);
      if (session.compositeUrl) setPickup(makePickup(pairing, boothConfig, { id: session.id, prints: copies, open: true }, timeNow()));
    }
    setCurrentSession((now) => (now?.id === session.id ? { ...now, printStatus: printed.ok ? 'printed' : 'failed' } : now));
  };

  // Draw the strip with its filters and stickers, show the QR code, and print and upload behind it.
  const handleFinalizeSession = async (consent: SocialConsent) => {
    startWait('qr');
    setCurrentStep('RESULT_QR');
    setProcessing(true);

    try {
      // One sale per purchase; later sessions of a bundle are free.
      if (!purchase.recorded) {
        void logTransaction(saleOf(purchase, { frame: { id: selectedTemplate.id, name: selectedTemplate.name }, consent: consent.granted }));
      }

      const validPhotos = photos.map((p) => p || '');
      const filled = fillSlotDefaults(windowIds, photos, slotAdjustments);
      // The labels come with the editor. A guest who ran out of time before that gets them too.
      const windows = oldPhoto && !EDITED_STEPS.includes(currentStep) ? labelThenNow(windowIds, filled, guestLanguage) : filled;
      const draw = () => renderStrip(validPhotos, selectedTemplate, windows, footer, ownerFilters);
      // Without a strip the guest still gets the photos, and staff help with the print.
      const compositeUrl = await draw().catch(draw).catch((err) => {
        console.error('Strip not drawn:', err);
        return '';
      });

      const { sessionId } = purchase;
      const prints = printsNow(purchase);
      const createdAt = timeNow();
      const session: SavedSession = {
        id: sessionId,
        createdAt,
        eventId: boothConfig.activeEventId || 'quickpic',
        boothId: boothId,
        ...(booth?.name ? { boothName: booth.name } : {}),
        ...(boothConfig.eventTitle ? { eventTitle: boothConfig.eventTitle } : {}),
        ownerId: pairing.ownerId,
        outletId: pairing.outletId,
        packageId: purchase.pkg.id,
        rawPhotos: validPhotos,
        // An old photo has no clip, and moves the others one place on.
        livePhotos: livePhotos.flatMap((lp) => (lp ? [{ ...lp, photoIndex: lp.photoIndex + (oldPhoto ? 1 : 0) }] : [])),
        compositeUrl,
        layout: selectedTemplate.layout,
        filter: 'none',
        themeId: selectedTemplate.id,
        selectedTemplateId: selectedTemplate.id,
        payment: purchase.payment ?? { method: 'cash_bypass', amount: 0, transactionId: 'DIRECT_' + sessionId, status: 'settled' },
        consent,
        expiresAt: expiresAt(createdAt, boothConfig.retentionDays),
        printStatus: prints ? 'queued' : 'not_requested',
        prints,
        synced: false,
      };

      setPurchase({ ...purchase, recorded: true });
      setPickup(null);
      setCurrentSession(session);
      if (prints) void printStrip(session, prints);
      void uploads.add(session);
      if (operatorSettings.playAudioCues) {
        photoboothAudio.playSuccessChime();
      }
    } catch (err) {
      console.error('Finalize session error:', err);
      handleResetKiosk();
    } finally {
      setProcessing(false);
    }
  };

  useDeletedSessions(currentStep === 'WELCOME' || (currentStep === 'RESULT_QR' && !processing));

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
    setIsCapturing(false);
    if (capturedPhotosRef.current.some(Boolean)) return void handleFinalizeSession(timeoutConsent());
    // Someone tapped Start and left. Nothing was paid, so there is nothing to print or keep.
    if (!purchase.payment) return handleResetKiosk();
    if (!purchase.recorded) void logTransaction(saleOf(purchase));
    setCurrentStep('NO_PHOTOS');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clockRunning, clockLeft]);

  const handleResetKiosk = () => {
    clearAllActiveTimers();
    setCurrentStep('WELCOME');
    setReviewCountdown(null);
    const emptyArr = Array(totalShotsRequired).fill(null);
    capturedPhotosRef.current = emptyArr;
    setCapturedPhotos(emptyArr);
    setLivePhotos(Array(totalShotsRequired).fill(null));
    setIsCapturing(false);
    setCountdown(null);
    setCurrentSession(null);
    setOldPhoto(null);
    setCustomer(null);
    setSlotAdjustments({});
  };

  const beforePayment = () => (boothConfig.customerForm ? setCurrentStep('CUSTOMER_FORM') : handleResetKiosk());
  const moreSessions = currentSession !== null && purchase.sessionsLeft > 0;
  // A guest who walked away, or staff who left their screen open.
  const leavingIn = useLeftAlone(staff !== null || EARLY_STEPS.includes(currentStep) || currentStep === 'NO_PHOTOS' || moreSessions, () => (staff ? setStaff(null) : handleResetKiosk()));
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
  const lookOf = (step: KioskStep) => ({ title: boothConfig.screenLook[`${lookKey[step]}.title`], background: boothConfig.screenLook[`${lookKey[step]}.backgroundUrl`] });

  /** The strip as it is now, for the screens that show it. */
  const strip = <FramePreview template={selectedTemplate} photos={windowPhotos(windowIds, slotAdjustments, photos)} adjustments={slotAdjustments} filters={ownerFilters} footer={footer} />;

  return (
    <Kiosk colors={boothConfig}>
      <OwnLook value={lookOf(currentStep)}>
        {currentStep === 'WELCOME' && (!boothSettings.known || settingUp === null) && <SettingsWait />}

        {currentStep === 'WELCOME' && boothSettings.known && settingUp && (
          <SetupCheck
            booth={boothNow}
            printing={!printsChosen || boothConfig.printEnabled}
            onPrinter={() => !printsChosen && boothSettings.update('printEnabled', true)}
            onPick={(printer) => {
              boothSettings.update('printerName', printer);
              boothSettings.update('printEnabled', true);
            }}
            onDone={setupDone}
          />
        )}

        {currentStep === 'WELCOME' && boothSettings.known && settingUp === false && (
          <StartScreen
            {...startLook(boothConfig, packages)}
            daemonUrl={operatorSettings.hardwareDaemonUrl}
            preferDslr={operatorSettings.useDslr}
            cameraDeviceId={operatorSettings.cameraDeviceId}
            mirror={operatorSettings.mirrorCamera}
            language={guestLanguage}
            onLanguageChange={setGuestLanguage}
            onStart={handleStartFromWelcome}
            corner={<StaffCorner onOpen={() => setStaff('pin')} />}
            onCollect={pickups.waiting && boothConfig.printEnabled ? () => setCurrentStep('COLLECT_PRINT') : undefined}
          />
        )}

        {currentStep === 'COLLECT_PRINT' && <CollectPrint language={guestLanguage} pairing={pairing} config={boothConfig} onBack={handleResetKiosk} />}

        {currentStep === 'CUSTOMER_FORM' && (
          <CustomerForm
            language={guestLanguage}
            typed={customer}
            onBack={handleResetKiosk}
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
            freshVoucher={(code) => freshVoucher(pairing, code)}
            onBack={beforePayment}
            onPaymentSuccess={(pkg, payment, extraPrints, staffId) => beginPaid(paidSession(pkg, payment, extraPrints, boothConfig.extraPrintPrice, staffId))}
          />
        )}

        {currentStep === 'OLD_PHOTO' && (
          <OldPhotoStep
            language={guestLanguage}
            mirror={operatorSettings.mirrorCamera}
            playAudio={operatorSettings.playAudioCues}
            onToggleAudio={() => setChoice((c) => ({ ...c, audio: !operatorSettings.playAudioCues }))}
            cameraDeviceId={operatorSettings.cameraDeviceId}
            useDslr={operatorSettings.useDslr}
            daemonUrl={operatorSettings.hardwareDaemonUrl}
            onDone={(old) => {
              // Looking for an old photo takes nothing off the time for the new ones.
              setSessionStartedAt(null);
              startCamera(old);
            }}
          />
        )}

        {currentStep === 'CAMERA_SESSION' && (
          <CameraSessionPanel
            language={guestLanguage}
            countdown={countdown}
            countFrom={countFrom}
            shutterFiring={shutterFiring}
            shooting={isCapturing}
            reviewLeft={reviewCountdown}
            reviewSeconds={operatorSettings.reviewDurationSeconds}
            mirror={operatorSettings.mirrorCamera}
            playAudio={operatorSettings.playAudioCues}
            cameraDeviceId={operatorSettings.cameraDeviceId}
            useDslr={operatorSettings.useDslr}
            daemonUrl={operatorSettings.hardwareDaemonUrl}
            photos={capturedPhotos}
            oldPhoto={oldPhoto}
            unlimited={boothConfig.flow === 'unlimited'}
            onToggleAudio={() => setChoice((c) => ({ ...c, audio: !operatorSettings.playAudioCues }))}
            onToggleMirror={() => setChoice((c) => ({ ...c, mirror: !operatorSettings.mirrorCamera }))}
            onShoot={triggerUniversalCapture}
            onRetake={handleRemovePhoto}
            onStay={() => {
              clearAllActiveTimers();
              setReviewCountdown(null);
            }}
            onNext={afterCapture}
          />
        )}

        {currentStep === 'FRAME_PICK' && (
          <FramePicker
            language={guestLanguage}
            frames={oldPhoto ? framesOnOffer(purchase).filter(showsBoth) : framesOnOffer(purchase)}
            selectedId={selectedTemplate.id}
            photos={photos}
            footer={footer}
            onPick={(frame) => {
              setSelectedTemplate(frame);
              setSlotAdjustments(fillSlotDefaults(frame.slots.map((sl) => sl.id), photos));
              const next = stepAfter(boothConfig.flow, 'FRAME_PICK');
              if (next === 'CAMERA_SESSION') toCamera([frame]);
              else setCurrentStep(next);
            }}
            onBack={isAfterCamera('FRAME_PICK') ? backToCamera : purchase.payment ? undefined : handleResetKiosk}
          />
        )}

        {currentStep === 'PHOTO_PICK_SLOTS' && (
          <PhotoPickSlots
            language={guestLanguage}
            photos={photos}
            template={selectedTemplate}
            adjustments={slotAdjustments}
            onPlace={(slotId, photoIndex) => adjust([slotId], { photoIndex })}
            onFill={fillWindows}
            footer={footer}
            afterCamera={isAfterCamera('PHOTO_PICK_SLOTS')}
            smartPick={boothConfig.smartPick}
            hasOldPhoto={oldPhoto !== null}
            onBack={isAfterCamera('PHOTO_PICK_SLOTS') ? backToCamera : () => setCurrentStep('FRAME_PICK')}
            onNext={() => {
              if (oldPhoto) setSlotAdjustments((now) => labelThenNow(windowIds, now, guestLanguage));
              setCurrentStep('SPLIT_FRAME_EDITOR');
            }}
          />
        )}

        {currentStep === 'SPLIT_FRAME_EDITOR' && (
          <SplitFrameEditor
            language={guestLanguage}
            photos={photos}
            template={selectedTemplate}
            adjustments={slotAdjustments}
            onAdjust={adjust}
            footer={footer}
            customFilters={ownerFilters}
            filterIds={boothConfig.filterIds}
            ownLabels={oldPhoto ? THEN_NOW[guestLanguage] : undefined}
            onBack={() => setCurrentStep('PHOTO_PICK_SLOTS')}
            onNext={() => setCurrentStep('CONSENT_MODAL')}
          />
        )}

        {currentStep === 'CONSENT_MODAL' && (
          <ConsentModal language={guestLanguage} onConfirmConsent={handleFinalizeSession} body={ownerSharing?.consentText} prints={printsNow(purchase) > 0} strip={strip} />
        )}

        {currentStep === 'NO_PHOTOS' && <NoPhotos language={guestLanguage} onDone={handleResetKiosk} />}

        {currentStep === 'RESULT_QR' && processing && (
          <ProcessingScreen language={guestLanguage} prints={printsNow(purchase) > 0} aspect={frameAspect(selectedTemplate)} strip={strip} />
        )}

        {currentSession && !processing && (
          <ResultModal
            session={currentSession}
            guestUrl={guestLink(currentSession.id)}
            stuck={uploads.newest.stuck && !uploads.newest.strip}
            language={guestLanguage}
            pickup={pickups.on && pickup?.id === currentSession.id ? pickup : null}
            more={moreSessions}
            onReset={() => {
              handleResetKiosk();
              // The rest of a bundle: straight to the next session, no new payment.
              if (moreSessions) {
                setSessionStartedAt(null);
                beginSession(nextSession(purchase));
              }
            }}
          />
        )}
      </OwnLook>

      {clockRunning && <SessionClock left={clockLeft} total={boothConfig.sessionSeconds} />}
      {leavingIn !== null && <SessionClock left={leavingIn} total={WAIT_SECONDS} />}

      {repairing && <Repairing language={boothConfig.language} />}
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
          onTroubleshoot={() => setStaff('troubleshoot')}
          onClose={() => setStaff(null)}
        />
      )}
      {staff === 'sessions' && (
        <StaffSessions pairing={pairing} config={boothConfig} staff={ownerStaff} reloadStaff={reloadStaff} onBack={() => setStaff('menu')} />
      )}
      {staff === 'settings' && (
        <StaffSettings boothId={boothId} config={boothConfig} update={boothSettings.update} exposure={cameraExposure} onBack={() => setStaff('menu')} />
      )}
      {staff === 'troubleshoot' && (
        <StaffTroubleshoot booth={boothNow} onSessions={() => setStaff('sessions')} onBack={() => setStaff('menu')} />
      )}
    </Kiosk>
  );
}
