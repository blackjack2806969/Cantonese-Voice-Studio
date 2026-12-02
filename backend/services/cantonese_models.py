"""Read-only model discovery for the Cantonese desktop. Downloads use HF_HUB_CACHE."""
import json
import os
from pathlib import Path

from services.hf_revisions import installed_revision, revision_for
from services.model_catalogue import (
    CANTONESE_REFERENCE_ASR_REPO, _hub_cache_roots, _repo_dir_name,
    catalogue_entry, snapshot_is_complete,
)

# Upstream multilingual Whisper checkpoints with runtimes already in this bundle.
_REFERENCE_MODELS = (
    ("mlx-community/whisper-large-v3-mlx", "mlx-whisper"),
    ("mlx-community/whisper-large-v3-turbo", "mlx-whisper"),
    ("openai/whisper-large-v3", "pytorch-whisper"),
    ("openai/whisper-large-v3-turbo", "pytorch-whisper"),
    ("Systran/faster-whisper-large-v3", "faster-whisper"),
    ("deepdml/faster-whisper-large-v3-turbo-ct2", "faster-whisper"),
    ("Systran/faster-whisper-medium", "faster-whisper"),
    ("Systran/faster-whisper-small", "faster-whisper"),
    (CANTONESE_REFERENCE_ASR_REPO, "pytorch-whisper"),
)


def shared_library() -> str | None:
    return os.environ.get("VOICESTUDIO_SHARED_MODEL_LIBRARY") or None


def _shared_roots() -> list[Path]:
    from core.user_env import get_user_env

    home = Path.home()
    support = home / "Library" / "Application Support"
    bases = [Path(path).expanduser() for path in (
        shared_library(), os.environ.get("VOICESTUDIO_OMNIVOICE_LEGACY_CACHE"),
    ) if path]
    bases.append(Path(os.environ.get("VOICESTUDIO_LEGACY_XDG_CACHE") or home / ".cache") / "huggingface")
    bases.append(home / ".cache" / "huggingface")
    for name in ("VoiceStudio", "OmniVoice", "com.debpalash.omnivoice-studio", "com.voicestudio.desktop"):
        base = support / name
        bases.extend([base / "models", base / "runtime" / "models", base / "hf_cache"])
        try:
            location = json.loads((base / "runtime-location.json").read_text())
            root = location.get("root") if isinstance(location, dict) and location.get("scoped") else None
            if isinstance(root, str) and Path(root).is_absolute():
                bases.append(Path(root) / "models")
        except (OSError, ValueError):
            pass
    try:
        upstream_cache = get_user_env("OMNIVOICE_CACHE_DIR", str(home / ".config/omnivoice/env"))
        if upstream_cache and (path := Path(upstream_cache).expanduser()).is_absolute():
            bases.append(path)
    except (OSError, UnicodeError, RuntimeError):
        pass
    return list(dict.fromkeys(root for base in bases for root in (
        base, base / "hub", base / "models", base / "models" / "hub", base / "runtime" / "models",
    )))


def _snapshot(repo: str, roots: list[Path], required: tuple[str, ...] = ()) -> str | None:
    model = catalogue_entry(repo)
    if required:
        model = {**model, "required_files": required}
    for root in roots:
        directory = root / _repo_dir_name(repo) / "snapshots"
        try:
            revisions = sorted(path.name for path in directory.iterdir() if path.is_dir())
        except OSError:
            continue
        for revision in dict.fromkeys((installed_revision(repo, str(root)), revision_for(repo), *reversed(revisions))):
            if revision:
                path = directory / revision
                if path.is_dir() and snapshot_is_complete(model, str(path)):
                    return str(path)
    return None


def omnivoice_snapshot() -> str | None:
    return _snapshot("k2-fsa/OmniVoice", [*_shared_roots(), *map(Path, _hub_cache_roots())])


def whisper_snapshots() -> list[tuple[str, str, str, bool]]:
    """Installed repo, engine, directory and shared status in preference order."""
    from core.device_caps import mlx_supported

    mlx = mlx_supported()[0]
    shared = _shared_roots()
    private = list(map(Path, _hub_cache_roots()))
    result = []
    seen = set()
    for is_shared, roots in ((True, shared), (False, private)):
        for repo, engine in _REFERENCE_MODELS:
            if repo in seen or engine == "mlx-whisper" and not mlx:
                continue
            if engine == "mlx-whisper":
                path = _snapshot(repo, roots, ("config.json", "weights.safetensors")) or _snapshot(
                    repo, roots, ("config.json", "weights.npz"),
                )
            elif engine == "faster-whisper":
                path = _snapshot(repo, roots, ("config.json", "model.bin", "tokenizer.json"))
            elif repo == CANTONESE_REFERENCE_ASR_REPO:
                path = _snapshot(repo, roots)
            else:
                path = _snapshot(repo, roots, (
                    "config.json", "model.safetensors", "preprocessor_config.json", "tokenizer.json",
                ))
            if path:
                seen.add(repo)
                result.append((repo, engine, path, is_shared))
    return result
