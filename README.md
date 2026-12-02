<div align="center">
  <img src="docs/logo-can.svg" alt="Cantonese Voice Studio CAN logo" width="112" height="112" />
  <h1>Cantonese Voice Studio</h1>
  <p><strong>Privacy-first Cantonese voice cloning, multiple takes and tone correction for Apple Silicon Macs</strong></p>
  <p><strong>English</strong> · <a href="README.zh-HK.md">繁體中文（香港）</a></p>
  <p><a href="https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/download/cantonese-macos-0.4.10/Cantonese-Voice-Studio-0.4.10-mac-arm64.dmg"><strong>Download v0.4.10 DMG</strong></a> · <a href="https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/download/cantonese-macos-0.4.10/Cantonese-Voice-Studio-0.4.10-mac-arm64.zip">ZIP</a> · <a href="https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.4.10">Pre-release notes</a> · <a href="https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/cantonese-macos-0.4.10">Corresponding v0.4.10 source code</a></p>
</div>

This pre-release passed macOS ARM64 CI. Physical M1 Ultra acceptance is still pending. [v0.4.8 fallback](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.4.8)


New in v0.4.10: the Saved Voices sidebar in Clone can collapse and remembers its state. [Expanded screenshot](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/download/cantonese-macos-0.4.10/clone-saved-voices-expanded.png) · [Collapsed screenshot](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/download/cantonese-macos-0.4.10/clone-saved-voices-collapsed.png)

## Privacy and security

Scripts, reference recordings, saved voices and generated audio are processed on your Mac without uploading them to cloud AI services. Voice cloning, speech generation, pitch editing and export all run locally. The macOS sandbox restricts the backend and audio helpers to local connections. The app blocks external requests from the renderer and disables analytics and cloud accounts. Only the separate model downloader goes online after your confirmation. Once the weights are installed, you can work entirely offline. [Offline enforcement](https://github.com/blackjack2806969/Cantonese-Voice-Studio/blob/cantonese-macos-0.4.10/docs/cantonese-offline.md#offline-enforcement)

## Make and edit a take

1. Install the app from the DMG on an Apple Silicon Mac. The installer is ad-hoc signed and Apple notarization is pending.
2. Open **Clone** and review the OmniVoice model terms. The app reuses compatible OmniVoice and Whisper weights from VoiceStudio or Hugging Face caches. Under **Settings → Models**, you can also choose a shared library folder. Download OmniVoice (about 2.4 GiB) if its weights are missing. The Pitch Editor works without model weights. [Installation and offline model setup](https://github.com/blackjack2806969/Cantonese-Voice-Studio/blob/cantonese-macos-0.4.10/docs/cantonese-offline.md)
3. Import a clean 5–15 second reference recording with the speaker’s permission and leave the transcript blank to transcribe locally. You can edit it or type it yourself. When no compatible ASR model is available, **Settings → Models** offers Cantonese-tuned Whisper small (~1 GB). Choose Cantonese, enter your script (including English words where needed), set the speech speed and preview the take. You can save the voice for reuse.
4. From **Clone** or **History**, choose **Edit Pitch**. Select a syllable on the waveform and use a speaker-relative Cantonese tone preset (55, 25, 33, 21, 23 or 22), drag F0 points or shift by semitones. Compare before and after, undo as needed and export WAV. Edits preserve the original take.

On macOS, drag the WAV handle in **Clone**, **History** or the **Pitch Editor** into a native file drop target. The exported WAV remains in the app’s Drag Exports folder.

### Generate Multiple Takes

In **Clone**, choose 1, 3 or 5 takes (default: 1). OmniVoice generates variations of the same sentence sequentially, using the same voice and settings but a different random seed for each take. The loaded model is reused within the batch.

Compare pronunciation, rhythm and delivery, choose your preferred take, then fine-tune individual Cantonese tones in the Pitch Editor. Each completed take can be played, exported to WAV or opened for pitch editing independently. Completed takes are saved to History and remain available if you cancel or a later take fails. An inference already running may take time to finish after cancellation.

Multiple takes give you more choices; they do not guarantee better pronunciation and require additional generation time.

> [!TIP]
> Generate one complete Cantonese sentence or natural phrase at a time. Context helps OmniVoice produce natural pronunciation, rhythm and intonation.
>
> **Recommended:** Generate `聽日朝早九點要開會，記得準時返嚟。` as a single take.
>
> **Avoid:** If `開會` sounds wrong, do not generate `開會` on its own and splice it into the original recording. Isolated words may have different rhythm and intonation.
>
> **To correct it:** Regenerate the sentence using Multiple Takes, compare the results, and choose the take with the most natural pronunciation and tone. The Pitch Editor can be used for minor tonal adjustments, but its effectiveness may vary and it is not recommended as the primary method for correcting pronunciation errors.

## Screenshots

The Clone screenshot shows the take-count selector and completed takes from the [v0.4.0 macOS ARM64 packaged-app tests](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46156322338). The other four screenshots are from [v0.3.1 packaged-app tests](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46128615288).

### Clone

[![Clone workspace with the 1, 3 and 5 take selector and completed takes](docs/screenshots/ui-01-clone-v0.4.0.png)](docs/screenshots/ui-01-clone-v0.4.0.png)

### Cantonese Pitch Editor

[![Cantonese Pitch Editor](docs/screenshots/ui-02-cantonese-pitch-editor.png)](docs/screenshots/ui-02-cantonese-pitch-editor.png)

<details>
<summary>Saved Voices, History and Settings</summary>

[![Saved Voices](docs/screenshots/ui-03-saved-voices.png)](docs/screenshots/ui-03-saved-voices.png)

[![History](docs/screenshots/ui-04-history.png)](docs/screenshots/ui-04-history.png)

[![Settings](docs/screenshots/ui-05-settings.png)](docs/screenshots/ui-05-settings.png)

</details>

## Source, licence and credits

The complete application and build files live on [`main`](https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/main). Use the [release source index](docs/release-source.md) to find the exact source for each distributed build. [Upstream feature catalog](docs/feature-catalog.md) · [Contributor guide](.github/CONTRIBUTING.md#contribution-licensing)

- Cantonese Voice Studio is an independent fork of VoiceStudio, originally developed by Palash Debnath, Shimul Debnath and the VoiceStudio contributors. The application is licensed under AGPL-3.0-only. [Upstream VoiceStudio](https://github.com/debpalash/VoiceStudio) · [Licence](LICENSE) · [Copyright and notices](LICENSE-NOTICE.md)
- OmniVoice code is Apache-2.0. The pretrained weights are CC BY-NC and the audio tokenizer is subject to separate Higgs Audio 2 and Meta Llama 3 terms. [Model card](https://huggingface.co/k2-fsa/OmniVoice/blob/c5fdb5ccb189668d56333f77ba2629f4cd7535f4/README.md) · [Tokenizer terms](https://huggingface.co/k2-fsa/OmniVoice/blob/c5fdb5ccb189668d56333f77ba2629f4cd7535f4/audio_tokenizer/LICENSE)
- Pitch processing uses Praat through Parselmouth (GPL-3.0-or-later). [Parselmouth](https://github.com/YannickJadoul/Parselmouth) · [Third-party model credits](https://github.com/blackjack2806969/Cantonese-Voice-Studio/blob/cantonese-macos-0.4.10/docs/model-credits.md)
