/**
 * Does `work` now and then every `ms`. A turn is skipped while the last one has no answer: without
 * internet, writes to the cloud wait, and a day offline would pile up more than a thousand of them.
 */
export function repeat(ms: number, work: () => Promise<unknown>): () => void {
  let busy = false;
  let stopped = false;
  const turn = async () => {
    if (busy || stopped) return;
    busy = true;
    const startedAt = Date.now();
    await work().catch(() => {});
    busy = false;
    // The connection was gone meanwhile, so what has just arrived is old.
    if (Date.now() - startedAt > ms) void turn();
  };
  void turn();
  const id = setInterval(turn, ms);
  return () => {
    stopped = true;
    clearInterval(id);
  };
}
