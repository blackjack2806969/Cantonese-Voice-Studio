# Corresponding source for distributed builds

These snapshots contain the application source and build instructions for the corresponding macOS installers. The project’s development branch is [`main`](https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/main). Older installers may have been withdrawn. Their corresponding source is still available below.

| Build | Complete corresponding source |
| --- | --- |
| [v0.4.10](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.4.10) | [Source and build files](https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/cantonese-macos-0.4.10) · [Packaged ARM64 acceptance and upgrade](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46935458042) |
| [v0.4.8](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.4.8) | [Source and build files](https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/cantonese-macos-0.4.8) · [ARM64 acceptance](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46836389001) |
| [v0.4.2](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.4.2) | [Source and build files](https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/cantonese-macos-0.4.2) · [ARM64 native drag acceptance](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46285889031) |
| [v0.4.1](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.4.1) | [Source and build files](https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/cantonese-macos-0.4.1) · [ARM64 acceptance](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46246604014) · [Mounted Finder screenshot](screenshots/installer-v0.4.1.png) |
| [v0.4.0](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.4.0) | [Source and build files for the corrected installers](https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/6098c8dcc2eb03cfad08b6c3508b8232f8d4e36d) ([clean-install CI](https://github.com/blackjack2806969/Cantonese-Voice-Studio/actions/runs/46222953645)) · [Original v0.4.0 source](https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/bd8287a53045e7ae51b293c68437be8d9ac8173d) · [Corrected DMG layout source](https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/4aabe6da33a1bb963c7d6e73b8fce8c9996c8696) · [Mounted Finder screenshot](screenshots/installer-v0.4.0.png) |
| [v0.3.1](https://github.com/blackjack2806969/Cantonese-Voice-Studio/releases/tag/cantonese-macos-0.3.1) | [Source tree and build files](https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/ecd042cf826a5da108318442afc3f4880f6b6f61) |
| v0.3.0 | [Source tree and build files](https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/f2cbaa00b72af2df3fc6dd00ec16f31d124de6a0) |
| v0.2.0 | [Source tree and build files](https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/aa9624c1e64f7db4e1d5419ff8c0eb5bc14bda49) |
| v0.5.9-beta.9-tts.6 | [Source tree and build files](https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/ef1628e3d66994049cd82aca44290677386f7686) |
| v0.1.0 Cantonese MVP | [Source tree and build files](https://github.com/blackjack2806969/Cantonese-Voice-Studio/tree/85823f70f0903c4bf81b4e2dbc65f7ab1e66887d) |

To fetch the exact v0.4.2 source, including submodules:

```sh
git clone https://github.com/blackjack2806969/Cantonese-Voice-Studio.git
git -C Cantonese-Voice-Studio checkout cantonese-macos-0.4.2
git -C Cantonese-Voice-Studio submodule update --init --recursive
```

[AGPL-3.0](../LICENSE) · [Copyright and third-party notices](../LICENSE-NOTICE.md)
