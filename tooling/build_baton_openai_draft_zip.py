"""Create a local, NOT-SUBMITTED Baton OpenAI directory draft ZIP.

Use the documented Codex compatibility format because the portable MCP schema
currently does not allow OpenAI's required server-level auth extensions. Keep
the canonical portable package for local marketplace authoring. No network
requests, credentials or portal actions are performed by this tool.
"""
from argparse import ArgumentParser
import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "plugins/baton/providers/codex"
KNOWN_MCP = "https://mcp.baton.celladoresystems.com/mcp"
KNOWN_CLIENT = "celladore-baton-openai-mcp"
KNOWN_ISSUER = "https://identity.mystira.app"
READ_TOOLS = {
    "get_task", "list_tasks", "list_my_tasks", "search_tasks", "what_is_next",
    "get_current_user", "list_projects", "list_organizations", "get_organization",
    "list_portfolios", "get_portfolio", "get_hierarchy_rollup",
    "list_hierarchy_tasks", "list_comments",
}


def checked_documents():
    plugin = json.loads((SOURCE / "plugin.json").read_text(encoding="utf-8"))
    mcp = json.loads((SOURCE / "mcp.json").read_text(encoding="utf-8"))
    ext = plugin["extensions"]["com.openai"]
    interface = ext["interface"]
    review = ext["review"]
    server = mcp["mcpServers"]["baton"]
    auth = server["extensions"]["com.openai"]["auth"]
    if set(mcp["mcpServers"]) != {"baton"} or server["url"] != KNOWN_MCP:
        raise ValueError("Unexpected endpoint; review this draft generator before changing its contract")
    if auth != {
        "type": "oauth",
        "authorizationUrl": KNOWN_ISSUER + "/connect/authorize",
        "tokenUrl": KNOWN_ISSUER + "/connect/token",
        "client": {"mode": "provided", "clientId": KNOWN_CLIENT},
        "resource": KNOWN_MCP,
        "baseScopes": ["openid", "profile", "email", "offline_access", "baton.tasks.read"],
    } or set(server) != {"type", "url", "extensions"} or server["type"] != "streamable-http":
        raise ValueError("Unexpected auth or headers; review the future real presenter before changing")
    if not (0 < len(interface["displayName"]) <= 30 and 0 < len(interface["shortDescription"]) <= 30
            and 0 < len(interface["longDescription"]) <= 4000):
        raise ValueError("OpenAI listing length")
    for key in ("websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL"):
        if not interface[key].startswith("https://") or len(interface[key]) > 1024:
            raise ValueError(f"Invalid HTTPS listing field {key}")
    if review.get("commerce") is not False or "demo_recording_url" in review or "test_credentials" in review:
        raise ValueError("Draft must not claim commerce or completed reviewer access")
    if len(review["test_cases"]["positive"]) != 5 or len(review["test_cases"]["negative"]) != 3:
        raise ValueError("Expected exactly five positive and three negative draft cases")
    for case in review["test_cases"]["positive"]:
        if not set(case["tools_triggered"].split(", ")) <= READ_TOOLS:
            raise ValueError("Claimed an unavailable hosted tool")
    if plugin["version"] != "0.2.8":
        raise ValueError("Review candidate version changed; update deliberately")

    # Explicit compatibility transform: root metadata and interface, native
    # paths; preserve the provider extension exactly. No root portable
    # manifest in the ZIP, otherwise it takes precedence over this format.
    compat = {k: v for k, v in plugin.items() if k not in {"$schema", "extensions"}}
    compat["skills"] = "./skills/"
    compat["mcpServers"] = "./.mcp.json"
    compat["interface"] = interface
    compat["extensions"] = {"com.openai": {k: v for k, v in ext.items() if k != "interface"}}
    compat_mcp = {"mcpServers": {"baton": {"url": server["url"], "extensions": server["extensions"]}}}
    return compat, compat_mcp


def build(output: Path):
    manifest, mcp = checked_documents()
    files = {
        ".codex-plugin/plugin.json": (json.dumps(manifest, indent=2, ensure_ascii=False) + "\n").encode("utf-8"),
        ".mcp.json": (json.dumps(mcp, indent=2) + "\n").encode("utf-8"),
    }
    for name in ("README.md", "LICENSE", "icon.png", "icon.svg",
                 "skills/baton-setup/SKILL.md", "skills/baton-workflow/SKILL.md"):
        path = SOURCE / name
        if not path.is_file():
            raise ValueError(f"Missing approved package file {name}")
        # Normalize checked-out text to Git's LF content for reproducibility
        # across Windows and Linux. Preserve image bytes (PNG) exactly.
        data = path.read_bytes()
        files[name] = data if path.suffix == ".png" else data.replace(b"\r\n", b"\n")
    # The public compatibility format includes skills and the single remote
    # MCP server. Private/repo-specific commands are not declared or bundled.
    if output.exists():
        raise FileExistsError(str(output))
    output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(output, "x", compression=ZIP_DEFLATED) as archive:
        for name, data in sorted(files.items()):
            info = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            archive.writestr(info, data)
    return list(sorted(files))


if __name__ == "__main__":
    cli = ArgumentParser(description=__doc__)
    cli.add_argument("--output", type=Path, required=True)
    args = cli.parse_args()
    print("DRAFT ONLY — not ready for submission:", args.output)
    for name in build(args.output):
        print(name)
