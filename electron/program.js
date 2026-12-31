// Ending a program this app started, waiting for one that starts, and finding it a port. Needs no Electron: tests require it directly.
const net = require('net');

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

/** The port when a program can listen on it, on this computer only. Null when it is taken, or kept by Windows. 0 finds a free one. */
function tryPort(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(null));
    server.listen(port, '127.0.0.1', () => {
      const found = server.address().port;
      server.close(() => resolve(found));
    });
  });
}

module.exports = { stopProgram, untilTrue, tryPort };
