import assert from 'node:assert/strict';
import { _electron as electron } from 'playwright';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closePackagedElectron } from './desktop-harness-exit.mjs';

const [baseline, candidate] = process.argv.slice(2);
assert(baseline && candidate);
const home = await mkdtemp(join(tmpdir(), 'cantonese-upgrade-'));
const name = 'Saved on v0.4.8';
const draft = '你好，聽日見。Existing script.';
const transcript = '你好。Existing reference.';
const wav = [...await readFile('electron/tests/fixtures/cantonese-english-reference.wav')];

async function withClone(executablePath, version, check) {
  const start = performance.now();
  const app = await electron.launch({
    executablePath, chromiumSandbox: true, cwd: home, timeout: 60_000,
    env: { HOME: home, CFFIXED_USER_HOME: home, PATH: '/usr/bin:/bin:/usr/sbin:/sbin', LANG: 'en_US.UTF-8' },
  });
  try {
    const page = await app.firstWindow({ timeout: 60_000 });
    await page.waitForURL('app://voicestudio/**');
    assert.equal(await app.evaluate(({ app }) => app.getVersion()), version);
    console.log(`UPGRADE ${version}: renderer loaded after ${Math.round(performance.now() - start)} ms`);
    await page.waitForFunction(async () => (await window.voicestudio.backend.getStatus()).stage === 'ready',
      undefined, { polling: 200, timeout: 180_000 });
    console.log(`UPGRADE ${version}: backend ready after ${Math.round(performance.now() - start)} ms`);
    await page.goto('app://voicestudio/#/clone');
    const script = page.locator('[data-clone-script]');
    await script.waitFor();
    await check(page, script);
  } catch (error) {
    console.error(`UPGRADE ${version} failed:`, error);
    throw error;
  } finally {
    await closePackagedElectron(app);
  }
}

await withClone(baseline, '0.4.8', async (page, script) => {
  const profile = await page.evaluate(async ({ name, transcript, wav }) => {
    const body = new FormData();
    body.set('name', name);
    body.set('ref_text', transcript);
    body.set('ref_audio', new Blob([Uint8Array.from(wav)], { type: 'audio/wav' }), 'reference.wav');
    const response = await fetch('/api/profiles', { method: 'POST', body, signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`v0.4.8 profile write returned ${response.status}`);
    return response.json();
  }, { name, transcript, wav });
  assert(profile.id, 'v0.4.8 must save the voice in its real backend');
  await page.reload();
  await script.fill(draft);
  await page.getByRole('complementary', { name: 'Saved voices', exact: true })
    .getByRole('button', { name, exact: true }).click();
  await page.waitForFunction(({ draft, id }) => {
    const saved = JSON.parse(localStorage.getItem('voicestudio.clone.settings.v1') ?? '{}');
    return saved.text === draft && saved.selectedProfileId === id;
  }, { draft, id: profile.id }, { polling: 100 });
});

await withClone(candidate, '0.4.10', async (page, script) => {
  assert.equal(await script.inputValue(), draft);
  const sidebar = page.getByRole('complementary', { name: 'Saved voices', exact: true });
  assert.equal(await sidebar.getByRole('button', { name: 'Toggle saved voices' }).getAttribute('aria-expanded'), 'true');
  assert.equal(await sidebar.getByRole('button', { name, exact: true }).getAttribute('aria-current'), 'true');
  const reference = page.getByRole('region', { name: 'Reference recording', exact: true });
  assert.equal(await reference.getByRole('textbox', { name: 'Transcript', exact: true }).inputValue(), transcript);
});
console.log('PASS: packaged v0.4.10 opened the v0.4.8 draft, selected voice and transcript and defaulted the new sidebar to expanded.');
