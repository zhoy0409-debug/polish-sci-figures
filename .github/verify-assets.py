"""Validate the accepted builds of v1.6.8 without executing any downloaded files."""
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path.cwd()
sys.path.insert(0, str(ROOT / "scripts"))
from build_release import VERSION, archive_bytes, release_files
from build_portable_skill import ENTRYPOINT, portable_bytes, portable_name

REPO = "zhoy0409-debug/polish-sci-figures"
CANDIDATE = "f5e3310036299f0a45c388840b63d5c5183f62d1"
TREE = "a6fb01e81208534ec5c74d8c88bab25378ecb7ba"
APP = "0.2.9"
TAG = "v1.6.8"
PREFIX = f"polish-sci-figures-Studio-{APP}-"
SETUP = PREFIX + "Setup-x64.exe"
PORTABLE = PREFIX + "Portable-x64.zip"
SKILL = f"polish-sci-figures-{TAG}-skill.zip"
SUITE = f"sci-figure-suite-{TAG}.zip"
MACS = {arch: PREFIX + f"macOS-{arch}-Preview.zip" for arch in ("arm64", "x86_64")}
NAMES = sorted((SETUP, PORTABLE, SKILL, SUITE, *MACS.values()))
OUT = ROOT / "verified"
RUNS = {
    "windows": (50877896508, "windows-release-candidate.yml", CANDIDATE),
    "macos": (50877896539, "macos-preview.yml", CANDIDATE),
    "checks": (50877922442, "python-app.yml", CANDIDATE),
    "downloads": (50879894353, "verify-v1.6.8.yml", "90f38d1d620c38b2fc52525501adece1197eac32"),
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def api(endpoint):
    return json.loads(subprocess.check_output(["gh", "api", f"repos/{REPO}/{endpoint}"]))


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def verify_checks():
    report = {}
    for role, (number, workflow, source) in RUNS.items():
        r = api(f"actions/runs/{number}")
        require(r["head_sha"] == source and r["head_repository"]["full_name"] == REPO, role)
        require(r["path"].split("@")[0] == ".github/workflows/" + workflow, role)
        require(r["status"] == "completed" and r["conclusion"] == "success", role)
        jobs = api(f"actions/runs/{number}/jobs?filter=latest&per_page=100")["jobs"]
        ok = [j["name"] for j in jobs if j["conclusion"] == "success"]
        skipped = [j["name"] for j in jobs if j["conclusion"] == "skipped"]
        require(len(jobs) == len(ok) + len(skipped), role)
        require(len(ok) == {"checks": 11, "macos": 2, "windows": 1, "downloads": 1}[role], role)
        if skipped:
            require(role == "checks" and skipped == ["windows-stable-upgrade"], role)
        report[role] = dict(url=r["html_url"], commit=source, attempt=r["run_attempt"],
                            passed=ok, skipped=skipped)
    return report


def get_artifact(role, label, directory, wanted):
    run_id = RUNS[role][0]
    objects = api(f"actions/runs/{run_id}/artifacts?per_page=100")["artifacts"]
    matches = [a for a in objects if a["name"] == label and not a["expired"]]
    require(len(matches) == 1, label)
    artifact = matches[0]
    path = directory / (label + ".zip")
    with path.open("wb") as output:
        subprocess.run(["gh", "api", f"repos/{REPO}/actions/artifacts/{artifact['id']}/zip"],
                       stdout=output, check=True)
    require("sha256:" + digest(path) == artifact["digest"], f"Artifact digest mismatch for {label}")
    result = {}
    with zipfile.ZipFile(path) as archive:
        for name in wanted:
            entries = [n for n in archive.namelist() if n.split("/")[-1] == name]
            require(len(entries) == 1, f"{label} does not contain one {name}")
            target = directory / label / name
            target.parent.mkdir(exist_ok=True)
            with archive.open(entries[0]) as source, target.open("wb") as dest:
                shutil.copyfileobj(source, dest)
            result[name] = target
    print("Verified", label, artifact["digest"], flush=True)
    return result


def check_delivery(parts, name):
    path = parts[name]
    sums = parts["SHA256SUMS.txt"].read_text(encoding="utf-8-sig").splitlines()
    require(f"{digest(path)}  {name}" in sums, f"Checksum mismatch for {name}")
    if name == SETUP:
        with path.open("rb") as handle:
            require(handle.read(2) == b"MZ", "Installer is not a PE")
    else:
        with zipfile.ZipFile(path) as package:
            require(package.testzip() is None, f"Bad ZIP member in {name}")
            if name == PORTABLE:
                info = json.loads(package.read("Figure Studio/_internal/suite/build-info.json"))
                require(info["platform"] == "windows-x86_64" and info["version"] == APP
                        and info["suiteVersion"] == TAG and not info["requiresSystemPython"], "Portable identity")
                demo = "demo/first-figure/first-figure.json"
                require(package.read("Figure Studio/_internal/suite/" + demo) == Path(demo).read_bytes(), "Example changed")
            else:
                info = plistlib.loads(package.read("Figure Studio.app/Contents/Info.plist"))
                require(info["CFBundleShortVersionString"] == APP, "Mac app version")
                require(info["CFBundleIdentifier"] == "io.github.zhoy0409-debug.figure-studio.preview", "Mac app ID")
    shutil.copyfile(path, OUT / name)


def check_skills(parts):
    files = {p.relative_to(ROOT).as_posix():p for p in release_files()}
    names = set(files)
    members = {}
    for name in [SKILL, SUITE]:
        portable = name == SKILL
        with zipfile.ZipFile(parts[name]) as archive:
            require(len(archive.namelist()) == len(files) + int(portable), "Archive size mismatch " + name)
            if portable:
                require(archive.read("polish-sci-figures/SKILL.md") == ENTRYPOINT.read_bytes(), "Skill entry")
                require(sum(n.lower().endswith("/skill.md") for n in archive.namelist()) == 1, "Skill count")
            for key, p in files.items():
                arcname = "polish-sci-figures/suite/" + portable_name(key) if portable else key
                expected = (portable_bytes if portable else archive_bytes)(p, names, TAG)
                require(archive.read(arcname) == expected, f"Mismatch in {name} at {key}")
            members[name] = len(archive.namelist())
        shutil.copyfile(parts[name], OUT / name)
    return members


def check_windows_evidence(parts):
    def read(name):
        return json.loads(parts[name].read_text(encoding="utf-8-sig"))
    install = read("installer-verification.json")
    upgrade = read("official-upgrade-result.json")
    require(install["version"] == APP and install["passed"] is True, "Installation acceptance")
    require(install["selfTest"]["frozen"] and install["selfTest"]["passed"], "Frozen runtime")
    require(len(install["checks"]) >= 5, "Installation evidence incomplete")
    require(upgrade["from"] == "0.2.8" and upgrade["to"] == APP, "Upgrade version")
    keys = ["installedWithSameIdentity", "originPreserved", "projectAndHistoryPreserved",
            "frozenSelfTest", "pngExported"]
    require(all(upgrade[k] is True for k in keys), "Upgrade evidence incomplete")
    require(re.fullmatch("[0-9a-fA-F]{64}", upgrade["backupSha256"]), "Backup digest")
    return {"runner": "GitHub-hosted Windows x64", "installation": install["checks"],
            "upgrade": {k:upgrade[k] for k in ["from","to","backupSha256",*keys]},
            "scope": "Silent installation and upgrade on a hosted runner. The interactive setup wizard was not evaluated."}


def main():
    require(os.environ["GITHUB_REPOSITORY"] == REPO and VERSION == TAG, "Repository and release")
    require(api("git/commits/" + CANDIDATE)["tree"]["sha"] == TREE, "Source tree")
    runs = verify_checks()
    OUT.mkdir()
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        win = get_artifact("windows", "windows-maintenance-candidate", root,
                           [SETUP, PORTABLE, SKILL, SUITE, "SHA256SUMS.txt"])
        proof = get_artifact("windows", "windows-maintenance-evidence", root,
                             ["installer-verification.json", "official-upgrade-result.json"])
        acceptance = check_windows_evidence(proof)
        for name in (SETUP, PORTABLE):
            check_delivery(win, name)
        counts = check_skills(win)
        for arch, name in MACS.items():
            parts = get_artifact("macos", f"figure-studio-macos-{arch}-unsigned-preview", root,
                                 [name, "SHA256SUMS.txt"])
            check_delivery(parts, name)
    hashes = {name: digest(OUT / name) for name in NAMES}
    checked_hashes = {
        "sci-figure-suite-v1.6.8.zip": "77ce64ee9ddf2250a6770a72dbde551ff4b9b32a9d689c93b3ed01e54d904431",
        "polish-sci-figures-v1.6.8-skill.zip": "4e5c8ec472e458cc9088f78748f206cf1f8a5049f605838c35896c6bda12e832",
        "polish-sci-figures-Studio-0.2.9-Portable-x64.zip": "c6e3fc6be3cc9328a74575985f1cdf111affc00e9bd2bedd884e76acbf915fd1",
        "polish-sci-figures-Studio-0.2.9-Setup-x64.exe": "de11407c5208f53e2c1c54a5ce30a7d1546beef5db259b128c28467f32c12d40",
        "polish-sci-figures-Studio-0.2.9-macOS-arm64-Preview.zip": "86c30b0c87f3926e18b10ba018b592ef2c945ffc38c1fdc9e1715feb0b910f72",
        "polish-sci-figures-Studio-0.2.9-macOS-x86_64-Preview.zip": "33d2ff6e89cf7ac73280f2b17abc0e93e1a03d7049b4b1452bf3c11671d3c661"
    }
    require(all(hashes[f] == expected for f,expected in checked_hashes.items()), "Previously tested file changed")
    intel = {"firstAttempt": "https://github.com/zhoy0409-debug/polish-sci-figures/actions/runs/50877896539/attempts/1",
             "job": 157041526520, "elements": 10000, "samples": 12, "firstMedianMs": 80.4,
             "firstP95Ms": 152.0, "limitMs": 150.0, "exceededLimit": 1,
             "note": "The first Intel Mac attempt exceeded the pointer-up latency limit. The same commit was retested with unchanged thresholds. See the accepted run for the full checks."}
    smoke = {"source": runs["downloads"]["url"], "syntheticUnits": 24,
             "windowsPortable": ["switch all three views", "save and reopen", "verify analysis", "export SVG"],
             "suiteAndSingleEntrySkill": {"candidatesEach": 10, "treatmentMinusControl": 2.475}}
    timings = {
        "arm64": {
            "5000": {
                "limitMs": 100,
                "p95Ms": [
                    38.9,
                    30.2,
                    30.5
                ],
                "samplesPerRun": 12
            },
            "10000": {
                "limitMs": 150,
                "p95Ms": [
                    42,
                    42.4,
                    37.2
                ],
                "samplesPerRun": 12
            }
        },
        "x86_64": {
            "5000": {
                "limitMs": 100,
                "p95Ms": [
                    60.6,
                    60,
                    61.6
                ],
                "samplesPerRun": 12
            },
            "10000": {
                "limitMs": 150,
                "p95Ms": [
                    72.5,
                    73.8,
                    71.7
                ],
                "samplesPerRun": 12
            }
        }
    }
    report = dict(macPointerUp=timings, intelPreviewRetest=intel, downloadChecks=smoke, suite=TAG, studio=APP, builtFrom=CANDIDATE, tree=TREE, checks=runs,
                  windows=acceptance, archiveFiles=counts, sha256=hashes,
                  macOS="Apple Silicon and Intel previews for macOS 15 or newer, ad-hoc signed and not notarized.")
    (OUT / "VALIDATION.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    sums = "".join(f"{value}  {name}\n" for name, value in hashes.items())
    (OUT / "SHA256SUMS.txt").write_text(sums, encoding="ascii")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
