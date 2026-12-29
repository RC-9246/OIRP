"""Build a static Pages site and a relocatable, offline-capable /app/ bundle."""
from pathlib import Path
import base64
import hashlib
import json
import re
import sys

from notices import UPSTREAM, check_notices, documentation_root, source_link, source_notice


def read_file(path):
    path = Path(path)
    if path.is_symlink() or not path.is_file() or Path.cwd().resolve(strict=True) not in path.resolve().parents:
        raise ValueError(f"Expected a regular source file inside the project: {path}")
    data = path.read_bytes()
    # A Windows checkout can have CRLF. Keep the published UTF-8 bytes,
    # licence text and cache revision identical across checkout platforms.
    return data if path.suffix.lower() == ".png" else data.replace(b"\r\n", b"\n")


def read_text(path):
    return read_file(path).decode('utf-8')


def swap(text, anchor, replacement):
    if text.count(anchor) != 1:
        raise ValueError(f"Desktop shell no longer contains a unique {anchor!r}")
    return text.replace(anchor, replacement)


def web_shell():
    source = read_text("web/index.html")
    source = swap(source, "connect-src 'none'",
                  "connect-src 'self' https: http://localhost:* http://127.0.0.1:*; "
                  "manifest-src 'self'")
    source = swap(source, "</head>", """<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#0e5752">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon.png" type="image/png">
<link rel="apple-touch-icon" href="icon.png">
<link rel="stylesheet" href="pwa.css">
</head>""")
    source = swap(source, '<title>OIRP ·', '<title>OIRP Web Alpha ·')
    before_ui = ('web-dialogue.js', 'speech-tracks.js', 'host.js', 'ui.js')
    source = swap(source, '<script src="ui.js"></script>',
                  '\n'.join(f'<script src="{name}"></script>' for name in before_ui))
    source = swap(source, "</body>", '<script src="pwa.js"></script>\n</body>')
    # The Web client has ordered dependencies. Download them concurrently
    # without changing the desktop loader or running the modules out of order.
    source = source.replace('<script src="', '<script defer src="')
    return swap(source, '<div class="opening">OIRP · Opening your local test…</div>',
                """<div class="opening"><div class="launch-card">
    <strong>OIRP · Web Alpha</strong>
    <p id="startup-pending" role="status">Opening your local test… <span lang="zh-CN">正在打开本机试卷…</span></p>
    <div id="startup-failed" role="alert" hidden>
      <h1>Some test files did not load.</h1>
      <p lang="zh-CN">考试文件未完整加载。</p>
      <p>A timed test already in progress will keep its original deadline.</p>
      <p lang="zh-CN">进行中的考试仍按原定时间结束。</p>
    </div>
    <p>Check your connection and <a href="index.html">try again</a>.</p>
    <p lang="zh-CN">请检查网络连接后<a href="index.html">重试</a>。</p>
    <small>Independent, unofficial practice simulator · <span lang="zh-CN">独立非官方练习工具</span></small>
    </div></div>""")


def pin_entry(html, assets):
    # Pin initial script and stylesheet responses too. Otherwise a stale
    # HTTP 200 could mix two deployments before the worker takes control.
    def pin(match):
        tag, name = match.group(0), match.group(1)
        digest = base64.b64encode(hashlib.sha256(assets[name]).digest()).decode('ascii')
        return tag[:-1] + f' integrity="sha256-{digest}">'
    return re.sub(r'<(?:script defer src|link rel="stylesheet" href)="([^"]+)">', pin, html)


def application(repo):
    # Copy only reviewed static file types from the immediate desktop web directory.
    # No content from nested user folders or system voice renders is considered.
    assets = {p.name: read_file(p) for p in sorted(Path('web').iterdir())
              if re.fullmatch(r'[A-Za-z0-9_][A-Za-z0-9_.-]*\.(?:js|css|svg)', p.name)}
    for name in ('host.js', 'speech-tracks.js', 'pcm-worker.js'):
        assets[name] = read_file('browser/' + name)
    for name in ('pwa.js', 'pwa.css', 'icon.png'):
        assets[name] = read_file('site/' + name)
    # Keep the native entry points untouched. Only the last deferred Web
    # script starts the coordinator, once all of its dependencies are ready.
    assets['app.js'] = b"globalThis.oirpStartWeb = () => {\n" + assets['app.js'] + b"\n};\n"
    shell = web_shell()
    styles = re.findall(r'<link rel="stylesheet" href="([^"]+)">', shell)
    startup = swap(read_text('browser/startup.js'), '/*OIRP_STYLES*/ []', json.dumps(styles))
    assets['pwa.js'] = startup.encode('utf-8') + b"\n" + assets['pwa.js']
    source = json.loads(read_text('tools/listening.json'))
    if not isinstance(source, list) or len(source) != 4:
        raise ValueError("Expected four listening scripts")
    dialogue = json.dumps(source, ensure_ascii=True, separators=(',', ':')).replace('<', '\\u003c')
    assets['web-dialogue.js'] = ('globalThis.OIRPScript = ' + dialogue + ';\n').encode('utf-8')
    assets['manifest.webmanifest'] = json.dumps({
        'id': './', 'name': 'OIRP — Open IELTS Replica Project', 'short_name': 'OIRP',
        'description': 'Independent, unofficial practice simulator.',
        'start_url': './', 'scope': './', 'display': 'standalone',
        'background_color': '#f5f7f6', 'theme_color': '#0e5752',
        'icons': [{'src': 'icon.png', 'sizes': '512x512', 'type': 'image/png'}],
    }, ensure_ascii=False, indent=2).encode('utf-8')
    check_notices()
    if {p.as_posix() for p in Path("licenses").glob("*.txt")} != UPSTREAM.keys():
        raise ValueError("Review the Web licence list before publication")
    licences = [source_notice(repo).strip(), read_text('NOTICE.md'), read_text('LICENSE')]
    licences.extend(read_text(name) for name in sorted(UPSTREAM))
    assets['licences.txt'] = '\n\n'.join(licences).encode('utf-8')

    assets['index.html'] = pin_entry(shell, assets).encode('utf-8')
    # Ensure the cached application can load without any non-local resources.
    for href in re.findall(r'(?:src|href)="([^"]+)"', assets['index.html'].decode('utf-8')):
        if href not in assets:
            raise ValueError(f'Missing or external web resource {href}')
    for name, data in assets.items():
        if name.endswith('.css'):
            for url in re.findall(r"""url\(\s*['"]?([a-zA-Z0-9_.-]+)['"]?\s*\)""", data.decode()):
                if url not in assets:
                    raise ValueError(f'Missing stylesheet resource {url}')

    worker = read_text('browser/sw.js')
    digest = hashlib.sha256(worker.encode('utf-8'))
    integrity = {}
    for name, data in sorted(assets.items()):
        checksum = hashlib.sha256(data).digest()
        digest.update(name.encode('ascii') + b'\0' + checksum)
        integrity[name] = 'sha256-' + base64.b64encode(checksum).decode('ascii')
    worker = swap(worker, '__OIRP_DIGEST__', digest.hexdigest()[:32])
    worker = swap(worker, '/*OIRP_FILES*/ {}', json.dumps(integrity, sort_keys=True))
    assets['sw.js'] = worker.encode('utf-8')
    return assets


def site(repo):
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_][A-Za-z0-9._-]{0,99}", repo):
        raise ValueError("Expected owner/repository")
    files = {name: read_text('site/' + name).replace('RC-9246/OIRP', repo).encode('utf-8')
             for name in ('index.html', 'style.css')}
    url = source_link(repo)
    if url:
        html = swap(files["index.html"].decode("utf-8"),
            '<a href="./app/licences.txt" data-build-source>Local source details / 本地源码说明</a>',
            f'<a href="{url}" data-build-source>Web source / 网页源码</a>')
        files["index.html"] = html.replace(f"https://github.com/{repo}/blob/main/",
                                           documentation_root(repo)).encode("utf-8")
    files.update({'app/' + name: data for name, data in application(repo).items()})
    return files


def build(repo, folder):
    assets = site(repo)
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=False)
    (folder / 'app').mkdir()
    for name, data in assets.items():
        (folder / name).write_bytes(data)
    print(f"Created {len(assets)} static files in {folder}")


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit("Usage: python3 .github/scripts/pages.py OWNER/REPO NEW_DIRECTORY")
    build(*sys.argv[1:])
