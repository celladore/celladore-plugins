"""Verify the local OpenAI draft compatibility view, without a portal or OAuth call."""
from io import BytesIO
import json
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile

from build_baton_openai_draft_zip import SOURCE, build, checked_documents


class OpenAIDraftPackageTests(unittest.TestCase):
    def test_deterministic_exact_compatibility_view(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            first, second = root / "first.zip", root / "second.zip"
            names = build(first)
            self.assertEqual(names, build(second))
            self.assertEqual(first.read_bytes(), second.read_bytes())
            expected = {
                ".codex-plugin/plugin.json", ".mcp.json", "README.md", "LICENSE",
                "icon.png", "icon.svg", "skills/baton-setup/SKILL.md",
                "skills/baton-workflow/SKILL.md",
            }
            with ZipFile(BytesIO(first.read_bytes())) as archive:
                self.assertEqual(set(archive.namelist()), expected)
                self.assertIsNone(archive.testzip())
                manifest = json.loads(archive.read(".codex-plugin/plugin.json"))
                mcp = json.loads(archive.read(".mcp.json"))
                self.assertEqual((manifest, mcp), checked_documents())
                self.assertEqual(manifest["mcpServers"], "./.mcp.json")
                self.assertEqual(manifest["skills"], "./skills/")
                self.assertFalse(manifest["extensions"]["com.openai"]["review"]["commerce"])
                self.assertEqual(archive.read("icon.png"), (SOURCE / "icon.png").read_bytes())
                self.assertEqual(archive.read("LICENSE"),
                                 (SOURCE / "LICENSE").read_bytes().replace(b"\r\n", b"\n"))

    def test_never_overwrites_existing_archive(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "draft.zip"
            path.write_bytes(b"existing")
            with self.assertRaises(FileExistsError):
                build(path)
            self.assertEqual(path.read_bytes(), b"existing")


if __name__ == "__main__":
    unittest.main()
