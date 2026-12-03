import assert from 'node:assert/strict';
import { _electron as electron } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closePackagedElectron } from './desktop-harness-exit.mjs';

const [baseline, candidate, baselineVersion = '0.4.8', candidateVersion = '0.4.10'] = process.argv.slice(2);
assert(baseline && candidate);
const home = await mkdtemp(join(tmpdir(), 'cantonese-upgrade-'));
const name = `Saved on v${baselineVersion}`;
const draft = '你好，聽日見。Existing script.';
const transcript = '你好。Existing reference.';
const wav = [...await readFile('electron/tests/fixtures/cantonese-english-reference.wav')];
let dataDir;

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
    await check(page, script, app);
  } catch (error) {
    console.error(`UPGRADE ${version} failed:`, error);
    throw error;
  } finally {
    await closePackagedElectron(app);
  }
}

await withClone(baseline, baselineVersion, async (page, script, app) => {
  dataDir = join(await app.evaluate(({ app }) => app.getPath('userData')), 'data');
  const profile = await page.evaluate(async ({ name, transcript, wav }) => {
    const body = new FormData();
    body.set('name', name);
    body.set('ref_text', transcript);
    body.set('ref_audio', new Blob([Uint8Array.from(wav)], { type: 'audio/wav' }), 'reference.wav');
    const response = await fetch('/api/profiles', { method: 'POST', body, signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`v${baselineVersion} profile write returned ${response.status}`);
    return response.json();
  }, { name, transcript, wav });
  assert(profile.id, `v${baselineVersion} must save the voice in its real backend`);
  await page.reload();
  await script.fill(draft);
  await page.getByRole('complementary', { name: 'Saved voices', exact: true })
    .getByRole('button', { name, exact: true }).click();
  await page.waitForFunction(({ draft, id }) => {
    const saved = JSON.parse(localStorage.getItem('voicestudio.clone.settings.v1') ?? '{}');
    return saved.text === draft && saved.selectedProfileId === id;
  }, { draft, id: profile.id }, { polling: 100 });
});

if (baselineVersion === '0.4.10') {
  await writeFile(join(dataDir, 'outputs', 'upgrade-history.wav'), Buffer.from(wav));
  execFileSync('/usr/bin/sqlite3', [
    join(dataDir, 'omnivoice.db'),
    "INSERT INTO generation_history (id, text, mode, audio_path, starred, created_at) VALUES ('upgrade-history', 'Test take before upgrade', 'clone', 'upgrade-history.wav', 1, 1);",
  ], { timeout: 5000 });
}

await withClone(candidate, candidateVersion, async (page, script) => {
  assert.equal(await script.inputValue(), draft);
  const sidebar = page.getByRole('complementary', { name: 'Saved voices', exact: true });
  assert.equal(await sidebar.getByRole('button', { name: 'Toggle saved voices' }).getAttribute('aria-expanded'), 'true');
  assert.equal(await sidebar.getByRole('button', { name, exact: true }).getAttribute('aria-current'), 'true');
  const reference = page.getByRole('region', { name: 'Reference recording', exact: true });
  assert.equal(await reference.getByRole('textbox', { name: 'Transcript', exact: true }).inputValue(), transcript);
  if (baselineVersion === '0.4.10') {
    assert(await page.getByRole('button', { name: 'Clear history', exact: true }).isEnabled());
    const retained = await page.evaluate(async () => {
      const response = await fetch('/api/history/upgrade-history', { signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error(`Upgrade history returned ${response.status}`);
      return response.json();
    });
    assert.equal(retained.starred, 1);
    assert.deepEqual(await readFile(join(dataDir, 'outputs', retained.audio_path)), Buffer.from(wav));
  }
});
console.log(`PASS: packaged v${candidateVersion} preserved the draft, selected voice and transcript from v${baselineVersion}.`);
