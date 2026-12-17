param(
  [Parameter(Mandatory=$true)][string]$Docx,
  [Parameter(Mandatory=$true)][string]$Pdf
)
$ErrorActionPreference = 'Stop'
$word = $null
$doc = $null
$phase = 'Eingaben pruefen'
$conversionError = $null
try {
  $Docx = [System.IO.Path]::GetFullPath($Docx)
  $Pdf = [System.IO.Path]::GetFullPath($Pdf)
  if (-not (Test-Path -LiteralPath $Docx -PathType Leaf)) { throw ('Word-Datei fehlt: ' + $Docx) }
  $pdfFolder = [System.IO.Path]::GetDirectoryName($Pdf)
  if (-not (Test-Path -LiteralPath $pdfFolder -PathType Container)) { throw ('PDF-Ausgabeverzeichnis fehlt: ' + $pdfFolder) }
  $phase = 'Word starten'
  $word = New-Object -ComObject Word.Application
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $phase = 'DOCX in Word oeffnen'
  $doc = $word.Documents.Open($Docx, $false, $true)
  $phase = 'PDF mit Word erzeugen'
  # wdExportFormatPDF = 17
  $doc.ExportAsFixedFormat($Pdf, 17)
  $phase = 'PDF-Datei nach Export pruefen'
  if (-not (Test-Path -LiteralPath $Pdf -PathType Leaf)) { throw ('Word hat keine PDF erzeugt: ' + $Pdf) }
  if ((Get-Item -LiteralPath $Pdf).Length -lt 1000) { throw ('Word hat eine zu kleine PDF erzeugt: ' + $Pdf) }
} catch {
  $conversionError = ('{0}: {1}' -f $phase, $_.Exception.Message)
} finally {
  # Word COM objects may disconnect even after a successful PDF export.
  # Cleanup must never replace the real conversion result or raise RPC_E_DISCONNECTED.
  if ($null -ne $doc) {
    try { $doc.Close($false) | Out-Null } catch { [Console]::Error.WriteLine('Word-Dokumentbereinigung: ' + $_.Exception.Message) }
    try { [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($doc) } catch { }
  }
  if ($null -ne $word) {
    try { $word.Quit() | Out-Null } catch { [Console]::Error.WriteLine('Word-Prozessbereinigung: ' + $_.Exception.Message) }
    try { [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) } catch { }
  }
}
if ($null -ne $conversionError) {
  [Console]::Error.WriteLine('PDF_KONVERTIERUNG_FEHLER: ' + $conversionError)
  exit 1
}
Write-Output 'PDF_KONVERTIERUNG_OK'
exit 0
