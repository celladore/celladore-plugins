param([Parameter(Mandatory=$true)][int]$ExpectedBrowserPid,[Parameter(Mandatory=$true)][string]$OwnedProcessIds,[Parameter(Mandatory=$true)][string]$ExpectedExecutable)
$ErrorActionPreference='Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') { throw 'Outside disposable hosted VM' }
if ($OwnedProcessIds -notmatch '^[1-9][0-9]*(,[1-9][0-9]*)+$') { throw 'Invalid owned process IDs' }
$ids=@($OwnedProcessIds.Split(',') | ForEach-Object { [int]$_ })
if ($ids[0] -ne $ExpectedBrowserPid) { throw 'Unknown browser identity' }
$installed=(Resolve-Path -LiteralPath $ExpectedExecutable).Path
$listeners=@(Get-NetTCPConnection -LocalPort 9229 -State Listen -ErrorAction Stop)
if ($listeners.Count -eq 0 -or @($listeners | Where-Object { $_.LocalAddress -ne '127.0.0.1' -or $_.OwningProcess -ne $ExpectedBrowserPid }).Count -ne 0) { throw 'Unexpected native debug endpoint ownership' }
$result=foreach($processId in $ids) {
  $proc=Get-CimInstance -ClassName Win32_Process -Filter "ProcessId = $processId"
  if (-not $proc -or -not $proc.CommandLine -or -not $proc.ExecutablePath -or -not $proc.ExecutablePath.Equals($installed,[StringComparison]::OrdinalIgnoreCase)) { throw 'Native process identity not verified' }
  $flag=$proc.CommandLine -match '(?:^|\s)--(?:no-sandbox|disable-(?:setuid|seccomp-filter|namespace)-sandbox)(?=$|[\s=])'
  # Global browser sandbox disable is a hard stop. Vendor-created renderer
  # defaults are recorded separately, not represented as a safety assurance.
  if ($processId -eq $ExpectedBrowserPid -and $flag) { throw 'Explicit browser-wide sandbox-disable flag observed; refusing UI' }
  [PSCustomObject]@{ Role=if($processId -eq $ExpectedBrowserPid){'browser'}else{'renderer'}; VendorDisableFlagObserved=$flag; DefaultHostedJobUser=$true }
}
$result | ConvertTo-Json -Compress
