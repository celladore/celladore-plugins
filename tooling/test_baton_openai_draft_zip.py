"""Verify the local OpenAI draft compatibility view, without a portal or OAuth call."""
from io import BytesIO
import json
import os
import shutil
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile
from unittest.mock import patch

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

    def fixture(self, root):
        package = root / "package"
        shutil.copytree(SOURCE, package)
        outside = root / "outside"
        outside.mkdir()
        # Only synthetic test bytes. Never read any actual secret or user file.
        (outside / "synthetic.txt").write_text("not approved for package", encoding="utf-8")
        return package, outside

    def test_rejects_symlinked_allowlisted_files_including_manifests(self):
        for name in ("plugin.json", "mcp.json", "README.md",
                     "skills/baton-setup/SKILL.md"):
            with self.subTest(name=name), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                package, outside = self.fixture(root)
                target = package / name
                target.unlink()
                target.symlink_to(outside / "synthetic.txt")
                output = root / "draft.zip"
                with patch("build_baton_openai_draft_zip.SOURCE", package):
                    with self.assertRaisesRegex(ValueError, "Linked or nonregular"):
                        build(output)
                self.assertFalse(output.exists())

    def test_rejects_symlinked_root_and_parent_directories(self):
        for parent in ("package", "skills", "baton-setup"):
            with self.subTest(parent=parent), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                package, outside = self.fixture(root)
                target = (package if parent == "package" else
                          package / "skills" if parent == "skills" else
                          package / "skills/baton-setup")
                moved = outside / parent
                target.rename(moved)
                target.symlink_to(moved, target_is_directory=True)
                output = root / "draft.zip"
                with patch("build_baton_openai_draft_zip.SOURCE", package):
                    with self.assertRaisesRegex(ValueError, "Linked or invalid package parent"):
                        build(output)
                self.assertFalse(output.exists())

    def test_rejects_linked_source_ancestor_and_in_tree_alias(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            package, outside = self.fixture(root)
            real_source = outside / "package"
            package.rename(real_source)
            ancestor = root / "linked-parent"
            ancestor.symlink_to(outside, target_is_directory=True)
            output = root / "draft.zip"
            with patch("build_baton_openai_draft_zip.SOURCE", ancestor / "package"):
                with self.assertRaisesRegex(ValueError, "Linked or invalid package parent"):
                    build(output)
            self.assertFalse(output.exists())
            target = real_source / "README.md"
            target.unlink()
            target.symlink_to(real_source / "LICENSE")
            with patch("build_baton_openai_draft_zip.SOURCE", real_source):
                with self.assertRaisesRegex(ValueError, "Linked or nonregular"):
                    build(output)
            self.assertFalse(output.exists())

    def test_rejects_hardlinked_allowlisted_file(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            package, outside = self.fixture(root)
            target = package / "LICENSE"
            target.unlink()
            os.link(outside / "synthetic.txt", target)
            output = root / "draft.zip"
            with patch("build_baton_openai_draft_zip.SOURCE", package):
                with self.assertRaisesRegex(ValueError, "Linked or nonregular"):
                    build(output)
            self.assertFalse(output.exists())

    def test_never_overwrites_existing_archive(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "draft.zip"
            path.write_bytes(b"existing")
            with self.assertRaises(FileExistsError):
                build(path)
            self.assertEqual(path.read_bytes(), b"existing")


if __name__ == "__main__":
    unittest.main()
