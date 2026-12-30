param([Parameter(Mandatory=$true)][string]$Vault,[Parameter(Mandatory=$true)][int]$ExpectedBrowserPid)
$ErrorActionPreference='Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') { throw 'Outside native hosted fixture' }
$fixture=(Resolve-Path -LiteralPath $Vault).Path
$runner=(Resolve-Path -LiteralPath $env:RUNNER_TEMP).Path
if (-not $fixture.StartsWith($runner+[IO.Path]::DirectorySeparatorChar+'baton-native.',[StringComparison]::OrdinalIgnoreCase) -or $fixture -notmatch '^[A-Za-z0-9:\\ ._\-]+$') { throw 'Unsupported synthetic path' }
Add-Type @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class BatonForeground {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr window, StringBuilder name, int count);
}
'@
function Current-Dialog {
  $window=[BatonForeground]::GetForegroundWindow()
  [uint32]$owner=0
  [void][BatonForeground]::GetWindowThreadProcessId($window,[ref]$owner)
  $class=[Text.StringBuilder]::new(256)
  [void][BatonForeground]::GetClassName($window,$class,$class.Capacity)
  return ($owner -eq $ExpectedBrowserPid -and $class.ToString() -eq '#32770')
}
$deadline=(Get-Date).AddSeconds(15)
while (-not (Current-Dialog) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 200 }
if (-not (Current-Dialog)) { throw 'Expected owned native folder dialog is not foreground' }
$keyboard=New-Object -ComObject WScript.Shell
$keyboard.SendKeys('^l')
Start-Sleep -Milliseconds 300
if (-not (Current-Dialog)) { throw 'Owned folder dialog lost foreground' }
$keyboard.SendKeys($fixture)
$keyboard.SendKeys('{ENTER}')
Start-Sleep -Milliseconds 1000
if (Current-Dialog) { $keyboard.SendKeys('{ENTER}') }
