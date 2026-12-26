param([string]$Shot,[int]$X,[int]$Y,[switch]$Click,[string]$Find,[switch]$Windows,[string]$Colors,[switch]$Clear,[int]$Front,[string]$Button)
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
Add-Type @'
using System;using System.Runtime.InteropServices;public static class M{[DllImport("user32.dll")]public static extern bool SetCursorPos(int x,int y);[DllImport("user32.dll")]public static extern void mouse_event(uint f,uint x,uint y,uint d,IntPtr e);[DllImport("user32.dll")]public static extern bool SetProcessDPIAware();[DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);[DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
public delegate bool E(IntPtr h,IntPtr l);[DllImport("user32.dll")]static extern bool EnumWindows(E f,IntPtr l);[DllImport("user32.dll")]static extern bool EnumChildWindows(IntPtr p,E f,IntPtr l);[DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern IntPtr SendMessageTimeout(IntPtr h,uint m,IntPtr w,System.Text.StringBuilder s,uint f,uint t,out IntPtr r);[DllImport("user32.dll")]static extern bool GetWindowRect(IntPtr h,out R r);public struct R{public int l,t,r,b;}
public static string Child(string names){string hit=null;var want=names.Split('|');E inner=(h,l)=>{if(!IsWindowVisible(h))return true;var s=new System.Text.StringBuilder(200);IntPtr o;SendMessageTimeout(h,13,(IntPtr)200,s,2,500,out o);var n=s.ToString().Replace("&","");if(Array.IndexOf(want,n)>=0){R r;GetWindowRect(h,out r);hit=n+"|"+(r.l+r.r)/2+"|"+(r.t+r.b)/2;return false;}return true;};
EnumWindows((h,l)=>{if(hit==null&&IsWindowVisible(h))EnumChildWindows(h,inner,IntPtr.Zero);return hit==null;},IntPtr.Zero);return hit;}}
'@
[M]::SetProcessDPIAware()|Out-Null
if($Shot){$b=[Windows.Forms.SystemInformation]::VirtualScreen;$m=New-Object Drawing.Bitmap $b.Width,$b.Height;[Drawing.Graphics]::FromImage($m).CopyFromScreen(0,0,0,0,$m.Size);$m.Save($Shot);exit}
if($Colors){$f,$r=$Colors -split '\|';$q=$r -split ',';$m=New-Object Drawing.Bitmap $f;$s=@{};0..23|%{$i=$_;0..23|%{$px=[Math]::Max(0,[Math]::Min($m.Width-1,[int]([double]$q[0]+[double]$q[2]*($i+.5)/24)));$py=[Math]::Max(0,[Math]::Min($m.Height-1,[int]([double]$q[1]+[double]$q[3]*($_+.5)/24)));$c=$m.GetPixel($px,$py);$s["$($c.R -shr 4),$($c.G -shr 4),$($c.B -shr 4)"]=1}};$s.Count;exit}
# The runner's own console would cover the app.
if($Clear){Get-Process WindowsTerminal,conhost,cmd,pwsh,powershell,*hosted-compute-agent* -ErrorAction SilentlyContinue|?{$_.MainWindowHandle -ne 0}|%{[M]::ShowWindow($_.MainWindowHandle,6)|Out-Null;"minimiert $($_.ProcessName)"};exit}
if($Front){$p=[uint32]0;[M]::GetWindowThreadProcessId([M]::GetForegroundWindow(),[ref]$p)|Out-Null;"$p";exit}
if($Button){$h=[M]::Child($Button);if($h){$q=$h -split '\|';ConvertTo-Json -Compress @{n=$q[0];x=[int]$q[1];y=[int]$q[2]};exit}
 Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes;$A=[Windows.Automation.AutomationElement]
 foreach($n in $Button -split '\|'){$c=New-Object Windows.Automation.AndCondition((New-Object Windows.Automation.PropertyCondition($A::NameProperty,$n)),(New-Object Windows.Automation.PropertyCondition($A::ControlTypeProperty,[Windows.Automation.ControlType]::Button)));$e=$A::RootElement.FindFirst('Descendants',$c);if($e){$r=$e.Current.BoundingRectangle;ConvertTo-Json -Compress @{n=$n;x=$r.X+$r.Width/2;y=$r.Y+$r.Height/2};exit}};'null';exit}
if($Windows -or $Find){Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
 $A=[Windows.Automation.AutomationElement];$out=@()
 foreach($w in $A::RootElement.FindAll('Children',[Windows.Automation.Condition]::TrueCondition)){try{$c=$w.Current;$b=$c.BoundingRectangle;if($b.IsEmpty -or $b.Width -lt 60){continue}
  $p=(Get-Process -Id $c.ProcessId -ErrorAction SilentlyContinue);$o=[ordered]@{proc=$p.ProcessName;path=$p.Path;pid=$c.ProcessId;title=$c.Name;cls=$c.ClassName;x=$b.X;y=$b.Y;w=$b.Width;h=$b.Height}
  if($Find -and $p.ProcessName -notmatch '^(msedge|Taskmgr|Clavier|8020 Connect)$' -and $c.ClassName -notmatch 'Shell_TrayWnd|Progman'){$t=@();foreach($e in $w.FindAll('Descendants',[Windows.Automation.Condition]::TrueCondition)){$k=$e.Current;if($k.Name){$r=$k.BoundingRectangle;if(-not $r.IsEmpty){$t+=[ordered]@{n=$k.Name;t=$k.ControlType.ProgrammaticName;x=$r.X+$r.Width/2;y=$r.Y+$r.Height/2;on=$k.IsEnabled}}};if($t.Count -gt 60){break}};$o.items=$t}
  $out+=$o}catch{}}
 ConvertTo-Json -InputObject @($out) -Depth 6 -Compress;exit}
[M]::SetCursorPos($X,$Y)|Out-Null;Start-Sleep -Milliseconds 60;[M]::mouse_event(1,1,0,0,[IntPtr]::Zero);[M]::SetCursorPos($X,$Y)|Out-Null
if($Click){Start-Sleep -Milliseconds 60;[M]::mouse_event(2,0,0,0,[IntPtr]::Zero);Start-Sleep -Milliseconds 60;[M]::mouse_event(4,0,0,0,[IntPtr]::Zero)}
