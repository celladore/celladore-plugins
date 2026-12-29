"""Build/check only the Baton Google package and create offline distribution candidates."""
from argparse import ArgumentParser
import hashlib
from io import BytesIO
import json
from pathlib import Path
import re
from zipfile import ZipFile, ZipInfo, ZIP_STORED

ROOT = Path(__file__).resolve().parents[1]
BATON = ROOT / "plugins/baton"
COMMON = BATON / "common"
GEMINI = BATON / "providers/gemini"
ANTIGRAVITY = BATON / "providers/antigravity"
SHARED = {
    "LICENSE": "LICENSE",
    "skills/baton-setup/SKILL.md": "skills/baton-setup/SKILL.md",
    "skills/baton-workflow/SKILL.md": "skills/baton-workflow/SKILL.md",
}
AGY_GENERATED = {**SHARED, "assets/logo.svg": "assets/icon.svg"}
GEMINI_GENERATED = {**SHARED, "icon.svg": "assets/icon.svg", "icon.png": "assets/icon.png"}
PACKAGE_FILES = {
    "gemini": {"gemini-extension.json", "GEMINI.md", "README.md", *GEMINI_GENERATED},
    "antigravity": {"plugin.json", "README.md", *AGY_GENERATED},
}
PACKAGE_ROOTS = {"gemini": GEMINI, "antigravity": ANTIGRAVITY}


def normalized(path):
    if not path.is_file() or path.is_symlink():
        raise ValueError("Missing or nonregular package source")
    raw = path.read_bytes()
    return raw if path.suffix == ".png" else raw.replace(b"\r\n", b"\n")


def build():
    for target, source in AGY_GENERATED.items():
        path = ANTIGRAVITY / target
        if path.is_symlink() or any(parent.is_symlink() for parent in path.parents if parent != ROOT):
            raise ValueError("Unexpected link in generated path")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(normalized(COMMON / source))


def exact_files(root, expected):
    if root.is_symlink() or not root.is_dir():
        raise ValueError("Invalid package root")
    files = set()
    for p in root.rglob("*"):
        if p.is_symlink():
            raise ValueError("Package contains a link")
        if p.is_file():
            files.add(p.relative_to(root).as_posix())
    if files != expected:
        raise ValueError("Package file inventory changed; review before distribution")


def unique_json(path):
    def unique(items):
        obj = {}
        for key, value in items:
            if key in obj:
                raise ValueError("Duplicate manifest key")
            obj[key] = value
        return obj
    return json.loads(normalized(path), object_pairs_hook=unique)


def check_manifests(gemini, agy):
    if set(gemini) != {"name", "version", "description", "contextFileName"}:
        raise ValueError("Unexpected Gemini manifest setting; connected access is not configured")
    if gemini["name"] != "baton" or gemini["contextFileName"] != "GEMINI.md":
        raise ValueError("Unexpected Gemini identity/context")
    version = gemini["version"]
    if not isinstance(version, str) or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError("Invalid release version")
    required = {"$schema", "name", "displayName", "version", "description", "logo",
                "suggestedPrompts", "author", "homepage", "repository", "license", "keywords"}
    if set(agy) != required:
        raise ValueError("Unexpected Antigravity manifest setting; connected access is not configured")
    if (agy["$schema"] != "https://antigravity.google/schemas/v1/plugin.json"
            or agy["name"] != "baton" or agy["displayName"] != "Baton"
            or agy["version"] != version or agy["logo"] != "assets/logo.svg"
            or agy["license"] != "LicenseRef-Celladore-Proprietary"
            or agy["repository"] != "https://github.com/celladore/celladore-plugins"):
        raise ValueError("Unexpected Antigravity identity, version, asset, license or source")
    if agy["author"] != {"name": "Celladore Systems", "url": "https://celladoresystems.com"}:
        raise ValueError("Unexpected publisher")
    if agy["homepage"] != "https://baton.celladoresystems.com":
        raise ValueError("Unexpected homepage")
    return version


def check():
    for host, root in PACKAGE_ROOTS.items():
        exact_files(root, PACKAGE_FILES[host])
    for root, generated in [(GEMINI, GEMINI_GENERATED), (ANTIGRAVITY, AGY_GENERATED)]:
        for target, source in generated.items():
            if normalized(root / target) != normalized(COMMON / source):
                raise ValueError("Generated shared content differs from canonical source")
    version = check_manifests(unique_json(GEMINI / "gemini-extension.json"),
                              unique_json(ANTIGRAVITY / "plugin.json"))
    for root in PACKAGE_ROOTS.values():
        text = normalized(root / "README.md").decode("utf-8")
        if "does not" not in text or "MCP" not in text or "planned" not in text:
            raise ValueError("No explicit connection limitation")
    return version


def archive_bytes(host):
    check()
    output = BytesIO()
    with ZipFile(output, "w") as archive:
        for name in sorted(PACKAGE_FILES[host]):
            info = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            info.compress_type = ZIP_STORED
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, normalized(PACKAGE_ROOTS[host] / name))
    return output.getvalue()


def archive_to(directory):
    version = check()
    if not directory.is_dir() or directory.is_symlink():
        raise ValueError("Choose an existing local output directory")
    outputs = [(directory / f"baton-{label}-{version}.zip", archive_bytes(host))
               for host, label in [("gemini", "gemini-cli"), ("antigravity", "antigravity")]]
    if any(path.exists() or path.is_symlink() for path, _ in outputs):
        raise ValueError("Archive destination exists; no overwrite")
    for path, content in outputs:
        with path.open("xb") as f:
            f.write(content)
        print(f"{path.name} sha256:{hashlib.sha256(content).hexdigest()}")


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("build", "check", "archive"))
    parser.add_argument("--output-directory", type=Path)
    args = parser.parse_args()
    try:
        if args.action == "archive":
            if args.output_directory is None:
                raise ValueError("Archive action requires an explicit output directory")
            archive_to(args.output_directory)
        else:
            if args.output_directory is not None:
                raise ValueError("Output directory is only used for archive")
            if args.action == "build":
                build()
            print(f"Google Baton packages {check()} validated locally. No connections or publication.")
    except (ValueError, OSError, TypeError, KeyError) as exc:
        parser.exit(1, str(exc) + "\n")


if __name__ == "__main__":
    main()
