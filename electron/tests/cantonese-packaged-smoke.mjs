import { _electron as electron } from 'playwright';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { copyFile, lstat, mkdir, mkdtemp, readFile, readdir, readlink, realpath, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { closePackagedElectron } from './desktop-harness-exit.mjs';
import { exerciseToneEditor } from './cantonese-tone-flow.mjs';
import { CANTONESE_PRODUCT_NAME, CANTONESE_VERSION } from '../../config/app-config.mjs';

const captures = resolve('artifacts/cantonese/packaged');
const whisperRepo = 'alvanlii/whisper-small-cantonese';
const upstreamAsr = 'openai/whisper-large-v3-turbo';
const upstreamAsrHub = process.env.CANTONESE_UPSTREAM_ASR_HUB;
const modelDirectory = repo => `models--${repo.replace('/', '--')}`;
await mkdir(captures, { recursive: true });
const data = await mkdtemp(resolve(tmpdir(), 'cantonese-packaged-'));
const cleanHome = await mkdtemp(resolve(tmpdir(), 'cantonese-home-'));
const cleanEnv = {
  HOME: cleanHome, CFFIXED_USER_HOME: cleanHome, PATH: '/usr/bin:/bin:/usr/sbin:/sbin',
  LANG: 'en_US.UTF-8',
};
const executablePath = process.env.CANTONESE_SMOKE_EXECUTABLE ??
  resolve('electron/release/mac-arm64', `${CANTONESE_PRODUCT_NAME}.app/Contents/MacOS/cantonese-offline`);
const contents = resolve(dirname(executablePath), '..');
const runtime = join(contents, 'Resources', 'python-runtime');
const manifest = JSON.parse(await readFile(join(runtime, 'manifest.json'), 'utf8'));
execFileSync(join(runtime, manifest.python), ['-I', '-B', '-c', `
import os, sys
from pathlib import Path
from omnivoice.models import omnivoice
import faster_whisper, mlx_whisper, transformers
for dependency in (omnivoice, faster_whisper, mlx_whisper, transformers):
    assert Path(dependency.__file__).resolve().is_relative_to(Path(sys.prefix).resolve())
assert os.environ['HF_HUB_OFFLINE'] == '1'
`], { cwd: data, env: cleanEnv, timeout: 60000, stdio: 'inherit' });
console.log('PASS: isolated bundled Python imports OmniVoice and local ASR runtimes without a checkout, user Python or weights.');
const plist = JSON.parse(execFileSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', join(contents, 'Info.plist')], { encoding: 'utf8' }));
assert.equal(plist.CFBundleIdentifier, 'com.voicestudio.desktop');
assert.equal(plist.CFBundleName, CANTONESE_PRODUCT_NAME);
assert.equal(plist.CFBundleDisplayName, CANTONESE_PRODUCT_NAME);
assert.equal(plist.CFBundleShortVersionString, CANTONESE_VERSION);
assert.equal(plist.CFBundleExecutable, 'cantonese-offline');
assert((await readFile(join(contents, 'Resources', plist.CFBundleIconFile)))
  .equals(await readFile(resolve('electron/build/icons/cantonese.icns'))), 'Finder icon differs from the CAN Edition asset');
assert((await readFile(join(contents, 'Resources/brand/icon-macos.png')))
  .equals(await readFile(resolve('electron/build/icons/cantonese.png'))), 'Dock icon differs from the CAN Edition asset');
for (const notice of ['LICENSE', 'LICENSE-NOTICE.md']) {
  assert((await readFile(join(contents, 'Resources', notice)))
    .equals(await readFile(resolve(notice))), `${notice} must retain the original attribution`);
}

async function pollUntil(check, timeout, message) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const result = await check();
    if (result) return result;
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  throw new Error(message);
}

function navigation(page) {
  return page.locator('[data-slot="workspace-navigation"]');
}

const savedVoices = page => page.getByRole('main').getByRole('complementary', { name: 'Saved voices', exact: true });
const toggleSavedVoices = page => savedVoices(page).getByRole('button', { name: 'Toggle saved voices', exact: true });
const recentTakes = page => page.getByRole('main').getByRole('complementary', { name: 'History', exact: true });
const scriptInput = page => page.locator('[data-clone-script]');
const referencePanel = page => page.getByRole('region', { name: 'Reference recording', exact: true });

async function verifyCloneColumns(page) {
  const columns = [
    savedVoices(page),
    page.getByRole('region', { name: 'Voice cloning', exact: true }),
    recentTakes(page),
  ];
  const [voices, center, history] = await Promise.all(columns.map(column => column.boundingBox()));
  assert(voices && center && history, 'All three Clone columns must be visible together');
  assert(voices.x < center.x && center.x < history.x);
  assert.equal(voices.y, center.y);
  assert.equal(history.y, center.y);
  for (const scrollArea of [columns[0].locator('[data-slot="voice-picker-list"]'), columns[2].locator(':scope > div').last()]) {
    assert.equal(await scrollArea.evaluate(el => getComputedStyle(el).overflowY), 'auto');
  }
  const script = await scriptInput(page).boundingBox();
  const reference = await referencePanel(page).boundingBox();
  assert(script.y + script.height <= reference.y, 'Reference audio belongs directly below the script');
}

async function verifyHealthDuring(page, endpoint, start) {
  const started = page.waitForRequest(request =>
    request.method() === 'POST' && new URL(request.url()).pathname === endpoint);
  await start();
  await started;
  const status = await page.evaluate(async () => {
    const response = await fetch('/api/health', { signal: AbortSignal.timeout(3000) });
    return response.status;
  });
  assert.equal(status, 200, `Health must answer during ${endpoint}`);
}

async function libraryInventory(root) {
  const files = await readdir(root, { recursive: true });
  return Promise.all(files.sort().map(async name => {
    const path = join(root, name);
    const entry = await lstat(path, { bigint: true });
    return [name, entry.ino, entry.size, entry.mode, entry.mtimeNs, entry.isSymbolicLink() ? await readlink(path) : null];
  }));
}

async function verifyNavigation(page, labels) {
  const links = navigation(page).getByRole('link');
  await links.first().waitFor();
  assert.deepEqual(await links.evaluateAll(items => items.map(
    item => item.getAttribute('aria-label') || item.textContent.trim(),
  )), labels);
}
// Launch the bundle's real entrypoint with Chromium sandboxing enabled.
const launch = () => electron.launch({
  executablePath,
  chromiumSandbox: true,
  acceptDownloads: true,
  cwd: data,
  env: cleanEnv,
  timeout: 60000,
});
const nativeDragTool = join(data, 'native-drag');
execFileSync('/usr/bin/swiftc', ['electron/tests/cantonese-native-drag.swift', '-o', nativeDragTool],
  { timeout: 90000, stdio: 'inherit' });
const dragExports = new Map();
async function verifyNativeDrag(handle, expected) {
  const destination = await mkdtemp(join(data, 'receiver-'));
  const bounds = await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows().find(win => win.isVisible());
    window.focus();
    return window.getContentBounds();
  });
  await handle.hover();
  await handle.and(page.locator('[draggable="true"]')).waitFor();
  const source = await handle.boundingBox();
  assert(source, 'The WAV drag handle is hidden');
  const x = bounds.x + source.x + source.width / 2;
  const y = bounds.y + source.y + source.height / 2;
  const receiver = spawn(nativeDragTool, ['receive', destination, String(x)], { stdio: 'inherit' });
  try {
    const coordinates = await pollUntil(() => readFile(join(destination, 'ready'), 'utf8').catch(() => null),
      15000, 'The native drop target did not open');
    const gesture = [x, y, ...coordinates.trim().split(' ')].map(String);
    let file;
    for (let attempt = 0; !file && attempt < 2; attempt++) {
      execFileSync(nativeDragTool, ['send', ...gesture], { timeout: 10000, stdio: 'inherit' });
      file = await pollUntil(() => readFile(join(destination, 'received'), 'utf8').catch(() => null),
        6000, 'The AppKit drop target did not receive a native file URL').catch(() => null);
    }
    assert(file, `The AppKit drop target did not receive a native file URL at ${gesture.join(', ')}`);
    assert.match(file, /\/Drag Exports\/[^/]+\.wav$/);
    assert.deepEqual(await readFile(file), expected, 'Native drag must export the exact existing WAV bytes');
    dragExports.set(file, expected);
    console.log(`PASS: AppKit received unchanged native WAV ${file.split('/').at(-1)}.`);
    return file;
  } finally {
    receiver.kill();
  }
}

const firstLaunch = performance.now();
let app = await launch();
app.process().stderr?.on('data', chunk => process.stderr.write(chunk));
let page;
let acceptanceFailed = false;
try {
  page = await app.firstWindow();
  await page.waitForURL('app://voicestudio/**');
  console.log(`STARTUP: first renderer loaded after ${Math.round(performance.now() - firstLaunch)} ms`);
  assert.equal(await page.title(), CANTONESE_PRODUCT_NAME);
  const identity = await app.evaluate(({ app, Menu }) => ({
    name: app.getName(),
    version: app.getVersion(),
    menu: Menu.getApplicationMenu().items[0].label,
    about: Menu.getApplicationMenu().items[0].submenu.items.some(item => item.role === 'about'),
    userData: app.getPath('userData'),
    appData: app.getPath('appData'),
  }));
  assert.equal(identity.name, CANTONESE_PRODUCT_NAME);
  assert.equal(identity.version, CANTONESE_VERSION);
  assert.equal(identity.menu, CANTONESE_PRODUCT_NAME);
  assert.equal(identity.about, true);
  assert.equal(identity.userData, join(identity.appData, 'Cantonese Voice Studio'));
  assert((await realpath(identity.userData)).startsWith(`${await realpath(cleanHome)}/`),
    'The installer test must use isolated Application Support');
  await assert.rejects(stat(join(identity.userData, 'models', 'models--k2-fsa--OmniVoice')), { code: 'ENOENT' });
  console.log(`PASS: Finder branding, Dock icon, menu and window title match v${CANTONESE_VERSION}; bundle ID, user data and licence notices retained.`);
  assert.equal(await app.evaluate(({ app }) => app.commandLine.hasSwitch('no-sandbox')), false);
  const window = await app.browserWindow(page);
  assert.equal(await window.evaluate(win => win.getTitle()), CANTONESE_PRODUCT_NAME);
  assert.equal(await window.evaluate(win => {
    win.webContents.setBackgroundThrottling(false);
    return win.webContents.getLastWebPreferences().sandbox;
  }), true);
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined');
  assert.equal(await app.evaluate(async ({ net }) => {
    try {
      await net.fetch('https://1.1.1.1/', { signal: AbortSignal.timeout(3000) });
      return false;
    } catch (error) {
      return String(error).includes('ERR_BLOCKED_BY_CLIENT');
    }
  }), true, 'Chromium must block external IP requests before connecting');
  const deadline = Date.now() + 180000;
  for (;;) {
    const status = await page.evaluate(() => window.voicestudio.backend.getStatus());
    if (status.stage === 'ready') {
      assert.equal(status.managed, true);
      const ready = await app.evaluate(async ({ net }, port) => {
        const response = await net.fetch(`http://127.0.0.1:${port}/health`);
        return response.ok;
      }, status.port);
      assert(ready, 'Chromium must reach the managed loopback backend');
      console.log(`STARTUP: health ready after ${Math.round(performance.now() - firstLaunch)} ms from launch`);
      break;
    }
    assert(!['failed', 'crashed', 'setup_required', 'port_in_use'].includes(status.stage), JSON.stringify(status));
    assert(Date.now() < deadline, JSON.stringify(status));
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  await page.goto('app://voicestudio/#/clone');
  await verifyNavigation(page, ['Clone', 'Cantonese Pitch Editor', 'Saved Voices', 'History', 'Settings']);
  await page.getByRole('button', { name: 'Show log', exact: true }).click();
  const localLogs = page.getByRole('dialog');
  await localLogs.getByRole('log').waitFor();
  const copyLog = localLogs.getByRole('button', { name: 'Copy visible log', exact: true });
  await pollUntil(() => copyLog.isEnabled(), 15000, 'The Clone log viewer could not read the local backend log');
  await app.evaluate(({ clipboard }) => clipboard.clear());
  await copyLog.click();
  await pollUntil(() => app.evaluate(async ({ clipboard }) => (await clipboard.readText()).trim()),
    10000, 'Copy Log did not write the local backend log to the clipboard');
  await localLogs.getByRole('button', { name: 'Close', exact: true }).click();
  await localLogs.waitFor({ state: 'hidden' });
  await navigation(page).getByRole('link', { name: 'Saved Voices', exact: true }).press('Enter');
  await page.getByRole('heading', { name: 'Saved Voices', exact: true, level: 1 }).waitFor();
  await page.getByRole('main').getByRole('button', { name: 'Demo Voice', exact: true }).waitFor();
  await page.screenshot({ path: resolve(captures, 'ui-03-saved-voices.png') });
  await page.goto('app://voicestudio/#/settings/sharing');
  await page.waitForURL('**/#/settings/general');
  await page.getByRole('heading', { name: 'General', exact: true, level: 1 }).waitFor();
  await page.getByRole('link', { name: 'Models', exact: true }).press('Enter');
  await page.getByText('Shared model library', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Download OmniVoice', exact: true }).waitFor();
  assert.equal(await page.getByRole('link', { name: /dictation|translation|credentials|network|account/i }).count(), 0);
  await page.screenshot({ path: resolve(captures, 'ui-05-settings.png') });
  await page.goto('app://voicestudio/#/dub');
  await page.waitForURL('**/#/clone');
  const install = page.getByRole('button', { name: 'Download OmniVoice', exact: true });
  await install.waitFor();
  await verifyCloneColumns(page);
  const [width, height] = await window.evaluate(win => win.getSize());
  await window.evaluate(win => win.setSize(960, win.getSize()[1]));
  await page.waitForFunction(() => innerWidth <= 960);
  await verifyCloneColumns(page);
  await window.evaluate((win, size) => win.setSize(...size), [width, height]);
  await scriptInput(page).fill('你好，聽日見。See you tomorrow.');
  await savedVoices(page).getByRole('button', { name: 'Demo Voice', exact: true }).click();
  assert.equal(await scriptInput(page).inputValue(), '你好，聽日見。See you tomorrow.');
  assert.match(page.url(), /#\/clone$/);
  const demoVoiceCard = savedVoices(page).getByRole('button', { name: 'Demo Voice', exact: true });
  const cloneWorkspace = page.getByRole('region', { name: 'Voice cloning', exact: true });
  assert.equal(await toggleSavedVoices(page).getAttribute('aria-expanded'), 'true');
  const expanded = await cloneWorkspace.boundingBox();
  const history = await recentTakes(page).boundingBox();
  await page.screenshot({ path: resolve(captures, 'clone-saved-voices-expanded.png') });
  await toggleSavedVoices(page).press('Enter');
  assert.equal(await toggleSavedVoices(page).getAttribute('aria-expanded'), 'false');
  await demoVoiceCard.waitFor({ state: 'hidden' });
  assert.equal((await savedVoices(page).boundingBox()).width, 40);
  assert((await cloneWorkspace.boundingBox()).width > expanded.width);
  assert.deepEqual(await recentTakes(page).boundingBox(), history);
  assert.equal(await scriptInput(page).inputValue(), '你好，聽日見。See you tomorrow.');
  await page.screenshot({ path: resolve(captures, 'clone-saved-voices-collapsed.png') });
  await navigation(page).getByRole('link', { name: 'History', exact: true }).press('Enter');
  await page.waitForURL(/#\/history$/);
  await navigation(page).getByRole('link', { name: 'Clone', exact: true }).press('Enter');
  await toggleSavedVoices(page).waitFor();
  assert.equal(await toggleSavedVoices(page).getAttribute('aria-expanded'), 'false');
  await toggleSavedVoices(page).press('Space');
  assert.equal(await demoVoiceCard.getAttribute('aria-current'), 'true');
  await install.waitFor();
  assert.equal(await page.getByRole('button', { name: 'Synthesize audio', exact: true }).count(), 0);
  const empty = await page.evaluate(async () => {
    const [tts, catalogue] = await Promise.all(['/api/engines/tts', '/api/models'].map(async path => {
      const response = await fetch(path, { signal: AbortSignal.timeout(15_000) }).catch(error => {
        throw new Error(`${path}: ${error.message}`);
      });
      if (!response.ok) throw new Error(`${path}: ${response.status}`);
      return response.json();
    }));
    return { engine: tts.active, runtime: tts.backends[0].available, weights: tts.model_installed,
      engines: tts.backends.map(item => item.id), models: catalogue.models };
  });
  assert.deepEqual([empty.engine, empty.runtime, empty.weights], ['omnivoice', true, false]);
  assert.deepEqual(empty.engines, ['omnivoice']);
  assert.deepEqual(empty.models.map(item => item.repo_id), ['k2-fsa/OmniVoice', whisperRepo]);
  assert.equal(empty.models[0].installed, false);
  assert.equal(empty.models[1].installed, false);
  assert.equal(empty.models[0].license_info.license_category, 'noncommercial');
  const blocked = await page.evaluate(async () => {
    const body = new FormData();
    body.set('text', 'Missing model check');
    const result = await fetch('/api/generate', { method: 'POST', body });
    return { status: result.status, detail: (await result.json()).detail };
  });
  assert.equal(blocked.status, 503);
  assert.match(blocked.detail, /weights are missing/);
  await page.screenshot({ path: resolve(captures, 'clone-no-model.png') });
  console.log('PASS: packaged Clone opens without weights and shows the download action.');

  // Accept only the real installer confirmation. The signed app still launches
  // its actual download worker while inference stays offline.
  await app.evaluate(({ dialog }) => {
    const show = dialog.showMessageBox.bind(dialog);
    dialog.showMessageBox = (owner, options) => ['Go online to download OmniVoice?', 'Go online to download Whisper small?'].includes(options.message)
      ? Promise.resolve({ response: 0, checkboxChecked: false })
      : show(owner, options);
  });
  await navigation(page).getByRole('link', { name: 'Settings', exact: true }).press('Enter');
  await page.getByRole('link', { name: 'Models', exact: true }).press('Enter');
  const settingsInstall = page.getByRole('button', { name: 'Download OmniVoice', exact: true });
  await settingsInstall.waitFor();
  assert.equal(await settingsInstall.count(), 1, 'Settings must use the native installer only');
  await settingsInstall.click();
  const downloadFailed = page.getByText('OmniVoice download failed.', { exact: false });
  await page.getByText(/Preparing OmniVoice download|Downloading OmniVoice/).first().waitFor();
  await page.screenshot({ path: resolve(captures, 'settings-omnivoice-download.png') });
  await pollUntil(async () => {
    assert.equal(await downloadFailed.isVisible(), false, 'OmniVoice download from the packaged app failed');
    return page.evaluate(async () => {
      try {
        const response = await fetch('/api/models', { signal: AbortSignal.timeout(5000) });
        if (!response.ok) return false;
        const catalogue = await response.json();
        return catalogue.models[0]?.installed;
      } catch {
        return false;
      }
    });
  }, 46 * 60 * 1000, 'OmniVoice weights never became available');
  await page.getByText('OmniVoice is installed and ready for offline speech.', { exact: true }).waitFor();
  const missingAsr = await page.evaluate(async () => {
    const body = new FormData();
    body.set('mode', 'reference');
    body.set('audio', new File([new Uint8Array(64)], 'reference.wav', { type: 'audio/wav' }));
    const response = await fetch('/api/transcribe', { method: 'POST', body });
    return { status: response.status, error: (await response.json()).detail.error };
  });
  assert.deepEqual(missingAsr, { status: 409, error: 'asr_model_missing' });
  assert.equal(await downloadFailed.isVisible(), false);
  await page.screenshot({ path: resolve(captures, 'settings-omnivoice-installed.png') });
  const installWhisper = page.getByRole('button', { name: /Install Whisper small/ });
  await installWhisper.click();
  await pollUntil(() => page.evaluate(async repo => {
    const response = await fetch('/api/models', { signal: AbortSignal.timeout(5000) }).catch(() => null);
    return response?.ok && (await response.json()).models.some(model => model.repo_id === repo && model.installed);
  }, whisperRepo), 10 * 60 * 1000, 'Whisper small never became available after Settings installation');
  await page.getByText('Ready to use', { exact: true }).first().waitFor();
  console.log('PASS: Settings installed the optional local reference transcription weights.');
  await navigation(page).getByRole('link', { name: 'Clone', exact: true }).press('Enter');
  console.log('PASS: local backend recognizes the installed OmniVoice weights.');
  await page.screenshot({ path: resolve(captures, 'clone-installed.png') });
  await toggleSavedVoices(page).click();
  const cache = await app.evaluate(({ app }) => app.getPath('userData'));
  console.log('SHUTDOWN: closing the installed-model launch before testing shared caches.');
  await closePackagedElectron(app);
  const legacyHub = resolve(cleanHome, '.cache/huggingface/hub');
  const originalApp = resolve(cleanHome, 'Library', 'Application Support', 'VoiceStudio');
  const originalModels = resolve(originalApp, 'runtime/models');
  const manualLibrary = resolve(cleanHome, 'Review model library');
  await mkdir(legacyHub, { recursive: true });
  await mkdir(originalModels, { recursive: true });
  await mkdir(manualLibrary, { recursive: true });
  await writeFile(resolve(originalApp, 'config.json'), '{"sentinel":"original VoiceStudio"}');
  const originalConfiguration = resolve(cleanHome, '.config/omnivoice');
  await mkdir(originalConfiguration, { recursive: true });
  await writeFile(resolve(originalConfiguration, 'env'),
    `OMNIVOICE_DATA_DIR='${resolve(originalApp, 'data')}'\nOMNIVOICE_CACHE_DIR='${originalModels}'\n`);
  const repoCache = modelDirectory('k2-fsa/OmniVoice');
  await rename(resolve(cache, 'models', repoCache), resolve(originalModels, repoCache));
  const originalWhisper = modelDirectory(upstreamAsrHub ? upstreamAsr : whisperRepo);
  if (upstreamAsrHub) {
    await rename(resolve(upstreamAsrHub, originalWhisper), resolve(legacyHub, originalWhisper));
    await rename(resolve(cache, 'models', modelDirectory(whisperRepo)), resolve(manualLibrary, modelDirectory(whisperRepo)));
  } else {
    await rename(resolve(cache, 'models', originalWhisper), resolve(legacyHub, originalWhisper));
  }
  const libraries = [originalApp, originalConfiguration, legacyHub];
  if (upstreamAsrHub) libraries.push(manualLibrary);
  const beforeReuse = await Promise.all(libraries.map(libraryInventory));

  // A new launch must use the original app's Hugging Face cache without a download.
  app = await launch();
  app.process().stderr?.on('data', chunk => process.stderr.write(chunk));
  page = await app.firstWindow();
  await page.waitForURL('app://voicestudio/**');
  await pollUntil(async () => (await page.evaluate(() => window.voicestudio.backend.getStatus())).stage === 'ready',
    180000, 'The offline app did not restart with the upstream cache');
  const getCatalogue = () => page.evaluate(async () => (await fetch('/api/models', { signal: AbortSignal.timeout(5000) })).json());
  const shared = await getCatalogue();
  assert.equal(shared.shared_library, null);
  assert(shared.models[0].installed);
  assert(shared.models.some(model => model.repo_id === (upstreamAsrHub ? upstreamAsr : whisperRepo) && model.shared_read_only));
  await page.goto('app://voicestudio/#/clone');
  await toggleSavedVoices(page).waitFor();
  assert.equal(await toggleSavedVoices(page).getAttribute('aria-expanded'), 'false');
  await toggleSavedVoices(page).click();
  await page.getByText('OmniVoice weights are for non-commercial use.', { exact: false }).waitFor();
  await page.getByRole('button', { name: /^Licence:.*OmniVoice/i }).click();
  const licence = page.getByRole('dialog');
  await licence.getByRole('checkbox', { name: /I have read the OmniVoice licence/ }).check();
  await licence.getByRole('button', { name: 'Accept licence', exact: true }).click();
  await licence.getByRole('button', { name: 'Withdraw acceptance' }).waitFor();
  await licence.getByRole('button', { name: 'Close', exact: true }).click();
  await licence.waitFor({ state: 'hidden' });
  await referencePanel(page).getByText('Demo Voice', { exact: true }).waitFor();
  await scriptInput(page).fill('你好，聽日見。See you tomorrow.');
  const synthesize = page.getByRole('button', { name: 'Synthesize audio', exact: true });
  await pollUntil(async () => (await synthesize.count()) > 0 && await synthesize.isEnabled(),
    60000, 'Installed OmniVoice did not unblock Clone');
  await verifyHealthDuring(page, '/api/generate', () => synthesize.click());
  // A saved take proves the UI submitted real synthesis and received its result.
  const audioPath = await pollUntil(() => page.evaluate(async () => {
    const response = await fetch('/api/history', { signal: AbortSignal.timeout(5000) }).catch(() => null);
    if (!response?.ok) return null;
    const history = await response.json();
    return history.find(take => take.audio_path)?.audio_path;
  }), 12 * 60 * 1000, 'Clone did not save a synthesized take');
  const take = await page.evaluate(async path => {
    const response = await fetch('/api/audio/' + encodeURIComponent(path));
    if (!response.ok) throw new Error(`Clone WAV: ${response.status}`);
    return Array.from(new Uint8Array(await response.arrayBuffer()));
  }, audioPath);
  const speech = Buffer.from(take);
  assert(speech.length > 44 && speech.toString('ascii', 0, 4) === 'RIFF');
  await writeFile(resolve(captures, 'clone-generated.wav'), speech);
  assert.equal(await scriptInput(page).inputValue(), '你好，聽日見。See you tomorrow.');
  await referencePanel(page).getByText('Demo Voice', { exact: true }).waitFor();
  await recentTakes(page).getByRole('region', { name: 'Latest take' }).getByRole('button', { name: 'Play', exact: true }).waitFor();
  await page.screenshot({ path: resolve(captures, 'clone-reused.png') });
  console.log('PASS: Clone generated and exported a mixed Cantonese–English WAV from the reused OmniVoice weights.');
  const cloneDrag = recentTakes(page).getByRole('region', { name: 'Latest take' })
    .getByRole('button', { name: 'Drag WAV file', exact: true });
  const refusesUnrelatedFile = await page.evaluate(async () => {
    try {
      await window.voicestudio.files.prepareAudioDrag({ url: '/api/models', suggestedName: 'invalid.wav' });
      return false;
    } catch {
      return true;
    }
  });
  assert(refusesUnrelatedFile, 'Native audio staging must refuse unrelated endpoints');
  const clonedDragFile = await verifyNativeDrag(cloneDrag, speech);
  // The synthesis checks are complete. Keep memory headroom for the audio editor
  // on the hosted runner, while preserving Clone's selection and original take.
  await page.evaluate(async () => {
    const response = await fetch('/api/system/flush-memory?unload_model=true', {
      method: 'POST', signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`Release test model memory: ${response.status}`);
  });

  for (const origin of ['Clone', 'History']) {
    if (origin === 'History') {
      await navigation(page).getByRole('link', { name: 'History', exact: true }).press('Enter');
      await page.getByRole('heading', { name: 'History', exact: true, level: 1 }).waitFor();
    }
    if (origin === 'History') {
      const historyFile = await verifyNativeDrag(page.getByRole('button', { name: 'Drag WAV file', exact: true }).first(), speech);
      assert.equal(historyFile, clonedDragFile, 'Clone and History must reuse the same unchanged WAV export');
    }
    const take = origin === 'Clone'
      ? recentTakes(page).getByRole('region', { name: 'Latest take' })
      : page.getByRole('main');
    const editPitch = take.getByRole('button', { name: 'Edit Pitch', exact: true });
    await editPitch.waitFor();
    await page.screenshot({
      path: resolve(captures, origin === 'Clone' ? 'ui-01-clone.png' : 'ui-04-history.png'),
    });
    const original = page.waitForRequest(request =>
      request.method() === 'GET' && request.resourceType() === 'fetch' &&
      new URL(request.url()).pathname === '/api/audio/' + encodeURIComponent(audioPath));
    const upload = page.waitForResponse(response =>
      response.request().method() === 'POST' && response.url().endsWith('/tools/lexical-pitch/import'));
    await editPitch.press('Enter');
    const [, importResponse] = await Promise.all([original, upload]);
    assert.equal(importResponse.status(), 200);
    const project = await importResponse.json();
    assert(project.duration > 0, `${origin} imported an empty take`);
    await page.waitForURL(url => /#\/tools\?pitch=/.test(url.hash));
    assert.equal(new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('pitch'), project.id);
    await page.getByRole('heading', { name: 'Cantonese Pitch Editor', exact: true, level: 1 }).waitFor();
    await page.getByRole('img', { name: /Speech waveform/ }).waitFor();
    await page.getByRole('link', { name: 'Export WAV', exact: true }).waitFor();
    await page.screenshot({ path: resolve(captures, `pitch-from-${origin.toLowerCase()}.png`) });
  }
  console.log('PASS: both Clone and History opened the selected WAV directly in the pitch editor.');

  console.log('PITCH: starting playback, edit and export acceptance.');
  await exerciseToneEditor(page, 'app://voicestudio', captures, async wav =>
    verifyNativeDrag(page.getByRole('button', { name: 'Drag WAV file', exact: true }), wav));
  await copyFile(resolve(captures, 'editor-en.png'), resolve(captures, 'ui-02-cantonese-pitch-editor.png'));
  await verifyNavigation(page, ['複製', '廣東話音高編輯器', '已儲存聲音', '歷史記錄', '設定']);
  const exported = await readFile(resolve(captures, 'edited-speech.wav'));
  assert(exported.length > 44 && exported.toString('ascii', 0, 4) === 'RIFF' &&
    exported.toString('ascii', 8, 12) === 'WAVE', 'Export must be a nonempty WAV');
  console.log('PASS: sandboxed ARM64 app, bundled backend/ffmpeg, real pitch edit and export.');

  await page.evaluate(() => localStorage.setItem('voicestudio.locale', 'en'));
  await page.reload();
  const cloneLink = navigation(page).getByRole('link', { name: 'Clone', exact: true });
  await cloneLink.click();
  await referencePanel(page).getByText('Demo Voice', { exact: true }).waitFor();
  // Only the destination picker is replaced. Saving still runs through native IPC.
  await app.evaluate(({ dialog }, directory) => {
    dialog.showSaveDialog = async (...args) => ({
      canceled: false,
      filePath: `${directory}/${args.at(-1).defaultPath}`,
    });
  }, captures);
  const takeRow = (index, count) => recentTakes(page).locator('li[data-status="done"]').filter({
    has: page.getByText(`Take ${index} of ${count}`, { exact: true }),
  });
  const completed = [];
  const draggedTakes = new Set();
  for (const [count, script] of [[3, '聽日見，see you.'], [5, '而家出發，let’s go.']]) {
    await page.locator('[data-clone-script]').fill(script);
    await page.getByRole('button', { name: String(count), exact: true }).click();
    const seeds = new Set();
    const responses = [];
    const paths = [];
    const record = response => {
      if (response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/generate')
        responses.push(response);
    };
    page.on('response', record);
    try {
      await page.getByRole('button', { name: `Generate ${count} takes`, exact: true }).click();
      await page.getByRole('button', { name: `Generating take 1 of ${count}`, exact: true }).waitFor();
      await toggleSavedVoices(page).click();
      assert.equal(await scriptInput(page).inputValue(), script);
      await toggleSavedVoices(page).click();
      for (let index = 1; index <= count; index++) {
        const row = takeRow(index, count);
        await row.waitFor({ timeout: 12 * 60 * 1000 });
        const response = responses[index - 1];
        assert(response?.ok(), `Take ${index} of ${count} did not get a successful response`);
        const path = await response.headerValue('x-audio-path');
        assert(path?.endsWith('.wav'), `Take ${index} of ${count} has no local WAV`);
        const seed = await response.headerValue('x-seed');
        assert(seed && /^\d+$/.test(seed), `Take ${index} of ${count} has no numeric seed`);
        paths.push(path);
        seeds.add(seed);
        await row.getByRole('button', { name: 'Play', exact: true }).click();
        await page.waitForFunction(selector => [...document.querySelectorAll(selector)].some(
          player => player.played.length > 0 && player.played.end(0) > 0.05,
        ), `li[data-status="done"] audio[src*="${encodeURIComponent(path)}"]`, { polling: 100 });
        const wav = Buffer.from(await page.evaluate(async audio => {
          const response = await fetch('/api/audio/' + encodeURIComponent(audio));
          if (!response.ok) throw new Error(`WAV request failed: ${response.status}`);
          return Array.from(new Uint8Array(await response.arrayBuffer()));
        }, path));
        const dragFile = await verifyNativeDrag(row.getByRole('button', { name: 'Drag WAV file', exact: true }), wav);
        draggedTakes.add(dragFile);
        completed.push({ count, index, path, dragFile });
      }
    } finally {
      page.off('response', record);
    }
    assert.equal(seeds.size, count, 'Each take should have a distinct returned seed');
    assert.equal(new Set(paths).size, count, 'Each take should have a distinct saved WAV');
    assert.equal(await scriptInput(page).inputValue(), script);
    await referencePanel(page).getByText('Demo Voice', { exact: true }).waitFor();
    assert.match(page.url(), /#\/clone$/);
    const history = await page.evaluate(async () => (await fetch('/api/history')).json());
    assert(paths.every(path => history.some(take => take.audio_path === path)));
    if (count === 3) {
      await recentTakes(page).getByText('Take 1 of 3', { exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: resolve(captures, 'clone-workspace.png') });
    }
    console.log(`PASS: ${count} offline takes, distinct seeds, History, playback and WAV export.`);
  }
  await page.evaluate(() => fetch('/api/system/flush-memory?unload_model=true', { method: 'POST' }));
  for (const { index, count, path, dragFile } of completed) {
    await takeRow(index, count).getByRole('button', { name: 'Save as…', exact: true }).press('Enter');
    const saved = await pollUntil(() => readFile(resolve(captures, path)).catch(() => null),
      30000, `Take ${index} of ${count} did not export`);
    assert.deepEqual(saved, dragExports.get(dragFile), 'Save and native drag must produce identical WAVs');
    const source = page.waitForRequest(request => request.resourceType() === 'fetch' &&
      new URL(request.url()).pathname === '/api/audio/' + encodeURIComponent(path));
    const upload = page.waitForResponse(response => response.request().method() === 'POST' &&
      response.url().endsWith('/tools/lexical-pitch/import'));
    await takeRow(index, count).getByRole('button', { name: 'Edit Pitch', exact: true }).press('Enter');
    const [, result] = await Promise.all([source, upload]);
    assert.equal(result.status(), 200);
    await page.waitForURL(url => /#\/tools\?pitch=/.test(url.hash));
    await cloneLink.click();
  }
  console.log('PASS: each completed take opened independently in the pitch editor.');

  // Import a recorded Cantonese–English reference without any transcript.
  const draft = await scriptInput(page).inputValue();
  const reference = referencePanel(page);
  const audioInput = reference.locator('input[type="file"][accept^="audio/"]');
  assert.equal(await audioInput.count(), 0);
  await reference.getByRole('button', { name: 'Clear', exact: true }).click();
  await audioInput.waitFor({ state: 'attached' });
  await reference.getByRole('button', { name: 'Record', exact: true }).waitFor();
  assert.equal(await scriptInput(page).inputValue(), draft);
  const transcribe = page.waitForResponse(response =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/transcribe',
  { timeout: 180000 });
  await verifyHealthDuring(page, '/api/transcribe', () =>
    audioInput.setInputFiles(resolve('electron/tests/fixtures/cantonese-english-reference.wav')));

  const transcription = await transcribe;
  assert.equal(transcription.status(), 200);
  const { text } = await transcription.json();
  assert.match(text, /\p{Script=Han}/u, 'The Cantonese reference must produce Chinese text');
  assert.match(text, /\btips\b/i, 'The spoken English word must remain in English');
  const transcript = page.getByRole('textbox', { name: 'Transcript', exact: true });
  await pollUntil(async () => await transcript.isVisible() && await transcript.inputValue() === text.trim(),
    10000, 'The automatically transcribed text did not appear in the editable input');
  assert.equal(await audioInput.count(), 0);
  assert.equal(await reference.getByRole('button', { name: 'Record', exact: true }).count(), 0);
  assert(await transcript.isEditable(), 'The automatically filled reference transcript must be editable');
  const audioSrc = await reference.locator('audio').getAttribute('src');
  await toggleSavedVoices(page).click();
  assert.equal(await transcript.inputValue(), text.trim());
  assert.equal(await reference.locator('audio').getAttribute('src'), audioSrc);
  await toggleSavedVoices(page).click();
  assert.equal(await scriptInput(page).inputValue(), draft);
  await referencePanel(page).getByRole('button', { name: 'Transcript', exact: true }).click();
  await transcript.waitFor({ state: 'hidden' });
  await referencePanel(page).getByRole('button', { name: 'Transcript', exact: true }).click();
  assert.equal(await transcript.inputValue(), text.trim());
  await referencePanel(page).getByRole('button', { name: 'Save as voice profile', exact: true }).click();
  await page.getByRole('textbox', { name: 'Profile name', exact: true }).fill('Offline mixed reference');
  const savedVoice = page.waitForResponse(response =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/profiles');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const profile = await (await savedVoice).json();
  assert.equal(profile.ref_text, text.trim());
  await page.getByRole('button', { name: 'Language', exact: true }).click();
  await page.getByRole('combobox', { name: 'Language', exact: true }).fill('Cantonese');
  await page.getByRole('option', { name: /^Cantonese\b/i }).first().click();
  await page.locator('[data-clone-script]').fill('今日好開心。聽日再傾。');
  const rendered = page.waitForResponse(response =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/generate',
  { timeout: 12 * 60 * 1000 });
  await page.getByRole('button', { name: 'Synthesize audio', exact: true }).click();
  const result = await rendered;
  assert.equal(result.status(), 200);
  const cloned = await result.body();
  assert(cloned.length > 44 && cloned.toString('ascii', 0, 4) === 'RIFF');
  console.log('PASS: a recorded audio-only reference automatically transcribed Cantonese and English, saved the generated transcript and cloned Cantonese speech offline without a manual transcript.');
  if (upstreamAsrHub) {
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [folder] });
    }, manualLibrary);
    await navigation(page).getByRole('link', { name: 'Settings', exact: true }).press('Enter');
    await page.getByRole('link', { name: 'Models', exact: true }).press('Enter');
    assert.equal(await page.getByRole('button', { name: /Install Whisper small/ }).count(), 0);
    await page.getByRole('button', { name: 'Choose folder…', exact: true }).click();
    const chosenPath = await realpath(manualLibrary);
    await pollUntil(async () => {
      const catalogue = await getCatalogue().catch(() => null);
      return catalogue?.shared_library === chosenPath &&
        catalogue.models.some(model => model.repo_id === whisperRepo && model.shared_read_only);
    }, 180000, 'The selected library never became available');
    await page.getByText(chosenPath, { exact: true }).waitFor();
    await page.screenshot({ path: resolve(captures, 'settings-shared-model-library.png') });
    await page.getByRole('button', { name: 'Use automatic detection', exact: true }).click();
    await pollUntil(async () => (await getCatalogue().catch(() => null))?.shared_library === null,
      180000, 'Automatic model discovery was not restored');
  }
  assert.equal(draggedTakes.size, completed.length);
  for (const [file, wav] of dragExports) assert.deepEqual(await readFile(file), wav);
  console.log('PASS: macOS AppKit accepted native WAV drops from Clone, every batch take, History and an edited pitch take; exports persisted through backend restart.');
  assert.deepEqual(await Promise.all(libraries.map(libraryInventory)), beforeReuse);
  const privateModels = await readdir(resolve(cache, 'models'));
  assert(!privateModels.includes(repoCache) && !privateModels.includes(originalWhisper));
  assert(!privateModels.includes(modelDirectory(whisperRepo)));
  console.log('PASS: upstream and manually selected caches were used directly and remained unchanged.');

  const readHistory = () => page.evaluate(async () => {
    const response = await fetch('/api/history', { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`History returned ${response.status}`);
    return response.json();
  });
  const beforeClear = await readHistory();
  const starredTake = beforeClear.find(take => take.audio_path === audioPath);
  assert(starredTake && beforeClear.length > 1);
  const generatedWav = name => join(cache, 'data', 'outputs', name);
  const unstarredWav = generatedWav(completed[0].path);
  const starredWav = generatedWav(starredTake.audio_path);
  assert((await stat(unstarredWav)).isFile());
  assert((await stat(starredWav)).isFile());
  assert.equal(await page.evaluate(async id => (await fetch(`/api/history/${encodeURIComponent(id)}/starred`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ starred: true }), signal: AbortSignal.timeout(5000),
  })).status, starredTake.id), 200);
  await page.goto('app://voicestudio/#/clone');
  await recentTakes(page).getByRole('button', { name: 'Starred', exact: true }).click();
  const clearClone = recentTakes(page).getByRole('button', { name: 'Clear history', exact: true });
  const clearDialog = page.getByRole('dialog', { name: 'Clear history', exact: true });
  const keepStarred = clearDialog.getByRole('checkbox', { name: 'Keep starred takes' });
  await clearClone.click();
  assert(await keepStarred.isChecked());
  await clearDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await clearDialog.waitFor({ state: 'hidden' });
  assert.deepEqual((await readHistory()).map(take => take.id), beforeClear.map(take => take.id));

  await clearClone.click();
  assert(await keepStarred.isChecked());
  await clearDialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await clearDialog.waitFor({ state: 'hidden' });
  assert.deepEqual((await readHistory()).map(take => take.id), [starredTake.id]);
  assert((await stat(starredWav)).isFile());
  await assert.rejects(stat(unstarredWav), { code: 'ENOENT' });
  await page.goto('app://voicestudio/#/history');
  await page.getByRole('button', { name: 'Clear history', exact: true }).click();
  assert(await keepStarred.isChecked());
  await keepStarred.uncheck();
  await clearDialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await clearDialog.waitFor({ state: 'hidden' });
  await page.getByText('No takes yet.', { exact: true }).waitFor();
  assert.deepEqual(await readHistory(), []);
  await assert.rejects(stat(starredWav), { code: 'ENOENT' });
  assert.deepEqual(await readFile(clonedDragFile), speech);

  await closePackagedElectron(app);
  app = await launch();
  page = await app.firstWindow();
  await page.waitForURL('app://voicestudio/**');
  await pollUntil(() => page.evaluate(async () =>
    (await fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(3000) })).ok).catch(() => false),
    180000, 'The app did not restart after clearing History');
  assert.deepEqual(await readHistory(), []);
  assert.equal(await page.evaluate(async id => (
    await fetch('/api/profiles/' + encodeURIComponent(id) + '/audio', { signal: AbortSignal.timeout(5000) })
  ).status, profile.id), 200, 'The saved voice reference must survive both clear operations');
  console.log('PASS: both History views cleared the same collection, with cancel, starred retention, WAV cleanup and persistence after restart. Saved voices and exports survived.');
} catch (error) {
  acceptanceFailed = true;
  console.error('Packaged acceptance failed:', error);
  throw error;
} finally {
  if (page) await page.screenshot({
    path: resolve(captures, 'last-screen.png'), fullPage: true, timeout: 5000,
  }).catch(error => console.warn('Could not capture final screenshot:', error.message));
  console.log('SHUTDOWN: closing packaged Electron.');
  await closePackagedElectron(app).catch(error => {
    if (!acceptanceFailed) throw error;
    console.error('Additional shutdown failure:', error);
  });
}

for (const [file, wav] of dragExports) assert.deepEqual(await readFile(file), wav);
console.log('PASS: dragged files remain on disk after quitting the app.');
