# Cantonese Voice Studio development status

Updated: 2026-11-30. Deadline: 2026-11-30.

## Baseline
- Upstream: debpalash/VoiceStudio @ 29ca59dcd, Electron + FastAPI.
- Branch: cantonese-offline. Original history and AGPL-3.0 license retained.
- Official Ponytail instructions persisted in AGENTS.md; official review skill installed locally.
- Existing code includes voice import, local profiles, MLX TTS, speed, preview, exports and ARM64 packaging.
- Development host: Linux x86_64. Real TTS and installer checks also ran on GitHub macOS ARM64. Physical Mac testing remains open.
- Initial fork creation returned HTTP 403. On recheck, blackjack2806969/VoiceStudio exists as a fork and grants push permission; publishing is now proceeding.

## Current milestone
The v0.4.0 Multiple Takes candidate passed ARM64 CI and awaits physical acceptance.

## Remaining acceptance gates
- Real Hong Kong Cantonese and mixed English listening evaluation on an M1 Ultra.
- Install the downloaded ARM64 artifact on a physical Mac and exercise the offline workflow.
- Optional duration editing, alignment and selected-segment regeneration are outside the first milestone.

## Implemented — editor milestone
- Existing Electron Tools UI: waveform, zoom/scroll, manual selection, F0 in Hz,
  six relative Cantonese contours, semitone shifts, draggable/numeric pitch points.
- Praat PSOLA with immutable source, detected-unvoiced preservation, fades,
  before/after playback, WAV export, undo and last-project restoration.
- Bounded WAV/MP3/M4A import, local UUID storage, JSON recipes and existing native API access checks.
- Existing Clone defaults to Cantonese; CosyVoice v3 now receives an explicit
  Hong Kong Cantonese/English instruction in both existing adapter paths.
- English and Traditional Chinese editor strings; other locales use English for this new panel.
- Model choice: CosyVoice 3 (Apache-2.0-labelled upstream weights), CPU fallback on Mac.
  MLX Cantonese inference is not verified; OmniVoice non-commercial weights are not the default.
- Ponytail review recorded in docs/cantonese-review.md.

## Implemented — offline/deployment milestone
- Python loopback-only audit policy; forced HF offline; telemetry disabled.
- Electron external renderer request blocking; no cloud account startup or updates.
- macOS network sandbox for backend and native audio workers, inherited by their children.
- Manual ARM64 GitHub Actions workflow bundles existing Python/ffmpeg and uploads DMG/ZIP.
- Separate model-provisioning command reuses the existing CosyVoice installer.
- Installation/limitations documented in docs/cantonese-offline.md.

## Evidence so far
- Real speech sample: requested +2 semitones, measured median +2.003 semitones.
- DSP checks include all six preset directions, speaker-relative ranges, exact
  outside-region samples, detected-unvoiced samples, manual anchors and silence rejection.
- API tests exercise actual ffmpeg WAV/MP3/M4A decode and exported audio F0.
- Electron production build, TypeScript checks and locale checks passed on Linux.
- Dedicated UI tests cover import, tone edit, undo, export and failed import.
- Current focused result: 52 Python tests, 60 Electron tests and 330 locale/CJK checks passed; production build and type/locale checks passed.
- Full-suite results, physical Mac tests and production Cantonese listening validation are not claimed.

## Acceptance work still required (priority order)
1. Provision CosyVoice on M1 Ultra and test real cloning, Cantonese lexical tones,
   mixed-English text, speed, profile persistence and offline restart. Real offline CosyVoice synthesis passed on GitHub ARM64; M1 Ultra listening/performance remain untested.
2. Measure latency/RAM and evaluate an existing MLX/Metal Cantonese-capable engine
   only if its support and licence can be substantiated. Do not promise acceleration.
3. Review the upstream model-component licences before commercial redistribution.
4. Optional duration/segment regeneration, alignment and pronunciation detection
   stay outside the initial milestone. No RVC, singing or DAW work.

## Final review corrections
- Refuse external or pre-existing backend attachment in offline mode; only the
  app-owned child may become ready. Dedicated Electron data folder and port 3920
  avoid sharing preferences with an upstream installation.
- Existing bundled-runtime staging unconditionally activated the App Store
  code policy in sitecustomize. Added a build-time Cantonese variant that activates
  the offline network policy instead, allowing the prepared CosyVoice sidecar.

## ARM64 CI and browser evidence
- Fork push succeeded after the connector installation was granted repository access.
- First ARM64 run: https://github.com/blackjack2806969/VoiceStudio/actions/runs/45942272650
- Python/runtime/media staging succeeded and all 52 focused Python tests passed
  on GitHub's macos-15 ARM64 runner. This is CI evidence, not physical M1 Ultra testing.
- OS sandbox parsing rejected literal loopback IP patterns; corrected to macOS's
  supported `localhost:*` pattern and queued a new build.
- Linux Chromium against the actual Praat API passed real speech upload, pointer
  selection, pitch-point drag, render/export, exact undo and Traditional Chinese restore.
  Screenshots and an edited WAV are under artifacts/cantonese (untracked test artifacts).
- Real-speech +2-semitone edit: median per-frame formant change F1 4.32%, F2 1.73%,
  F3 1.11% for the test selection. This supports envelope preservation for this
  fixture only; it is not an accent or perceptual-quality guarantee.

## Follow-up validation
- Second ARM64 run (45942624693) passed the 52 Python tests, actual OS sandbox
  checks and native helper compilation. Frontend test failed waiting for a
  mocked Response/Blob; its fetch mock now returns the expected async blob contract.
  The separate real Chromium/API test exercises actual binary WAV transport.
- CosyVoice previously discarded speed. Both existing adapters now pass validated
  0.5–2.0 speed to upstream inference; regression failed before and passes after.
- Removed the paid/cloud support shortcut from Clone and the workspace header.
- Added a separate real-model ARM64 smoke workflow using the existing installer
  and public upstream reference, with synthesis under the offline OS sandbox.
  It checks voiced audio and the duration change at 1.25×; result pending.
- Real-model run 45945374738 installed CosyVoice and public weights on ARM64.
  Its smoke script then failed on the app's language-map import, before inference;
  corrected the script's source root path. This is not a model synthesis pass.
- Removed first-run online model setup gating and renderer analytics/cloud-sync
  hooks. Pitch editing can open with no TTS weights installed. Added a packaged
  launcher test that reuses the verified real browser audio-edit flow.
- Follow-up checks: 58 Python tests, 77 backend-gate frontend tests, typecheck and
  real Chromium/Praat edit/export/undo/Traditional Chinese flow passed on Linux.
- Third packaging run (45945374495) compiled both UIs and native helpers, then
  failed signing the bundled Python tree with EMFILE. Pinned a minimal Bun patch
  to make the existing osx-sign walker sequential and reused the existing bundled
  runtime signer to refresh signed-file manifests. A 128-open-file-limit regression
  reproduces the original failure and passes with the patch.
- Browser smoke now decodes and plays both before/after audio and verifies that
  playback time advances; passed on Linux Chromium against the real local API.

## Real offline Cantonese synthesis — passed
- Run: https://github.com/blackjack2806969/VoiceStudio/actions/runs/45945764393
- Existing CosyVoice installer provisioned pinned source and weights on macos-15 ARM64.
  Synthesis then ran under the OS offline sandbox with a public upstream reference.
- Mixed text: 聽日開 meeting，記得帶 laptop。我哋九點見。
- 1×: 4.84 s, median F0 253.18 Hz; 1.25×: 3.86 s, median F0 250.31 Hz.
  Cold run including loading took 247.6 s; second run 65.7 s on the CI runner.
  These are not M1 Ultra timings or perceptual Cantonese/cloning-quality scores.
- Downloaded WAVs and metrics: artifacts/cantonese/tts (ignored local evidence).
- Applied the real pitch editor to the generated Cantonese: requested +2 semitones,
  measured +2.026; samples outside the selected syllable remained exactly unchanged.
- Optional AudioSeal attempted to fetch absent weights; the offline policy blocked
  it and audio generation succeeded. Added a cache check so absent optional weights
  no longer trigger that attempt. Watermark/offline checks: 24 passed, 2 optional skips.
- Run 45946571487 verified signing and exposed the packaged Chromium sandbox conflict.


## Packaged Electron sandbox fix
- Run 45946571487 reached packaged startup. Chromium GPU and network processes
  failed to initialize their Seatbelt profiles after inheriting the launcher profile.
- Moved the OS network profile to native worker launches and enabled Chromium's
  renderer sandbox using the same preload bridge built as CommonJS. Main-process
  online browser, repair, update-list and setup paths are blocked in offline mode.
- The package smoke test checks Chromium sandbox preferences, external IP request
  rejection, actual audio edit and playback, and the exported WAV header.


## macOS ARM64 installer acceptance passed
- GitHub Actions run [45952519707](https://github.com/blackjack2806969/VoiceStudio/actions/runs/45952519707) verified commit `85823f70f` on macos-15 ARM64.
- 59 Python tests and 4 selected Electron tests passed. The OS profile allowed loopback and denied external TCP in the worker and an inherited native child.
- The packaged app launched with Chromium renderer sandboxing enabled, rejected external Chromium requests, and reached the managed loopback backend. The app imported speech, edited a pitch point, rendered with Praat, advanced both playback clocks, exported a nonempty RIFF/WAVE file, undid the edit and reopened the project in Traditional Chinese.
- The playback test now waits for the edited audio source to replace the original blob before measuring progress.
- The [installer artifact](https://github.com/blackjack2806969/VoiceStudio/actions/runs/45952519707/artifacts/15177723043) contains the DMG and app ZIP with 14-day retention. [Test evidence](https://github.com/blackjack2806969/VoiceStudio/actions/runs/45952519707/artifacts/15178047423) contains the exported WAV and screenshots.
- The CI smoke test launches the built app bundle. Physical M1 Ultra testing and installation from a downloaded or quarantined DMG remain open. The artifacts use ad-hoc signing.

## Clone readiness and installer follow-up

A physical Mac user reported an indefinitely loading Clone page. The old gate
waited without a deadline for the full engine inventory and model catalogue.
Its recovery tried to download within the backend network sandbox. A runtime
marker alone could also mark a CosyVoice sidecar available before weights were
complete.

The packaged app checks the pinned CosyVoice runtime and complete local weights
without probing unrelated TTS engines or waiting on the model catalogue. Engine
and catalogue requests have deadlines. Clone shows a download action when it
cannot synthesize. Explicit confirmation starts a separate, fixed-purpose
installer using the existing pinned provisioning recipe. The backend retains
its offline profile and port 3920. The ARM64 workflow now tests the packaged
Clone UI before and after provisioning, real TTS and the existing pitch workflow.

The packaged run 45965307281 opened Clone with no weights, completed the online
installer and restarted its backend, then failed to see the installed engine.
The Mac test data folder could be addressed through both `/var` and `/private/var`.
The installer saved the canonical path but the backend compared it to an alias
and treated its managed checkout as external. The packaged backend now
canonicalizes that same data path before restoring preferences. A local symlink
regression passed. [Run 45969948061](https://github.com/blackjack2806969/VoiceStudio/actions/runs/45969948061)
passed at `ef1628e3d` and published the ARM64 DMG and app ZIP.
[Download the Clone fix](https://github.com/blackjack2806969/VoiceStudio/releases/tag/cantonese-macos-0.5.9-beta.9-tts.6).
The packaged tests covered a fresh data directory, the download action, real
CosyVoice installation, backend restart on port 3920, local Cantonese synthesis,
Praat editing, both playbacks, WAV export, undo and Traditional Chinese reopen.
The installer took about 3m45s and the first synthesis and save took about 5m34s
on the hosted ARM64 runner. [WAV and screenshot evidence](https://github.com/blackjack2806969/VoiceStudio/actions/runs/45969948061/artifacts/15185952535).
This follow-up has been tested on hosted macOS ARM64. Retesting on the user's
physical Mac remains open.

## OmniVoice-only installer

- The Cantonese distribution pins the bundled upstream `k2-fsa/OmniVoice`
  engine, keeps its Apple Silicon MPS route and reuses complete HF snapshots,
  including the original app's cache. Existing recordings and edit projects
  keep their data paths.
- Clone offers the upstream model downloader through the confirmed,
  download-only Electron worker and shows progress and retry guidance.
  Inference, recording and pitch editing keep the existing loopback-only
  macOS worker profile. Clone discloses the non-commercial weights and
  separate audio-tokenizer terms and uses upstream licence acknowledgement.
- The release workflow runs the fresh install, restart with a reused upstream
  cache, offline mixed-language clone and pitch editing in packaged Electron.
  Physical M1 Ultra verification remains pending.
- Ponytail review kept the upstream model loader, downloader and licence gate.
  The only connected process handles the pinned public model download. The
  fork's engine registry exposes OmniVoice only and performs no other TTS
  availability checks.
- [ARM64 run 45981656040](https://github.com/blackjack2806969/VoiceStudio/actions/runs/45981656040)
  passed the packaged tests. Clone opened without weights, downloaded OmniVoice,
  reopened using the original cache path and generated a mixed Cantonese–English
  take with the local reference voice. The same packaged app passed speech
  import, manual F0 editing, before/after playback, undo and WAV export.
  [Screenshots and WAV files](https://github.com/blackjack2806969/VoiceStudio/actions/runs/45981656040/artifacts/15190228799)
  are retained as CI evidence.
- [Release cantonese-macos-0.2.0](https://github.com/blackjack2806969/VoiceStudio/releases/tag/cantonese-macos-0.2.0)
  contains the ARM64 DMG and app ZIP from that run. Prior releases remain
  available. Packages use ad-hoc signing. The CI run does not establish MPS
  performance or pronunciation quality on a physical M1 Ultra.

## Focused voice production workspace

- The Cantonese installer shows Clone, Cantonese Pitch Editor, Saved Voices,
  History and Settings. The settings pages cover app preferences, OmniVoice,
  storage and logs. The full upstream workspaces remain in the source tree.
- Edit Pitch opens the selected generated WAV through the existing local import
  and project APIs. The existing take remains available in History. Earlier
  projects outside the focused History view keep their files.
- Packaged acceptance covers both handoffs, the exact navigation in English and
  Traditional Chinese, model setup and reuse, and the existing audio tests.
- Local type checking, locale validation and 130 targeted Electron tests
  passed. The candidate is tagged `cantonese-macos-0.3.0`.
- The original `cantonese-macos-0.3.0` candidate remains at `f2cbaa00b`.
  After Actions was re-enabled, the [ARM64 build](https://github.com/blackjack2806969/VoiceStudio/actions/runs/46125002742)
  produced the DMG and app ZIP. The acceptance branch changed only test and
  release automation.
- [Packaged ARM64 acceptance](https://github.com/blackjack2806969/VoiceStudio/actions/runs/46126680909)
  installed from that DMG and passed OmniVoice download and cache reuse,
  offline synthesis, direct pitch handoff from Clone and History, manual
  pitch editing, playback, undo, WAV export and both locales.
- [Release v0.3.0](https://github.com/blackjack2806969/VoiceStudio/releases/tag/cantonese-macos-0.3.0)
  includes the verified ARM64 DMG, app ZIP and actual CI screenshots of all
  five workspaces. The app uses ad-hoc signing. Physical Mac testing remains
  pending.

## v0.3.1 Cantonese branding

- The macOS app, menu, About panel, window and installer use Cantonese Voice
  Studio. The fork's CAN Edition SVG matches the original blob
  `b30ba4289b840561d25825610e57442f92b48cc6`. The generated ICNS and PNGs
  are scoped to the Cantonese distribution. Upstream licence notices ship
  unmodified.
- [ARM64 CI](https://github.com/blackjack2806969/VoiceStudio/actions/runs/46128615288)
  installed the app from the DMG and verified the Finder metadata, icons,
  menu, window title, `com.voicestudio.desktop` bundle ID and existing
  Application Support directory. OmniVoice cache reuse, offline synthesis,
  pitch editing, playback, undo and export also passed.
- [Release v0.3.1](https://github.com/blackjack2806969/VoiceStudio/releases/tag/cantonese-macos-0.3.1)
  contains the branded ARM64 DMG and app ZIP. The package uses ad-hoc signing.
  Physical Mac testing remains pending.

## v0.4.0 candidate — Multiple Takes

- Clone defaults to one take. Select three or five to generate sequential local
  OmniVoice takes with distinct seeds and the same captured inputs and settings.
- Each completed take supports playback, WAV export and Edit Pitch in Clone and
  is saved to History. Cancelling or failing a batch leaves its completed takes
  available. The app reuses the existing model and offline restrictions.
- 99 focused Electron tests and 24 Python regressions passed. Cancellation and
  partial failure were tested with controlled generation responses. Cancellation
  drops waiting takes and aborts the renderer request. Inference already running
  in the backend may take time to finish.
- [ARM64 CI](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46156322338)
  installed from the DMG and generated 1, 3 and 5 takes offline using the reused
  OmniVoice cache. The 3- and 5-take runs shared the warm model. CI verified unique
  seeds, History entries, playback, WAV export and independent Edit Pitch handoffs.
  The [CI artifact](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46156322338/artifacts/15268750036)
  contains the DMG and app ZIP.
- Physical M1 Ultra acceptance still needs an offline install and restart with
  existing data, Cantonese and mixed-language listening checks, and a real save
  dialog.

## v0.4.0 OmniVoice installation correction

- A physical Mac installation reported `ModuleNotFoundError: No module named
  'omnivoice'` and did not offer model setup. The updated installer places the
  OmniVoice package in the private Python runtime used by the backend and its
  MPS worker. Runtime import and weight completeness are checked independently.
- Clone gates synthesis on both checks and offers the existing consent-based
  downloader when weights are missing. Settings → Models reports status and
  shares download progress with Clone. Complete existing caches remain usable.
- The packaged test launches the app from the DMG with a fresh home and a
  system-only PATH. It checks the isolated runtime import, missing-model gate,
  explicit installation, cache reuse and offline synthesis.

- [Clean-install ARM64 CI](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46222953645)
  passed with no model cache or development Python. It verified the bundled
  runtime, the model download and Settings progress, cache reuse, offline
  Cantonese–English synthesis, Multiple Takes and pitch editing. Physical
  confirmation of the correction is pending.

## Optional local reference transcription

- Clone uses the upstream PyTorch Whisper reference path with a pinned
  Cantonese-tuned Whisper small checkpoint. Settings → Models offers the
  explicit download. The backend opens complete local snapshots and the
  transcript remains editable. OmniVoice remains the only TTS engine.
- Stock Whisper small replaced the Cantonese words with phonetic Latin text
  in the mixed-language sample. The selected checkpoint preserved both scripts
  in the local test, with a Cantonese recognition error that can be edited.
- [Clean-install ARM64 CI](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46232506143)
  passed the complete flow in the app installed from the DMG. Settings installed
  Whisper, Clone imported a mixed-language WAV with no transcript, and the
  editable transcript saved with the profile. OmniVoice generated a new WAV
  offline using that profile. Pitch editing and WAV export also passed. Physical
  M1 Ultra testing remains pending.

## v0.4.1 — shared model library

- Settings → Models detects complete compatible Hugging Face snapshots in the
  original VoiceStudio library and standard caches, and accepts an explicit
  model library folder. Shared snapshots are opened in place. Only the private
  Cantonese app cache is a download destination. The bundled runtime and app
  settings, database, saved voices and history use separate locations.
- Clone uses the existing local Whisper reference pipeline, preferring
  compatible shared checkpoints. Cantonese-tuned Whisper small is optional
  when no compatible local ASR model is installed. The transcript stays editable.
- General multilingual Whisper checkpoints receive a Cantonese language hint.
  On a recorded code-switching sample, reused Whisper large-v3 Turbo recognised
  Chinese text and the spoken English word while paraphrasing some Cantonese
  wording. Short synthetic references can still be romanised.
- [ARM64 acceptance](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46246604014)
  passed with the app installed from the DMG into `/Applications`. The app
  started with a clean home and no development Python on its PATH. It read
  existing-format OmniVoice and Whisper weights in place, transcribed a
  recorded bilingual clip without a supplied transcript, and cloned Cantonese
  speech with external connections blocked. The manual library selection and
  shared-file inventory checks passed, as did Multiple Takes, History, pitch
  editing, playback, undo and WAV export.
- The [v0.4.1 pre-release](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.4.1)
  uses the DMG and ZIP from that run. The
  [mounted Finder screenshot](https://github.com/blackjack2806969/Cantonese-Voice-Studio/blob/main/docs/screenshots/installer-v0.4.1.png)
  shows the actual installer. Physical M1 Ultra testing remains pending.

## v0.4.2 — native WAV drag export

- Clone, individual takes, History and the Pitch Editor offer a native WAV
  drag handle. The main process stages the existing WAV bytes in a persistent
  Drag Exports folder outside audio retention, then starts an Electron file drag.
- [Packaged ARM64 acceptance](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46285889031)
  verified native drops from Clone, History, every batch take and an edited
  Pitch Editor take into a separate AppKit receiver. The WAVs matched the
  regular exports byte for byte and remained on disk after the app quit.
  Direct Finder and individual DAW testing are pending.
- [v0.4.2 pre-release](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.4.2)
  uses the tested DMG and ZIP. v0.4.1 is available as a fallback.

## v0.4.4 — three-column Clone workspace

- Saved voice selection and management on the left, script and reference audio
  in the center, and recent history and generated takes on the right.
- The sidebar uses the existing voice picker and retains saved sort preferences.
  The default dark workspace uses a violet accent and respects custom palettes.
- The existing reference upload and recorder stay available after choosing a
  voice. The transcript can collapse, and an uploaded reference can be used
  immediately or saved as a profile. Existing playback, WAV export, native WAV
  dragging and Edit Pitch are available from the results column.
- Packaged acceptance checks cover column order, retained inputs, collapsing the
  editable transcript and completing the offline workflow from the workspace.
  Physical Mac layout, microphone recording and external audio drops are pending.
- Electron type checking, locale checks, the Cantonese renderer build and 228
  focused regression tests passed locally. A Chromium fixture exercised the 960
  and 1280 pixel layouts, three-take generation controls, the dark Orchid palette
  and retention of the script after voice selection and reference replacement.
- The [ARM64 build](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46417247128)
  produced the DMG and ZIP. The [installed-app retest](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46423173995)
  reused the build and passed the three-column and input-retention assertions,
  offline synthesis of 1, 3 and 5 takes, local reference transcription, playback,
  WAV export, native drag-out and Pitch Editor checks.
- The [v0.4.4 pre-release](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.4.4)
  includes the tested DMG, ZIP and a screenshot of the installed app. The
  initial v0.4.3 candidate was superseded before publication. The
  [v0.4.2 release](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.4.2)
  remains available.

## v0.4.5 — reference controls

- Clone removes the upload and microphone controls after loading a reference.
  Clear restores those controls and drops the old transcript while preserving
  the script and generation settings.
- The [tagged ARM64 workflow](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46437587874)
  builds the installer, tests reference selection and clearing in the installed
  app, and publishes the assets after acceptance. v0.4.4 remains the fallback.
- Two hosted ARM64 attempts ended before checkout because no runner was
  available. The v0.4.5 tag is pushed and publication is pending.

## v0.4.7 — backend responsiveness candidate

- Physical M1 Ultra evidence on 30 November reported stalls of 5.1–15.6 s.
  Shared-library MLX Whisper transcribed successfully, OmniVoice loaded its
  weights, and four renders completed (15.65 s cold, 3.02/2.84/2.80 s warm).
  The prior day's runtime and ASR errors were not reproduced by those traces.
- Database initialization, the macOS quarantine subprocess and the generation
  runtime/weight probes now run on the existing asyncio executor. The readiness
  route already uses FastAPI's thread pool, profile reconciliation has a
  background worker, and reference inference already uses the guarded ASR
  executor. The OmniVoice sidecar remains isolated.
- Clone distinguishes checking, busy and timed-out requests from an explicit
  unavailable runtime response. Failed checks resume polling, including after
  previously successful checks. The 15-second deadline is unchanged.
- Health misses for a live managed child keep it under observation without
  restarting it. Explicit Restart and shared-library changes can restart it.
  The supplied excerpts do not establish the trigger for each startup or the
  stall stack frames. Physical Mac acceptance remains pending.
- Targeted renderer/supervisor tests, type checking and locale checks passed.
  Packaged CI adds bounded health checks during generation and transcription.
- All seven offline-policy tests passed locally with loopback socket access.
  All 14 startup reconciliation tests passed locally in deferred-startup mode.
- The migration task retains the data-directory lease through shutdown. The
  earlier v0.4.6 candidate was superseded before publication.
- [macOS ARM64 CI](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46449336862) checks the installed DMG before publication.
- Local validation also passed 261 focused Electron tests, TypeScript and locale
  checks, and an isolated check that startup cancellation leaves a blocked
  migration joinable.
- Both the macOS 15 and [macOS 26 ARM64 run](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46452373090)
  ended before checkout because GitHub could not assign a hosted runner.
  Packaged validation and v0.4.7 publication are pending. The v0.4.5 retry
  encountered the same capacity limit. v0.4.4 remains the working fallback.

## v0.4.8 — startup candidate

- The experimental v0.4.7 installer was published after runner capacity recovered.
  Its packaged launch passed, but later synthesis exceeded the hosted runner's
  MPS memory limit. A physical M1 Ultra then reported a slow window and over
  200 seconds on the startup screen. Those are separate observations.
- A fail-before/pass-after supervisor test reproduced false progress: repeated
  startup /health access logs extended a stationary launch beyond its budget.
  Those lines no longer extend the budget or crowd out diagnostic evidence.
  The screen shows marked backend startup phases and can copy a fresh local
  diagnostic before the workspace opens. Failed launches remain retryable.
- Bundled GUI launches defer terminal link/profile setup until the window is
  ready to show. The package smoke records renderer and backend-health times.
  Offline policy, migration ownership and OmniVoice readiness retries remain.
- Linux fixture timings: v0.4.4 DB initialization took 477 ms on clean data and
  9 ms on relaunch. v0.4.7 took 18 ms on the same v0.4.4 data and 12 ms on
  relaunch. These are DB timings only. The physical hang and time to first
  window have not been reproduced; no claim of M1 Ultra acceptance.
- 151 focused Electron and 25 Python tests passed, along with TypeScript and
  locale checks. The ARM64 candidate must retain the full QA gate, including
  startup, TTS and ASR. v0.4.4 remains the working fallback.
- UI audit found a clean worktree before the log-viewer follow-up and no stashed
  work. The v0.4.7 tag added the completed Reference Audio controls and
  readiness UI. The Clone workspace is mounted behind BackendGate, so these
  components do not run while the initial startup gate holds the workspace.
- Clone's Show log action opens the existing local Logs viewer and Copy visible
  log control in place. Startup Copy Diagnostics remains available before
  readiness. The packaged smoke exercises the viewer and native clipboard.

## v0.4.10 — collapsible Saved Voices candidate

- Based on the v0.4.8 application at `addb5dc499`. The Cantonese Clone Saved
  Voices panel defaults to expanded and can collapse to a 40 px rail. Clone
  remembers the preference locally. The central workspace gains that space and
  the History width stays fixed. The Pitch Editor and its tests match v0.4.8.
- The macOS acceptance harness retains bounded shutdown and the full workflow
  gates. It now checks the rail, layout, navigation and restart persistence,
  voice selection, reference and transcript retention, and toggling mid-batch.
- TypeScript, locale checks and the Electron build passed. 106 focused UI tests
  and six shutdown tests passed. An actual Linux Electron window with a local
  fixture backend verified both widths (960 and 1280 px), English and
  Traditional Chinese keyboard controls, restart persistence, unchanged Clone
  inputs and completion of a three-take run while toggling.
- Expanded and collapsed screenshots were captured from that Electron window.
  Packaged macOS ARM64 and physical Mac acceptance are pending. No installer
  was published.

### v0.4.10 macOS ARM64 release

- The original ARM64 build from `a3254c83c` passed runtime, audio, offline and
  frontend build gates and uploaded both installers. Its installed-app test
  reached the renderer at 4.57 s and backend readiness at 16.22 s, then
  failed on the test's synchronous clipboard read. The same harness error
  had been fixed for the successful v0.4.8 retest. Bounded cleanup completed.
- [Packaged ARM64 retest](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46935458042)
  reused the digest-verified original installers with the proven clipboard
  test fix. Cold renderer load was 3.25 s and backend readiness was 10.78 s.
  The same runner's v0.4.8-to-v0.4.10 upgrade check measured 2.60 to 2.78 s
  for renderer load and 2.70 to 3.09 s for readiness. It preserved a saved
  voice, transcript and draft written by the packaged v0.4.8 app.
- CI passed shutdown and repeated launch, the Saved Voices rail, offline TTS
  and STT, the existing Pitch Editor, and native WAV drag-out and export.
  Both public installer URLs passed HTTP range probes.
- [v0.4.10 pre-release](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.4.10)
  includes the DMG, ZIP and two packaged screenshots. Physical M1 Ultra
  acceptance remains pending. [v0.4.8](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.4.8)
  remains the stable fallback.

## v0.4.11 — Clear History

- Based on the released v0.4.10 application (`a3254c83c`). Clone and the
  full History page share one Clear history action. The confirmation keeps
  starred takes by default and applies to the full generation history.
- Deleted WAVs are limited to unreferenced history audio after the SQLite
  commit. The action preserves saved voice references, exported audio and
  files still used by retained takes or saved projects.
- The experimental networking work stays on its separate diagnostic branch.
  The company-network issue remains unresolved.
- Local checks passed 70 Python and 106 Electron tests, plus TypeScript,
  locale checks and the Electron build. The [original ARM64 run](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/47151648210)
  built both installers and passed offline STT, TTS, Pitch Editor and
  native export checks. Clear History removed the expected database rows.
  A previously played WAV still returned HTTP 200 in the harness, which
  could not establish whether the file remained on disk.
- The [ARM64 retest](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/47184227656)
  was configured to reuse the same installers and check the actual WAV paths.
  GitHub cancelled it before allocating a runner. The job annotation reads
  “The job was not acquired by Runner of type hosted even after multiple
  attempts” and identifies macOS ARM64 capacity constraints.
- [Retest attempt 3](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/47184227656/attempts/3)
  passed packaged acceptance and the v0.4.10 upgrade. The stable
  [v0.4.11 release](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.4.11)
  uses the original verified DMG and ZIP from source commit `96aaf0aa4`,
  which is contained in main. Anonymous checks confirmed GitHub marks it
  Latest and serves both installer URLs. Physical Mac acceptance remains
  unverified.
