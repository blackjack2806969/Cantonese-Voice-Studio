import { packageCantonese } from './cantonese-bundle.mjs';
// electron-builder configuration.
//
// The installer version is NOT stored in electron/package.json (its version
// field is a placeholder). It is read from the root package.json at build time
// so the Electron shell can never drift from the upstream app version.
// The Cantonese distribution uses its own public release number.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageNativeHelper } from './native-helper-build.mjs';
import { packageCli } from './cli-bundle.mjs';
import { debMaintainerScripts } from './packaging/deb-scripts.mjs';
import { assertBundleSymlinks } from './packaging/bundle-symlinks.mjs';
import { finalizeOmnivoiceTts, omnivoiceTtsResources, signMac } from './omnivoice-tts-bundle.mjs';
import { repairSnapArtifacts } from './snap-template-payload.mjs';
import { signMasRuntime } from './mas-runtime-bundle.mjs';
import { APP_ID, CANTONESE_PRODUCT_NAME, CANTONESE_VERSION, PRODUCT_NAME } from '../config/app-config.mjs';
import { DISTRIBUTION_PROFILE, DISTRIBUTION_TARGET } from '../config/distributions.mjs';
import { writeSupermetryConfig } from '../config/supermetry-app.mjs';

writeSupermetryConfig();

const here = dirname(fileURLToPath(import.meta.url));
const cantonese = process.env.VOICESTUDIO_CANTONESE_BUILD === '1';
const productName = cantonese ? CANTONESE_PRODUCT_NAME : PRODUCT_NAME;
const version = cantonese ? CANTONESE_VERSION :
  JSON.parse(readFileSync(resolve(here, '../package.json'), 'utf-8')).version;
const storeMetadata = JSON.parse(readFileSync(resolve(here, '../store/metadata.json'), 'utf-8'));
const storeIdentity = storeMetadata.identity;
const isMacAppStore = DISTRIBUTION_TARGET === 'mac-app-store';
// Intel Macs retain their existing remote-backend UI. Never ship an arm64
// interpreter in an x64 package (the release matrix always names its target).
const macRuntimeArch = process.env.VOICESTUDIO_RUST_TARGET?.startsWith('x86_64')
  ? 'x64'
  : process.env.VOICESTUDIO_RUST_TARGET?.startsWith('aarch64')
    ? 'arm64'
    : process.arch;
const bundlesMasRuntime = (isMacAppStore || cantonese) && macRuntimeArch === 'arm64';
// Direct downloads are `VoiceStudio-<version>-<os>-<arch>.<ext>`; store builds
// keep a label so they never collide with them. Releases up to v0.5.7-beta.3
// used `VoiceStudio-Electron-*`; the installers still resolve those names.
const artifactLabel = {
  'microsoft-store': 'MicrosoftStore',
  'mac-app-store': 'MacAppStore',
}[DISTRIBUTION_TARGET];
const artifactPrefix = [productName.replace(/[^A-Za-z0-9]+/g, '-'), artifactLabel]
  .filter(Boolean)
  .join('-');
// Stable and Beta are the Electron update feeds (Beta = `-beta.N` prereleases,
// stamped by electron-release.yml). Packaging rehearsals from main are stamped
// stable; they are review artifacts and are never published.
const updateChannel =
  process.env.VOICESTUDIO_UPDATE_CHANNEL || `electron-stable-${process.platform}-${process.arch}`;
if (
  !/^electron-(?:(?:microsoft-store-)?stable|beta)-(?:win32|darwin|linux)-(?:x64|arm64)$/.test(
    updateChannel,
  )
) {
  throw new Error(`Unsupported Electron update channel: ${updateChannel}`);
}
const updateUrl = 'https://github.com/debpalash/VoiceStudio/releases/latest/download';

export function distributionPackaging(target = DISTRIBUTION_TARGET) {
  if (target === 'snap-store') {
    return {
      linuxTargets: ['snap'],
      linuxExecutableName: 'voicestudio',
      snapcraft: {
        // Core 22 uses electron-builder's reproducible Electron snap template;
        // strict confinement is explicit so a future default cannot weaken it.
        base: 'core22',
        core22: {
          confinement: 'strict',
          grade: 'stable',
          title: PRODUCT_NAME,
          summary: storeMetadata.listing.shortDescription,
          description: storeMetadata.listing.description,
          allowNativeWayland: true,
          plugs: [
            { 'browser-support': { interface: 'browser-support', 'allow-sandbox': false } },
            'desktop',
            'desktop-legacy',
            'home',
            'x11',
            'wayland',
            'unity7',
            'network',
            'network-bind',
            'gsettings',
            'audio-playback',
            'audio-record',
            'pulseaudio',
            'opengl',
          ],
        },
      },
      publish: { provider: 'snapStore' },
    };
  }
  return {
    linuxTargets: ['AppImage', 'deb'],
    linuxExecutableName: 'voicestudio',
    publish: {
      provider: 'generic',
      url: updateUrl,
      channel: updateChannel,
      // GitHub release downloads reject multi-range requests (HTTP 501), which
      // turns every patch download into a full one; see updater.ts.
      useMultipleRangeRequest: false,
    },
  };
}

const packaging = distributionPackaging();

const defaultRustTarget =
  {
    'win32-x64': 'x86_64-pc-windows-msvc',
    // Windows on ARM: native Electron shell + helper; the Python runtime is the
    // emulated x64 build (see docs/install/windows.md).
    'win32-arm64': 'aarch64-pc-windows-msvc',
    'darwin-arm64': 'aarch64-apple-darwin',
    'darwin-x64': 'x86_64-apple-darwin',
    'linux-x64': 'x86_64-unknown-linux-gnu',
  }[`${process.platform}-${process.arch}`] ?? null;
const rustTarget = process.env.VOICESTUDIO_RUST_TARGET || defaultRustTarget;
const uvExtension = rustTarget?.includes('windows') ? '.exe' : '';
const uvSource = process.env.VOICESTUDIO_BUNDLED_UV
  ? resolve(process.env.VOICESTUDIO_BUNDLED_UV)
  : rustTarget
    ? resolve(here, `build/uv/uv-${rustTarget}${uvExtension}`)
    : null;
const bundledUvResources =
  uvSource && existsSync(uvSource) && statSync(uvSource).size > 0
    ? [{ from: uvSource, to: `tools/uv${uvExtension}` }]
    : [];
// OmniVoice GGUF runtime, staged by the release workflows (#2780).
const bundledOmnivoiceTtsResources =
  cantonese || (isMacAppStore && !bundlesMasRuntime)
    ? []
    : omnivoiceTtsResources();
const notarizeMac =
  !isMacAppStore &&
  Boolean(
    process.env.CSC_LINK &&
    process.env.CSC_KEY_PASSWORD &&
    process.env.APPLE_API_KEY &&
    process.env.APPLE_API_KEY_ID &&
    process.env.APPLE_API_ISSUER,
  );

// electron-builder never signs ad hoc on its own when no certificate exists, so
// the bundle keeps Electron's original signature while its contents change. That
// signature is invalid, and quarantined downloads then fail as "damaged"
// (#2763, #2829, #2681). Sign ad hoc explicitly when no Developer ID is supplied.
const adhocSignMac = !isMacAppStore && !process.env.CSC_LINK;

/** @type {import('electron-builder').Configuration} */
export default {
  appId: isMacAppStore ? storeIdentity.macAppStore.applicationId : APP_ID,
  productName,
  extraMetadata: {
    version,
    productName,
    desktopName: productName,
    voicestudioDistribution: DISTRIBUTION_TARGET,
    voicestudioUpdateOwner: DISTRIBUTION_PROFILE.applicationUpdates,
    ...(DISTRIBUTION_TARGET === 'microsoft-store'
      ? { author: { name: storeIdentity.publisherLegalName, email: 'hi@voicestudio.sh' } }
      : {}),
  },
  directories: { output: 'release', buildResources: 'build' },
  artifactName: `${artifactPrefix}-\${version}-\${os}-\${arch}.\${ext}`,
  // The default FUSE2 runtime cannot start on distros without libfuse.so.2.
  // v26's pinned static runtime keeps AppImage mounting independent of FUSE2.
  toolsets: { appimage: '1.0.3' },
  files: ['out/**/*', 'package.json'],
  // The Python backend + engine sources ride along as plain resources (same as
  // the installer): the shell bootstraps a uv venv on first run.
  extraResources: [
    { from: cantonese ? 'build/icons/cantonese.png' : 'build/icons/icon.png', to: 'brand/icon.png' },
    { from: cantonese ? 'build/icons/cantonese.png' : 'build/icons/icon-macos.png', to: 'brand/icon-macos.png' },
    { from: 'build/icons/icon.ico', to: 'brand/icon.ico' },
    { from: cantonese ? 'build/icons/cantonese-32x32.png' : 'build/icons/32x32.png', to: 'brand/32x32.png' },
    { from: 'build/icons/trayTemplate.png', to: 'brand/trayTemplate.png' },
    {
      from: 'build/icons/trayRecordingTemplate.png',
      to: 'brand/trayRecordingTemplate.png',
    },
    {
      from: 'build/icons/tray-recording.png',
      to: 'brand/tray-recording.png',
    },
    {
      from: '../backend',
      to: 'backend',
      filter: ['**/*', '!**/__pycache__/**', '!**/*.pyc'],
    },
    {
      from: '../frontend/dist',
      to: 'frontend/dist',
      filter: ['**/*'],
    },
    ...(cantonese ? [] : [{
      from: '../omnivoice',
      to: 'omnivoice',
      filter: ['**/*', '!**/__pycache__/**', '!**/*.pyc'],
    }]),
    { from: '../pyproject.toml', to: 'pyproject.toml' },
    { from: '../uv.lock', to: 'uv.lock' },
    // Wheels for packages PyPI ships only as source; uv.lock points at them (#4253).
    { from: '../vendor/wheels', to: 'vendor/wheels', filter: ['*.whl', 'LICENSE-*.txt'] },
    { from: '../scripts/windows-rocm-recipe.json', to: 'scripts/windows-rocm-recipe.json' },
    { from: '../scripts/smoke_windows_rocm.py', to: 'scripts/smoke_windows_rocm.py' },
    { from: '../README.md', to: 'README.md' },
    { from: '../LICENSE', to: 'LICENSE' },
    { from: '../LICENSE-NOTICE.md', to: 'LICENSE-NOTICE.md' },
    { from: '../config/app.json', to: 'config/app.json' },
    { from: '../config/analytics.json', to: 'config/analytics.json' },
    { from: '../config/diagnostics.json', to: 'config/diagnostics.json' },
    { from: '../config/supermetry-app.generated.json', to: 'config/supermetry-app.generated.json' },
    { from: 'T3CODE-LICENSE.txt', to: 'electron/T3CODE-LICENSE.txt' },
    ...(!isMacAppStore ? bundledUvResources : []),
    ...bundledOmnivoiceTtsResources,
    ...(bundlesMasRuntime
      ? [
          { from: 'build/python-runtime', to: 'python-runtime' },
          { from: 'build/media-tools', to: 'media-tools' },
        ]
      : []),
  ],
  asar: true,
  afterPack: async (context) => {
    packageCantonese(context);
    await packageCli(context);
    await packageNativeHelper(context);
    finalizeOmnivoiceTts(context);
    // Before signing: a broken or escaping link fails here with its name.
    assertBundleSymlinks(context.appOutDir);
  },
  ...(DISTRIBUTION_TARGET === 'snap-store'
    ? { afterAllArtifactBuild: ({ artifactPaths }) => repairSnapArtifacts(artifactPaths) }
    : {}),
  win: {
    icon: 'build/icons/icon.ico',
    // The CLI matrix selects one architecture per runner and updater feed
    // (--x64 / --arm64); an unflagged local build uses the host's. Never pin
    // `arch` here: electron-builder unions it with the CLI flag, so
    // `--win --arm64` would also build x64 (tests/packaging-contract.mjs).
    target: ['nsis'],
  },
  nsis: {
    include: 'packaging/cli-installer.nsh',
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    perMachine: false,
  },
  mac: {
    icon: cantonese ? 'build/icons/cantonese.icns' : 'build/icons/icon.icns',
    entitlements: 'build/entitlements.mac.plist',
    entitlementsInherit: 'build/entitlements.mac.plist',
    // Keep unsigned artifact rehearsals at their existing signing defaults;
    // a Developer ID certificate and Apple credentials enable both together.
    hardenedRuntime: isMacAppStore ? false : notarizeMac,
    ...(adhocSignMac ? { identity: '-' } : {}),
    // Signs the bundled GGUF runtime and refreshes its checksum manifest
    // before the bundle seal (electron/omnivoice-tts-bundle.mjs).
    ...(bundlesMasRuntime ? { sign: signMasRuntime } : { sign: signMac }),
    notarize: notarizeMac,
    extendInfo: {
      NSMicrophoneUsageDescription: readFileSync(resolve(here, 'build/Info.plist'), 'utf8')
        .match(/<key>NSMicrophoneUsageDescription<\/key>\s*<string>([^<]+)<\/string>/)[1]
        .replaceAll('__APP_PRODUCT_NAME__', productName),
    },
    // The CLI matrix selects one architecture per runner and updater feed.
    target: isMacAppStore ? ['mas'] : ['dmg', 'zip'],
    category: 'public.app-category.productivity',
  },
  // The DMG install window (both architectures; the MAS target has no DMG).
  // The background is build/dmg/background.svg rendered by
  // `bun run dmg:background`. electron-builder sizes the window from the 1x
  // image (a background makes it ignore dmg.window); `window` repeats that
  // size and the icons sit on the drawn slots (tests/dmg-window.test.mjs).
  // The title drops the arch suffix electron-builder adds by default; the
  // file name still comes from artifactName.
  dmg: {
    title: '${productName} ${version}',
    background: cantonese ? 'build/dmg-background-cantonese.png' : 'build/dmg-background.png',
    window: cantonese ? { width: 760, height: 480 } : { width: 660, height: 440 },
    iconSize: cantonese ? 128 : 112,
    iconTextSize: cantonese ? 10 : 12,
    contents: [
      { x: cantonese ? 195 : 170, y: cantonese ? 166 : 160, type: 'file' },
      { x: cantonese ? 565 : 490, y: cantonese ? 166 : 160, type: 'link', path: '/Applications' },
    ],
  },
  mas: {
    entitlements: 'build/entitlements.mas.plist',
    entitlementsInherit: 'build/entitlements.mas.inherit.plist',
    ...(process.env.VOICESTUDIO_MAS_PROVISIONING_PROFILE
      ? { provisioningProfile: process.env.VOICESTUDIO_MAS_PROVISIONING_PROFILE }
      : {}),
  },
  linux: {
    // Linux targets rewrite ${arch} to x86_64/amd64; feeds use Node's x64.
    artifactName: `${artifactPrefix}-\${version}-linux-x64.\${ext}`,
    icon: 'build/icons/icon.png',
    syncDesktopName: true,
    target: packaging.linuxTargets,
    ...(packaging.linuxExecutableName ? { executableName: packaging.linuxExecutableName } : {}),
    category: 'Audio',
  },
  deb: {
    appArmorProfile: 'packaging/cli-apparmor-profile.tpl',
    // Generated on first read, so importing this config stays side-effect free.
    get afterInstall() {
      return debMaintainerScripts().afterInstall;
    },
    get afterRemove() {
      return debMaintainerScripts().afterRemove;
    },
  },
  ...(packaging.snapcraft ? { snapcraft: packaging.snapcraft } : {}),
  publish: packaging.publish,
};
