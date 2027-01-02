"""Static proof of the isolated native Claude candidate contract."""
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
CLAUDE = ROOT / "plugins/baton/providers/claude"

class ClaudeCandidateTests(unittest.TestCase):
    def test_exact_existing_native_scope_request(self):
        config = json.loads((CLAUDE / ".mcp.json").read_text(encoding="utf-8"))
        self.assertEqual(config, {"mcpServers": {"baton": {
            "type": "http", "url": "https://mcp.baton.celladoresystems.com/mcp",
            "oauth": {"clientId": "celladore-claude-code", "callbackPort": 32403,
                      "scopes": "baton.tasks.read baton.tasks.create baton.tasks.write"}}}})

    def test_copy_keeps_approval_and_connection_boundaries(self):
        text = (CLAUDE / "README.md").read_text(encoding="utf-8")
        for phrase in ("does not prove that a signed-in native Claude Code session is read-only",
                       "does not create an account, workspace, grant or subscription",
                       "not exposed by this native OAuth package",
                       "independent Celladore Identity is not yet verified",
                       "do not establish OAuth write access"):
            self.assertIn(phrase, text)

    def test_only_expected_package_files(self):
        self.assertEqual({p.relative_to(CLAUDE).as_posix() for p in CLAUDE.rglob("*") if p.is_file()},
                         {".claude-plugin/plugin.json", ".claude-plugin/icon.png", ".mcp.json", "README.md", "LICENSE",
                          "commands/next.md", "commands/reconcile-next.md", "skills/baton-setup/SKILL.md", "skills/baton-workflow/SKILL.md"})

if __name__ == "__main__":
    unittest.main()
