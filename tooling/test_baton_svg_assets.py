"""Validate Baton standalone SVG gradient semantics and provider parity.

The Claude directory artifact is deliberately the unchanged PNG, not this SVG.
"""
import hashlib
import json
from pathlib import Path
import unittest
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
BATON = ROOT / "plugins/baton"
SVG = "{http://www.w3.org/2000/svg}"


class BatonStandaloneSvgTests(unittest.TestCase):
    def test_gradient_stops_are_native_svg_and_all_host_copies_match(self):
        source = (BATON / "common/assets/icon.svg").read_bytes()
        root = ElementTree.fromstring(source)
        self.assertEqual(root.tag, SVG + "svg")
        # The same mark as Baton's own app (frontend/public/favicon.svg in celladore/baton).
        expected = {
            "g": [
                ("0", "#ff8f1f", None), (".28", "#ffbb45", None), (".5", "#ffe9b5", None),
                (".74", "#7fe0d8", None), ("1", "#27b9cf", None),
            ],
            "a": [("0", "#ffc65a", None), ("1", "#ff8f1f", None)],
            "b": [("0", "#7fe8ea", None), ("1", "#1fa9c2", None)],
        }
        for name, stops in expected.items():
            gradient = root.find(f".//*[@id='{name}']")
            self.assertIsNotNone(gradient, name)
            actual = []
            for stop in gradient.findall(SVG + "stop"):
                self.assertNotIn("stopColor", stop.attrib)
                self.assertNotIn("stopOpacity", stop.attrib)
                actual.append((stop.get("offset"), stop.get("stop-color"), stop.get("stop-opacity")))
            self.assertEqual(actual, stops, name)
        for provider in ("codex", "grok", "gemini"):
            actual = (BATON / f"providers/{provider}/icon.svg").read_bytes()
            self.assertEqual(actual.replace(b"\r\n", b"\n"), source.replace(b"\r\n", b"\n"), provider)

    def test_claude_directory_keeps_exact_serving_png_and_no_svg(self):
        config = json.loads((ROOT / "tooling/products.json").read_text(encoding="utf-8"))["products"]["baton"]
        baseline = config["claudeDirectoryAssetBaseline"]["sha256"]
        claude = BATON / "providers/claude"
        self.assertEqual(set(baseline), {".claude-plugin/icon.png"})
        self.assertEqual(hashlib.sha256((claude / ".claude-plugin/icon.png").read_bytes()).hexdigest(),
                         baseline[".claude-plugin/icon.png"])
        self.assertEqual(list(claude.rglob("*.svg")), [])


if __name__ == "__main__":
    unittest.main()
