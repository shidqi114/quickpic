// Ending a program this app started, and waiting for one that starts. Needs no Electron: tests require it directly.

/** Ends a program: politely first, and by force when it is still there after `patience`. Done once it is gone. */
function stopProgram(child, patience = 8_000) {
  return new Promise((resolve) => {
    // It never started, or has ended already.
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) return resolve();
    const force = setTimeout(() => child.kill('SIGKILL'), patience);
    child.once('exit', () => {
      clearTimeout(force);
      resolve();
    });
    child.kill('SIGTERM');
  });
}

/** Asks again and again until the answer is yes, for at most `ms`. */
async function untilTrue(ask, ms, every = 300) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await ask()) return true;
    await new Promise((r) => setTimeout(r, every));
  }
  return false;
}

module.exports = { stopProgram, untilTrue };
