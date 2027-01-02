"""Build and validate Celladore's provider packages and marketplace manifests."""

from argparse import ArgumentParser
import hashlib
import json
from pathlib import Path
import struct
import sys
from io import BytesIO
from zipfile import ZipFile, ZipInfo, ZIP_STORED

import google_baton_packages
from build_baton_openai_draft_zip import checked_documents as check_openai_draft

ROOT = Path(__file__).resolve().parents[1]
HOSTS = ("claude", "codex", "grok", "gemini")
CONFIG = json.loads((ROOT / "tooling/products.json").read_text(encoding="utf-8"))["products"]
IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".ttf", ".otf", ".woff", ".woff2", ".ico", ".bmp", ".avif", ".tif", ".tiff", ".eot"}


def mappings(product: str, settings: dict):
    base = ROOT / "plugins" / product
    common = base / "common"
    for host in HOSTS:
        if product == "baton" and host == "grok" and settings.get("grokLocalLicense") == "MIT":
            # This provider copy alone has a separate license. Never copy it back to common.
            continue
        yield common / "LICENSE", base / "providers" / host / "LICENSE"
    png = common / "assets/icon.png"
    yield png, base / "providers/claude/.claude-plugin/icon.png"
    for host in HOSTS[1:]:
        yield png, base / "providers" / host / "icon.png"
    svg = common / "assets/icon.svg"
    if svg.exists():
        for host in HOSTS[1:]:
            yield svg, base / "providers" / host / "icon.svg"
    for skill in sorted((common / "skills").glob("*/SKILL.md")):
        for host in HOSTS:
            if host != "claude" or settings["claudeSkills"] == "shared":
                yield skill, base / "providers" / host / "skills" / skill.parent.name / "SKILL.md"
    for command in sorted((common / "commands").glob("*.md")):
        for host in HOSTS[:3]:
            if host != "claude" or settings.get("claudeCommands", "shared") == "shared":
                yield command, base / "providers" / host / "commands" / command.name


def write_or_check(path: Path, content: bytes, check: bool, drift: list[str]):
    if check:
        actual = path.read_bytes() if path.is_file() else None
        if actual is not None and path.suffix in {".json", ".md", ".svg", ".py", ".toml"}:
            actual = actual.replace(b"\r\n", b"\n")
            content = content.replace(b"\r\n", b"\n")
        if actual != content:
            drift.append(str(path.relative_to(ROOT)))
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)


def mcp_bundle_content(source: Path, files: list[str]) -> bytes:
    """Build a stable MCPB archive from an explicit source allowlist."""
    output = BytesIO()
    with ZipFile(output, "w") as archive:
        for name in sorted(files):
            path = source / name
            info = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            info.compress_type = ZIP_STORED
            info.create_system = 3
            info.external_attr = 0o644 << 16
            content = path.read_bytes()
            if path.suffix in {".py", ".json", ".toml"}:
                content = content.replace(b"\r\n", b"\n")
            archive.writestr(info, content)
    return output.getvalue()


def marketplace_documents():
    claude = {
        "name": "celladore",
        "owner": {"name": "Celladore Systems", "url": "https://github.com/celladore"},
        "description": "Celladore product plugins for Claude Code.",
        "plugins": [],
    }
    codex = {"name": "celladore", "interface": {"displayName": "Celladore"}, "plugins": []}
    grok = {
        "name": "celladore",
        "description": "Celladore product plugins for Grok Build.",
        "owner": {"name": "Celladore Systems"},
        "plugins": [],
    }
    native_grok = {
        "name": "celladore-grok-build",
        "owner": {"name": "Celladore Systems"},
        "metadata": {"description": "Prepared Celladore packages for native Grok Build review."},
        "plugins": [],
    }
    for product, settings in CONFIG.items():
        base = ROOT / "plugins" / product / "providers"
        c = json.loads((base / "claude/.claude-plugin/plugin.json").read_text(encoding="utf-8"))
        x = json.loads((base / "codex/plugin.json").read_text(encoding="utf-8"))
        g = json.loads((base / "grok/plugin.json").read_text(encoding="utf-8"))
        category = settings["category"]
        claude["plugins"].append({
            "name": c["name"],
            "source": f"./plugins/{product}/providers/claude",
            "description": c["description"],
            "category": category.lower().replace(" ", "-"),
            "tags": c.get("keywords", []),
        })
        codex["plugins"].append({
            "name": x["name"],
            "source": {"source": "local", "path": f"./plugins/{product}/providers/codex"},
            "policy": {"installation": "AVAILABLE", "authentication": "ON_INSTALL"},
            "category": category,
        })
        grok["plugins"].append({
            "name": g["name"],
            "description": g["description"],
            "category": category.lower().replace(" ", "-"),
            "source": {"type": "local", "path": f"./plugins/{product}/providers/grok"},
            **({"license": "MIT"} if product == "baton" and settings.get("grokLocalLicense") == "MIT" else {}),
        })
        if product == "baton" and settings.get("grokNativeMarketplace"):
            native = json.loads((base / "grok/.cursor-plugin/plugin.json").read_text(encoding="utf-8"))
            native_grok["plugins"].append({
                "name": native["name"],
                "source": f"plugins/{product}/providers/grok",
                "description": native["description"],
                "version": native["version"],
                "license": native["license"],
            })
    return {
        ROOT / ".claude-plugin/marketplace.json": claude,
        ROOT / ".agents/plugins/marketplace.json": codex,
        ROOT / ".grok-plugin/marketplace.json": grok,
        **({ROOT / ".cursor-plugin/marketplace.json": native_grok} if native_grok["plugins"] else {}),
    }


def validate_product(product: str, settings: dict, errors: list[str]):
    base = ROOT / "plugins" / product
    versions = set()
    for host in HOSTS:
        package = base / "providers" / host
        if not (package / "README.md").is_file() or not (package / "LICENSE").is_file():
            errors.append(f"{product}/{host}: missing README or LICENSE")
        manifest = package / (".claude-plugin/plugin.json" if host == "claude" else "gemini-extension.json" if host == "gemini" else "plugin.json")
        data = json.loads(manifest.read_text(encoding="utf-8"))
        versions.add(data["version"])
        if data.get("repository") and data["repository"] != "https://github.com/celladore/celladore-plugins":
            errors.append(f"{product}/{host}: repository points outside canonical source")
    if len(versions) != 1:
        errors.append(f"{product}: provider versions differ: {sorted(versions)}")
    if product == "baton" and settings.get("grokLocalLicense") == "MIT":
        grok = base / "providers/grok"
        license_text = (grok / "LICENSE").read_text(encoding="utf-8")
        portable = json.loads((grok / "plugin.json").read_text(encoding="utf-8"))
        native = json.loads((grok / ".cursor-plugin/plugin.json").read_text(encoding="utf-8"))
        if not license_text.startswith("MIT License\n\nCopyright (c) 2026 Celladore Systems\n"):
            errors.append("baton/grok: missing separate MIT copyright/license")
        if portable.get("license") != "MIT" or native.get("license") != "MIT":
            errors.append("baton/grok: both manifest formats must denote MIT")
        if any(portable.get(field) != native.get(field) for field in ("name", "version", "repository")):
            errors.append("baton/grok: native/portable package identities differ")
    claude = base / "providers/claude"
    manifest = json.loads((claude / ".claude-plugin/plugin.json").read_text(encoding="utf-8"))
    icon = claude / ".claude-plugin/icon.png"
    if manifest.get("icon") != "./.claude-plugin/icon.png":
        errors.append(f"{product}: Claude icon path is missing or incorrect")
    if not icon.is_file():
        errors.append(f"{product}: Claude icon file is missing")
    else:
        png = icon.read_bytes()
        if png[:8] != b"\x89PNG\r\n\x1a\n" or len(png) < 24:
            errors.append(f"{product}: Claude icon is not PNG")
        else:
            width, height = struct.unpack(">II", png[16:24])
            if width != height or not 512 <= width <= 2048 or len(png) > 2_000_000:
                errors.append(f"{product}: Claude icon must be square, 512-2048px, under 2 MB")
    extra_images = [p for p in claude.rglob("*") if p.is_file() and p.suffix.lower() in IMAGE_SUFFIXES and p != icon]
    if extra_images:
        errors.append(f"{product}: unexpected Claude images/fonts: {extra_images}")
    # Preserve the historic serving asset baseline. A separately reviewed,
    # version-pinned candidate may designate the exact replacement PNG; this
    # does not assert that the candidate is already serving in the directory.
    if baseline := settings.get("claudeDirectoryAssetBaseline"):
        actual_assets = {
            p.relative_to(claude).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in claude.rglob("*")
            if p.is_file() and p.suffix.lower() in IMAGE_SUFFIXES
        }
        asset_candidate = settings.get("claudeDirectoryAssetCandidate")
        expected = baseline["sha256"]
        if asset_candidate and manifest["version"] == asset_candidate["version"]:
            source_svg = (base / "common/assets/icon.svg").read_bytes().replace(b"\r\n", b"\n")
            if hashlib.sha256(source_svg).hexdigest() != asset_candidate["sourceSvgSha256"]:
                errors.append(f"{product}: candidate mark source changed; review required")
            expected = asset_candidate["sha256"]
        if actual_assets != expected:
            errors.append(
                f"{product}: Claude directory asset set differs from the "
                f"reviewed serving baseline or exact version-pinned candidate"
            )
    if settings["claudeSkills"] == "local" and not list((claude / "skills").glob("*/SKILL.md")):
        errors.append(f"{product}: local Claude skills are missing")
    if settings.get("claudeCommands") == "local" and not list((claude / "commands").glob("*.md")):
        errors.append(f"{product}: local Claude commands are missing")


def main() -> int:
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("build", "check"))
    action = parser.parse_args().action
    drift = []
    errors = []
    found = {p.name for p in (ROOT / "plugins").iterdir() if p.is_dir()}
    if found != set(CONFIG):
        errors.append(f"product folders differ from tooling/products.json: {sorted(found ^ set(CONFIG))}")
    for product, settings in CONFIG.items():
        for source, target in mappings(product, settings):
            if not source.is_file():
                errors.append(f"missing source: {source.relative_to(ROOT)}")
                continue
            write_or_check(target, source.read_bytes(), action == "check", drift)
        if bundle_name := settings.get("claudeMcpBundle"):
            source = ROOT / "plugins" / product / "common/mcpb"
            target = ROOT / "plugins" / product / "providers/claude/servers" / bundle_name
            files = settings.get("claudeMcpFiles", [])
            if not files or "manifest.json" not in files or any(not (source / name).is_file() for name in files):
                errors.append(f"{product}: MCPB source allowlist is missing files")
            else:
                write_or_check(target, mcp_bundle_content(source, files), action == "check", drift)
    for path, document in marketplace_documents().items():
        content = (json.dumps(document, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
        write_or_check(path, content, action == "check", drift)
    # Google has an additional native Antigravity package for Baton only.
    # The OpenAI compatibility view is validated here but no archive is emitted.
    try:
        if action == "build":
            google_baton_packages.build()
        google_baton_packages.check()
        check_openai_draft()
    except (ValueError, OSError, TypeError, KeyError) as exc:
        errors.append(f"Baton distribution draft check failed: {exc}")
    if action == "check":
        for product, settings in CONFIG.items():
            validate_product(product, settings, errors)
    if drift or errors:
        for message in errors + [f"generated file differs: {path}" for path in drift]:
            print(message, file=sys.stderr)
        return 1
    print(f"{action}: {len(CONFIG)} product packages OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
