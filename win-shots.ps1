# Windows part of the student guide: download like a student (with Mark of the Web), start the installer, screenshot each stage.
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
New-Item -ItemType Directory -Force out | Out-Null
$script:n=0
function Shot($name){$script:n++;$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds;$bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height;$g=[System.Drawing.Graphics]::FromImage($bmp);$g.CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size);$f="out/w{0:d2}-$name.png" -f $script:n;$bmp.Save($f);$g.Dispose();$bmp.Dispose();"shot $f"}
$m=Invoke-RestMethod https://connect.8020musicschool.com/releases/stable/downloads.json
$f=$m.downloads.windows.file;"file $f"
Invoke-WebRequest "https://connect.8020musicschool.com/releases/stable/$f" -OutFile "$env:USERPROFILE\Downloads\$f"
$p="$env:USERPROFILE\Downloads\$f"
Set-Content -Path $p -Stream Zone.Identifier -Value "[ZoneTransfer]`r`nZoneId=3`r`nHostUrl=https://www.8020musicschool.com/connect"
Shot 'desktop'
Start-Process explorer.exe -ArgumentList "/select,`"$p`""; Start-Sleep 5; Shot 'downloads-folder'
# Like a double click: asynchronous, so a security question cannot block the script.
$j=Start-Job { Start-Process $using:p }
$t0=Get-Date
foreach($s in 5,10){while(((Get-Date)-$t0).TotalSeconds -lt $s){Start-Sleep 1}; Shot "motw-$s"; Get-Process | Where-Object {$_.MainWindowTitle} | ForEach-Object {"  win: $($_.ProcessName) | $($_.MainWindowTitle)"}}
# Answer the question like a student ("Run"/"Ausführen"), via UI Automation; else unblock and start again.
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$root=[System.Windows.Automation.AutomationElement]::RootElement
$clicked=$false
foreach($name in 'Run','Ausführen','Run anyway','Trotzdem ausführen'){
  $c=New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty,$name)
  $b=$root.FindFirst([System.Windows.Automation.TreeScope]::Descendants,$c)
  if($b){"button $name";try{$b.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke();$clicked=$true;break}catch{"invoke failed $_"}}
}
if(-not $clicked){Get-Job | Stop-Job; Get-Process | Where-Object {$_.MainWindowTitle -match 'Security|Sicherheit'} | Stop-Process -Force -ErrorAction SilentlyContinue; Unblock-File $p; $j=Start-Job { Start-Process $using:p }; "restarted without MOTW"}
$t0=Get-Date
foreach($s in 3,6,10,15,25,40,60,90){while(((Get-Date)-$t0).TotalSeconds -lt $s){Start-Sleep 1}; Shot "after-$s"; Get-Process | Where-Object {$_.MainWindowTitle} | ForEach-Object {"  win: $($_.ProcessName) | $($_.MainWindowTitle)"}}
# First start like a student: accept the recording folder, then look at the permissions window and the badge.
function ClickName($names){foreach($name in $names){$c=New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty,$name);$b=$root.FindFirst([System.Windows.Automation.TreeScope]::Descendants,$c);if($b){try{$b.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke();return "clicked $name"}catch{return "invoke failed $name $_"}}};return "none"}
ClickName @('Aufnahmeordner verwenden','Select Folder','Ordner auswählen')
Start-Sleep 12; Shot 'after-folder'; Get-Process | Where-Object {$_.MainWindowTitle} | ForEach-Object {"  win: $($_.ProcessName) | $($_.MainWindowTitle)"}
Start-Sleep 10; Shot 'after-folder-2'
