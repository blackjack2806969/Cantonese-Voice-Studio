import { app, dialog, ipcMain, type BrowserWindow } from 'electron';
import { realpath, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { bundledPython, bundledRuntimeEnv, CANTONESE_MODEL_LIBRARY_SETTING, cantoneseModelLibraryEnv } from './bundled-runtime';
import { runRuntimeProbe } from './runtime-probe';
import { assertTrustedMainFrame } from './trusted-ipc';
import { sendToLiveWindow } from './window-safety';
import type { BackendSupervisor } from './backend';

export function registerCantoneseInstaller(backend: BackendSupervisor, window: () => BrowserWindow | null) {
  let choosing = false;
  ipcMain.handle('cantonese-model-library:choose', async (event, automatic: unknown) => {
    const owner = window();
    assertTrustedMainFrame(event, owner);
    if (typeof automatic !== 'boolean' || choosing || !app.isPackaged || backend.connection.remote) return false;
    choosing = true;
    try {
      const userData = app.getPath('userData');
      const current = cantoneseModelLibraryEnv(userData).VOICESTUDIO_SHARED_MODEL_LIBRARY;
      let folder: string | undefined;
      if (!automatic) {
        const picked = await dialog.showOpenDialog(owner, {
          defaultPath: current,
          properties: ['openDirectory'],
        });
        if (picked.canceled || !picked.filePaths[0]) return false;
        folder = await realpath(picked.filePaths[0]);
        if (!(await stat(folder)).isDirectory()) return false;
      }
      if (folder === current) return false;
      const path = join(userData, CANTONESE_MODEL_LIBRARY_SETTING);
      await writeFile(`${path}.tmp`, JSON.stringify(folder ?? null), { mode: 0o600 });
      await rename(`${path}.tmp`, path);
      await backend.restart();
      return true;
    } finally {
      choosing = false;
    }
  });
  for (const model of ['omnivoice', 'whisper-small'] as const) {
    let pending: Promise<boolean> | null = null;
    const whisper = model === 'whisper-small';
    ipcMain.handle(`${model}:install`, async (event, locale: unknown) => {
      const owner = window();
      assertTrustedMainFrame(event, owner);
      if (!app.isPackaged || process.env.VOICESTUDIO_CANTONESE_BUNDLED !== '1' || backend.connection.remote)
        throw new Error('Model setup requires the local Cantonese Studio app.');
      if (pending) return pending;
      const cancel = new AbortController();
      const onQuit = () => cancel.abort();
      pending = (async () => {
        const chinese = locale === 'zh-TW';
        const choice = await dialog.showMessageBox(owner, {
          type: 'question',
          message: whisper
            ? chinese ? '連線下載 Whisper small？' : 'Go online to download Whisper small?'
            : chinese ? '連線下載 OmniVoice？' : 'Go online to download OmniVoice?',
          detail: whisper
            ? chinese
              ? '只從 Hugging Face 下載約 1 GB 嘅廣東話語音辨識模型。錄音同逐字稿留喺本機。'
              : 'Downloads about 1 GB of Cantonese-tuned Whisper weights from Hugging Face. Recordings and transcripts stay on this Mac.'
            : chinese
              ? '只從 Hugging Face 下載約 2.4 GB 的非商業用途模型權重。錄音和文字留在本機。'
              : 'Downloads about 2.4 GB of non-commercial model weights from Hugging Face. Recordings and text stay on this Mac.',
          buttons: chinese ? ['下載', '取消'] : ['Download', 'Cancel'],
          defaultId: 0,
          cancelId: 1,
        });
        if (choice.response !== 0) return false;
        const root = process.resourcesPath;
        const { VOICESTUDIO_BUNDLED_CODE_ONLY: _storePolicy, ...runtime } = bundledRuntimeEnv(root, app.getPath('userData'));
        let progress = '';
        // Only the fixed downloader can go online. No renderer-supplied paths,
        // credentials, text or audio enter its command line or environment.
        await runRuntimeProbe(bundledPython(root), [
          '-I', '-S', '-B', join(root, 'scripts/prepare_cantonese_models.py'), model,
        ], root, {
          ...runtime,
          ...cantoneseModelLibraryEnv(app.getPath('userData')),
          OMNIVOICE_DATA_DIR: join(runtime.HF_HUB_CACHE!, '.setup'),
          HOME: process.env.HOME,
          TMPDIR: process.env.TMPDIR,
          LANG: 'en_US.UTF-8',
          HF_ENDPOINT: 'https://huggingface.co',
          OMNIVOICE_HF_ENDPOINT_MODE: 'manual',
          HF_HUB_DISABLE_TELEMETRY: '1',
          HF_HUB_DISABLE_IMPLICIT_TOKEN: '1',
          DO_NOT_TRACK: '1',
          OMNIVOICE_ANALYTICS_DISABLED: '1',
          OMNIVOICE_DIAGNOSTICS_DISABLED: '1',
          GIT_TERMINAL_PROMPT: '0',
        }, {
          timeoutMs: 45 * 60 * 1000,
          signal: cancel.signal,
          captureStderr: true,
          onOutput: (chunk, stream) => {
            if (stream !== 'stdout') return;
            const lines = (progress + chunk).split('\n');
            progress = lines.pop()!.slice(-512);
            for (const line of lines) {
              if (/^\d{1,2}\r?$/.test(line)) sendToLiveWindow(owner, `${model}:download-progress`, Number(line));
            }
          },
        }).catch((error: Error & { stdout?: string; stderr?: string }) => {
          console.warn(`[${model} setup]`, error.message, error.stdout?.slice(-500), error.stderr?.slice(-2000));
          throw error;
        });
        return true;
      })();
      app.once('before-quit', onQuit);
      try {
        return await pending;
      } finally {
        app.removeListener('before-quit', onQuit);
        pending = null;
      }
    });
  }
}
