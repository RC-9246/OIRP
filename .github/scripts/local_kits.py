"""Produce matching local source, offline Web and Apple silicon kits from HEAD."""
import argparse
import hashlib
import os
from pathlib import Path, PurePosixPath
import stat
import subprocess
import sys
import tempfile
import zipfile


def build(destination):
    destination = destination.absolute()
    if destination.exists() or destination.is_symlink():
        raise FileExistsError("Choose a new output directory")
    if os.environ.get("GITHUB_SHA") or os.environ.get("OIRP_LOCAL_SOURCE"):
        raise ValueError("Run local packaging outside hosted or nested builds")
    root = Path(__file__).resolve().parents[2]
    git = ["git", "-C", str(root)]
    if Path(subprocess.check_output(git + ["rev-parse", "--show-toplevel"], text=True).strip()).resolve() != root:
        raise ValueError("Run from the OIRP Git checkout")
    commit = subprocess.check_output(git + ["rev-parse", "HEAD"], text=True).strip()
    if subprocess.run(git + ["diff", "--quiet", commit, "--"]).returncode:
        raise ValueError("Commit or set aside changes to tracked files first")
    # Build *from* the source ZIP. Extra files in the checkout (voices, drafts,
    # personal settings and untracked assets) are never read by either packer.
    with tempfile.TemporaryDirectory(dir=destination.parent, prefix="oirp-preview-") as folder:
        stage = Path(folder).resolve()
        kits = stage / "kits"
        kits.mkdir()
        archive = kits / "OIRP-source.zip"
        subprocess.run(git + ["archive", "--format=zip", "--prefix=OIRP-source/",
                              "--output", str(archive), commit], check=True, env=dict(os.environ, TZ="UTC"))
        with zipfile.ZipFile(archive) as z:
            if z.comment.decode("ascii") != commit or z.testzip() is not None:
                raise ValueError("Unexpected source archive")
            for item in z.infolist():
                name = PurePosixPath(item.filename)
                if (not name.parts or name.parts[0] != "OIRP-source" or ".." in name.parts
                        or "\\" in item.filename or stat.S_ISLNK(item.external_attr >> 16)):
                    raise ValueError("Unexpected source entry")
            z.extractall(stage)
        digest = hashlib.sha256(archive.read_bytes()).hexdigest()
        archive.with_suffix(".zip.sha256").write_bytes(f"{digest}  {archive.name}\n".encode("ascii"))
        env = dict(os.environ, OIRP_LOCAL_SOURCE=f"{commit}:{digest}", PYTHONDONTWRITEBYTECODE="1")
        for platform in ("web", "macOS-arm64"):
            subprocess.run([sys.executable, ".github/scripts/kit.py", platform, str(kits)],
                           cwd=stage / "OIRP-source", env=env, check=True)
            with zipfile.ZipFile(kits / f"OIRP-{platform}.zip") as kit:
                name = "app/licences.txt" if platform == "web" else "NOTICE.md"
                if f"OIRP-source.zip · Git {commit} · SHA-256 {digest}" not in kit.read("OIRP/" + name).decode():
                    raise ValueError("Missing source identification")
        kits.rename(destination)
        print(f"{commit}  Git\n{digest}  OIRP-source.zip")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("new_directory", type=Path)
    build(parser.parse_args().new_directory)
