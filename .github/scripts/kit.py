"""Build a narrow, inspectable kit and record its digest for the release job."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import argparse
import hashlib
import os
import re
from tempfile import TemporaryDirectory

def windows_asset(name):
    """Accept runtime binaries, reviewed content and third-party notices only."""
    path = Path(name)
    if any(part.startswith(".") for part in path.parts):
        return False
    if name in {"OIRP.exe", "createdump.exe", "Readme-Windows.md",
                "OIRP.deps.json", "OIRP.runtimeconfig.json", "tools/listening.json"}:
        return True
    if name.startswith("third-party/"):
        return path.name.lower() in {"license", "license.txt", "notice.txt", "third-party-notices.txt"}
    if path.parent == Path("web"):
        return path.name == "index.html" or path.suffix in {".js", ".css", ".svg"}
    return path.suffix.lower() == ".dll"

def files(platform):
    common = ["LICENSE", "NOTICE.md", "README.md", "SECURITY.md"]
    common.extend(name for name in ("README.zh-CN.md", "CHANGELOG.md") if Path(name).is_file())
    for name in common:
        yield Path(name), name
    for source in sorted(Path("licenses").glob("*.txt")):
        yield source, source.as_posix()
    if platform == "macOS-arm64":
        # The install command uses only these sources. Voice output stays local.
        for name in ["Install-macOS.command", "tools/listening.json", "tools/listening.py",
                     "mac/build.sh", "mac/Info.plist", "web/index.html"]:
            yield Path(name), name
        for pattern in ["mac/*.swift", "macAssets/*.icns", "web/*.css", "web/*.js", "web/*.svg"]:
            for source in sorted(Path().glob(pattern)):
                yield source, source.as_posix()
    else:
        root = Path("dist/windows")
        for source in sorted(root.rglob("*")):
            if source.is_symlink():
                raise ValueError(f"Refusing symlink {source}")
            if source.is_file():
                name = source.relative_to(root).as_posix()
                if name in common or name.startswith("licenses/"):
                    continue
                if source.suffix.lower() in {".pdb", ".xml"}:
                    continue
                if not windows_asset(name):
                    raise ValueError(f"Unexpected release input {source}")
                yield source, name

def pack(platform, folder):
    if platform != "web":
        return archive_files(platform, folder, list(files(platform)), Path.cwd())
    # Generate a clean web directory from reviewed sources, never a developer's
    # server directory, and include the same public site as GitHub Pages.
    import sys
    sys.dont_write_bytecode = True
    from pages import build
    with TemporaryDirectory(prefix="oirp-web-kit-") as temp:
        root = Path(temp).resolve() / "site"
        build(os.environ.get("GITHUB_REPOSITORY", "RC-9246/OIRP"), root)
        (root / "START.txt").write_text(
            "Open a terminal in this OIRP folder and run\n\n"
            "  python3 -m http.server 8765 --bind 127.0.0.1\n\n"
            "On Windows, replace python3 with py. Then visit http://127.0.0.1:8765/app/\n"
            "Stop the server with Ctrl+C. Serve only this folder. Keep personal files elsewhere.\n"
            "Or serve the site directory over HTTPS. Direct file URLs do not support all features.\n\n"
            "在解压后的 OIRP 目录运行以上命令，用电脑浏览器打开上述网址。Windows 可将 python3 换成 py。\n"
            "请勿在此目录保存私人试卷、录音或密钥。使用 Ctrl+C 停止服务。\n",
            encoding="utf-8")
        sources = [(p, p.relative_to(root).as_posix()) for p in sorted(root.rglob('*')) if p.is_file()]
        return archive_files(platform, folder, sources, root)

def archive_files(platform, folder, sources, root):
    # Windows runners can enter a temp directory through its short (8.3) name.
    # Resolve both sides before testing containment. Still reject file symlinks.
    root = root.resolve(strict=True)
    folder.mkdir(exist_ok=True, parents=True)
    archive = folder / f"OIRP-{platform}.zip"
    names = set()
    exact = {name for source, name in sources}
    required = {"web/index.html", "tools/listening.json"}
    if platform == "web":
        required = {"app/index.html", "app/manifest.webmanifest", "app/sw.js", "app/host.js",
                    "app/licences.txt", "index.html", "app/web-dialogue.js", "app/pcm-worker.js"}
    if platform == "windows-x64":
        required.update({"OIRP.exe", "OIRP.dll", "OIRP.runtimeconfig.json", "OIRP.deps.json",
                         "third-party/WebView2/LICENSE.txt", "third-party/WebView2/NOTICE.txt"})
    for source, name in sources:
        if not source.is_file() or source.is_symlink() or root not in source.resolve().parents:
            raise ValueError(f"Missing or unsafe release input {source}")
        if name.casefold() in names:
            raise ValueError(f"Duplicate asset {name}")
        names.add(name.casefold())
        if name == "web/index.html":
            entry = source.read_text(encoding="utf-8")
            for asset in re.findall(r'<(?:script|link)\b[^>]*(?:src|href)="([^"]+)"', entry):
                required.add("web/" + asset)
        elif name.startswith("web/") and name.endswith(".css"):
            css = source.read_text(encoding="utf-8")
            for asset in re.findall(r"""url\(\s*['"]?([a-zA-Z0-9_.-]+)['"]?\s*\)""", css):
                required.add("web/" + asset)
    if required - exact:
        raise ValueError(f"Missing packaged assets {sorted(required - exact)}")
    if platform != "web" and not any(name.startswith("licenses/") for name in names):
        raise ValueError("Upstream licenses missing")
    with ZipFile(archive, "w") as kit:
        for source, name in sources:
            info = ZipInfo(f"OIRP/{name}")
            info.create_system = 3
            info.external_attr = (0o100755 if source.suffix in {".sh", ".command", ".exe"} else 0o100644) << 16
            info.compress_type = ZIP_DEFLATED
            kit.writestr(info, source.read_bytes())
    if archive.stat().st_size > 150 * 1024 * 1024:
        raise ValueError("Investigate unexpectedly large package before publication")
    with ZipFile(archive) as kit:
        if kit.testzip() is not None:
            raise ValueError("ZIP checksum failed")
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    entry = f"{digest}  {archive.name}\n"
    archive.with_suffix(".zip.sha256").write_bytes(entry.encode("ascii"))
    print(entry, end="")
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as summary:
            summary.write(f"### {archive.name}\n\nSHA-256 `{digest}`\n\n{len(names)} files. ZIP integrity check passed.\n")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("platform", choices=["windows-x64", "macOS-arm64", "web"])
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    pack(args.platform, args.folder)
