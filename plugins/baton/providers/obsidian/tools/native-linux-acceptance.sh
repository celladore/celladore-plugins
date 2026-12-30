#!/usr/bin/env bash
# Ephemeral public standard CI VM only. Never run against a workstation/profile.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_OS:-}" == Linux && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "${GITHUB_REPOSITORY:-}" == celladore/celladore-plugins ]]
[[ "$(uname -m)" == x86_64 && "$(id -u)" != 0 ]]
for command in curl sha256sum dpkg-deb dpkg-query sudo xvfb-run xauth ss node apt-get; do command -v "$command" >/dev/null; done
work="$(mktemp -d "${RUNNER_TEMP:?}/baton-native.XXXXXXXX")"
trap 'rm -rf -- "$work"' EXIT
export TMPDIR="$work"
vault="$(node tools/prepare-native-fixture.cjs)"
[[ "$vault" == "$work"/baton-obsidian-disposable-* && -f "$vault/Synthetic-note.md" ]]
mkdir -p "$work/home" "$work/config" "$work/cache" "$work/runtime" "$work/xdo"
chmod 700 "$work/runtime"
# Official release asset: https://github.com/obsidianmd/obsidian-releases/releases/expanded_assets/v1.16.2
curl --proto '=https' --proto-redir '=https' --fail --silent --show-error --location --max-time 180   https://github.com/obsidianmd/obsidian-releases/releases/download/v1.16.2/obsidian_1.16.2_amd64.deb -o "$work/obsidian.deb"
echo "e9423adc37eda5fd60abb335a4c3b5e008c204ec90dfb59b7ab68dc557bcaeaf  $work/obsidian.deb" | sha256sum --check --strict
[[ "$(dpkg-deb -f "$work/obsidian.deb" Version)" == 1.16.2 && "$(dpkg-deb -f "$work/obsidian.deb" Architecture)" == amd64 ]]
# Official Deb download is a supported vendor distribution. Install normally
# in this disposable standard VM only, preserving the vendor sandbox helper.
# GitHub-hosted runners provide passwordless sudo for tool installation.
sudo apt-get install --yes --no-install-recommends "$work/obsidian.deb"
installed="$(dpkg-query -W -f='${Version}' obsidian)"
echo "Installed official package version: $installed"
[[ "$installed" == 1.16.2 ]] || { echo "Unexpected package version" >&2; exit 1; }
[[ -x /opt/Obsidian/obsidian ]] || { echo "Installed Obsidian executable absent" >&2; exit 1; }
installed_sandbox="$(stat -c '%u:%a' /opt/Obsidian/chrome-sandbox)"
echo "Vendor-installed sandbox helper owner:mode $installed_sandbox"
[[ "$installed_sandbox" == 0:4755 || "$installed_sandbox" == 0:755 ]] || { echo "Unexpected vendor helper owner or mode; refusing launch" >&2; exit 1; }
# A non-SUID helper is not itself proof. Record actual renderer observations;
# stop on any explicit sandbox-disable flag. No security certification.
[[ "$(id -u)" != 0 ]]
# If needed, get the distribution's native keyboard utility without installing
# system-wide packages, changing OS permissions, or using sudo.
if command -v xdotool >/dev/null; then
  export BATON_XDOTOOL="$(command -v xdotool)"
else
  ( cd "$work/xdo"; apt-get download xdotool libxdo3; for f in ./*.deb; do dpkg-deb -x "$f" .; done )
  export BATON_XDOTOOL="$work/xdo/usr/bin/xdotool"
  export LD_LIBRARY_PATH="$work/xdo/usr/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi
export HOME="$work/home" XDG_CONFIG_HOME="$work/config" XDG_CACHE_HOME="$work/cache" XDG_RUNTIME_DIR="$work/runtime"
export BATON_NATIVE_VAULT="$vault" BATON_NATIVE_OBSIDIAN=/opt/Obsidian/obsidian
# No --no-sandbox or relaxed renderer permissions. Debug transport is loopback
# only, solely within this new disposable VM. No account or remote task access.
xvfb-run -a -s '-screen 0 1440x1000x24' node tools/native-linux-acceptance.cjs
