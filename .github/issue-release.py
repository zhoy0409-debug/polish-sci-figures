"""Publish only the checked, merged v1.6.8 tree and its original distribution archives."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import time

REPO = "zhoy0409-debug/polish-sci-figures"
SOURCE = "f5e3310036299f0a45c388840b63d5c5183f62d1"
TREE = "a6fb01e81208534ec5c74d8c88bab25378ecb7ba"
TAG = "v1.6.8"
OUT = Path("verified")
TITLE = "Figure Studio 0.2.9 / Suite v1.6.8 — worksheet selection, sample IDs and reproducible figures"
PACKAGES = {
    "polish-sci-figures-Studio-0.2.9-Setup-x64.exe",
    "polish-sci-figures-Studio-0.2.9-Portable-x64.zip",
    "polish-sci-figures-Studio-0.2.9-macOS-arm64-Preview.zip",
    "polish-sci-figures-Studio-0.2.9-macOS-x86_64-Preview.zip",
    "polish-sci-figures-v1.6.8-skill.zip",
    "sci-figure-suite-v1.6.8.zip",
}
FILES = sorted(PACKAGES | {"VALIDATION.json", "SHA256SUMS.txt"})


def require(condition, message):
    if not condition:
        raise ValueError(message)


def api(endpoint, method="GET", data=None):
    args = ["gh", "api", "--method", method, f"repos/{REPO}/{endpoint}"]
    if data is not None:
        args.extend(["--input", "-"])
    return json.loads(subprocess.check_output(args, input=json.dumps(data).encode() if data else None))


def digest(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def check_assets(info, hashes, complete):
    pending = set(FILES)
    for asset in info["assets"]:
        key = asset["name"]
        require(key in pending and asset["state"] == "uploaded", "Invalid asset " + key)
        require(asset["size"] == (OUT / key).stat().st_size, "Size mismatch " + key)
        require(asset.get("digest") == "sha256:" + hashes[key], "Digest mismatch " + key)
        pending.remove(key)
    if complete:
        require(not pending, f"Missing assets {pending}")
    return sorted(pending)


def main():
    require(os.environ["GITHUB_REPOSITORY"] == REPO and os.environ["GITHUB_REF"] == "refs/heads/publish-v1.6.8", "Wrong ref")
    audit = json.loads((OUT / "VALIDATION.json").read_text(encoding="utf8"))
    require(audit["tree"] == TREE and audit["builtFrom"] == SOURCE and audit["suite"] == TAG, "Source mismatch")
    require(sorted(p.name for p in OUT.iterdir()) == FILES, "Incomplete asset set")
    hashes = {f:digest(OUT / f) for f in FILES}
    require({f:hashes[f] for f in PACKAGES} == audit["sha256"], "Unverified download")
    require("".join(f"{hashes[f]}  {f}\n" for f in sorted(PACKAGES)) == (OUT/"SHA256SUMS.txt").read_text(), "Bad checksum list")
    for attempt in range(60):
        info = api("pulls/59")
        require(info["head"]["sha"] == SOURCE and info["base"]["ref"] == "main", "PR changed")
        if info["merged"]:
            break
        require(info["state"] == "open", "Release PR was closed")
        if attempt == 0:
            print("Waiting for the accepted release PR to merge", flush=True)
        time.sleep(15)
    require(info["merged"], "Release PR not merged")
    target = info["merge_commit_sha"]
    require(api("git/ref/heads/main")["object"]["sha"] == target, "Main advanced")
    require(api("git/commits/" + target)["tree"]["sha"] == TREE, "Merged sources differ from tested tree")
    require(api("releases/latest")["tag_name"] == "v1.6.7", "Stable release changed")
    require(not api("git/matching-refs/tags/" + TAG), "Tag already exists")
    previous = [r for r in api("releases?per_page=100") if r["tag_name"] == TAG]
    notes = Path("docs/release-notes-v1.6.8.md").read_text(encoding="utf-8")
    if previous:
        require(len(previous) == 1, "Release conflict")
        draft = previous[0]
        require(draft["draft"] and draft["target_commitish"] == target and draft["name"] == TITLE
                and draft["body"].replace("\r\n","\n").strip() == notes.strip(), "Unrelated draft")
    else:
        draft = api("releases", "POST", dict(tag_name=TAG, target_commitish=target, draft=True,
                    name=TITLE, body=notes, prerelease=False))
    endpoint = f"releases/{draft['id']}"
    require(draft["draft"] and not draft["prerelease"], "Unexpected draft status")
    for f in check_assets(draft, hashes, False):
        print("Uploading", f, flush=True)
        subprocess.run(["gh","release","upload",TAG,str(OUT / f),"--repo",REPO], check=True)
    ready = api(endpoint)
    require(ready["draft"] and ready["target_commitish"] == target and ready["tag_name"] == TAG, "Draft changed")
    check_assets(ready, hashes, True)
    require(api("git/ref/heads/main")["object"]["sha"] == target, "Main advanced before publication")
    require(api("releases/latest")["tag_name"] == "v1.6.7", "Newer release appeared")
    final = api(endpoint, "PATCH", {"draft":False,"prerelease":False,"make_latest":"true"})
    require(not final["draft"] and not final["prerelease"] and final["tag_name"] == TAG, "Release status")
    check_assets(final, hashes, True)
    print(final["html_url"], flush=True)


if __name__ == "__main__":
    main()
