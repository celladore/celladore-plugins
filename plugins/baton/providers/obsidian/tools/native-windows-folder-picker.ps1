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
# The managed UI Automation tree can list only the dialog's DirectUI parts
# (toolbar, search, view) and omit the classic Win32 children of the owned
# #32770 dialog: the folder/file-name edit and the OK button. Find those by
# their standard common-dialog control IDs on the exact owned window, then
# drive them through UI Automation from their own handles.
Add-Type @'
using System;
using System.Collections.Generic;
using System.Text;
using System.Runtime.InteropServices;
public static class BatonDialogChildren {
  public delegate bool EnumProc(IntPtr window, IntPtr data);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, EnumProc callback, IntPtr data);
  [DllImport("user32.dll")] public static extern int GetDlgCtrlID(IntPtr window);
  [DllImport("user32.dll")] public static extern IntPtr GetParent(IntPtr window);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll")] public static extern bool IsWindowEnabled(IntPtr window);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder name, int count);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr window, uint message, IntPtr wParam, string lParam);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr window, uint message, IntPtr wParam, StringBuilder lParam);
  [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);
  public static void SetText(IntPtr window, string text) { SendMessage(window, 0x000C, IntPtr.Zero, text); }
  public static string GetText(IntPtr window) {
    int length = (int)SendMessage(window, 0x000E, IntPtr.Zero, IntPtr.Zero);
    var b = new StringBuilder(length + 1); SendMessage(window, 0x000D, (IntPtr)b.Capacity, b); return b.ToString();
  }
  // WM_COMMAND(IDOK, BN_CLICKED) to the owning dialog: what the OK button itself sends.
  public static bool Confirm(IntPtr dialog, IntPtr okButton) { return PostMessage(dialog, 0x0111, (IntPtr)1, okButton); }
  // BM_CLICK: the button presses itself, as a real click would.
  public static bool Press(IntPtr button) { return PostMessage(button, 0x00F5, IntPtr.Zero, IntPtr.Zero); }
  public static string ClassOf(IntPtr window) { var b = new StringBuilder(256); GetClassName(window, b, b.Capacity); return b.ToString(); }
  public static List<IntPtr> All(IntPtr parent) {
    var found = new List<IntPtr>();
    EnumChildWindows(parent, (w, d) => { found.Add(w); return true; }, IntPtr.Zero);
    return found;
  }
}
'@
function Read-Win32DialogControls {
  if((Get-OwnedDialog) -ne $window){throw 'Owned native folder dialog changed'}
  $children=@([BatonDialogChildren]::All($window) | Where-Object { [BatonDialogChildren]::IsWindowVisible($_) -and [BatonDialogChildren]::IsWindowEnabled($_) })
  # Common item dialog: IDOK (1) confirms; the name box is the edit inside
  # combo 1148 (cmb13), or edit 1152 (edt1) on older layouts.
  $editHandles=@($children | Where-Object {
    [BatonDialogChildren]::ClassOf($_) -eq 'Edit' -and
      (@(1148,1152) -contains [BatonDialogChildren]::GetDlgCtrlID($_) -or
       @(1148,1152) -contains [BatonDialogChildren]::GetDlgCtrlID([BatonDialogChildren]::GetParent($_)))
  })
  $okHandles=@($children | Where-Object { [BatonDialogChildren]::ClassOf($_) -eq 'Button' -and [BatonDialogChildren]::GetDlgCtrlID($_) -eq 1 })
  $okHandles=@($okHandles | Where-Object { @('Select Folder','Open') -contains (& $normalizedName ([Windows.Automation.AutomationElement]::FromHandle($_))) })
  return [PSCustomObject]@{ Children=$children; EditHandles=$editHandles; ButtonHandles=$okHandles }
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
  $win32=Read-Win32DialogControls
  if($win32.EditHandles.Count -eq 1 -and $win32.ButtonHandles.Count -eq 1){
    Write-Host 'Owned dialog name box and OK button found by standard control IDs'
    break
  }
  Start-Sleep -Milliseconds 300
} while((Get-Date) -lt $deadline)
$byControlId=$win32 -and $win32.EditHandles.Count -eq 1 -and $win32.ButtonHandles.Count -eq 1 -and ($edits.Count -ne 1 -or $buttons.Count -ne 1)
if(-not $byControlId -and ($edits.Count -ne 1 -or $buttons.Count -ne 1)){
  if($win32){
    $win32.Children | Select-Object -First 60 @{n='Class';e={[BatonDialogChildren]::ClassOf($_)}}, @{n='CtrlId';e={[BatonDialogChildren]::GetDlgCtrlID($_)}}, @{n='ParentId';e={[BatonDialogChildren]::GetDlgCtrlID([BatonDialogChildren]::GetParent($_))}} | Format-Table -AutoSize | Out-String -Width 180 | Write-Host
  }
  $all | Select-Object -First 45 @{n='Type';e={$_.Current.ControlType.ProgrammaticName}}, @{n='Name';e={$_.Current.Name}}, @{n='Id';e={$_.Current.AutomationId}}, @{n='Offscreen';e={$_.Current.IsOffscreen}}, @{n='Bounds';e={$_.Current.BoundingRectangle}} | Out-String -Width 180 | Write-Host
  throw 'Expected unique visible Folder/File-name and Select Folder/Open controls'
}

if($byControlId){
  # Classic Win32 controls found by ID take standard edit/button messages;
  # their handle elements expose no Value/Invoke pattern on this runner.
  $editHandle=$win32.EditHandles[0]
  [BatonDialogChildren]::SetText($editHandle,$fixture)
  if(-not ([BatonDialogChildren]::GetText($editHandle)).Equals($fixture,[StringComparison]::OrdinalIgnoreCase)){throw 'Exact synthetic directory not entered'}
  if((Get-OwnedDialog) -ne $window){throw 'Owned native folder dialog changed'}
  # Confirming a typed full folder path first moves the dialog to the parent
  # folder and leaves only the fixture's own (random, disposable) folder name
  # in the name box; the next confirm selects it. Never confirm any other
  # text. The vault registry check afterwards proves the exact fixture path.
  $leaf=[IO.Path]::GetFileName($fixture)
  for($attempt=1; $attempt -le 3 -and (Get-OwnedDialog) -eq $window; $attempt++){
    $typed=[BatonDialogChildren]::GetText($editHandle)
    if($typed -and -not ($typed.Equals($fixture,[StringComparison]::OrdinalIgnoreCase) -or $typed.Equals($leaf,[StringComparison]::OrdinalIgnoreCase))){throw 'Owned folder dialog name box changed to another path'}
    $sent=if($attempt -lt 3){[BatonDialogChildren]::Confirm($window,$win32.ButtonHandles[0])}else{[BatonDialogChildren]::Press($win32.ButtonHandles[0])}
    if(-not $sent){throw 'Owned folder dialog OK button could not be pressed'}
    $deadline=(Get-Date).AddSeconds(4)
    while((Get-OwnedDialog) -eq $window -and (Get-Date) -lt $deadline){Start-Sleep -Milliseconds 200}
    if((Get-OwnedDialog) -eq $window){Write-Host "Owned folder dialog still open after confirm $attempt; name box now '$([BatonDialogChildren]::GetText($editHandle))'"}
  }
} else {
  $value=$edits[0].GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern)
  $value.SetValue($fixture)
  if(-not $value.Current.Value.Equals($fixture,[StringComparison]::OrdinalIgnoreCase)){throw 'Exact synthetic directory not entered'}
  if((Get-OwnedDialog) -ne $window){throw 'Owned native folder dialog changed'}
  $buttons[0].GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
}
$deadline=(Get-Date).AddSeconds(8)
while((Get-OwnedDialog) -eq $window -and (Get-Date) -lt $deadline){Start-Sleep -Milliseconds 200}
if((Get-OwnedDialog) -eq $window){throw 'Owned folder dialog did not close after confirming exact synthetic path'}
Write-Host 'Owned native folder dialog accepted exactly the synthetic fixture path'
