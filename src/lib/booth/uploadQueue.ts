// Sessions whose upload failed wait here and retry with backoff.
// Pure module: the page keeps the list in localStorage, the media in IndexedDB.

export interface QueuedUpload {
  sessionId: string;
  addedAt: number;
  attempts: number;
  nextAt: number;
}

export const UPLOAD_QUEUE_KEY = 'quickpic_upload_queue';

/** 5 s, 10 s, 20 s … capped at 5 minutes. */
export function backoffMs(attempts: number): number {
  return Math.min(5 * 60_000, 5_000 * 2 ** Math.max(0, attempts - 1));
}

export function enqueue(queue: QueuedUpload[], sessionId: string, now: number): QueuedUpload[] {
  if (queue.some((q) => q.sessionId === sessionId)) return queue;
  return [...queue, { sessionId, addedAt: now, attempts: 0, nextAt: now }];
}

export function dueUploads(queue: QueuedUpload[], now: number): QueuedUpload[] {
  return queue.filter((q) => q.nextAt <= now).sort((a, b) => a.addedAt - b.addedAt);
}

export function markFailed(queue: QueuedUpload[], sessionId: string, now: number): QueuedUpload[] {
  return queue.map((q) =>
    q.sessionId === sessionId ? { ...q, attempts: q.attempts + 1, nextAt: now + backoffMs(q.attempts + 1) } : q,
  );
}

export function markDone(queue: QueuedUpload[], sessionId: string): QueuedUpload[] {
  return queue.filter((q) => q.sessionId !== sessionId);
}

export function parseQueue(raw: string | null): QueuedUpload[] {
  try {
    const list = JSON.parse(raw || '[]');
    return Array.isArray(list) ? list.filter((q) => q && typeof q.sessionId === 'string') : [];
  } catch {
    return [];
  }
}
