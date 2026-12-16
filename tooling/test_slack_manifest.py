"""Tests for the shared Slack manifest origin boundary."""

import unittest

from slack_manifest import manifest


class SlackManifestTests(unittest.TestCase):
    def test_valid_origin_uses_normalized_host_and_port(self):
        result = manifest("https://Slack.CelladoreSystems.com:8443/")
        self.assertEqual(result["features"]["slash_commands"][0]["url"],
                         "https://slack.celladoresystems.com:8443/slack/commands")

    def test_invalid_origins_are_rejected(self):
        for origin in ("https://<shared-gateway-host>", "https://localhost",
                       "https://gateway.example.com:abc", "https://gateway.example.com:70000",
                       "https://gateway.example.com:0", "https://gateway.example.com?",
                       "https://gateway.example.com#", "https://gateway.example.com/path",
                       "http://gateway.example.com"):
            with self.subTest(origin=origin), self.assertRaises(ValueError):
                manifest(origin)


if __name__ == "__main__":
    unittest.main()
