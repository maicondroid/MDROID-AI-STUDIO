param([int]$ServerPid,[string]$Folder)
$ErrorActionPreference='Stop'
if((Split-Path $Folder -Leaf) -ne 'sample' -or !(Test-Path -LiteralPath "$Folder/demo.js")){throw 'Amostra ausente'}
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class PickerTest {
 [DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern IntPtr FindWindowEx(IntPtr a,IntPtr b,string c,IntPtr d);
 [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr w,out uint pid);

 [DllImport("user32.dll")]public static extern bool PostMessage(IntPtr w,uint msg,IntPtr a,IntPtr b);
}
"@
for($n=0;$n -lt 35;$n++){
 $proc=Get-CimInstance Win32_Process -Filter "ParentProcessId=$ServerPid" | Where-Object {$_.CommandLine -match 'Windows.Forms.FolderBrowserDialog'} | Select-Object -First 1
 if($proc){
 if($n -eq 3){Write-Output "Picker PID $($proc.ProcessId)"}
 $hw=[IntPtr]::Zero
 do{
 $hw=[PickerTest]::FindWindowEx([IntPtr]::Zero,$hw,'#32770',[IntPtr]::Zero)
 [uint32]$owner=0
 [void][PickerTest]::GetWindowThreadProcessId($hw,[ref]$owner)
 if($owner -eq $proc.ProcessId){
 Start-Sleep -Milliseconds 1200
 [void][PickerTest]::PostMessage($hw,273,[IntPtr]1,[IntPtr]::Zero)
 exit 0
 }
 }while($hw -ne [IntPtr]::Zero)
 }
 Start-Sleep -Milliseconds 300
}
throw 'Seletor de teste não encontrado'