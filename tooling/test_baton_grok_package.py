"""Validate the separately licensed, disconnected Baton Grok package."""
import json
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]
BATON = ROOT / "plugins/baton"
GROK = BATON / "providers/grok"


class BatonGrokPackageTests(unittest.TestCase):
    def test_license_scope(self):
        proprietary = (ROOT / "LICENSE").read_text(encoding="utf-8")
        self.assertIn("Celladore Product Plugin — Proprietary License", proprietary)
        self.assertEqual((BATON / "common/LICENSE").read_text(encoding="utf-8"), proprietary)
        for host in ("claude", "codex", "gemini", "antigravity"):
            self.assertEqual((BATON / f"providers/{host}/LICENSE").read_text(encoding="utf-8"), proprietary)
        mit = (GROK / "LICENSE").read_text(encoding="utf-8")
        self.assertTrue(mit.startswith("MIT License\n\nCopyright (c) 2026 Celladore Systems\n"))
        self.assertIn("Permission is hereby granted, free of charge", mit)
        self.assertIn("copies or substantial portions of the Software", mit)
        self.assertIn('THE SOFTWARE IS PROVIDED "AS IS"', mit)

    def test_manifest_identity_and_native_marketplace(self):
        portable = json.loads((GROK / "plugin.json").read_text(encoding="utf-8"))
        native = json.loads((GROK / ".cursor-plugin/plugin.json").read_text(encoding="utf-8"))
        self.assertEqual(portable["$schema"], "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json")
        allowed = {"$schema", "name", "version", "description", "author", "homepage",
                   "repository", "license", "keywords", "extensions"}
        self.assertTrue(set(portable) <= allowed)
        self.assertRegex(portable["name"], r"^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$")
        for field in ("name", "version", "description", "author", "homepage", "repository", "license", "keywords"):
            self.assertEqual(native[field], portable[field], field)
        self.assertEqual(native["license"], "MIT")
        self.assertEqual(native["version"], "0.2.10")
        self.assertEqual(native["logo"], "icon.svg")
        self.assertTrue((GROK / native["logo"]).is_file())
        market = json.loads((ROOT / ".cursor-plugin/marketplace.json").read_text(encoding="utf-8"))
        self.assertEqual(len(market["plugins"]), 1)
        entry, = market["plugins"]
        self.assertEqual(entry["source"], "plugins/baton/providers/grok")
        self.assertEqual(entry["name"], native["name"])
        self.assertEqual(entry["license"], native["license"])

    def test_inventory_and_disconnected_boundary(self):
        actual = {p.relative_to(GROK).as_posix() for p in GROK.rglob("*") if p.is_file()}
        self.assertEqual(actual, {
            "LICENSE", "README.md", "plugin.json", ".cursor-plugin/plugin.json",
            "icon.png", "icon.svg", "commands/next.md", "commands/reconcile-next.md",
            "skills/baton-setup/SKILL.md", "skills/baton-workflow/SKILL.md",
        })
        for manifest in (GROK / "plugin.json", GROK / ".cursor-plugin/plugin.json"):
            data = json.loads(manifest.read_text(encoding="utf-8"))
            self.assertFalse({"mcpServers", "variables", "headers"} & set(data))
        for skill in (GROK / "skills").glob("*/SKILL.md"):
            text = skill.read_text(encoding="utf-8")
            self.assertRegex(text, r"(?s)^---\nname: [a-z0-9-]+\ndescription: .+?\n---")
        for command in (GROK / "commands").glob("*.md"):
            self.assertRegex(command.read_text(encoding="utf-8"), r"(?s)^---\ndescription: .+?\n---")


if __name__ == "__main__":
    unittest.main()
