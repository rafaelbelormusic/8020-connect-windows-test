param(
  [Parameter(Mandatory=$true)][string]$Action,
  [string]$Path = '',
  [string]$OutFile = '',
  [string]$Value = '',
  [int]$PidArg = 0,
  [int]$Seconds = 4
)

$ErrorActionPreference = 'Stop'

switch ($Action) {
  'screenshot' {
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $dir = Split-Path -Parent $OutFile
    if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $bmp = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
    $bmp.Save($OutFile, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose()
    $bmp.Dispose()
    Write-Output (@{ ok = $true; file = $OutFile; width = $bounds.Width; height = $bounds.Height } | ConvertTo-Json -Compress)
  }

  'exe-info' {
    $item = Get-Item -LiteralPath $Path
    $sig = Get-AuthenticodeSignature -LiteralPath $Path
    $vi = $item.VersionInfo
    $res = @{
      path = $item.FullName
      bytes = $item.Length
      fileVersion = $vi.FileVersion
      productVersion = $vi.ProductVersion
      productName = $vi.ProductName
      fileDescription = $vi.FileDescription
      companyName = $vi.CompanyName
      signatureStatus = $sig.Status.ToString()
      signatureStatusMessage = $sig.StatusMessage
      signerSubject = if ($sig.SignerCertificate) { $sig.SignerCertificate.Subject } else { $null }
    }
    Write-Output ($res | ConvertTo-Json -Compress)
  }

  'window-info' {
    Add-Type @"
using System;
using System.Runtime.InteropServices;
public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
public static class WinInfo {
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
}
"@
    $procs = if ($PidArg -gt 0) {
      Get-Process -Id $PidArg -ErrorAction SilentlyContinue
    } else {
      Get-Process -Name 'Clavier' -ErrorAction SilentlyContinue
    }
    $found = @()
    foreach ($p in $procs) {
      $p.Refresh()
      $h = $p.MainWindowHandle
      if ($h -ne [IntPtr]::Zero) {
        $rect = New-Object RECT
        [void][WinInfo]::GetWindowRect($h, [ref]$rect)
        $vis = [WinInfo]::IsWindowVisible($h)
        [void][WinInfo]::SetForegroundWindow($h)
        $found += @{
          pid = $p.Id
          name = $p.ProcessName
          title = $p.MainWindowTitle
          visible = $vis
          width = ($rect.Right - $rect.Left)
          height = ($rect.Bottom - $rect.Top)
          left = $rect.Left
          top = $rect.Top
        }
      }
    }
    Write-Output (ConvertTo-Json -InputObject $found -Compress)
  }

  'audio-devices' {
    $cards = @(Get-CimInstance Win32_SoundDevice -ErrorAction SilentlyContinue | ForEach-Object {
      @{ name = $_.Name; status = $_.Status; errorCode = $_.ConfigManagerErrorCode; deviceId = $_.DeviceID }
    })
    $endpoints = @(Get-PnpDevice -Class AudioEndpoint -ErrorAction SilentlyContinue | ForEach-Object {
      @{ name = $_.FriendlyName; status = $_.Status; instanceId = $_.InstanceId }
    })
    $audSrv = Get-Service Audiosrv -ErrorAction SilentlyContinue
    $epSrv = Get-Service AudioEndpointBuilder -ErrorAction SilentlyContinue
    Write-Output (@{
      audiosrv = if ($audSrv) { $audSrv.Status.ToString() } else { 'Missing' }
      endpointBuilder = if ($epSrv) { $epSrv.Status.ToString() } else { 'Missing' }
      soundDevices = $cards
      audioEndpoints = $endpoints
    } | ConvertTo-Json -Depth 4 -Compress)
  }

  'mic-consent' {
    $base = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone'
    $nonPkg = "$base\NonPackaged"
    if ($Value -eq 'Allow' -or $Value -eq 'Deny') {
      New-Item -Path $base -Force | Out-Null
      Set-ItemProperty -Path $base -Name 'Value' -Value $Value -Type String
      New-Item -Path $nonPkg -Force | Out-Null
      Set-ItemProperty -Path $nonPkg -Name 'Value' -Value $Value -Type String
    }
    $vBase = (Get-ItemProperty -Path $base -Name 'Value' -ErrorAction SilentlyContinue).Value
    $vNonPkg = (Get-ItemProperty -Path $nonPkg -Name 'Value' -ErrorAction SilentlyContinue).Value
    Write-Output (@{ base = $vBase; nonPackaged = $vNonPkg } | ConvertTo-Json -Compress)
  }

  'play-wav' {
    $player = New-Object System.Media.SoundPlayer $Path
    $player.Load()
    $player.PlaySync()
    $player.Dispose()
    Write-Output (@{ ok = $true; played = $Path } | ConvertTo-Json -Compress)
  }

  'unmute-audio' {
    try {
      Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int f0(); int f1(); int f2(); int f3();
  int SetMasterVolumeLevelScalar(float fLevel, ref Guid pguidEventContext);
  int f5(); int f6(); int f7(); int f8();
  int GetMasterVolumeLevelScalar(out float pfLevel);
  int f10(); int f11();
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, ref Guid pguidEventContext);
  int GetMute(out bool pbMute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  int Activate(ref Guid id, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object interfacePointer);
}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  int f0();
  int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject {}
public static class AudioCtrl {
  public static string UnmuteAndSet(int dataFlow, float vol) {
    var enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
    IMMDevice dev;
    int hr = enumerator.GetDefaultAudioEndpoint(dataFlow, 0, out dev);
    if (hr != 0 || dev == null) return "no-endpoint:" + hr;
    Guid iid = typeof(IAudioEndpointVolume).GUID;
    object obj;
    hr = dev.Activate(ref iid, 23, IntPtr.Zero, out obj);
    if (hr != 0 || obj == null) return "activate-fail:" + hr;
    var epv = (IAudioEndpointVolume)obj;
    Guid ctx = Guid.Empty;
    epv.SetMute(false, ref ctx);
    epv.SetMasterVolumeLevelScalar(vol, ref ctx);
    float actual; bool muted;
    epv.GetMasterVolumeLevelScalar(out actual);
    epv.GetMute(out muted);
    return "ok:vol=" + actual.ToString("0.00") + ",muted=" + muted;
  }
}
"@
      $render = [AudioCtrl]::UnmuteAndSet(0, 1.0)
      $capture = [AudioCtrl]::UnmuteAndSet(1, 1.0)
      Write-Output (@{ render = $render; capture = $capture } | ConvertTo-Json -Compress)
    } catch {
      Write-Output (@{ error = $_.Exception.Message } | ConvertTo-Json -Compress)
    }
  }

  'motw-check' {
    # Check what Windows does when an unsigned downloaded executable carries Zone.Identifier (Mark of the Web).
    $dir = Split-Path -Parent $OutFile
    if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    $copyDir = Join-Path $env:RUNNER_TEMP 'clavier-motw-test'
    if (Test-Path $copyDir) { Remove-Item -Recurse -Force $copyDir }
    Copy-Item -Recurse -Force (Split-Path -Parent $Path) $copyDir
    $exe = Join-Path $copyDir 'Clavier.exe'
    Set-Content -Path $exe -Stream Zone.Identifier -Value "[ZoneTransfer]`r`nZoneId=3`r`nHostUrl=https://clavier-practice.vercel.app/apps/Clavier-1.7.66-windows-x64.zip"
    $zoneText = Get-Content -Path $exe -Stream Zone.Identifier -Raw
    $job = Start-Job -ScriptBlock { param($e) Start-Process -FilePath $e } -ArgumentList $exe
    Start-Sleep -Seconds 6
    $wins = @(Get-Process | Where-Object { $_.MainWindowTitle } | ForEach-Object { @{ name = $_.ProcessName; title = $_.MainWindowTitle } })
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $bmp = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
    $bmp.Save($OutFile, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose()
    try {
      Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes -ErrorAction SilentlyContinue
      $root = [System.Windows.Automation.AutomationElement]::RootElement
      $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, 'Cancel')
      $btn = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $cond)
      if ($btn) { $btn.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke() }
    } catch {}
    Start-Sleep -Milliseconds 500
    try { Get-Process -Name 'Clavier','smartscreen','Consent' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue } catch {}
    try { Stop-Job $job -ErrorAction SilentlyContinue } catch {}
    try { Remove-Job $job -Force -ErrorAction SilentlyContinue } catch {}
    try { Remove-Item -Recurse -Force $copyDir -ErrorAction SilentlyContinue } catch {}
    Write-Output (@{ zonePresent = [bool]$zoneText; windows = $wins; screenshot = $OutFile } | ConvertTo-Json -Depth 4 -Compress)
  }

  default {
    throw "Unknown action: $Action"
  }
}
