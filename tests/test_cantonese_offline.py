import os
from pathlib import Path
import subprocess
import sys


def test_packaged_backend_resolves_the_downloaders_data_directory(tmp_path):
    private = tmp_path / 'private'
    private.mkdir()
    alias = tmp_path / 'alias'
    alias.symlink_to(private, target_is_directory=True)
    env = {
        **os.environ,
        'VOICESTUDIO_CANTONESE_BUNDLED': '1',
        'OMNIVOICE_DATA_DIR': str(alias),
        'PYTHONPATH': str(Path(__file__).resolve().parents[1] / 'backend'),
    }
    result = subprocess.check_output([sys.executable, '-c', 'from core.config import DATA_DIR; print(DATA_DIR)'],
                                     env=env, text=True, timeout=10)
    assert result.strip() == str(private.resolve())


def test_real_socket_boundary_in_child():
    code = '''
import os, socket
from core.offline import install
install()
assert os.environ['HF_HUB_OFFLINE'] == '1'
with socket.socket() as server:
    server.bind(('127.0.0.1', 0)); server.listen()
    with socket.create_connection(server.getsockname(), timeout=1):
        peer, _ = server.accept(); peer.close()
for action in [lambda: socket.getaddrinfo('example.com', 443),
               lambda: socket.create_connection(('1.1.1.1', 443), timeout=.1),
               lambda: socket.socket(socket.AF_INET, socket.SOCK_DGRAM).sendto(b'x', ('1.1.1.1', 53))]:
    try: action()
    except PermissionError: pass
    else: raise AssertionError('External network was not blocked')
'''
    env = {**os.environ, 'PYTHONPATH': str(Path(__file__).resolve().parents[1] / 'backend')}
    subprocess.run([sys.executable, '-c', code], env=env, check=True, timeout=10)


def test_bundled_runtime_uses_offline_policy_without_store_sidecar_restriction():
    import importlib.util
    script = Path(__file__).resolve().parents[1] / 'scripts/stage_mas_python.py'
    spec = importlib.util.spec_from_file_location('cantonese_runtime_stage', script)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    assert '_voicestudio_bundled_code' in module.runtime_customization()
    fork = module.runtime_customization(cantonese=True)
    assert fork == 'from _voicestudio_offline import install\ninstall()\n'


def test_offline_synthesis_does_not_download_optional_watermark(monkeypatch):
    import torch
    from services import watermark
    monkeypatch.setenv('HF_HUB_OFFLINE', '1')
    monkeypatch.setattr(watermark, '_generator', None)
    monkeypatch.setattr(watermark, 'is_enabled', lambda: True)
    monkeypatch.setattr(watermark, '_check_available', lambda: True)
    monkeypatch.setattr(watermark, '_generator_checkpoint_cached', lambda: False)
    loads = []
    def unexpected_load():
        loads.append(True)
        raise AssertionError('Missing optional weights must never trigger a download.')
    monkeypatch.setattr(watermark, '_get_generator', unexpected_load)
    source = torch.zeros(1, 24000)
    assert watermark.mark_synthetic(source, 24000, context='test.offline') is source
    assert not loads


def test_omnivoice_reuses_original_hub_snapshot_only_when_complete(monkeypatch, tmp_path):
    repo = "k2-fsa/OmniVoice"
    cache = tmp_path / ".cache" / "huggingface" / "hub" / "models--k2-fsa--OmniVoice"
    rev = "b" * 40
    (cache / "refs").mkdir(parents=True)
    (cache / "refs" / "main").write_text(rev)
    snapshot = cache / "snapshots" / rev
    monkeypatch.setenv("HOME", str(tmp_path))
    monkeypatch.setenv("HF_HUB_CACHE", str(tmp_path / "new-empty-cache"))
    monkeypatch.setenv("VOICESTUDIO_CANTONESE_OFFLINE", "1")
    monkeypatch.setenv("OMNIVOICE_MODEL", "someone/other-model")
    from services.model_catalogue import catalogue_entry
    from services.omnivoice_checkpoint import installed_omnivoice_checkpoint, resolve_omnivoice_checkpoint

    for name in catalogue_entry(repo)["required_files"]:
        if name == "audio_tokenizer/model.safetensors":
            continue
        path = snapshot / name
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("wb") as output:
            output.truncate(5 * 1024 * 1024 if path.suffix == ".safetensors" else 1)
    assert not installed_omnivoice_checkpoint()
    assert resolve_omnivoice_checkpoint() == repo
    with (snapshot / "audio_tokenizer/model.safetensors").open("wb") as output:
        output.truncate(5 * 1024 * 1024)
    assert resolve_omnivoice_checkpoint() == str(snapshot)


def test_reference_whisper_only_uses_its_complete_local_snapshot(monkeypatch, tmp_path):
    from services import asr_backend, tts_backend
    from services.hf_revisions import revision_for
    from services.model_catalogue import CANTONESE_REFERENCE_ASR_REPO, catalogue_entry

    repo = CANTONESE_REFERENCE_ASR_REPO
    monkeypatch.setenv("VOICESTUDIO_CANTONESE_OFFLINE", "1")
    monkeypatch.setenv("HF_HUB_CACHE", str(tmp_path))
    monkeypatch.setenv("OMNIVOICE_ASR_BACKEND", "openai-compat-asr")
    snapshot = tmp_path / f"models--{repo.replace('/', '--')}" / "snapshots" / revision_for(repo)
    snapshot.mkdir(parents=True)
    with (snapshot / "model.safetensors").open("wb") as weights:
        weights.truncate(5 * 1024 * 1024)
    assert not asr_backend.reference_asr_installed()
    assert asr_backend._discover_reference_candidates() == []
    assert asr_backend._installed_reference_fallbacks([]) == []
    assert tts_backend._reference_asr_identity() == "none"

    for name in catalogue_entry(repo)["required_files"]:
        if name != "model.safetensors":
            (snapshot / name).write_text("config")
    assert asr_backend.reference_asr_installed()
    assert tts_backend._reference_asr_identity() == str(snapshot)
    recognizer, = asr_backend._discover_reference_candidates()
    assert isinstance(recognizer, asr_backend.PyTorchWhisperBackend)
    assert recognizer._resolved_model_name() == str(snapshot)


def test_shared_voice_studio_library_is_read_only_and_preferred(monkeypatch, tmp_path):
    from api.routers.setup.models import list_models
    from services.asr_backend import FasterWhisperBackend, _discover_reference_candidates, backend_model_repos, transcribe_reference
    from services.cantonese_models import omnivoice_snapshot, whisper_snapshots
    from services.model_catalogue import CANTONESE_REFERENCE_ASR_REPO, catalogue_entry

    support = tmp_path / "Library" / "Application Support" / "VoiceStudio"
    managed = support / "runtime" / "models"
    private = tmp_path / "private"
    selected = tmp_path / "manual" / "hub"
    monkeypatch.setenv("HOME", str(tmp_path))
    monkeypatch.setenv("HF_HUB_CACHE", str(private))
    monkeypatch.setenv("VOICESTUDIO_CANTONESE_OFFLINE", "1")
    repo = "Systran/faster-whisper-large-v3"

    def cached(library, key, files):
        directory = library / f"models--{key.replace('/', '--')}"
        snapshot = directory / "snapshots" / ("e" * 40)
        for file in files:
            dest = snapshot / file
            dest.parent.mkdir(parents=True, exist_ok=True)
            if dest.suffix in {".bin", ".safetensors"}:
                blob = directory / "blobs" / file.replace("/", "-")
                blob.parent.mkdir(exist_ok=True)
                with blob.open("wb") as output:
                    output.truncate(5 * 1024 * 1024)
                dest.symlink_to(os.path.relpath(blob, dest.parent))
            else:
                dest.write_text("{}")
        return snapshot

    fallback = cached(private, CANTONESE_REFERENCE_ASR_REPO, catalogue_entry(CANTONESE_REFERENCE_ASR_REPO)["required_files"])
    omni = cached(managed, "k2-fsa/OmniVoice", catalogue_entry("k2-fsa/OmniVoice")["required_files"])
    faster = cached(selected, repo, ["model.bin", "config.json", "tokenizer.json"])
    assert omnivoice_snapshot() == str(omni)
    assert whisper_snapshots()[0][2] == str(fallback)
    monkeypatch.setenv("VOICESTUDIO_SHARED_MODEL_LIBRARY", str(selected.parent))

    def metadata():
        return {path: (path.lstat().st_size, path.lstat().st_mtime_ns, path.lstat().st_ino)
                for root in (support, selected) for path in root.rglob('*')}

    original = metadata()
    assert whisper_snapshots()[0] == (repo, "faster-whisper", str(faster), True)
    assert backend_model_repos(_discover_reference_candidates()[0]) == [repo]

    def transcribe(self, path, *, language=None, word_timestamps=True):
        assert language == "yue" and not word_timestamps
        return {"text": "你好。See you tomorrow."}

    monkeypatch.setattr(FasterWhisperBackend, "transcribe", transcribe)
    assert transcribe_reference(str(tmp_path / "reference.wav")) == "你好。See you tomorrow."
    catalogue = list_models()
    assert catalogue["shared_library"] == str(selected.parent)
    assert catalogue["models"][1]["shared_read_only"]
    assert not (private / omni.parent.parent.name).exists()
    assert not (private / faster.parent.parent.name).exists()
    assert metadata() == original
