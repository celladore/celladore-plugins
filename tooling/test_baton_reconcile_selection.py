"""Static conformance for the natural-language reconciliation selection contract."""
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1] / "plugins/baton"
COMMON = ROOT / "common/commands/reconcile-next.md"
COPIES = [ROOT / "providers" / host / "commands/reconcile-next.md"
          for host in ("claude", "codex", "grok")]


def selection_section(path):
    text = path.read_text(encoding="utf-8")
    return text.split("### 1) Select the next ticket\n", 1)[1].split("### 2)", 1)[0]


class ReconcileTicketSelectionTests(unittest.TestCase):
    def test_all_provider_selection_contracts_match(self):
        expected = selection_section(COMMON)
        for copy in COPIES:
            with self.subTest(provider=copy.parent.parent.name):
                self.assertEqual(selection_section(copy), expected)

    def test_explicit_id_is_authoritative_and_priority_is_absent_id_only(self):
        section = selection_section(COMMON)
        steps = re.findall(r"^\d+\. (.+)$", section, flags=re.MULTILINE)
        self.assertEqual(len(steps), 4)
        project, explicit, discovery, selected = steps
        self.assertIn("canonical UUID", project)
        self.assertTrue(explicit.startswith("**If a ticket ID is provided:**"))
        self.assertIn("select only that exact ticket", explicit)
        self.assertIn("unambiguously within the visible project's task results", explicit)
        self.assertIn("without restricting lookup to open work", explicit)
        self.assertIn("stop and explain the blocker", explicit)
        self.assertIn("Never rank or substitute another ticket", explicit)
        self.assertIn("even if another result has higher priority", explicit)
        self.assertNotIn("highest-priority candidate", explicit)
        self.assertTrue(discovery.startswith("**Only if no ticket ID is provided:**"))
        self.assertIn("highest-priority candidate", discovery)
        self.assertEqual(section.count("highest-priority candidate"), 1)
        self.assertTrue(selected.startswith("For either selection path"))
        self.assertIn("selected ticket's current record and comment summary", selected)
        self.assertIn("required comments are unavailable, stop", selected)
        self.assertIn("Do not switch tickets", selected)


if __name__ == "__main__":
    unittest.main()
