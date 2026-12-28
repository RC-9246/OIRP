"""Shared controls for the offline licences and the corresponding source link."""
from pathlib import Path
import hashlib
import os
import re

# SHA-256 after normalising checkout line endings. When changing either port,
# review its upstream licence and NOTICE.md before updating these pins.
GPL = "3972dc9744f6499f0f9b2dbf76696f2ae7ad8af9b23dde66d6af86c9dfb36986"
UPSTREAM = {
    "licenses/OIRP-legacy-MIT.txt": "af3b3c421f4a637575adbaf3cf99b538172efafa9429ad05b204e967d7f7da45",
    "licenses/WebView2-exception.txt": "85ae71a1f452b54737396e9b4a53d4e76e271b9bd3350804ba1275b14f96f54e",
    "licenses/pdfjs-dist.txt": "0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594",
    "licenses/ielts-on-computer-MIT.txt": "f2e6ab23a677fe562bbee09b34f9f5746cda9d6588296cece95ab018c13ce8db",
    "licenses/ielts-studio-MIT.txt": "6b437c8b1df09a335234969ab51abcd2f7ba078082f59242f6c4fff1294ecf22",
}


def check_notices():
    root = Path.cwd().resolve()
    for name, digest in {"LICENSE": GPL, **UPSTREAM}.items():
        p = Path(name)
        if (p.is_symlink() or not p.is_file() or root not in p.resolve().parents
                or hashlib.sha256(p.read_bytes().replace(b"\r\n", b"\n")).hexdigest() != digest):
            raise ValueError(f"Missing or changed licence {name}")


def source_link(repo):
    # Only hosted builds have a verified checkout SHA. A local or modified
    # copy must not present main as the exact source of that copy.
    sha = os.environ.get("GITHUB_SHA", "")
    local = os.environ.get("OIRP_LOCAL_SOURCE", "")
    if local and (sha or not re.fullmatch("[a-f0-9]{40}:[a-f0-9]{64}", local)):
        raise ValueError("Invalid or conflicting build source reference")
    if not sha:
        return ""
    if not re.fullmatch("[a-f0-9]{40}", sha) or not re.fullmatch(r"[A-Za-z0-9_-]+/[A-Za-z0-9_.-]+", repo):
        raise ValueError("Invalid build source reference")
    return f"https://github.com/{repo}/archive/{sha}.zip"


def source_notice(repo):
    href = source_link(repo)
    if href:
        return "\n\n[Corresponding source and build scripts / 对应源码与构建脚本](" + href + ")\n"
    local = os.environ.get("OIRP_LOCAL_SOURCE", "")
    if local:
        commit, digest = local.split(":")
        return ("\n\nLocal source and build scripts / 本地对应源码与构建脚本\n\n"
                f"OIRP-source.zip · Git {commit} · SHA-256 {digest}\n")
    return ("\n\nLocal build without a recorded revision. Ask the distributor for its matching "
            "OIRP-source.zip including build scripts.\n"
            "本地构建未记录提交号。请向分发者索取包含构建脚本的对应 OIRP-source.zip。\n")


def documentation_root(repo):
    # Validate the owner and the full revision through the same gate as notices.
    if source_link(repo):
        return f"https://github.com/{repo}/blob/{os.environ['GITHUB_SHA']}/"
    return ""
