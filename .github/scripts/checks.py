"""Offline checks for public packaging and documentation. No GitHub credentials."""
from pathlib import Path
import hashlib
import json
import re
import subprocess
import sys
import tempfile
import unittest
import zipfile

SCRIPTS = Path(__file__).resolve().parent


class PackagingTests(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        for name in ("LICENSE", "NOTICE.md", "README.md", "SECURITY.md", "licenses/mit.txt"):
            self.fixture(name)

    def fixture(self, name, data="fixture"):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(data, encoding="utf-8")
        return path

    def kit(self, platform):
        return subprocess.run([sys.executable, str(SCRIPTS / "kit.py"), platform, "kits"],
                              cwd=self.root, capture_output=True, text=True)

    def check_archive(self, platform):
        result = self.kit(platform)
        self.assertEqual(result.returncode, 0, result.stderr)
        path = self.root / "kits" / f"OIRP-{platform}.zip"
        entry = f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n"
        self.assertEqual(entry.encode("ascii"), path.with_suffix(".zip.sha256").read_bytes())
        with zipfile.ZipFile(path) as pack:
            self.assertIsNone(pack.testzip())
            self.assertIn("OIRP/licenses/mit.txt", pack.namelist())
            return {item.filename: item.external_attr >> 16 for item in pack.infolist()}

    def test_mac_excludes_personal_files_and_keeps_install_command_executable(self):
        for name in ("Install-macOS.command", "mac/build.sh", "mac/Main.swift", "mac/Info.plist",
                     "tools/listening.py", "tools/listening.json", "web/index.html", "web/app.js",
                     "web/audio/part1.wav", "web/session.json", "mac/.env"):
            self.fixture(name)
        files = self.check_archive("macOS-arm64")
        self.assertTrue(files["OIRP/Install-macOS.command"] & 0o111)
        self.assertFalse(any(name.endswith((".wav", "session.json", ".env")) for name in files))

    def test_windows_requires_runtime_and_rejects_extra_data(self):
        root = "dist/windows/"
        for name in ("OIRP.exe", "OIRP.dll", "OIRP.deps.json", "OIRP.runtimeconfig.json",
                     "third-party/WebView2/LICENSE.txt", "third-party/WebView2/NOTICE.txt",
                     "web/index.html", "tools/listening.json"):
            self.fixture(root + name)
        self.assertIn("OIRP/OIRP.exe", self.check_archive("windows-x64"))
        for name in ("private.json", "web/recording.wav", "personal.txt", ".env", "answers.zip"):
            with self.subTest(name=name):
                extra = self.fixture(root + name)
                result = self.kit("windows-x64")
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("Unexpected release input", result.stderr)
                extra.unlink()

    def test_missing_script_or_stylesheet_fails_closed(self):
        for name in ("Install-macOS.command", "mac/build.sh", "mac/Info.plist",
                     "tools/listening.py", "tools/listening.json"):
            self.fixture(name)
        self.fixture("web/index.html", '<script src="client.js"></script><link href="style.css">')
        failure = self.kit("macOS-arm64")
        self.assertNotEqual(failure.returncode, 0)
        self.assertIn("client.js", failure.stderr)
        self.assertIn("style.css", failure.stderr)

    def test_browser_kit_matches_static_site(self):
        output = self.root / "web"
        subprocess.run([sys.executable, str(SCRIPTS / "kit.py"), "web", str(output)],
                       cwd=SCRIPTS.parents[1], check=True, capture_output=True)
        archive = output / "OIRP-web.zip"
        expected = f"{hashlib.sha256(archive.read_bytes()).hexdigest()}  {archive.name}\n"
        self.assertEqual(archive.with_suffix(".zip.sha256").read_bytes(), expected.encode("ascii"))
        site = self.root / "reference"
        import os
        repo = os.environ.get("GITHUB_REPOSITORY", "RC-9246/OIRP")
        subprocess.run([sys.executable, str(SCRIPTS / "pages.py"), repo, str(site)],
                       cwd=SCRIPTS.parents[1], check=True, capture_output=True)
        with zipfile.ZipFile(archive) as pack:
            self.assertIsNone(pack.testzip())
            expected_files = {"OIRP/" + p.relative_to(site).as_posix(): p.read_bytes()
                              for p in site.rglob("*") if p.is_file()}
            self.assertEqual(set(pack.namelist()), set(expected_files) | {"OIRP/START.txt"})
            for path, data in expected_files.items():
                self.assertTrue(pack.read(path) == data, path)

    def test_pages_is_static_and_rewrites_repository_links(self):
        site = self.root / "site"
        result = subprocess.run([sys.executable, str(SCRIPTS / "pages.py"), "example/OIRP", str(site)],
                                cwd=SCRIPTS.parents[1], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual({p.name for p in site.iterdir()}, {"index.html", "style.css", "app"})
        html = (site / "index.html").read_text(encoding="utf-8")
        self.assertIn("https://github.com/example/OIRP/releases", html)
        self.assertNotIn("<script", html.lower())
        self.assertNotIn("RC-9246/OIRP", html)
        self.assertIn('href="./app/"', html)
        app = site / "app"
        self.assertFalse(any(p.suffix in {'.m4a', '.mp3', '.wav', '.json', '.env', '.key'} for p in app.rglob('*')))
        web = (app / 'index.html').read_text('utf-8')
        self.assertIn("worker-src 'self'", web)
        self.assertIn("manifest-src 'self'", web)
        self.assertIn('name="referrer" content="no-referrer"', web)
        self.assertLess(web.index('web-dialogue.js'), web.index('speech-tracks.js'))
        self.assertLess(web.index('host.js'), web.index('ui.js'))
        for path in re.findall('(?:href|src)="([^"]+)"', web):
            self.assertTrue((app / path).is_file(), path)
        self.assertEqual(json.loads((app / 'manifest.webmanifest').read_text('utf-8'))['scope'], './')
        dialogue = (app / 'web-dialogue.js').read_text('utf-8').split('=', 1)[1].strip().rstrip(';')
        self.assertEqual(json.loads(dialogue), json.loads((SCRIPTS.parents[1]/'tools/listening.json').read_text('utf-8')))
        self.assertTrue((app / 'pcm-worker.js').is_file())
        worker = (app / 'sw.js').read_text('utf-8')
        self.assertRegex(worker, r'const VERSION = "[a-f0-9]{32}"')
        for name in ('index.html','web-dialogue.js','speech-tracks.js','host.js','pcm-worker.js'):
            self.assertIn('"' + name + '"', worker)


if __name__ == "__main__":
    unittest.main()
