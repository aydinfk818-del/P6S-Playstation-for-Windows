param([ValidateSet('library','shortcuts','info')][string]$Mode = 'library', [string]$File)
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false

if ($Mode -eq 'library') {
  $un = Get-ItemProperty `
      'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*', `
      'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*', `
      'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*' |
    Where-Object { $_.DisplayName } |
    ForEach-Object { @{ name = "$($_.DisplayName)"; key = "$($_.PSChildName)"; dir = "$($_.InstallLocation)"; uninstall = "$($_.UninstallString)"; icon = "$($_.DisplayIcon)"; publisher = "$($_.Publisher)" } }
  $gog = Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\GOG.com\Games\*' |
    ForEach-Object { @{ id = "$($_.gameID)"; name = "$($_.gameName)"; dir = "$($_.path)"; exe = "$($_.exe)"; args = "$($_.launchParam)"; dependsOn = "$($_.dependsOn)" } }
  $ubi = Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\Ubisoft\Launcher\Installs\*' |
    ForEach-Object { @{ id = "$($_.PSChildName)"; dir = "$($_.InstallDir)" } }
  $progId = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice').ProgId
  $browser = if ($progId) { "$((Get-ItemProperty "Registry::HKEY_CLASSES_ROOT\$progId\shell\open\command").'(default)')" } else { '' }
  @{
    browser = $browser
    steam = "$((Get-ItemProperty 'HKCU:\Software\Valve\Steam').SteamPath)"
    uninstall = @($un); gog = @($gog); ubisoft = @($ubi)
  } | ConvertTo-Json -Depth 4 -Compress
} elseif ($Mode -eq 'info') {
  $v = (Get-Item -LiteralPath $File).VersionInfo
  @{ product = "$($v.ProductName)"; description = "$($v.FileDescription)" } | ConvertTo-Json -Compress
} else {
  $shell = New-Object -ComObject WScript.Shell
  $folders = @(
    [Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('CommonDesktopDirectory'),
    [Environment]::GetFolderPath('StartMenu'), [Environment]::GetFolderPath('CommonStartMenu')) | Where-Object { $_ }
  $links = foreach ($f in $folders) {
    $deep = $f -notmatch 'Desktop$'
    Get-ChildItem -LiteralPath $f -File -Recurse:$deep | Where-Object { $_.Extension -in '.lnk', '.url' } | ForEach-Object {
      $o = @{ name = $_.BaseName; path = $_.FullName; desktop = -not $deep }
      if ($_.Extension -eq '.lnk') { $o.target = "$($shell.CreateShortcut($_.FullName).TargetPath)" }
      else { $o.url = "$((Get-Content -LiteralPath $_.FullName | Select-String '^URL=(.*)' | Select-Object -First 1).Matches.Groups[1].Value)" }
      $o
    }
  }
  # Microsoft Store apps that still have their files
  $dirs = @{}
  Get-AppxPackage | Where-Object { $_.InstallLocation } | ForEach-Object { $dirs[$_.PackageFamilyName] = $_.InstallLocation }
  $apps = Get-StartApps | Where-Object { $_.AppID -match '!' } | ForEach-Object {
    $dir = $dirs[$_.AppID.Split('!')[0]]
    if ($dir) { @{ name = $_.Name; aumid = $_.AppID; dir = $dir } }
  }
  @{ links = @($links); apps = @($apps) } | ConvertTo-Json -Depth 4 -Compress
}
