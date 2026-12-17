# Per-user COM registration. No administrator rights, no macro/trust-setting changes.
param([ValidateSet('Install','Remove')][string]$Action='Install')
$ErrorActionPreference='Stop'
$prog='DIERS.RefHub.WordAddin'
$clsid='{B807A309-3927-4FC1-8A1A-016200000001}'
$base=Join-Path $env:LOCALAPPDATA 'DIERS\RefHub\WordAddin'
if(Get-Process WINWORD -ErrorAction SilentlyContinue){throw 'Word vollstaendig schliessen und erneut starten.'}
$views=@([Microsoft.Win32.RegistryView]::Registry32)
if([Environment]::Is64BitOperatingSystem){$views+= [Microsoft.Win32.RegistryView]::Registry64}
function Put($root,[string]$path,[string]$name,$value,[Microsoft.Win32.RegistryValueKind]$kind=[Microsoft.Win32.RegistryValueKind]::String){$k=$root.CreateSubKey($path);try{$k.SetValue($name,$value,$kind)}finally{$k.Dispose()}}
if($Action -eq 'Install'){
  $pandoc=$env:REFHUB_PANDOC
  if(-not $pandoc){$cmd=Get-Command pandoc.exe -CommandType Application -ErrorAction SilentlyContinue;if($cmd){$pandoc=$cmd.Source}}
  if(-not $pandoc -or -not (Test-Path -LiteralPath $pandoc -PathType Leaf)){throw 'Pandoc 3.x fehlt. Lokal installieren (https://pandoc.org/installing.html), danach RefHub und Installer neu starten.'}
  $pv=& $pandoc --version
  if($LASTEXITCODE -ne 0 -or ($pv | Select-Object -First 1) -notmatch '^pandoc (?:[3-9]|[1-9][0-9]+)\.') {throw 'Pandoc 3.x oder neuer erforderlich.'}

  $framework=Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319'
  $csc=Join-Path $framework 'csc.exe'
  if(-not (Test-Path $csc)){throw '.NET Framework 4.x C# Compiler fehlt.'}
  New-Item -ItemType Directory -Force -Path $base | Out-Null
  $dll=Join-Path $base 'DIERS.RefHub.WordAddin.0.16.6.dll'
  $source=Join-Path $PSScriptRoot 'RefHubAddin.cs'
  & $csc /nologo /target:library /platform:anycpu /codepage:65001 /optimize+ "/out:$dll" /reference:System.dll /reference:System.Core.dll /reference:Microsoft.CSharp.dll /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Web.Extensions.dll $source
  if($LASTEXITCODE -ne 0 -or -not(Test-Path $dll)){throw 'C# Build fehlgeschlagen; keine Registrierung vorgenommen.'}
  $assembly=[Reflection.AssemblyName]::GetAssemblyName($dll).FullName
  # Smoke-test managed construction and Ribbon XML before touching registry.
  $loaded=[Reflection.Assembly]::Load([IO.File]::ReadAllBytes($dll))
  $instance=[Activator]::CreateInstance($loaded.GetType('DIERS.RefHub.WordAddin',$true))
  [xml]$ribbon=$instance.GetCustomUI('Microsoft.Word.Document')
  if(-not $ribbon.DocumentElement -or $ribbon.DocumentElement.LocalName -ne 'customUI'){throw 'Ribbon XML smoke test failed.'}

  $ns=New-Object System.Xml.XmlNamespaceManager($ribbon.NameTable)
  $ns.AddNamespace('r','http://schemas.microsoft.com/office/2009/07/customui')
  $controls=$ribbon.SelectNodes('//r:button | //r:toggleButton',$ns)
  if($controls.Count -ne 5 -or $ribbon.SelectNodes('//r:toggleButton',$ns).Count -ne 1){throw 'Ribbon control smoke test failed.'}
  foreach($control in $controls){if($control.size -ne 'large' -or $control.getImage -ne 'RibbonImage' -or $control.showImage -ne 'true'){throw 'Ribbon layout smoke test failed.'}}
  foreach($control in $controls){$picture=$instance.GetIcon([string]$control.id);if($null -eq $picture -or -not [Runtime.InteropServices.Marshal]::IsComObject($picture)){throw 'Ribbon image smoke test failed.'}}
  $picture=$instance.GetIcon('autoOn');if($null -eq $picture -or -not [Runtime.InteropServices.Marshal]::IsComObject($picture)){throw 'Ribbon active-state image smoke test failed.'}
  $codebase=([Uri]::new($dll)).AbsoluteUri
}
foreach($view in $views){
  $root=[Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::CurrentUser,$view)
  try{
    $office="Software\Microsoft\Office\Word\Addins\$prog"
    $class="Software\Classes\CLSID\$clsid"
    $progid="Software\Classes\$prog"
    if($Action -eq 'Remove'){
      foreach($p in @($office,$class,$progid)){$root.DeleteSubKeyTree($p,$false)}
      continue
    }
    Put $root $class '' 'DIERS RefHub Word Add-in'
    Put $root "$class\ProgId" '' $prog
    Put $root "$progid\CLSID" '' $clsid
    Put $root "$class\InprocServer32" '' 'mscoree.dll'
    Put $root "$class\InprocServer32" 'ThreadingModel' 'Both'
    foreach($p in @("$class\InprocServer32","$class\InprocServer32\0.16.6.0")){
      Put $root $p 'Class' 'DIERS.RefHub.WordAddin'; Put $root $p 'Assembly' $assembly; Put $root $p 'RuntimeVersion' 'v4.0.30319'; Put $root $p 'CodeBase' $codebase
    }
    Put $root "$class\Implemented Categories\{62C8FE65-4EBB-45e7-B440-6E39B2CDBF29}" '' ''
    Put $root $office 'FriendlyName' 'DIERS RefHub'
    Put $root $office 'Description' 'Lokale dynamische CSL-Zitationen'
    Put $root $office 'LoadBehavior' 3 ([Microsoft.Win32.RegistryValueKind]::DWord)
  }finally{$root.Dispose()}
}
if($Action -eq 'Remove'){if(Test-Path $base){Get-ChildItem -LiteralPath $base -Filter 'DIERS.RefHub.WordAddin.*.dll' | Remove-Item -Force};Write-Host 'RefHub Word Add-in deregistriert.'}
else{Write-Host "RefHub Word Add-in kompiliert und registriert: $dll";Write-Host 'Word starten und Registerkarte DIERS RefHub pruefen.'}
