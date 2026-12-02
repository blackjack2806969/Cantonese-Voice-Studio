import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { closePackagedElectron, forceAndWaitForExit } from './desktop-harness-exit.mjs';

test('a tree-kill error is harmless only after both wrapper and Electron stop', async () => {
  const child = new EventEmitter(), app = new EventEmitter();
  await forceAndWaitForExit(child, app, () => {
    queueMicrotask(() => { child.emit('exit'); app.emit('close'); });
    throw new Error('taskkill raced an exiting renderer');
  }, new AbortController().signal);
});

for (const missing of ['wrapper', 'app']) {
  test(`a tree-kill error still fails when the ${missing} remains alive`, async () => {
    const child = new EventEmitter(), app = new EventEmitter();
    const controller = new AbortController();
    const failure = new Error('taskkill could not terminate the process');
    await assert.rejects(forceAndWaitForExit(child, app, () => {
      queueMicrotask(() => {
        if (missing !== 'wrapper') child.emit('exit');
        if (missing !== 'app') app.emit('close');
        controller.abort();
      });
      throw failure;
    }, controller.signal), (error) => error === failure);
  });
}

test('a successful command still waits for both actual exit events', async () => {
  const child = new EventEmitter(), app = new EventEmitter();
  const controller = new AbortController();
  await assert.rejects(forceAndWaitForExit(child, app, () => {
    queueMicrotask(() => { child.emit('exit'); controller.abort(); });
  }, controller.signal), { name: 'AbortError' });
});


test('packaged cleanup forces a hung close and still reports the shutdown failure', async () => {
  const child = new EventEmitter();
  const app = new EventEmitter();
  child.exitCode = null;
  child.signalCode = null;
  child.kill = signal => {
    assert.equal(signal, 'SIGKILL');
    child.signalCode = signal;
    child.emit('exit');
    app.emit('close');
  };
  app.process = () => child;
  app.close = () => new Promise(() => {});
  await assert.rejects(closePackagedElectron(app, 10), /did not exit within 10 ms/);
  assert.equal(child.signalCode, 'SIGKILL');
  await closePackagedElectron(app);
});

test('packaged cleanup lets a normal close finish without killing Electron', async () => {
  const child = { exitCode: null, signalCode: null, kill: () => assert.fail('unexpected kill') };
  await closePackagedElectron({
    process: () => child,
    close: async () => { child.exitCode = 0; },
  });
  assert.equal(child.exitCode, 0);
});
