"""Build a narrow, inspectable kit and record its digest for the release job."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import argparse
import hashlib
import json
import os
import posixpath
import re
from tempfile import TemporaryDirectory

from notices import UPSTREAM, check_notices, documentation_root, source_notice

RUNTIME_NOTICE = re.compile(r"third-party/(?:NET/\d+\.\d+\.\d+/(?:LICENSE|THIRD-PARTY-NOTICES)\.TXT|WindowsDesktop/\d+\.\d+\.\d+/LICENSE)")


def windows_notices(inputs):
    # MSBuild can copy notices for several runtime versions from a warm NuGet
    # cache. Only the versions in this self-contained build may satisfy the gate.
    config = json.loads(inputs["OIRP.runtimeconfig.json"].read_text(encoding="utf-8-sig"))
    deps = json.loads(inputs["OIRP.deps.json"].read_text(encoding="utf-8-sig"))
    libraries = deps["libraries"]
    entries = config["runtimeOptions"]["includedFrameworks"]
    versions = {item["name"]: item["version"] for item in entries}
    if len(entries) != 2 or set(versions) != {"Microsoft.NETCore.App", "Microsoft.WindowsDesktop.App"}:
        raise ValueError("Review includedFrameworks and licences for this Windows build")
    runtime_packs = set()
    for name, version in versions.items():
        runtime = f"runtimepack.{name}.Runtime.win-x64/{version}"
        if not re.fullmatch(r"\d+\.\d+\.\d+", version) or runtime not in libraries:
            raise ValueError(f"Missing matching runtimepack for {name} {version}")
        runtime_packs.add(runtime)
    from windows_payload import verify_windows_payload
    verify_windows_payload(inputs, deps, runtime_packs)
    net = versions["Microsoft.NETCore.App"]
    desktop = versions["Microsoft.WindowsDesktop.App"]
    return {"third-party/WebView2/LICENSE.txt", "third-party/WebView2/NOTICE.txt",
            "third-party/System.Speech/THIRD-PARTY-NOTICES.TXT",
            "third-party/ProtectedData/THIRD-PARTY-NOTICES.TXT",
            f"third-party/NET/{net}/LICENSE.TXT", f"third-party/NET/{net}/THIRD-PARTY-NOTICES.TXT",
            f"third-party/WindowsDesktop/{desktop}/LICENSE"}


def desktop_bytes(source, name, names):
    data = source.read_bytes()
    # Keep binaries and the original Microsoft notices byte for byte.
    if name.startswith("third-party/") or source.suffix.lower() in {".exe", ".dll", ".png", ".icns"}:
        return data
    data = data.replace(b"\r\n", b"\n")
    repo = os.environ.get("GITHUB_REPOSITORY", "RC-9246/OIRP")
    if name == "NOTICE.md":
        data = source_notice(repo).lstrip().encode("utf-8") + b"\n" + data
    if not name.endswith(".md"):
        return data

    base = documentation_root(repo)

    def link(match):
        prefix, href = match.groups()
        dest, sep, anchor = href.partition("#")
        key = posixpath.normpath(posixpath.join(posixpath.dirname(name), dest))
        if key in names:
            return match.group()
        if key == "windows/README.md" and "Readme-Windows.md" in names:
            return prefix + posixpath.relpath("/OIRP/Readme-Windows.md", "/OIRP/" + posixpath.dirname(name)) + sep + anchor
        if key.startswith("../") or not key.endswith((".md", ".json", ".py", ".js", ".cjs", ".csproj", ".txt", ".yml", ".sh")):
            raise ValueError(f"Unresolved package link in {name}: {href}")
        target = base + key if base else posixpath.relpath("/OIRP-source/" + key, "/OIRP/" + posixpath.dirname(name))
        return prefix + target + sep + anchor

    # A local distributor extracts OIRP-source beside OIRP. Never silently
    # substitute a different revision from the public repository.
    if base:
        data = data.replace(b"https://github.com/RC-9246/OIRP/blob/main/", base.encode("ascii"))
        # Follow the hosting fork for general release links. Preserve historical
        # tag and commit URLs, which identify upstream artefacts.
        data = re.sub(rb'https://github\.com/RC-9246/OIRP/releases(?=[)"])',
                      f"https://github.com/{repo}/releases".encode("ascii"), data)
    return re.sub(r'(\]\(|(?:href|src)=")([A-Za-z0-9_.-][A-Za-z0-9_./#-]*)(?=[)"])',
                  link, data.decode("utf-8")).encode("utf-8")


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
    if path.suffix.lower() != ".dll":
        return False
    # A second pass matches every binary to the selected publish target.
    from windows_payload import SDK_DLLS
    return "webview" not in name.casefold() or name in SDK_DLLS

def files(platform):
    common = ["LICENSE", "NOTICE.md", "README.md", "SECURITY.md", "README.zh-CN.md", "CHANGELOG.md",
              "docs/distribution.md", "docs/dependencies.md", "docs/authoring.md", "docs/manual-grades.md",
              "docs/library.md", "docs/paper-pdf.md", *UPSTREAM]
    common.extend(f"docs/images/{name}.png" for name in ("icon", "home", "reading", "writing", "speaking", "library", "editor", "manual-review"))
    for name in common:
        yield Path(name), name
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
    check_notices()
    if platform != "web":
        return archive_files(platform, folder, list(files(platform)), Path.cwd())
    # Pages assembles all *.txt files here. An unreviewed file would also be
    # included in the published site. The Pages workflow runs this gate first.
    if {p.as_posix() for p in Path("licenses").glob("*.txt")} != UPSTREAM.keys():
        raise ValueError("Review the Web licence list before publication")
    # Generate a clean web directory from reviewed sources, never a developer's
    # server directory, and include the same public site as GitHub Pages.
    import sys
    sys.dont_write_bytecode = True
    from pages import build
    with TemporaryDirectory(prefix="oirp-web-kit-") as temp:
        root = Path(temp).resolve() / "site"
        build(os.environ.get("GITHUB_REPOSITORY", "RC-9246/OIRP"), root)
        hashes = {p.relative_to(root).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
                  for p in sorted(root.rglob("*")) if p.is_file()}
        launcher = Path(__file__).with_name("serve_kit.py").read_text(encoding="utf-8")
        marker = "FILES = {}  # replaces at build time"
        if launcher.count(marker) != 1:
            raise ValueError("Missing kit file manifest")
        (root / "serve.py").write_text(
            launcher.replace(marker, "FILES = " + json.dumps(hashes, indent=4, sort_keys=True)),
            encoding="utf-8", newline="\n")
        (root / "START.txt").write_text(
            "Open a terminal in this OIRP folder. 在解压后的 OIRP 文件夹打开终端。\n\n"
            "  macOS / Linux     python3 -I serve.py\n"
            "  Windows           py -3 -I serve.py\n\n"
            "Open http://127.0.0.1:8765/app/ and wait for App cached. Ctrl+C stops the server.\n"
            "To upgrade, finish your exam and close all OIRP tabs. Stop the old server, extract the new\n"
            "kit to a fresh folder and run its launcher. Use the same browser profile and address.\n"
            "If the old version opens first, wait for the update, close all OIRP tabs and reopen.\n"
            "Keep personal files elsewhere. Do not clear site data.\n\n"
            "在浏览器打开上述网址，等待缓存完成。按 Ctrl+C 停止服务。\n"
            "升级前先完成考试并关闭全部 OIRP 标签页，停止旧服务。将新包解压到新目录并运行其中的启动脚本。\n"
            "沿用同一浏览器配置和网址。若首次打开仍显示旧版，等更新就绪后关闭全部 OIRP 标签页再打开。\n"
            "私人文件请另存。请勿清除网站数据。\n", encoding="utf-8", newline="\n")
        sources = [(p, p.relative_to(root).as_posix()) for p in sorted(root.rglob('*')) if p.is_file()]
        return archive_files(platform, folder, sources, root)

def archive_files(platform, folder, sources, root):
    # Windows runners can enter a temp directory through its short (8.3) name.
    # Resolve both sides before testing containment. Still reject file symlinks.
    root = root.resolve(strict=True)
    folder.mkdir(exist_ok=True, parents=True)
    archive = folder / f"OIRP-{platform}.zip"
    names = set()
    inputs = {name: source for source, name in sources}
    required = {"web/index.html", "tools/listening.json", "LICENSE", "NOTICE.md", *UPSTREAM}
    if platform == "web":
        required = {"app/index.html", "app/manifest.webmanifest", "app/sw.js", "app/host.js",
                    "START.txt", "serve.py", "app/licences.txt", "index.html", "app/web-dialogue.js", "app/pcm-worker.js"}
    if platform == "windows-x64":
        required.update({"OIRP.exe", "OIRP.dll", "OIRP.runtimeconfig.json", "OIRP.deps.json"})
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
    # The PDF worker is loaded only when an author opens a local document.
    for prefix in ("web/", "app/"):
        if prefix + "paper-pdf.js" in inputs:
            required.update(prefix + f"paper-pdf-data{i}.js" for i in (0, 1))
    if required - inputs.keys():
        raise ValueError(f"Missing packaged assets {sorted(required - inputs.keys())}")
    if platform == "windows-x64":
        if "web/library.js" in inputs:
            from verify_windows_icons import verify
            verify(inputs["OIRP.exe"], Path("windows/OIRP.ico"))
        notices = windows_notices(inputs)
        for name in sorted(notices):
            if name not in inputs or not inputs[name].read_bytes().strip():
                raise ValueError(f"Missing or blank third-party notice {name}")
        for name in list(inputs):
            if name.startswith("third-party/") and name not in notices:
                if not RUNTIME_NOTICE.fullmatch(name):
                    raise ValueError(f"Unexpected release input {name}")
                del inputs[name]
    with ZipFile(archive, "w") as kit:
        for name, source in sorted(inputs.items()):
            info = ZipInfo(f"OIRP/{name}")
            info.create_system = 3
            info.external_attr = (0o100755 if source.suffix in {".sh", ".command", ".exe"} else 0o100644) << 16
            info.compress_type = ZIP_DEFLATED
            kit.writestr(info, source.read_bytes() if platform == "web" else desktop_bytes(source, name, inputs))
    if archive.stat().st_size > 150 * 1024 * 1024:
        raise ValueError("Investigate unexpectedly large package before publication")
    with ZipFile(archive) as kit:
        if kit.testzip() is not None:
            raise ValueError("ZIP checksum failed")
        if platform == "windows-x64":
            from windows_payload import check_sdk_bytes, reviewed_sdk
            check_sdk_bytes(lambda name: kit.read("OIRP/" + name), reviewed_sdk())
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    entry = f"{digest}  {archive.name}\n"
    archive.with_suffix(".zip.sha256").write_bytes(entry.encode("ascii"))
    print(entry, end="")
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as summary:
            summary.write(f"### {archive.name}\n\nSHA-256 `{digest}`\n\n{len(inputs)} files. ZIP integrity check passed.\n")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("platform", choices=["windows-x64", "macOS-arm64", "web"])
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    pack(args.platform, args.folder)
