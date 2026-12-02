import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

export async function forceAndWaitForExit(child, app, kill, signal) {
  const stopped = Promise.all([
    once(child, 'exit', { signal }),
    once(app, 'close', { signal }),
  ]);
  let killError;
  try { kill(); } catch (error) { killError = error; }
  // taskkill can lose a race to an exiting renderer and return nonzero even
  // though it stopped the tree. The observed exits decide; a live process still
  // times out, preserving the command failure for diagnosis.
  try { await stopped; } catch (error) { throw killError ?? error; }
}

export async function closePackagedElectron(app, timeout = 15_000) {
  const child = app.process();
  if (child.exitCode !== null || child.signalCode !== null) return;
  const timer = new AbortController();
  try {
    await Promise.race([
      app.close(),
      delay(timeout, undefined, { signal: timer.signal }).then(() => {
        throw new Error(`Packaged Electron did not exit within ${timeout} ms`);
      }),
    ]);
  } catch (error) {
    if (child.exitCode === null && child.signalCode === null) {
      try {
        await forceAndWaitForExit(child, app, () => child.kill('SIGKILL'), AbortSignal.timeout(5000));
      } catch (killError) {
        throw new AggregateError([error, killError], 'Packaged Electron shutdown and forced exit both failed');
      }
    }
    throw error;
  } finally {
    timer.abort();
  }
}
