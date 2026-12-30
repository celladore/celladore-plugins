# Only runs in a fresh, standard GitHub-hosted Windows VM. Never run locally.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_OS -ne 'Windows' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_REPOSITORY -ne 'celladore/celladore-plugins') {
    throw 'Refusing native Windows acceptance outside isolated hosted CI'
}
if (-not [Environment]::UserInteractive -or (Get-Process -Id $PID).SessionId -eq 0) { throw 'Native interactive desktop is unavailable' }
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = [Security.Principal.WindowsPrincipal]::new($identity)
$administrator = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
Write-Host "Standard hosted Windows job: interactive=$([Environment]::UserInteractive), session=$((Get-Process -Id $PID).SessionId), administrator=$administrator (not least-privilege assurance)"
# Confirm access to an actual input desktop, without modifying session policy.
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class BatonInputDesktop {
  [DllImport("user32.dll", SetLastError=true)] public static extern IntPtr OpenInputDesktop(uint flags, bool inherit, uint access);
  [DllImport("user32.dll", SetLastError=true)] public static extern bool CloseDesktop(IntPtr desktop);
}
'@
$desktop=[BatonInputDesktop]::OpenInputDesktop(0,$false,0x0001)
if ($desktop -eq [IntPtr]::Zero) { throw 'Native input desktop could not be opened' }
[void][BatonInputDesktop]::CloseDesktop($desktop)
$resolvedTemp=(Resolve-Path -LiteralPath $env:RUNNER_TEMP).Path
$work=Join-Path $resolvedTemp ('baton-native.'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work | Out-Null
try {
    $env:TEMP=$work
    $env:TMP=$work
    $vault=(node tools/prepare-native-fixture.cjs).Trim()
    if ($LASTEXITCODE -ne 0) { throw 'Synthetic vault setup failed' }
    $vault=(Resolve-Path -LiteralPath $vault).Path
    if (-not $vault.StartsWith($work + [IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath (Join-Path $vault 'Synthetic-note.md'))) {
        throw 'Fixture outside dedicated runner directory'
    }
    $candidates=@(
      (Join-Path $env:LOCALAPPDATA 'Obsidian\Obsidian.exe'),
      (Join-Path $env:LOCALAPPDATA 'Programs\Obsidian\Obsidian.exe'),
      (Join-Path $env:ProgramFiles 'Obsidian\Obsidian.exe')
    )
    if ((Test-Path -LiteralPath (Join-Path $env:APPDATA 'obsidian')) -or @($candidates | Where-Object { Test-Path -LiteralPath $_ }).Count -gt 0 -or @(Get-Process -Name Obsidian -ErrorAction SilentlyContinue).Count -gt 0) {
        throw 'Existing Obsidian profile, installation, or process found; refusing test'
    }
    $installer=Join-Path $work 'Obsidian-1.16.2.exe'
    Invoke-WebRequest -Uri 'https://github.com/obsidianmd/obsidian-releases/releases/download/v1.16.2/Obsidian-1.16.2.exe' -OutFile $installer -TimeoutSec 180
    $expected='7091e2cbb364120d9a217a63c9eb95e09998d19cd888d1a5dced8b6f461d7f4c'
    if ((Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expected) { throw 'Vendor installer checksum mismatch' }
    $signature=Get-AuthenticodeSignature -LiteralPath $installer
    if ($signature.Status -ne 'Valid') { throw 'Vendor installer Authenticode verification failed' }
    Write-Host 'Official Windows installer checksum and Authenticode verified'
    # Use the normal installer silent option. No RunAs, UAC or policy changes.
    $setup=Start-Process -FilePath $installer -ArgumentList '/S' -Wait -PassThru -WindowStyle Hidden
    if ($setup.ExitCode -ne 0) { throw "Official installer failed: $($setup.ExitCode)" }
    $installed=@($candidates | Where-Object { Test-Path -LiteralPath $_ })
    if ($installed.Count -ne 1) { throw 'Could not uniquely identify vendor-installed executable' }
    if (@(Get-Process -Name Obsidian -ErrorAction SilentlyContinue).Count -gt 0) { throw 'Installer started an unexpected app instance; refusing test' }
    if (Test-Path -LiteralPath (Join-Path $env:APPDATA 'obsidian\obsidian.json')) { throw 'Installer created an unexpected vault registry; refusing test' }
    $env:BATON_NATIVE_OBSIDIAN=$installed[0]
    $env:BATON_NATIVE_VAULT=$vault
    node tools/native-windows-acceptance.cjs
    if ($LASTEXITCODE -ne 0) { throw "Native Windows GUI smoke failed: $LASTEXITCODE" }
} finally {
    # The installed application and runner profile are discarded with the VM.
    # Remove only our exact synthetic directory; never recurse outside it.
    if (Test-Path -LiteralPath $work) {
      $resolvedWork=(Resolve-Path -LiteralPath $work).Path
      if ($resolvedWork.StartsWith($resolvedTemp+[IO.Path]::DirectorySeparatorChar+'baton-native.',[StringComparison]::OrdinalIgnoreCase) -and (Split-Path -Parent $resolvedWork) -eq $resolvedTemp) {
          Remove-Item -LiteralPath $resolvedWork -Recurse -Force
      } else { throw 'Synthetic cleanup boundary violated' }
    }
}
