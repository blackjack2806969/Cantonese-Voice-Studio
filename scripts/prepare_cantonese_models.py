"""Explicit model weight download. This process never runs inference."""
import argparse
import asyncio
from pathlib import Path
import site
import sys
import sysconfig


async def download(model="omnivoice"):
    from api.routers.setup import download as upstream
    from api.routers.setup.models import installed_snapshot_path
    from services.model_catalogue import CANTONESE_REFERENCE_ASR_REPO
    from services.omnivoice_checkpoint import installed_omnivoice_checkpoint

    repo = "k2-fsa/OmniVoice" if model == "omnivoice" else CANTONESE_REFERENCE_ASR_REPO

    def installed():
        return installed_omnivoice_checkpoint() if model == "omnivoice" else installed_snapshot_path(repo)

    if installed():
        return
    await upstream.start_model_install(upstream.InstallModelRequest(repo_id=repo), anonymous=True)
    job = upstream._install_tasks_by_repo[repo]
    while not job.done():
        for state in upstream.model_install_status()["jobs"]:
            total = state.get("total_bytes")
            percent = min(99, int(state.get("bytes_done", 0) * 100 / total)) if total else 0
            print(percent, flush=True)
        await asyncio.wait({job}, timeout=1)
    await job
    if not installed():
        failures = upstream.model_install_status()["jobs"]
        error = failures[0].get("error") if failures else None
        raise SystemExit(error or f"{model} download incomplete.")


if __name__ == "__main__":
    # The signed app uses -I -S to skip the inference-only sitecustomize hook.
    if sys.flags.no_site:
        site.addsitedir(sysconfig.get_path("purelib"))
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", nargs="?", default="omnivoice", choices=("omnivoice", "whisper-small"))
    asyncio.run(download(parser.parse_args().model))
