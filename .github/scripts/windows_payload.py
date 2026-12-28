"""Check the Windows publish inventory and the unmodified WebView2 SDK subset."""
from pathlib import Path
import hashlib
import json

SDK = "Microsoft.Web.WebView2"
LOADER = "runtimes/win-x64/native/WebView2Loader.dll"
COMPONENTS = {
    SDK: ("native", LOADER),
    SDK + ".Core": ("runtime", SDK + ".Core.dll"),
    SDK + ".WinForms": ("runtime", SDK + ".WinForms.dll"),
}
SDK_DLLS = {path for _, path in COMPONENTS.values()} | {"WebView2Loader.dll"}
SDK_PATHS = SDK_DLLS | {"third-party/WebView2/LICENSE.txt", "third-party/WebView2/NOTICE.txt"}
# The self-contained WindowsDesktop publish omits these satellites from deps.json.
SATELLITES = {f"{locale}/{assembly}.resources.dll"
              for locale in "cs de es fr it ja ko pl pt-BR ru tr zh-Hans zh-Hant".split()
              for assembly in ("Microsoft.VisualBasic.Forms", "System.Windows.Forms",
                               "System.Windows.Forms.Design", "System.Windows.Forms.Primitives")}


def reviewed_sdk():
    pins = json.loads(Path("windows/webview2.json").read_text(encoding="utf-8-sig"))
    lock = json.loads(Path("windows/packages.lock.json").read_text(encoding="utf-8-sig"))
    for tfm in ("net10.0-windows7.0", "net10.0-windows7.0/win-x64"):
        item = lock["dependencies"].get(tfm, {}).get(SDK, {})
        if (item.get("type"), item.get("resolved"), item.get("contentHash")) != (
                "Direct", pins["version"], pins["contentHash"]):
            raise ValueError(f"Review WebView2 pins and lock for {tfm}")
    return pins


def check_sdk_bytes(read, pins):
    # Compare both loader copies and both vendor texts without normalisation.
    for name in sorted(SDK_PATHS):
        try:
            data = read(name)
        except KeyError as error:
            raise ValueError(f"Missing WebView2 file {name}") from error
        if hashlib.sha256(data).hexdigest() != pins["sha256"][Path(name).name]:
            raise ValueError(f"Modified WebView2 file {name}")


def check_sdk_references(target, libraries, pins):
    version = pins["version"]
    expected = {f"{name}/{version}" for name in COMPONENTS}
    for manifest in (libraries, target):
        if {name for name in manifest if "webview" in name.casefold()} != expected:
            raise ValueError("Missing, extra or mismatched WebView2 dependency")
    if libraries[f"{SDK}/{version}"].get("sha512") != "sha512-" + pins["contentHash"]:
        raise ValueError("WebView2 package identity differs from the lock")
    for name, (section, path) in COMPONENTS.items():
        entry = target[f"{name}/{version}"]
        if set(entry) != {section} or set(entry[section]) != {path}:
            raise ValueError(f"Unexpected WebView2 target assets for {name}")
        asset = entry[section][path]
        if asset.get("localPath", Path(path).name) != Path(path).name:
            raise ValueError(f"Unexpected WebView2 location for {name}")
        if section == "runtime" and asset.get("assemblyVersion") != version:
            raise ValueError(f"Unexpected WebView2 assembly version for {name}")

    projects = [k for k in target if k.startswith("OIRP/")]
    if len(projects) != 1:
        raise ValueError("Expected one OIRP project")
    project = target[projects[0]]
    direct = {k: v for k, v in project["dependencies"].items() if "webview" in k.casefold()}
    if direct != dict.fromkeys(COMPONENTS, version):
        raise ValueError("Mismatched OIRP WebView2 references")
    return expected


def verify_windows_payload(inputs, deps, runtime_packs):
    pins = reviewed_sdk()
    rid = deps["runtimeTarget"]["name"]
    if not rid.endswith("/win-x64"):
        raise ValueError("Expected a win-x64 publish")
    target = deps["targets"][rid]
    if not runtime_packs.issubset(target):
        raise ValueError("Missing selected runtimepack target")
    sdk_keys = check_sdk_references(target, deps["libraries"], pins)
    check_sdk_bytes(lambda name: inputs[name].read_bytes(), pins)
    required = {"OIRP.exe", "OIRP.dll"} | SDK_DLLS
    for key, entry in target.items():
        if key in sdk_keys:
            continue
        package = key.partition("/")[0]
        if key not in runtime_packs and package not in {
                "OIRP", "System.Speech", "System.Security.Cryptography.ProtectedData"}:
            raise ValueError(f"Review Windows dependency {key}")
        for section in ("runtime", "native"):
            for path in entry.get(section, {}):
                # System.Speech and other package DLLs publish at the root.
                name = Path(path).name
                if key not in runtime_packs and name != package + ".dll":
                    raise ValueError(f"Unexpected package asset in {key}: {path}")
                if "webview" in name.casefold() or not name.endswith((".dll", ".exe")):
                    raise ValueError(f"Unexpected binary in {key}: {path}")
                required.add(name)
    actual = {name for name in inputs if name.casefold().endswith((".dll", ".exe"))}
    if actual - required - SATELLITES:
        raise ValueError(f"Unexpected release input {sorted(actual - required - SATELLITES)}")
    if required - actual:
        raise ValueError(f"Missing Windows binaries {sorted(required - actual)}")
