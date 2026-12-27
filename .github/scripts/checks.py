"""Offline checks for public packaging and documentation. No GitHub credentials."""
from pathlib import Path
import base64
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
import wave
from threading import current_thread
from unittest.mock import patch
import zipfile

import readiness

SCRIPTS = Path(__file__).resolve().parent
UPSTREAM = ("licenses/OIRP-legacy-MIT.txt", "licenses/WebView2-exception.txt",
            "licenses/pdfjs-dist.txt", "licenses/ielts-on-computer-MIT.txt", "licenses/ielts-studio-MIT.txt")
WIN_NOTICES = ("third-party/WebView2/LICENSE.txt", "third-party/WebView2/NOTICE.txt",
               "third-party/NET/10.0.16/LICENSE.TXT", "third-party/NET/10.0.16/THIRD-PARTY-NOTICES.TXT",
               "third-party/WindowsDesktop/10.0.16/LICENSE", "third-party/System.Speech/THIRD-PARTY-NOTICES.TXT",
               "third-party/ProtectedData/THIRD-PARTY-NOTICES.TXT")


class LocalVoiceTests(unittest.TestCase):
    """Stub the process only. Every sample still goes through the WAV reader."""
    def setUp(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location("oirp_listening", SCRIPTS.parents[1]/"tools/listening.py")
        self.audio = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.audio)
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.job = ({"speaker": "Samantha", "text": "Original test line."}, 130, self.root/"line.wav")
        delay = patch.object(self.audio.time, "sleep")
        self.sleep = delay.start()
        self.addCleanup(delay.stop)

    def synth(self, command, *, check, timeout):
        self.assertTrue(check)
        self.assertTrue(20 <= timeout <= 30)
        self.assertEqual(command[:6], ["/usr/bin/say", "-v", "Samantha", "-r", "130", "-o"])
        path = Path(command[6])
        self.assertFalse(path.exists())
        with wave.open(str(path), "wb") as f:
            f.setparams((1, 2, 22050, 0, "NONE", "not compressed"))
            f.writeframes(b'\x01\x05'*3000)

    def test_timeout_retries_once_on_fresh_file(self):
        paths = []
        def say(cmd, **options):
            paths.append(Path(cmd[6]))
            if len(paths) == 1:
                paths[0].write_bytes(b"partial")
                raise subprocess.TimeoutExpired(cmd, options["timeout"])
            self.synth(cmd, **options)
        with patch.object(self.audio.subprocess, "run", say):
            data = self.audio.render(self.job)
        self.assertEqual(len(data), 6000)
        self.assertEqual(len(set(paths)), 2)
        self.sleep.assert_called_once_with(1)

    def test_persistent_timeout_stops(self):
        with patch.object(self.audio.subprocess, "run", side_effect=subprocess.TimeoutExpired("say", 25)) as run:
            with self.assertRaisesRegex(RuntimeError, "Samantha timed out .* on retry"):
                self.audio.render(self.job)
            self.assertEqual(run.call_count, 2)
        self.sleep.assert_called_once_with(1)

    def test_only_transient_failure_gets_one_retry(self):
        for code, count in ((75, 2), (1, 1)):
            with self.subTest(code=code), patch.object(self.audio.subprocess, "run",
                    side_effect=subprocess.CalledProcessError(code, "say")) as run:
                with self.assertRaisesRegex(RuntimeError, "Samantha"):
                    self.audio.render(self.job)
                self.assertEqual(run.call_count, count)

    def test_no_retry_on_half_written_audio(self):
        def incomplete(cmd, **options):
            self.synth(cmd, **options)
            with open(cmd[6], "r+b") as f:
                f.truncate(5900)
        with patch.object(self.audio.subprocess, "run", side_effect=incomplete) as run:
            with self.assertRaisesRegex(RuntimeError, "Samantha"):
                self.audio.render(self.job)
            self.assertEqual(run.call_count, 1)

    def test_serial_build_preserves_line_order_and_track_duration(self):
        owner = current_thread()
        seen = []
        def render(job):
            self.assertIs(current_thread(), owner)
            line, rate, _ = job
            seen.append((line["text"], rate))
            return bytes([0, 4]) * 12000
        lines = [{"speaker": "Samantha", "text": text, "gap": 30} for text in ("A", "B", "C")]
        # Exercise the full mix with a tiny sample rate to keep this test fast.
        with patch.object(self.audio, "HZ", 100), patch.object(self.audio, "render", render):
            self.audio.build(2, lines, self.root, None)
        self.assertEqual(seen, [("A", 130), ("B", 130), ("C", 130)])
        with wave.open(str(self.root/"part2.wav")) as track:
            self.assertEqual(track.getnframes(), 450 * track.getframerate())


class ReleaseEvidenceTests(unittest.TestCase):
    reference = (readiness.DOCS / "official-matrix.md").read_text(encoding="utf-8")
    table = (readiness.DOCS / "release-gate.md").read_text(encoding="utf-8")

    def test_incomplete_or_duplicate_reference(self):
        for ref in [self.reference.replace("| E01 |", "| Z10 |"), self.reference + "\n| E01 |"]:
            with self.assertRaisesRegex(ValueError, "scope ID"):
                readiness.matrix(ref, self.table)

    def test_missing_duplicate_and_bad_status(self):
        first = next(line for line in self.table.splitlines() if line.startswith("| E01 |"))
        for invalid in ["", first + "\n" + first, "| E01 | Test | OK | PASS | PASS | x |"]:
            with self.assertRaises(ValueError):
                readiness.matrix(self.reference, self.table.replace(first, invalid))

    def test_pass_requires_an_evidence_file(self):
        row = next(line for line in self.table.splitlines() if line.startswith("| M01 |"))
        for evidence in ("untested", "[empty](#)", "[typo](missing-proof.html)"):
            change = "| M01 | Result | PASS | PASS | PASS | " + evidence + " |"
            with self.assertRaises(ValueError):
                readiness.matrix(self.reference, self.table.replace(row, change))

    def test_unchecked_devices_are_never_ready(self):
        for state in ("AUTO", "PART", "OPEN", "FAIL"):
            for index in range(3):
                cells = ["PASS"] * 3
                cells[index] = state
                status, count = readiness.summary({"test": cells})
                self.assertEqual(count, 1)
                self.assertIn("Hold stable release", status)
        status, count = readiness.summary({"test": ["PASS"] * 3})
        self.assertEqual(count, 0)
        self.assertIn("final human review", status)


class PackagingTests(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        for name in ("LICENSE", "NOTICE.md", "README.md", "SECURITY.md", "README.zh-CN.md", "CHANGELOG.md",
                     "docs/distribution.md", "docs/dependencies.md", "docs/authoring.md", "docs/manual-grades.md",
                     "docs/library.md", "docs/paper-pdf.md"):
            self.fixture(name)
        for name in ("LICENSE", "NOTICE.md", *UPSTREAM):
            self.fixture(name, (SCRIPTS.parents[1]/name).read_text(encoding="utf-8"))
        for name in ("icon", "home", "reading", "writing", "speaking", "library", "editor", "manual-review"):
            self.fixture(f"docs/images/{name}.png")

    def fixture(self, name, data="fixture"):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(data, encoding="utf-8")
        return path

    def kit(self, platform):
        return subprocess.run([sys.executable, str(SCRIPTS / "kit.py"), platform, "kits"],
                              cwd=self.root, capture_output=True, text=True,
                              env={k:v for k,v in os.environ.items() if k != "GITHUB_STEP_SUMMARY"})

    def check_archive(self, platform):
        result = self.kit(platform)
        self.assertEqual(result.returncode, 0, result.stderr)
        path = self.root / "kits" / f"OIRP-{platform}.zip"
        entry = f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n"
        self.assertEqual(entry.encode("ascii"), path.with_suffix(".zip.sha256").read_bytes())
        with zipfile.ZipFile(path) as pack:
            self.assertIsNone(pack.testzip())
            for name in ("LICENSE", "NOTICE.md", *UPSTREAM, "docs/distribution.md", "docs/dependencies.md"):
                self.assertIn("OIRP/" + name, pack.namelist())
            return {item.filename: item.external_attr >> 16 for item in pack.infolist()}

    def mac_files(self):
        for name in ("Install-macOS.command", "mac/build.sh", "mac/Main.swift", "mac/Info.plist",
                     "tools/listening.py", "tools/listening.json", "web/index.html", "web/app.js",
                     "web/audio/part1.wav", "web/session.json", "mac/.env"):
            self.fixture(name)

    def test_mac_excludes_personal_files_and_keeps_install_command_executable(self):
        self.mac_files()
        self.fixture("docs/images/private.png")
        self.fixture("docs/personal.md")
        files = self.check_archive("macOS-arm64")
        self.assertTrue(files["OIRP/Install-macOS.command"] & 0o111)
        self.assertFalse(any(name.endswith((".wav", "session.json", ".env", "private.png", "personal.md")) for name in files))

    def windows_files(self):
        root = "dist/windows/"
        for name in ("OIRP.exe", "OIRP.dll", "web/index.html", "tools/listening.json", *WIN_NOTICES):
            self.fixture(root + name)
        frameworks = ("Microsoft.NETCore.App", "Microsoft.WindowsDesktop.App")
        self.fixture(root+"OIRP.runtimeconfig.json", json.dumps({"runtimeOptions":{"includedFrameworks":[
            {"name":name,"version":"10.0.16"} for name in frameworks]}}))
        self.fixture(root+"OIRP.deps.json", json.dumps({"libraries":{
            f"runtimepack.{name}.Runtime.win-x64/10.0.16":{} for name in frameworks}}))
        return root

    def test_windows_requires_runtime_and_rejects_extra_data(self):
        root = self.windows_files()
        files = self.check_archive("windows-x64")
        self.assertIn("OIRP/OIRP.exe", files)
        self.assertEqual({k[5:] for k in files if k.startswith("OIRP/third-party/")}, set(WIN_NOTICES))
        for name in ("private.json", "web/recording.wav", "personal.txt", ".env", "answers.zip"):
            with self.subTest(name=name):
                extra = self.fixture(root + name)
                result = self.kit("windows-x64")
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("Unexpected release input", result.stderr)
                extra.unlink()

    def test_lazy_pdf_runtime_must_be_present_in_the_kit(self):
        self.mac_files()
        self.fixture("web/paper-pdf.js")
        self.fixture("web/paper-pdf-data0.js")
        failure = self.kit("macOS-arm64")
        self.assertNotEqual(failure.returncode, 0)
        self.assertIn("paper-pdf-data1.js", failure.stderr)
        self.fixture("web/paper-pdf-data1.js")
        self.assertEqual(self.kit("macOS-arm64").returncode, 0)

    def test_each_upstream_notice_is_mandatory_even_if_another_file_is_present(self):
        self.mac_files()
        self.windows_files()
        self.fixture("licenses/other.txt")
        for i, name in enumerate(("LICENSE", *UPSTREAM)):
            platform = ("windows-x64", "macOS-arm64")[i % 2]
            path = self.root / name
            original = path.read_bytes()
            path.unlink()
            failure = self.kit(platform)
            self.assertNotEqual(failure.returncode, 0)
            self.assertIn(name, failure.stderr)
            path.write_bytes(original[:50])
            self.assertNotEqual(self.kit(platform).returncode, 0)
            path.write_bytes(original)

    def test_windows_rejects_missing_notices_and_stale_runtime_metadata(self):
        root = self.windows_files()
        for name in WIN_NOTICES:
            with self.subTest(name=name):
                path = self.root / (root+name)
                path.unlink()
                failure = self.kit("windows-x64")
                self.assertNotEqual(failure.returncode, 0)
                self.assertIn(name, failure.stderr)
                self.fixture(root+name)
        current = self.root / (root + "third-party/NET/10.0.16/LICENSE.TXT")
        self.fixture(root+"third-party/NET/10.0.15/LICENSE.TXT")
        # MSBuild may copy multiple cached runtime versions. Only ship the live one.
        self.assertNotIn("OIRP/third-party/NET/10.0.15/LICENSE.TXT",self.check_archive("windows-x64"))
        current.unlink()
        self.assertNotEqual(self.kit("windows-x64").returncode, 0)
        current.write_bytes(b"\n")
        self.assertNotEqual(self.kit("windows-x64").returncode, 0)
        current.write_bytes(b"fixture")
        cfg = self.root / (root + "OIRP.runtimeconfig.json")
        cfg.write_text(cfg.read_text("utf-8").replace("10.0.16","10.0.15"),encoding="utf-8")
        self.assertIn("runtimepack",self.kit("windows-x64").stderr)

    def test_identical_kits_from_distinct_timestamps_and_checkout_line_endings(self):
        self.mac_files()
        self.windows_files()
        self.fixture("licenses/personal.txt")
        self.fixture("README.md", '[Start](docs/distribution.md) [Read](docs/validation.md) '
                     '<a href="windows/README.md"><img src="docs/images/icon.png"></a>\n')
        self.fixture("docs/dependencies.md","[Home](../README.md) [Audit](upstream.md#record)\n")
        for platform in ("macOS-arm64","windows-x64"):
            with self.subTest(platform=platform):
                app = self.root / ("web/app.js" if platform == "macOS-arm64" else "dist/windows/web/app.js")
                app.write_bytes(b"// test\n")
                files = self.check_archive(platform)
                self.assertNotIn("OIRP/licenses/personal.txt", files)
                path = self.root / "kits" / f"OIRP-{platform}.zip"
                first = path.read_bytes()
                with zipfile.ZipFile(path) as kit:
                    self.assertEqual(kit.namelist(), sorted(kit.namelist()))
                    readme = kit.read("OIRP/README.md").decode()
                    self.assertIn("[Start](docs/distribution.md)", readme)
                    self.assertIn("https://github.com/RC-9246/OIRP/blob/main/docs/validation.md", readme)
                    self.assertIn('src="docs/images/icon.png"', readme)
                    self.assertIn("OIRP/docs/images/icon.png", kit.namelist())
                    deps = kit.read("OIRP/docs/dependencies.md").decode()
                    self.assertIn("[Home](../README.md)", deps)
                    self.assertIn("/blob/main/docs/upstream.md#record", deps)
                app.write_bytes(b"// test\r\n")
                os.utime(app,(1700000000,1700000000))
                self.check_archive(platform)
                self.assertTrue(path.read_bytes() == first)

    def test_web_rejects_unreviewed_licence_text_before_bundling(self):
        self.fixture("licenses/personal.txt")
        result = self.kit("web")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Review the Web licence list", result.stderr)

    def test_missing_install_documentation_stops_desktop_packaging(self):
        self.mac_files()
        self.windows_files()
        for platform, name in (("windows-x64","docs/distribution.md"),("macOS-arm64","docs/dependencies.md")):
            with self.subTest(platform=platform):
                (self.root/name).unlink()
                result = self.kit(platform)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(name.replace("/", os.sep),result.stderr)
                self.fixture(name)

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
        command = [sys.executable, str(SCRIPTS / "kit.py"), "web", str(output)]
        subprocess.run(command, cwd=SCRIPTS.parents[1], check=True, capture_output=True)
        archive = output / "OIRP-web.zip"
        first = archive.read_bytes()
        subprocess.run(command, cwd=SCRIPTS.parents[1], check=True, capture_output=True)
        self.assertTrue(archive.read_bytes() == first)
        expected = f"{hashlib.sha256(archive.read_bytes()).hexdigest()}  {archive.name}\n"
        self.assertEqual(archive.with_suffix(".zip.sha256").read_bytes(), expected.encode("ascii"))
        site = self.root / "reference"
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
            for name, data in expected_files.items():
                if name.endswith(".png"):
                    self.assertEqual(data, (SCRIPTS.parents[1]/"site/icon.png").read_bytes())
                else:
                    self.assertNotIn(b"\r\n", data, name)
            notices = pack.read("OIRP/app/licences.txt").decode("utf-8")
            for name in ("LICENSE", "NOTICE.md", *UPSTREAM):
                self.assertIn((SCRIPTS.parents[1]/name).read_text(encoding="utf-8"), notices)

    def test_corresponding_source_and_licence_survive_packaging(self):
        self.mac_files()
        self.windows_files()
        sha = "abcd" * 10
        url = f"https://github.com/example/OIRP/archive/{sha}.zip"
        with patch.dict(os.environ, GITHUB_REPOSITORY="example/OIRP", GITHUB_SHA=sha):
            for platform in ("macOS-arm64", "windows-x64", "web"):
                with self.subTest(platform=platform):
                    root = SCRIPTS.parents[1] if platform == "web" else self.root
                    dest = self.root / "kits"
                    subprocess.run([sys.executable, str(SCRIPTS / "kit.py"), platform, str(dest)],
                                   cwd=root, check=True, capture_output=True)
                    with zipfile.ZipFile(dest / f"OIRP-{platform}.zip") as kit:
                        path = "app/licences.txt" if platform == "web" else "NOTICE.md"
                        notice = kit.read("OIRP/" + path).decode()
                        self.assertIn("GPL-3.0-only", notice)
                        self.assertIn("WebView2-exception.txt", notice)
                        self.assertIn(url, notice)
                        if platform == "web":
                            self.assertIn(url, kit.read("OIRP/index.html").decode())
                        for name in ("LICENSE", *UPSTREAM):
                            original = (SCRIPTS.parents[1] / name).read_text(encoding="utf-8")
                            if platform == "web":
                                self.assertIn(original, notice)
                            else:
                                self.assertEqual(kit.read("OIRP/" + name).decode(), original)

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
        self.assertGreater(web.count('<script defer src="'), 10)
        self.assertNotIn('<script src=', web)
        self.assertLess(web.index('app.js'), web.index('pwa.js'))
        self.assertIn('href="index.html">try again</a>', web)
        self.assertIn('href="index.html">重试</a>', web)
        for path in re.findall('(?:href|src)="([^"]+)"', web):
            self.assertTrue((app / path).is_file(), path)
        self.assertEqual(json.loads((app / 'manifest.webmanifest').read_text('utf-8'))['scope'], './')
        dialogue = (app / 'web-dialogue.js').read_text('utf-8').split('=', 1)[1].strip().rstrip(';')
        self.assertEqual(json.loads(dialogue), json.loads((SCRIPTS.parents[1]/'tools/listening.json').read_text('utf-8')))
        self.assertTrue((app / 'pcm-worker.js').is_file())
        worker = (app / 'sw.js').read_text('utf-8')
        self.assertRegex(worker, r'const VERSION = "[a-f0-9]{32}"')
        manifest = json.loads(re.search(r'^const FILES = (.+);$', worker, re.MULTILINE).group(1))
        self.assertEqual(set(manifest), {p.name for p in app.iterdir() if p.name != 'sw.js'})
        for name, expected in manifest.items():
            actual = hashlib.sha256((app / name).read_bytes()).digest()
            self.assertEqual(expected, 'sha256-' + base64.b64encode(actual).decode('ascii'), name)
        for name in ('index.html','web-dialogue.js','speech-tracks.js','host.js','pcm-worker.js'):
            self.assertIn('"' + name + '"', worker)


if __name__ == "__main__":
    unittest.main()
