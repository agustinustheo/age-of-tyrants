# The part of try.sh that needs a window on Windows.
param([Parameter(Mandatory)][string]$Game, [Parameter(Mandatory)][string]$Shots)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -Namespace Tyrants -Name User -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr w);
[DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr w, ref System.Drawing.Point p);
[DllImport("user32.dll")] public static extern void mouse_event(uint what, int x, int y, int turn, IntPtr more);
'@ -ReferencedAssemblies System.Drawing
[void][Tyrants.User]::SetProcessDPIAware()
$p = Start-Process -FilePath $Game -ArgumentList '--size', '1000,660' -PassThru
$null = $p.Handle # without it the exit code is not kept
Start-Sleep 12
$p.Refresh()
if ($p.HasExited) { throw "It ended with $($p.ExitCode)." }
if ($p.MainWindowHandle -eq [IntPtr]::Zero) { throw 'It has no window.' }
$w = $p.MainWindowHandle
[void][Tyrants.User]::SetForegroundWindow($w)
function See($name) {
  $all = [Windows.Forms.Screen]::PrimaryScreen.Bounds
  $im = New-Object Drawing.Bitmap $all.Width, $all.Height
  [Drawing.Graphics]::FromImage($im).CopyFromScreen($all.Location, [Drawing.Point]::Empty, $all.Size)
  $im.Save("$Shots\$name.png")
}
function Click($x, $y, $wait) {
  $at = New-Object Drawing.Point $x, $y
  [void][Tyrants.User]::ClientToScreen($w, [ref]$at)
  [Windows.Forms.Cursor]::Position = $at
  Start-Sleep -Milliseconds 600
  [Tyrants.User]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero)
  Start-Sleep -Milliseconds 100
  [Tyrants.User]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero)
  Start-Sleep $wait
}
See 'window-1-title'
Click 130 602 2
Click 880 258 1 # the list of maps
See 'window-2-list'
Click 880 290 2
See 'window-3-setup'
[Tyrants.User]::mouse_event(0x800, 0, 0, -1200, [IntPtr]::Zero)
Start-Sleep 1
Click 830 495 16 # March
See 'window-4-battle'
[Windows.Forms.SendKeys]::SendWait('h')
[Windows.Forms.Cursor]::Position = New-Object Drawing.Point 512, 300
Start-Sleep 1
foreach ($i in 1..3) { [Tyrants.User]::mouse_event(0x800, 0, 0, 120, [IntPtr]::Zero); Start-Sleep -Milliseconds 300 }
Start-Sleep 2
See 'window-5-near'
[Windows.Forms.SendKeys]::SendWait('{F11}')
Start-Sleep 3
See 'window-6-full'
$corner = New-Object Drawing.Point 0, 0
[void][Tyrants.User]::ClientToScreen($w, [ref]$corner)
if ($corner.X -ne 0 -or $corner.Y -ne 0) { throw 'It does not fill the screen.' }
[Windows.Forms.SendKeys]::SendWait('{F11}')
Start-Sleep 2
$p.Refresh()
if ($p.HasExited) { throw "It ended with $($p.ExitCode)." }
if (-not $p.CloseMainWindow()) { throw 'It cannot be closed.' }
if (-not $p.WaitForExit(15000)) { $p.Kill(); throw 'It does not close.' }
if ($p.ExitCode -ne 0) { throw "It closed with $($p.ExitCode)." }
