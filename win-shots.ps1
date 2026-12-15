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
Start-Process $p
$t0=Get-Date
foreach($s in 4,8,15,25,40,60,90){while(((Get-Date)-$t0).TotalSeconds -lt $s){Start-Sleep 1}; Shot "after-$s"; Get-Process | Where-Object {$_.MainWindowTitle} | ForEach-Object {"  win: $($_.ProcessName) | $($_.MainWindowTitle)"}}
