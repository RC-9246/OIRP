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

    def test_mixer_rejects_dc_and_single_clicks_per_line(self):
        lines = [{"speaker": "Daniel", "gap": 30}] * 3
        # Amplitude alone cannot distinguish a signal from DC or one stray click.
        dc = b'\x00\x04' * 12000
        good = b'\x00\x04\x00\xfc' * 6000
        for invalid in (dc, bytes(24000), dc[:12000]+b'\xfe\x7f'+dc[12002:]):
            with self.subTest(first=invalid[12000:12002]), patch.object(self.audio, 'HZ', 100):
                with self.assertRaisesRegex(RuntimeError, 'line 2'):
                    self.audio.mix(lines, [good, invalid, good], self.root/'bad.wav', 1, 130)

    def test_local_audit_describes_final_pcm_boundaries_without_transcript(self):
        lines = [{"speaker": "Daniel", "text": "Not in audit", "gap": 30}] * 3
        signal = b'\x00\x04\x00\xfc' * 6000
        with patch.object(self.audio, "HZ", 100), patch.object(self.audio, 'render', return_value=signal):
            self.audio.build(1, lines, self.root, None, audit=True)
        text = (self.root/'part1.audit.json').read_text()
        self.assertNotIn("Not in audit", text)
        report = json.loads(text)
        self.assertEqual(report['sha256'],hashlib.sha256((self.root/'part1.wav').read_bytes()).hexdigest())
        self.assertEqual([line['start'] for line in report['lines']], [0,15000,30000])
        for line in report['lines']:
            self.assertEqual(line['length'],12000)
            self.assertEqual(line['gap'],3000)
            self.assertEqual(line['active'],line['windows'])
            self.assertEqual(line['clipped'],0)

    def test_serial_build_preserves_line_order_and_track_duration(self):
        owner = current_thread()
        seen = []
        def render(job):
            self.assertIs(current_thread(), owner)
            line, rate, _ = job
            seen.append((line["text"], rate))
            return bytes([0, 4, 0, 252]) * 6000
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
    WEBVIEW_FILES = ("Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll",
                     "WebView2Loader.dll", "runtimes/win-x64/native/WebView2Loader.dll",
                     "third-party/WebView2/LICENSE.txt", "third-party/WebView2/NOTICE.txt")

    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        # Mirror the extracted checkout name used by local_kits.py. Kit paths
        # must not depend on the last component of the packer's working directory.
        self.root = Path(work.name) / "OIRP-source"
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
        # Keep all synthetic dependencies and digests inside the temporary project.
        sdk, version = "Microsoft.Web.WebView2", "1.2.3.4"
        hashes = {}
        for name in self.WEBVIEW_FILES:
            asset = self.fixture(root+name, Path(name).name)
            hashes[asset.name] = hashlib.sha256(asset.read_bytes()).hexdigest()
        self.fixture("windows/webview2.json", json.dumps({
            "version":version, "contentHash":"fixture", "sha256":hashes}))
        self.fixture("windows/packages.lock.json", json.dumps({"dependencies":{
            "net10.0-windows7.0"+suffix:{sdk:{"type":"Direct", "resolved":version, "contentHash":"fixture"}}
            for suffix in ("", "/win-x64")}}))
        for name in ("System.Speech.dll", "zh-Hans/System.Windows.Forms.resources.dll", "coreclr.dll"):
            self.fixture(root+name)
        rid = ".NETCoreApp,Version=v10.0/win-x64"
        refs = {sdk+suffix:version for suffix in ("", ".Core", ".WinForms")}
        target = {f"runtimepack.{name}.Runtime.win-x64/10.0.16":{} for name in frameworks}
        target["runtimepack.Microsoft.NETCore.App.Runtime.win-x64/10.0.16"]["native"] = {"coreclr.dll":{}}
        target["OIRP/0.1.0"] = {"dependencies":refs, "runtime":{"OIRP.dll":{}}}
        target["System.Speech/10.0.16"] = {"runtime":{"runtimes/win/lib/net10.0/System.Speech.dll":{}}}
        target[f"{sdk}/{version}"] = {"native":{self.WEBVIEW_FILES[3]:{}}}
        for name in self.WEBVIEW_FILES[:2]:
            target[f"{Path(name).stem}/{version}"] = {"runtime":{name:{"assemblyVersion":version}}}
        libraries = {key:{} for key in target}
        libraries[f"{sdk}/{version}"]["sha512"] = "sha512-fixture"
        self.fixture(root+"OIRP.deps.json", json.dumps({
            "runtimeTarget":{"name":rid}, "targets":{rid:target}, "libraries":libraries}))
        return root

    def test_windows_requires_runtime_and_rejects_extra_data(self):
        root = self.windows_files()
        files = self.check_archive("windows-x64")
        self.assertIn("OIRP/OIRP.exe", files)
        self.assertEqual({k[5:] for k in files if k.startswith("OIRP/third-party/")}, set(WIN_NOTICES))
        for name in (*self.WEBVIEW_FILES, "System.Speech.dll", "zh-Hans/System.Windows.Forms.resources.dll"):
            self.assertIn("OIRP/"+name, files)
        for name in ("private.json", "web/recording.wav", "personal.txt", ".env", "answers.zip",
                     "Microsoft.Web.WebView2.Wpf.dll", "runtimes/win-x86/native/WebView2Loader.dll",
                     "nested/Microsoft.Web.WebView2.Core.dll", "Extra.dll", "zh-Hans/Extra.resources.dll"):
            with self.subTest(name=name):
                extra = self.fixture(root + name)
                result = self.kit("windows-x64")
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("Unexpected release input", result.stderr)
                extra.unlink()

    def test_windows_requires_each_exact_webview2_component(self):
        root = self.windows_files()
        for name in self.WEBVIEW_FILES:
            with self.subTest(name=name):
                path = self.root / root / name
                data = path.read_bytes()
                path.write_bytes(data + b"!")
                self.assertIn("Modified WebView2 file " + name, self.kit("windows-x64").stderr)
                path.unlink()
                self.assertIn(name, self.kit("windows-x64").stderr)
                path.write_bytes(data)

    def test_windows_rejects_mismatched_manifests(self):
        root = self.windows_files()
        manifest = self.root / root / "OIRP.deps.json"
        original = manifest.read_text("utf-8")
        sdk = "Microsoft.Web.WebView2"
        package = sdk + "/1.2.3.4"
        for change in ("package", "hash", "host", "loader", "localPath", "assembly", "architecture",
                       "reference", "extra"):
            with self.subTest(change=change):
                deps = json.loads(original)
                target = deps["targets"][deps["runtimeTarget"]["name"]]
                if change == "package":
                    deps["libraries"].pop(package)
                elif change == "hash":
                    deps["libraries"][package]["sha512"] = "sha512-other"
                elif change == "host":
                    target.pop(sdk+".WinForms/1.2.3.4")
                elif change == "loader":
                    target[package]["native"] = {"WebView2Loader.dll":{}}
                elif change == "localPath":
                    target[package]["native"][self.WEBVIEW_FILES[3]]["localPath"] = "other.dll"
                elif change == "assembly":
                    target[sdk+".Core/1.2.3.4"]["runtime"][self.WEBVIEW_FILES[0]]["assemblyVersion"] = "0.1"
                elif change == "architecture":
                    deps["runtimeTarget"]["name"] = ".NETCoreApp,Version=v10.0/win-x86"
                elif change == "reference":
                    target["OIRP/0.1.0"]["dependencies"][sdk+".Core"] = "1.2.3.5"
                else:
                    target[sdk+".Wpf/1.2.3.4"] = {}
                manifest.write_text(json.dumps(deps), encoding="utf-8")
                failure = self.kit("windows-x64")
                self.assertNotEqual(failure.returncode, 0)
                self.assertIn("win-x64 publish" if change == "architecture" else "WebView2", failure.stderr)
        manifest.write_text(original, encoding="utf-8")
        lock = self.root / "windows/packages.lock.json"
        original = lock.read_text("utf-8")
        for tfm in ("net10.0-windows7.0", "net10.0-windows7.0/win-x64"):
            with self.subTest(tfm=tfm):
                config = json.loads(original)
                config["dependencies"][tfm]["Microsoft.Web.WebView2"]["resolved"] = "1.2.3.5"
                lock.write_text(json.dumps(config), encoding="utf-8")
                self.assertIn("WebView2 pins and lock", self.kit("windows-x64").stderr)
        lock.write_text(original, encoding="utf-8")
        (self.root / root / "coreclr.dll").unlink()
        self.assertIn("Missing Windows binaries", self.kit("windows-x64").stderr)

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
                original = path.read_bytes()
                path.unlink()
                failure = self.kit("windows-x64")
                self.assertNotEqual(failure.returncode, 0)
                self.assertIn(name, failure.stderr)
                path.write_bytes(original)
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

    @patch.dict(os.environ, GITHUB_SHA="", OIRP_LOCAL_SOURCE="")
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
                    self.assertIn("[Read](../OIRP-source/docs/validation.md)", readme)
                    self.assertIn('src="docs/images/icon.png"', readme)
                    self.assertIn("OIRP/docs/images/icon.png", kit.namelist())
                    deps = kit.read("OIRP/docs/dependencies.md").decode()
                    self.assertIn("[Home](../README.md)", deps)
                    self.assertIn("[Audit](../../OIRP-source/docs/upstream.md#record)", deps)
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
            self.assertEqual(set(pack.namelist()), set(expected_files) | {"OIRP/START.txt", "OIRP/serve.py"})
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

    def test_offline_launcher_uses_packed_files_without_archive_dates(self):
        import http.client
        import runpy
        from threading import Thread

        out = self.root / "kit"
        subprocess.run([sys.executable, str(SCRIPTS / "kit.py"), "web", str(out)],
                       cwd=SCRIPTS.parents[1], check=True, capture_output=True)
        with zipfile.ZipFile(out / "OIRP-web.zip") as pack:
            self.assertIn(b"python3 -I serve.py", pack.read("OIRP/START.txt"))
            pack.extractall(self.root)
        folder = self.root / "OIRP"
        (folder / "app/private.txt").write_text("unlisted")
        worker = folder / "app/sw.js"
        os.utime(worker, (315532800, 315532800))  # 1980-01-01
        launch = runpy.run_path(str(folder / "serve.py"))["make_server"]
        with launch(port=0) as server:
            host, port = server.server_address
            self.assertEqual(host, "127.0.0.1")
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                def request(path, method="GET", **headers):
                    client = http.client.HTTPConnection(host, port, timeout=5)
                    try:
                        client.request(method, path, headers=headers)
                        reply = client.getresponse()
                        return reply.status, reply.read(), reply.headers
                    finally:
                        client.close()
                status, body, headers = request("/app/sw.js", **{
                    "If-Modified-Since": "Wed, 01 Jan 2025 12:00:00 GMT"})
                self.assertEqual(status, 200)
                self.assertEqual(body, worker.read_bytes())
                self.assertIsNone(headers.get("Last-Modified"))
                self.assertEqual(headers.get("Cache-Control"), "no-store")
                self.assertEqual(headers.get_content_type(), "text/javascript")
                self.assertEqual(request("/app/?source=home")[1], (folder / "app/index.html").read_bytes())
                self.assertEqual(request("/", method="HEAD")[:2], (200, b""))
                for extra in ["/app/private.txt", "/serve.py", "/START.txt"]:
                    self.assertEqual(request(extra)[0], 404)
                self.assertEqual(request("/app/", Host="example.invalid")[0], 403)
            finally:
                server.shutdown()
                thread.join(timeout=5)
        worker.write_bytes(b"mismatched archive")
        with self.assertRaisesRegex(ValueError, "app/sw.js"):
            launch(port=0)

    def test_corresponding_source_and_licence_survive_packaging(self):
        self.mac_files()
        self.windows_files()
        self.fixture("docs/dependencies.md", "[Audit](upstream.md#record)\n")
        self.fixture("docs/distribution.md", '[Get](https://github.com/RC-9246/OIRP/releases) '
                     '<a href="https://github.com/RC-9246/OIRP/releases">Downloads</a> '
                     '[Earlier](https://github.com/RC-9246/OIRP/releases/tag/v0.1.0-alpha.5)')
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
                        self.assertLess(notice.index(url), notice.index("GPL-3.0-only"))
                        self.assertNotIn("/blob/main/CONTRIBUTING.md", notice)
                        if platform == "web":
                            home = kit.read("OIRP/index.html").decode()
                            self.assertIn(url, home)
                            self.assertNotIn("/blob/main/", home)
                        else:
                            deps = kit.read("OIRP/docs/dependencies.md").decode()
                            self.assertIn(f"https://github.com/example/OIRP/blob/{sha}/docs/upstream.md#record", deps)
                            guide = kit.read("OIRP/docs/distribution.md").decode()
                            self.assertEqual(guide.count("https://github.com/example/OIRP/releases"), 2)
                            self.assertIn("https://github.com/RC-9246/OIRP/releases/tag/v0.1.0-alpha.5", guide)
                        for name in ("LICENSE", *UPSTREAM):
                            original = (SCRIPTS.parents[1] / name).read_text(encoding="utf-8")
                            if platform == "web":
                                self.assertIn(original, notice)
                            else:
                                self.assertEqual(kit.read("OIRP/" + name).decode(), original)

    @patch.dict(os.environ, GITHUB_SHA="", OIRP_LOCAL_SOURCE="")
    def test_local_kits_never_advertise_main_as_build_source(self):
        self.mac_files()
        self.windows_files()
        commit, digest = "a" * 40, "b" * 64
        for stamp in ("", commit + ":" + digest):
            with patch.dict(os.environ, OIRP_LOCAL_SOURCE=stamp):
                for platform in ("macOS-arm64", "windows-x64", "web"):
                    with self.subTest(platform=platform, stamped=bool(stamp)):
                        root = SCRIPTS.parents[1] if platform == "web" else self.root
                        target = self.root / "kits"
                        subprocess.run([sys.executable, str(SCRIPTS / "kit.py"), platform, str(target)],
                                       cwd=root, check=True, capture_output=True)
                        with zipfile.ZipFile(target / f"OIRP-{platform}.zip") as kit:
                            path = "app/licences.txt" if platform == "web" else "NOTICE.md"
                            notice = kit.read("OIRP/" + path).decode()
                            self.assertIn("OIRP-source.zip", notice)
                            self.assertEqual(commit in notice, bool(stamp))
                            self.assertEqual(digest in notice, bool(stamp))
                            if platform == "web":
                                home = kit.read("OIRP/index.html").decode()
                                self.assertIn('href="./app/licences.txt" data-build-source', home)
                                self.assertNotIn('/tree/main" data-build-source', home)
        for github, local in [("", "../private"), (commit, commit + ":" + digest)]:
            with patch.dict(os.environ, GITHUB_SHA=github, OIRP_LOCAL_SOURCE=local):
                self.assertIn("source reference", self.kit("macOS-arm64").stderr)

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
        entries = re.findall(r'<(?:script defer src|link rel="stylesheet" href)="([^"]+)" integrity="([^"]+)">', web)
        self.assertEqual(len(entries), web.count('<script ') + web.count('<link rel="stylesheet"'))
        for path, integrity in entries:
            actual = hashlib.sha256((app / path).read_bytes()).digest()
            self.assertEqual(integrity, "sha256-" + base64.b64encode(actual).decode("ascii"), path)
        self.assertIn("Web Alpha", web)
        self.assertIn('id="startup-failed"', web)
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
