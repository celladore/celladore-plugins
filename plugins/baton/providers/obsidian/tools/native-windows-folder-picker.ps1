param([Parameter(Mandatory=$true)][string]$Vault,[Parameter(Mandatory=$true)][int]$ExpectedBrowserPid)
$ErrorActionPreference='Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') { throw 'Outside native hosted fixture' }
$fixture=(Resolve-Path -LiteralPath $Vault).Path
$runner=(Resolve-Path -LiteralPath $env:RUNNER_TEMP).Path
if (-not $fixture.StartsWith($runner+[IO.Path]::DirectorySeparatorChar+'baton-native.',[StringComparison]::OrdinalIgnoreCase)) { throw 'Unsupported synthetic path' }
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
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
function Get-OwnedDialog {
  $window=[BatonForeground]::GetForegroundWindow()
  [uint32]$owner=0
  [void][BatonForeground]::GetWindowThreadProcessId($window,[ref]$owner)
  $class=[Text.StringBuilder]::new(256)
  [void][BatonForeground]::GetClassName($window,$class,$class.Capacity)
  if ($owner -eq $ExpectedBrowserPid -and $class.ToString() -eq '#32770') { return $window }
  return [IntPtr]::Zero
}
$deadline=(Get-Date).AddSeconds(15)
do { $window=Get-OwnedDialog; if($window -ne [IntPtr]::Zero){break}; Start-Sleep -Milliseconds 200 } while((Get-Date) -lt $deadline)
if ($window -eq [IntPtr]::Zero) { throw 'Expected owned native folder dialog is not foreground' }
Add-Type -AssemblyName System.Windows.Forms
$normalizedName={param($e) ($e.Current.Name -replace '&','').Trim()}
function Read-DialogControls {
  if((Get-OwnedDialog) -ne $window){throw 'Owned native folder dialog changed'}
  $current=[Windows.Automation.AutomationElement]::FromHandle($window)
  return @($current.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition) |
    Where-Object { $_.Current.IsEnabled -and $_.Current.ControlType -in @([Windows.Automation.ControlType]::Edit,[Windows.Automation.ControlType]::Button) })
}
# The standard hosted viewport can initially show only the top of a large
# dialog. Give native layout time and use ordinary window movement/resize only
# on the exact owned dialog, never change desktop resolution or OS settings.
$area=[Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$root=[Windows.Automation.AutomationElement]::FromHandle($window)
$bounds=$root.Current.BoundingRectangle
Write-Host "Owned dialog bounds=$bounds; desktop working area=$area"
if($bounds.Left -lt $area.Left -or $bounds.Top -lt $area.Top -or $bounds.Right -gt $area.Right -or $bounds.Bottom -gt $area.Bottom){
  $transform=$null
  if($root.TryGetCurrentPattern([Windows.Automation.TransformPattern]::Pattern,[ref]$transform)){
    if($transform.Current.CanMove){$transform.Move($area.Left+5,$area.Top+5)}
    if($transform.Current.CanResize -and ($bounds.Width -gt ($area.Width-10) -or $bounds.Height -gt ($area.Height-10))){
      $transform.Resize([Math]::Min($bounds.Width,$area.Width-10),[Math]::Min($bounds.Height,$area.Height-10))
    }
  }
}
$deadline=(Get-Date).AddSeconds(10)
do {
  $all=Read-DialogControls
  $controls=@($all | Where-Object { -not $_.Current.IsOffscreen })
  $edits=@($controls | Where-Object {
    $_.Current.ControlType -eq [Windows.Automation.ControlType]::Edit -and
      ((& $normalizedName $_) -match '^(Folder|File name):?$' -or $_.Current.AutomationId -in @('1148','1001','FileNameControlHost')) -and
      (& $normalizedName $_) -ne 'Search Box'
  })
  $buttons=@($controls | Where-Object { $_.Current.ControlType -eq [Windows.Automation.ControlType]::Button -and (& $normalizedName $_) -eq 'Select Folder' })
  if($buttons.Count -eq 0){$buttons=@($controls | Where-Object { $_.Current.ControlType -eq [Windows.Automation.ControlType]::Button -and (& $normalizedName $_) -eq 'Open' })}
  if($edits.Count -eq 1 -and $buttons.Count -eq 1){break}
  Start-Sleep -Milliseconds 300
} while((Get-Date) -lt $deadline)
if($edits.Count -ne 1 -or $buttons.Count -ne 1){
  $all | Select-Object -First 45 @{n='Type';e={$_.Current.ControlType.ProgrammaticName}}, @{n='Name';e={$_.Current.Name}}, @{n='Id';e={$_.Current.AutomationId}}, @{n='Offscreen';e={$_.Current.IsOffscreen}}, @{n='Bounds';e={$_.Current.BoundingRectangle}} | Out-String -Width 180 | Write-Host
  throw 'Expected unique visible Folder/File-name and Select Folder/Open controls'
}

$value=$edits[0].GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern)
$value.SetValue($fixture)
if(-not $value.Current.Value.Equals($fixture,[StringComparison]::OrdinalIgnoreCase)){throw 'Exact synthetic directory not entered'}
if((Get-OwnedDialog) -ne $window){throw 'Owned native folder dialog changed'}
$buttons[0].GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
$deadline=(Get-Date).AddSeconds(8)
while((Get-OwnedDialog) -eq $window -and (Get-Date) -lt $deadline){Start-Sleep -Milliseconds 200}
if((Get-OwnedDialog) -eq $window){throw 'Owned folder dialog did not close after confirming exact synthetic path'}
Write-Host 'Owned native folder dialog accepted exactly the synthetic fixture path'
