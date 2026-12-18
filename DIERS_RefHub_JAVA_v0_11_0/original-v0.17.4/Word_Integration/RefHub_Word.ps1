# LEGACY: DIERS RefHub v0.16.6 - historical PowerShell bridge, not for current documents
# No modifications to the user library. No Word process is started or terminated.
param([ValidateSet('Insert','Refresh','Style')][string]$Action='Insert')
$ErrorActionPreference='Stop'
throw 'Historischer Prototyp deaktiviert. Bitte das Word-Add-in v0.16.6 verwenden.'
$CitationPrefix='RH:C:'
$BibTag='RH:BIB'
$script:RefHubBase=$null
function Api([string]$path, $body=$null) {
  if(-not $script:RefHubBase) {
    foreach($port in 8850..8854) {
      try {
        $base="http://127.0.0.1:$port"
        $health=Invoke-RestMethod -Uri "$base/api/health" -Method Get -TimeoutSec 2
        if($health.app -eq 'DIERS RefHub' -and $health.version -eq '0.16.6') { $script:RefHubBase=$base; break }
      } catch {}
    }
  }
  if(-not $script:RefHubBase) { throw 'RefHub v0.16.6 nicht erreichbar. Alte Versionen schließen und v0.16.6 starten.' }
  $uri="$script:RefHubBase$path"
  if($null -eq $body) { return Invoke-RestMethod -Uri $uri -Method Get -TimeoutSec 5 }
  return Invoke-RestMethod -Uri $uri -Method Post -ContentType 'application/json; charset=utf-8' -Body ($body | ConvertTo-Json -Depth 12 -Compress) -TimeoutSec 45
}
function CurrentWord {
  try { $app=[Runtime.InteropServices.Marshal]::GetActiveObject('Word.Application') }
  catch { throw 'Bitte Microsoft Word öffnen und ein Dokument aktivieren.' }
  if(-not $app.ActiveDocument) { throw 'Kein aktives Word-Dokument.' }
  return $app
}
function GetStyle($doc) {
  try { $s=[string]$doc.Variables.Item('RefHubCitationStyle').Value; if($s -match '^[a-zA-Z0-9_-]+$') { return $s } } catch {}
  return 'apa'
}
function SetStyle($doc,[string]$style) {
  try { $doc.Variables.Item('RefHubCitationStyle').Value=$style }
  catch { [void]$doc.Variables.Add('RefHubCitationStyle',$style) }
}
function Rebuild($doc,[string]$style) {
  $controls=@($doc.ContentControls | Where-Object { [string]$_.Tag -like "$CitationPrefix*" } | Sort-Object { $_.Range.Start })
  # Document order matters for numbered styles. ContentControls collection follows document order.
  $ids=@(); foreach($cc in $controls) { $ids+=([string]$cc.Tag).Substring($CitationPrefix.Length) }
  $render=Api '/api/word/live/render' @{ids=@($ids);style=$style}
  $bibs=@($doc.ContentControls | Where-Object { [string]$_.Tag -eq $BibTag })
  if($bibs.Count -gt 1) { throw 'Mehr als ein RefHub-Literaturverzeichnis gefunden. Keine automatische Löschung.' }
  # Validate bibliography count before edits. CSL output is presently transferred as plain text.
  for($i=0;$i -lt $controls.Count;$i++) {
    $cc=$controls[$i]; $rid=([string]$cc.Tag).Substring($CitationPrefix.Length)
    if($render.citationClusters) { $cc.Range.Text=[string]$render.citationClusters[$i].text }
    else { $cc.Range.Text=[string]$render.citations.$rid }
  }
  if($bibs.Count -eq 1) {
    $bibs[0].Range.Text=[string]$render.bibliography
  } elseif($ids.Count -gt 0) {
    $range=$doc.Range($doc.Content.End - 1,$doc.Content.End - 1)
    $range.InsertAfter("`r`nLiteraturverzeichnis`r`n")
    $range=$doc.Range($doc.Content.End - 1,$doc.Content.End - 1)
    $cc=$doc.ContentControls.Add(0,$range)
    $cc.Tag=$BibTag; $cc.Title='DIERS RefHub Literaturverzeichnis'
    $cc.Range.Text=[string]$render.bibliography
  }
  SetStyle $doc $style
  Write-Host ("Aktualisiert: {0} eindeutige Referenzen / {1} Zitationsfelder ({2})." -f $render.count,$ids.Count,$style)
}
try {
  $word=CurrentWord; $doc=$word.ActiveDocument
  switch($Action) {
    Insert {
      $term=Read-Host 'Quelle suchen (Titel, Autor, Jahr oder DOI; leer = erste 100)'
      $found=Api ('/api/word/live/references?q='+[uri]::EscapeDataString($term))
      if(-not $found.references -or @($found.references).Count -eq 0) { throw 'Keine Referenzen gefunden.' }
      $selected=$found.references | Select-Object id,label | Out-GridView -Title 'DIERS RefHub - Quelle wählen' -OutputMode Single
      if(-not $selected) { Write-Host 'Abgebrochen.';exit 0 }
      if(([string]$selected.id).Length -gt 58) { throw 'Referenz-ID zu lang für einen robusten Word-Tag (>58 Zeichen). Keine Änderung.' }
      $id=[string]$selected.id
      if($word.Selection.Start -ne $word.Selection.End) { throw 'Bitte nur die Einfügemarke setzen; markierten Text nicht überschreiben.' }
      # Validate all existing references and bibliography markers before inserting.
      $existing=@($doc.ContentControls | Where-Object { [string]$_.Tag -like "$CitationPrefix*" })
      $bibs=@($doc.ContentControls | Where-Object { [string]$_.Tag -eq $BibTag })
      if($bibs.Count -gt 1) { throw 'Mehr als ein RefHub-Literaturverzeichnis gefunden.' }
      $allIds=@($existing | ForEach-Object { ([string]$_.Tag).Substring($CitationPrefix.Length) }); $allIds+= $id
      $null=Api '/api/word/live/render' @{ids=@($allIds);style=(GetStyle $doc)}
      $cc=$doc.ContentControls.Add(0,$word.Selection.Range)
      $cc.Tag=$CitationPrefix+$id; $cc.Title='DIERS RefHub Zitation'
      $cc.Range.Text='[RefHub: '+$id+']'
      Rebuild $doc (GetStyle $doc)
    }
    Refresh { Rebuild $doc (GetStyle $doc) }
    Style {
      $available=Api '/api/word/live/references'
      $style=($available.styles | Where-Object { $_ -notlike '*-preview' } | Out-GridView -Title 'CSL-Zitierstil wählen' -OutputMode Single)
      if(-not $style) { exit 0 }
      Rebuild $doc $style
    }
  }
  Write-Host 'Dokument in Word speichern (Strg+S), damit Marker erhalten bleiben.'
} catch {
  Write-Host ('FEHLER: '+$_.Exception.Message) -ForegroundColor Red
  exit 1
}
