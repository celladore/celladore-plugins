import copy
from io import BytesIO
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile

from google_baton_packages import (
    ANTIGRAVITY, GEMINI, PACKAGE_FILES, archive_bytes, archive_to, check,
    check_manifests, exact_files, unique_json,
)


class GoogleBatonPackagesTests(unittest.TestCase):
    def test_canonical_candidate_and_version(self):
        version = check()
        self.assertEqual(version, unique_json(GEMINI / "gemini-extension.json")["version"])

    def test_root_manifest_deterministic_allowlisted_archives(self):
        for host, manifest in [
            ("gemini", "gemini-extension.json"), ("antigravity", "plugin.json"),
        ]:
            with self.subTest(host=host):
                first = archive_bytes(host)
                self.assertEqual(first, archive_bytes(host))
                with ZipFile(BytesIO(first)) as source:
                    self.assertEqual(set(source.namelist()), PACKAGE_FILES[host])
                    self.assertIn(manifest, source.namelist())
                    self.assertTrue(all(not name.startswith(("/", "../")) for name in source.namelist()))
                    self.assertIsNone(source.testzip())
                    self.assertNotIn("mcp_config.json", source.namelist())
                    self.assertNotIn("auth.json", source.namelist())
                    self.assertNotIn("hooks.json", source.namelist())

    def test_rejects_connected_or_license_drift(self):
        gemini = unique_json(GEMINI / "gemini-extension.json")
        agy = unique_json(ANTIGRAVITY / "plugin.json")
        for key, value in [
            ("mcpServers", {"baton": {"url": "https://example.test"}}),
            ("version", "1.0.0"),
            ("license", "MIT"),
            ("repository", "https://example.test"),
            ("logo", "../icon.svg"),
        ]:
            candidate = copy.deepcopy(agy)
            candidate[key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                check_manifests(gemini, candidate)
        gemini["mcpServers"] = {}
        with self.assertRaises(ValueError):
            check_manifests(gemini, agy)

    def test_fails_closed_on_extra_file(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "plugin.json").write_text("{}", encoding="utf-8")
            exact_files(root, {"plugin.json"})
            (root / "auth.json").write_text("{}", encoding="utf-8")
            with self.assertRaises(ValueError):
                exact_files(root, {"plugin.json"})

    def test_refuses_duplicate_manifest_property(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "plugin.json"
            path.write_text('{"version":"0.2.8","version":"9.9.9"}', encoding="utf-8")
            with self.assertRaises(ValueError):
                unique_json(path)

    def test_archive_output_never_overwrites(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            archive_to(root)
            before = {p.name: p.read_bytes() for p in root.iterdir()}
            self.assertEqual(len(before), 2)
            with self.assertRaises(ValueError):
                archive_to(root)
            self.assertEqual(before, {p.name: p.read_bytes() for p in root.iterdir()})


if __name__ == "__main__":
    unittest.main()
