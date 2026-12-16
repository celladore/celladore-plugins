"""Render the single Celladore Slack app manifest for a deployed gateway."""

from argparse import ArgumentParser
import json
from pathlib import Path
from urllib.parse import urlsplit


def manifest(public_origin: str) -> dict:
    origin = public_origin.rstrip("/")
    parsed = urlsplit(origin)
    if (parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password
            or parsed.path or parsed.query or parsed.fragment):
        raise ValueError("public origin must be an HTTPS origin without a path, query, or fragment")
    return {
        "_metadata": {"major_version": 1, "minor_version": 1},
        "display_information": {
            "name": "Celladore",
            "description": "Celladore product workflows in Slack",
            "background_color": "#171B27",
        },
        "features": {
            "bot_user": {"display_name": "Celladore", "always_online": False},
            "slash_commands": [{
                "command": "/celladore",
                "description": "Use Celladore products from Slack",
                "usage_hint": "baton <action>",
                "should_escape": False,
                "url": f"{origin}/slack/commands",
            }],
        },
        "oauth_config": {
            "redirect_urls": [f"{origin}/slack/oauth/callback"],
            "scopes": {"bot": ["chat:write", "commands", "channels:read", "groups:read", "im:write"]},
        },
        "settings": {
            "org_deploy_enabled": False,
            "socket_mode_enabled": False,
            "token_rotation_enabled": False,
        },
    }


def main() -> None:
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--origin", required=True, help="Public HTTPS origin of the shared Slack gateway")
    parser.add_argument("--output", type=Path, help="Write JSON to this path instead of stdout")
    args = parser.parse_args()
    rendered = json.dumps(manifest(args.origin), indent=2) + "\n"
    if args.output:
        args.output.write_text(rendered, encoding="utf-8")
    else:
        print(rendered, end="")


if __name__ == "__main__":
    main()
