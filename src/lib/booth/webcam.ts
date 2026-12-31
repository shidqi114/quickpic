import { within } from '@/lib/problem';

export type WebcamProblem = 'denied' | 'inUse' | 'none';

/** Why the browser gave no webcam, or null when it is something else. */
export function webcamProblem(err: unknown): WebcamProblem | null {
  switch ((err as { name?: string } | null)?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'denied';
    case 'NotReadableError':
      return 'inUse';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'none';
    default:
      return null;
  }
}

/** Opens the webcam for a moment: the only way to know whether it works. */
export async function webcamState(): Promise<'ready' | WebcamProblem> {
  try {
    const asked = navigator.mediaDevices.getUserMedia({ audio: false, video: true });
    // Switched off as soon as it comes, also when that is too late.
    void asked.then((stream) => stream.getTracks().forEach((t) => t.stop())).catch(() => {});
    await within(6_000, asked);
    return 'ready';
  } catch (err) {
    return webcamProblem(err) ?? 'none';
  }
}
