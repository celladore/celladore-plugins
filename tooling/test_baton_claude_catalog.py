"""Check the documented public Claude capability contract.

Optionally set BATON_SOURCE_ROOT to an authorized checkout to compare the
source-defined OAuth catalog. No credentials, private source copies or
live server calls are needed.
"""
import os
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]
README = ROOT / "plugins/baton/providers/claude/README.md"
READ = {
    "get_current_user", "list_projects", "list_tasks", "list_my_tasks",
    "search_tasks", "what_is_next", "get_task", "list_comments",
    "list_organizations", "get_organization", "list_portfolios",
    "get_portfolio", "get_hierarchy_rollup", "list_hierarchy_tasks",
}
CREATE = {"create_task"}
WRITE = {
    "update_task", "move_task", "task_done", "add_checklist_item",
    "complete_checklist_item", "log_agent_message", "add_comment",
}
LEASES = {"acquire_task_lease", "heartbeat_task_lease", "release_task_lease"}
EVIDENCE = {"record_task_evidence"}


class BatonClaudeCatalogTests(unittest.TestCase):
    def test_documented_member_catalog(self):
        text = README.read_text(encoding="utf-8")
        groups = {
            "Read (14)": READ,
            "Create (1)": CREATE,
            "Task changes (7)": WRITE,
            "Leases (3)": LEASES,
            "Evidence (1)": EVIDENCE,
        }
        documented = set()
        for label, expected in groups.items():
            row, = [line for line in text.splitlines() if line.startswith(f"| {label} |")]
            names = set(re.findall(r"`([a-z]+(?:_[a-z]+)+)`", row))
            self.assertEqual(names, expected, label)
            self.assertFalse(documented & names, label)
            documented.update(names)
        self.assertEqual(len(documented), 26)

    @unittest.skipUnless(os.getenv("BATON_SOURCE_ROOT"), "optional authorized Baton checkout")
    def test_public_contract_against_source(self):
        source = (Path(os.environ["BATON_SOURCE_ROOT"]) / "backend/src/mcp/server.ts").read_text(
            encoding="utf-8"
        )
        reads = source.split("export const OAUTH_READ_TOOLS = new Set([", 1)[1].split("]);", 1)[0]
        writes = source.split("export const OAUTH_MEMBER_WRITE_TOOLS:", 1)[1].split("]);", 1)[0]
        self.assertEqual(set(re.findall(r"'([^']+)'", reads)), READ)
        actual = dict(re.findall(r"\['([^']+)', '([^']+)'\]", writes))
        expected = (
            {name: "tasks:write" for name in WRITE}
            | {name: "leases:manage" for name in LEASES}
            | {name: "evidence:write" for name in EVIDENCE}
        )
        self.assertEqual(actual, expected)
        registered = set(re.findall(r"server\.registerTool\('([^']+)'", source))
        self.assertEqual(len(registered), 116)
        self.assertTrue((READ | CREATE | WRITE | LEASES | EVIDENCE) <= registered)


if __name__ == "__main__":
    unittest.main()
