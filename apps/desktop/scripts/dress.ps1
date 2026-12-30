# Gives the program its icon, and makes Windows open it without a console.
param([Parameter(Mandatory)][string]$Exe, [Parameter(Mandatory)][string]$Icon)
$ErrorActionPreference = 'Stop'
Add-Type -Namespace Tyrants -Name Kernel -MemberDefinition @'
[DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] public static extern IntPtr BeginUpdateResource(string file, bool clear);
[DllImport("kernel32.dll", SetLastError = true)] public static extern bool UpdateResource(IntPtr to, IntPtr kind, IntPtr name, ushort language, byte[] data, uint size);
[DllImport("kernel32.dll", SetLastError = true)] public static extern bool EndUpdateResource(IntPtr to, bool discard);
'@
function Check([bool]$ok) { if (-not $ok) { throw "Windows error $([Runtime.InteropServices.Marshal]::GetLastWin32Error())" } }

$ico = [IO.File]::ReadAllBytes($Icon)
$count = [BitConverter]::ToUInt16($ico, 4)
$to = [Tyrants.Kernel]::BeginUpdateResource($Exe, $false)
Check ($to -ne [IntPtr]::Zero)
# in a program the list of pictures names each by its number, where the file says at which byte it begins
$list = New-Object byte[] (6 + 14 * $count)
[Array]::Copy($ico, $list, 6)
for ($i = 0; $i -lt $count; $i++) {
  $size = [BitConverter]::ToUInt32($ico, 6 + 16 * $i + 8)
  $one = New-Object byte[] $size
  [Array]::Copy($ico, [BitConverter]::ToUInt32($ico, 6 + 16 * $i + 12), $one, 0, $size)
  Check ([Tyrants.Kernel]::UpdateResource($to, [IntPtr]3, [IntPtr]($i + 1), 1033, $one, $size))
  [Array]::Copy($ico, 6 + 16 * $i, $list, 6 + 14 * $i, 12)
  $list[6 + 14 * $i + 12] = $i + 1
}
Check ([Tyrants.Kernel]::UpdateResource($to, [IntPtr]14, [IntPtr]1, 1033, $list, $list.Length))
Check ([Tyrants.Kernel]::EndUpdateResource($to, $false))

$all = [IO.File]::ReadAllBytes($Exe)
$at = [BitConverter]::ToInt32($all, 60) + 24 + 68
if ($all[$at] -notin 2, 3) { throw "This is no program with a console or a window." }
$all[$at] = 2
[IO.File]::WriteAllBytes($Exe, $all)
