from pathlib import Path
import hashlib
import re


ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "original-v0.17.4" / "DIERS_RefHub_v0_16_6.html"
ASSETS = ROOT / "assets"
VERSION = "0.12.0"


def build():
    source = SOURCE.read_text(encoding="utf-8-sig")
    matches = list(re.finditer(r"<script>\s*(.*?)\s*</script>", source, re.S | re.I))
    if len(matches) != 2:
        raise RuntimeError(f"Expected two original inline scripts; found {len(matches)}")

    core, workflows = (match.group(1) for match in matches)
    core, seed_count = re.subn(r"const seed=\[[\s\S]*?\];", "const seed=[];", core, count=1)
    if seed_count != 1:
        raise RuntimeError("Original demo seed block was not found")
    enrich_count = core.count(" await rhScholarEnrichPending(target);")
    core = core.replace(
        " await rhScholarEnrichPending(target);",
        " if(window.RefHubPwa)rhScholarPending.forEach(r=>{r.enrichNote='Kein automatischer Metadatenabruf; es werden nur Angaben aus der lokalen BibTeX-Datei importiert.'});else await rhScholarEnrichPending(target);",
    )
    if enrich_count != 1:
        raise RuntimeError("BibTeX enrichment hook was missing or ambiguous")
    openalex_title_hook = "title:w.title||'',authors:(w.authorships||[])"
    if core.count(openalex_title_hook) != 1:
        raise RuntimeError("OpenAlex title normalization hook was missing or ambiguous")
    core = core.replace(openalex_title_hook, "title:w.display_name||w.title||'',authors:(w.authorships||[])")
    fetch_json_hook = "const res=await fetch(url,{signal:ctrl.signal,headers:{Accept:'application/json'}});if(!res.ok)throw Error('HTTP '+res.status);return await res.json()"
    if core.count(fetch_json_hook) != 1:
        raise RuntimeError("DOI response error handling hook was missing or ambiguous")
    core = core.replace(
        fetch_json_hook,
        "const res=await fetch(url,{signal:ctrl.signal,headers:{Accept:'application/json'}});const data=await res.json();if(!res.ok)throw Error(data.error||'HTTP '+res.status);return data",
    )
    core = core.replace(
        "Fehlende APA-7-Kernfelder werden über Crossref und OpenAlex gesucht.",
        "Fehlende Angaben bleiben leer; diese Local-First-PWA fragt keine Metadatenserver ab.",
    )
    core = core.replace(
        "Kernfelder werden geprüft, fehlende Daten aus DOI- oder Titelrecherche ergänzt.",
        "Kernfelder werden lokal geprüft; fehlende Angaben bleiben unverändert leer.",
    )
    csl_id_assignment = "const out={type:RH_CSL_KIND[r.type]||'document',title:String(r.title),id:String(r.id||'')};"
    if core.count(csl_id_assignment) != 1:
        raise RuntimeError("CSL export identifier assignment was missing or ambiguous")
    core = core.replace(
        csl_id_assignment,
        "const out={type:RH_CSL_KIND[r.type]||'document',title:String(r.title)};",
    )
    no_progress_guard = "if(nextOffset<=offset)throw new Error('Abruf ohne Fortschritt.');"
    if core.count(no_progress_guard) != 1:
        raise RuntimeError("Research pagination progress guard was missing or ambiguous")
    core = core.replace(
        no_progress_guard,
        "if(nextOffset<=offset&&offset<total)throw new Error('Abruf ohne Fortschritt.');",
    )
    custom_filter_start = "function rhCustomFilterMatches(r){"
    if core.count(custom_filter_start) != 1:
        raise RuntimeError("Custom-filter function hook was missing or ambiguous")
    core = core.replace(
        custom_filter_start,
        "function rhCustomFilterMatches(r,key=rhCustomFilterKey,value=rhCustomFilterValue){",
    )
    custom_filter_end = "function rhCustomFilterInputHtml(){"
    filter_start = core.index("function rhCustomFilterMatches(r,key=")
    filter_end = core.index(custom_filter_end, filter_start)
    custom_filter = core[filter_start:filter_end]
    for old, new in (
        ("if(!rhCustomFilterKey)return true;", "if(!key)return true;"),
        ("r.customFields||{},rhCustomFilterKey", "r.customFields||{},key"),
        ("r.customFields[rhCustomFilterKey]", "r.customFields[key]"),
        ("String(rhCustomFilterValue||'')", "String(value||'')"),
        ("rhFieldFilterDefinition(rhCustomFilterKey)", "rhFieldFilterDefinition(key)"),
    ):
        if custom_filter.count(old) != 1:
            raise RuntimeError(f"Custom-filter parameter hook was missing or ambiguous: {old}")
        custom_filter = custom_filter.replace(old, new)
    core = core[:filter_start] + custom_filter + core[filter_end:]
    filtered_library = (
        "function rhFilteredLibrary(){return rhSortedBySequence(refs.filter(r=>(view!=='group'||(r.group||[]).includes(activeGroup))"
        "&&(view!=='smart'||rhMatchesSmart(r,smartGroups.find(g=>g.id===activeSmartId)?.definition))"
        "&&(view!=='combination'||rhMatchesCombination(r,combinationGroups.find(g=>g.id===activeComboId)?.definition))"
        "&&rhFoldSearch(rhLibrarySearchText(r)).includes(rhFoldSearch(query))"
        "&&(!rhTagFilter||(r.tags||[]).includes(rhTagFilter))"
        "&&(!rhReadFilter||r.readStatus===rhReadFilter)&&rhCustomFilterMatches(r)))}"
    )
    if core.count(filtered_library) != 1:
        raise RuntimeError("Filtered-library export scope hook was missing or ambiguous")
    core = core.replace(
        filtered_library,
        "let rhExportViewRefs=[];let rhExportViewContext=null;function rhFilteredLibrary(){const filtered=rhSortedBySequence(refs.filter(r=>(view!=='group'||(r.group||[]).includes(activeGroup))"
        "&&(view!=='smart'||rhMatchesSmart(r,smartGroups.find(g=>g.id===activeSmartId)?.definition))"
        "&&(view!=='combination'||rhMatchesCombination(r,combinationGroups.find(g=>g.id===activeComboId)?.definition))"
        "&&rhFoldSearch(rhLibrarySearchText(r)).includes(rhFoldSearch(query))"
        "&&(!rhTagFilter||(r.tags||[]).includes(rhTagFilter))"
        "&&(!rhReadFilter||r.readStatus===rhReadFilter)&&rhCustomFilterMatches(r)));"
        "if(['library','group','smart','combination'].includes(view)){rhExportViewRefs=filtered.map(r=>r.id);rhExportViewContext={view,group:activeGroup,smartId:activeSmartId,combinationId:activeComboId,query:String(query||''),tag:String(rhTagFilter||''),readStatus:String(rhReadFilter||''),customKey:String(rhCustomFilterKey||''),customValue:String(rhCustomFilterValue||'')}}return filtered}",
    )
    profile_view_hook = "if(!profile||profile.scope==='all')return true;"
    if core.count(profile_view_hook) != 1:
        raise RuntimeError("Export-profile view matching hook was missing or ambiguous")
    core = core.replace(
        profile_view_hook,
        profile_view_hook + "\n if(profile.scope==='view')return rhProfileViewIncludes(r,profile.viewFilters);",
    )
    if core.count("rhExportScope=['all','selected','profile'].includes(scope)?scope:'all';") != 1:
        raise RuntimeError("Export-scope selector hook was missing or ambiguous")
    core = core.replace(
        "rhExportScope=['all','selected','profile'].includes(scope)?scope:'all';",
        "rhExportScope=['all','selected','view','profile'].includes(scope)?scope:'all';",
    )
    scope_count_hook = "const count=refs.filter(r=>checked.has(r.id)).length;"
    if core.count(scope_count_hook) != 1:
        raise RuntimeError("Export-scope count hook was missing or ambiguous")
    core = core.replace(
        scope_count_hook,
        scope_count_hook + "const viewCount=refs.filter(r=>rhExportViewRefs.includes(r.id)).length;const english=document.getElementById('rh-language-switch')?.value==='en';",
    )
    profile_option_hook = " ${rhActiveExportProfile?`<option value=\"profile\" ${scope==='profile'?'selected':''}>Exportprofil: ${esc(rhActiveExportProfile.name)}</option>`:''}"
    if core.count(profile_option_hook) != 1:
        raise RuntimeError("Export-profile option hook was missing or ambiguous")
    core = core.replace(
        profile_option_hook,
        " <option value=\"view\" ${scope==='view'?'selected':''}>${english?'Current filtered results':'Aktuelle Treffer/Ansicht'} (${viewCount})</option>\n"
        + profile_option_hook,
    )
    scope_help_hook = "Die Vorschau und alle Downloadformate verwenden genau diesen Referenzumfang. Eine leere Auswahl wird nicht automatisch erweitert."
    if core.count(scope_help_hook) != 1:
        raise RuntimeError("Export-scope help text was missing or ambiguous")
    core = core.replace(
        scope_help_hook,
        "${english?'Preview and downloads use this exact reference scope. An empty selection is never expanded; current results are captured when opening Export Studio.':'Vorschau und Downloads verwenden genau diesen Umfang. Eine leere Auswahl wird nicht erweitert; aktuelle Treffer werden beim Öffnen des Export Studio übernommen.'}",
    )
    selected_export_hook = "function selectedExportRefs(){let arr=refs.filter(r=>rhExportScope==='selected'?checked.has(r.id):rhExportScope==='profile'?rhProfileIncludes(r,rhActiveExportProfile):true);"
    if core.count(selected_export_hook) != 1:
        raise RuntimeError("Current-view export filter hook was missing or ambiguous")
    core = core.replace(
        selected_export_hook,
        "function selectedExportRefs(){let arr=refs.filter(r=>rhExportScope==='selected'?checked.has(r.id):rhExportScope==='view'?rhExportViewRefs.includes(r.id):rhExportScope==='profile'?rhProfileIncludes(r,rhActiveExportProfile):true);",
    )
    shared_view = re.search(
        r"else if\(view==='shared'\)\{main\.innerHTML=`[\s\S]*?`\}else\{main\.innerHTML=",
        core,
    )
    if not shared_view:
        raise RuntimeError("Shared-view integration point was missing or ambiguous")
    core = (core[:shared_view.start()] +
            "else if(view==='shared'){window.RefHubPwa.renderTeamView(main)}else{main.innerHTML=" +
            core[shared_view.end():])
    render_hook = "function render(){groupNav();"
    if core.count(render_hook) != 1:
        raise RuntimeError("Private-selection integration point was missing or ambiguous")
    core = core.replace(
        render_hook,
        "function render(){window.RefHubPwa.setSelectedPrivateReference(selected);groupNav();",
    )
    selected_export_hook = '<button class="btn" onclick="exportSelected()">Auswahl exportieren</button>'
    if core.count(selected_export_hook) != 1:
        raise RuntimeError("Selected-reference export integration point was missing or ambiguous")
    core = core.replace(
        selected_export_hook,
        selected_export_hook +
        '<button class="btn" onclick="rhExportSelectedPdfs()">PDFs als ZIP exportieren</button>',
    )
    export_handler_hook = "function exportSelected(){nav('export')}"
    if core.count(export_handler_hook) != 1:
        raise RuntimeError("Selected PDF export handler insertion point was missing or ambiguous")
    core = core.replace(
        export_handler_hook,
        export_handler_hook +
        "async function rhExportSelectedPdfs(){try{notify(document.getElementById('rh-language-switch')?.value==='en'?'Creating PDF ZIP…':'PDF-ZIP wird erstellt …');const result=await window.RefHubPwa.exportSelectedPdfs([...checked]);const english=document.getElementById('rh-language-switch')?.value==='en';notify(english?`ZIP created: ${result.files} PDF(s) from ${result.references} selected reference(s).${result.withoutPdfs?` ${result.withoutPdfs} had no PDF.`:''}`:`ZIP erstellt: ${result.files} PDF(s) aus ${result.references} markierten Einträgen.${result.withoutPdfs?` ${result.withoutPdfs} ohne PDF.`:''}`)}catch(error){const english=document.getElementById('rh-language-switch')?.value==='en';notify((english?'PDF export failed: ':'PDF-Export fehlgeschlagen: ')+error.message)}}",
    )
    core = core.replace("let refs=load('refhub_refs_v1',seed)", "let refs=load('refhub_refs_v1',[])")
    core = core.replace("view='library',activeGroup='',selected='r1'", "view='library',activeGroup='',selected=''")
    core = core.replace("DIERS RefHub v0.16.6:", "DIERS RefHub PWA v0.1.0:")
    core = core.replace("if(data.app!=='DIERS RefHub'||data.version!=='0.16.6')",
                        "if(!window.RefHubPwa&&(data.app!=='DIERS RefHub'||data.version!=='0.16.6'))")
    core = core.replace(
        "nextSequence:Number(localStorage.getItem('refhub_seq_next_v1'))||1})",
        "nextSequence:Number(localStorage.getItem('refhub_seq_next_v1'))||1,baseRevision:window.RefHubPwa.revision})",
    )
    core = core.replace(
        "Demo-Bibliothek: Die Ausgangsreferenzen sind ausdrücklich fiktiv. Referenzen und Gruppen werden in der lokalen SQLite-Datenbank gespeichert. Ein gemeinsamer Teamserver ist noch nicht implementiert.",
        "Private Bibliothek: Referenzen und Einstellungen werden lokal in IndexedDB dieses Browsers gespeichert. Nur ausdrücklich gewählte bibliografische Felder werden geteilt; Notizen, Tags, Bewertungen und PDFs bleiben privat.",
    )
    core = core.replace(
        "Die lokale SQLite-Datenbank ist die primäre Datenquelle. Browserdaten dienen nur als vorübergehende Ausfallsicherung.",
        "Die private Bibliothek wird lokal in IndexedDB gespeichert. Private Daten werden nicht an einen Teamserver übertragen.",
    )
    core = core.replace("Prototyp</h3>", "PWA v0.1.0</h3>")
    core = core.replace(
        " ${button('Demodaten zurücksetzen','resetData()')}",
        "",
    )
    core = core.replace(
        "In der Desktop-Version werden die lokale Datenbank, Server-Verbindung, Sprache, Vorlagen und Synchronisationsoptionen hier konfiguriert.",
        "Externe Recherche, klinische Bewertung und Team-Synchronisation sind in v0.1.0 noch nicht portiert. Die Sicherung und Wiederherstellung lokaler Daten ist oben verfügbar.",
    )
    core = core.replace(
        "Noch kein Unternehmensserver verbunden.",
        "Der zentrale Teamserver ist in v0.1.0 noch nicht angebunden.",
    )
    core = core.replace(
        "Geplant: Owner / Editor / Viewer, private Gruppen als Standard, Gruppenfreigaben mit ausgewählten Teammitgliedern, Versionskonflikte und Offline-Synchronisation. Der Prototyp sendet keine Daten an einen Server.",
        "Teamfreigaben, Rollen, Konfliktauflösung und Synchronisation sind noch offen. Private Bibliotheksdaten bleiben lokal.",
    )
    core = core.replace("Referenz aus dieser Demo-Bibliothek löschen?",
                        "Diese Referenz aus der privaten Bibliothek löschen?")
    core = core.replace(
        "function resetData(){if(!confirm('Alle Änderungen in dieser Demo löschen und fiktive Ausgangsdaten wiederherstellen?'))return;refs=structuredClone(seed);refs.forEach(r=>r.sequence=null);rhMigrateSequences();groups=['Klinische Bewertung','Ganganalyse','Validierungsstudien','Prothesenversorgung'];checked.clear();selected='r1';persist();nav('library')}",
        "function resetData(){notify('Daten zurücksetzen ist in v0.1.0 nicht verfügbar.')}",
    )
    core = core.replace(" ${button('Daten als JSON herunterladen','downloadJson()')}", "")
    core = core.replace(
        "PubMed, Europe PMC und OpenAlex direkt durchsuchen und Treffer in die Bibliothek übernehmen",
        "PubMed, Europe PMC und OpenAlex durchsuchen; Scholar/ResearchGate im Browser öffnen",
    )
    core = core.replace(
        "PubMed, Europe PMC und OpenAlex: direkte Suche über offizielle Schnittstellen. Bei über 1.000 Fundstellen bitte die Suchanfrage eingrenzen. Google Scholar: Suche im Browser, BibTeX-Zitation in RefHub importieren. ResearchGate: Suche im Browser. Es werden keine automatisierten Scholar-Abfragen durchgeführt.",
        "PubMed, Europe PMC und OpenAlex verwenden offizielle Schnittstellen; Suchanfragen werden an die gewählte Quelle gesendet. Maximal 1.000 Treffer. Scholar und ResearchGate öffnen sich im Browser; kein Scraping.",
    )
    core = core.replace(
        "Externe Recherche, klinische Bewertung und Team-Synchronisation sind in v0.1.0 noch nicht portiert. Die Sicherung und Wiederherstellung lokaler Daten ist oben verfügbar.",
        "Recherche und klinische Bewertung bleiben lokal. Teamreferenzen werden explizit freigegeben; einzelne PDFs können separat und bewusst für eine Teamsammlung geteilt werden. CSL-Stile und klinische Teamdaten bleiben lokal.",
    )
    core = core.replace("SQLite", "IndexedDB")
    workflows = workflows.replace("saved in SQLite.", "saved in the local browser database.")
    workflows = workflows.replace("SQLite", "IndexedDB")
    workflows = workflows.replace(
        "Demo-Bibliothek: Die Ausgangsreferenzen sind ausdrücklich fiktiv. Referenzen und Gruppen werden in der lokalen SQLite-Datenbank gespeichert. Ein gemeinsamer Teamserver ist noch nicht implementiert.",
        "Private Bibliothek: Referenzen und Einstellungen werden lokal in IndexedDB dieses Browsers gespeichert. Nur ausdrücklich gewählte bibliografische Felder werden geteilt; Notizen, Tags, Bewertungen und PDFs bleiben privat.",
    )
    workflows = workflows.replace(
        "Demo library: initial references are fictional. References and groups are stored in the local SQLite database. A shared team server is not yet implemented.",
        "Private library: references and settings stay in this browser. Only explicitly selected bibliographic fields are shared; notes, tags, assessments and PDFs stay private.",
    )
    workflows = workflows.replace(
        "The local IndexedDB database is the primary data source. Browser data are only a temporary fallback.",
        "This browser stores the private library in IndexedDB. Private data are not sent to a team server.",
    )
    workflows = workflows.replace(
        "Demonstrationsdaten sind fiktiv",
        "Private Daten bleiben lokal",
    )
    workflows = workflows.replace("Demo records are fictional", "Private data remain local")
    workflows = workflows.replace(
        "Demo-Bibliothek: Die Ausgangsreferenzen sind ausdrücklich fiktiv. Referenzen und Gruppen werden in der lokalen IndexedDB-Datenbank gespeichert. Ein gemeinsamer Teamserver ist noch nicht implementiert.",
        "Private Bibliothek: Referenzen und Einstellungen werden lokal in IndexedDB dieses Browsers gespeichert. Nur ausdrücklich gewählte bibliografische Felder werden geteilt; Notizen, Tags, Bewertungen und PDFs bleiben privat.",
    )
    workflows = workflows.replace(
        "Demo library: initial references are fictional. References and groups are stored in the local IndexedDB database. A shared team server is not yet implemented.",
        "Private library: references and settings stay in this browser. Only explicitly selected bibliographic fields are shared; notes, tags, assessments and PDFs stay private.",
    )
    workflows = workflows.replace("'● Lokal · Demo-Modus':'● Local · Demo mode'",
                                  "'● Lokal · Privat':'● Local · Private'")
    workflows = workflows.replace(
        "DIERS RefHub · UI-Prototyp v0.16.6 · Demonstrationsdaten sind fiktiv",
        "DIERS RefHub · PWA v0.1.0 · Privatdaten bleiben lokal",
    )
    workflows = workflows.replace(
        "DIERS RefHub · UI-Prototyp v0.16.6 · Private Daten bleiben lokal",
        "DIERS RefHub · PWA v0.1.0 · Privatdaten bleiben lokal",
    )
    workflows = workflows.replace(
        "DIERS RefHub · UI prototype v0.16.6 · demo data are fictional",
        "DIERS RefHub · PWA v0.1.0 · private data stay local",
    )
    translation_hook = "'Auswahl exportieren':'Export selection'"
    if workflows.count(translation_hook) != 1:
        raise RuntimeError("English PDF ZIP export translation insertion point was missing or ambiguous")
    workflows = workflows.replace(
        translation_hook,
        translation_hook + ",'PDFs als ZIP exportieren':'Export PDFs as ZIP',"
        "'Aktuelle Treffer/Ansicht (Suche und Filter dynamisch anwenden)':'Current filtered results (reapply search and filters)'",
    )
    profile_format_hook = "function rhProfileFormat(fmt){return RH_PROFILE_FORMATS.includes(fmt)?fmt:'txt'}"
    if workflows.count(profile_format_hook) != 1:
        raise RuntimeError("Export-profile view helper insertion point was missing or ambiguous")
    workflows = workflows.replace(
        profile_format_hook,
        profile_format_hook + """
function rhProfileViewIncludes(r,filter){
 if(!filter||!['library','group','smart','combination'].includes(filter.view))return false;
 if(filter.view==='group'&&!(r.group||[]).includes(filter.group))return false;
 if(filter.view==='smart'){
  const group=smartGroups.find(g=>g.id===filter.smartId);
  if(!group||!rhMatchesSmart(r,group.definition))return false;
 }
 if(filter.view==='combination'){
  const group=combinationGroups.find(g=>g.id===filter.combinationId);
  if(!group||!rhMatchesCombination(r,group.definition))return false;
 }
 if(!rhFoldSearch(rhLibrarySearchText(r)).includes(rhFoldSearch(filter.query||'')))return false;
 if(filter.tag&&!(r.tags||[]).includes(filter.tag))return false;
 if(filter.readStatus&&r.readStatus!==filter.readStatus)return false;
 return rhCustomFilterMatches(r,filter.customKey||'',filter.customValue||'');
}""",
    )
    profile_scope_check = "if(!['all','group','smart','combination'].includes(scope))throw Error('Unbekannter Referenzbereich.');"
    if workflows.count(profile_scope_check) != 1:
        raise RuntimeError("Export-profile scope validation hook was missing or ambiguous")
    workflows = workflows.replace(
        profile_scope_check,
        "if(!['all','group','smart','combination','view'].includes(scope))throw Error('Unbekannter Referenzbereich.');",
    )
    profile_group_check = "if(scope!=='all'&&!group)throw Error('Bitte eine Gruppe wählen.');"
    if workflows.count(profile_group_check) != 1:
        raise RuntimeError("Export-profile group validation hook was missing or ambiguous")
    workflows = workflows.replace(
        profile_group_check,
        "if(['group','smart','combination'].includes(scope)&&!group)throw Error('Bitte eine Gruppe wählen.');"
        "if(scope==='view'&&(!rhExportViewContext||!['library','group','smart','combination'].includes(rhExportViewContext.view)))throw Error('Die aktuelle Bibliotheksansicht konnte nicht übernommen werden.');",
    )
    profile_group_value = "scope,group:scope!=='all'?group:'',createdAt:"
    if workflows.count(profile_group_value) != 1:
        raise RuntimeError("Export-profile saved scope hook was missing or ambiguous")
    workflows = workflows.replace(
        profile_group_value,
        "scope,group:['group','smart','combination'].includes(scope)?group:'',"
        "viewFilters:scope==='view'?JSON.parse(JSON.stringify(rhExportViewContext)):null,createdAt:",
    )
    profile_group_visibility = "if(container)container.hidden=scope==='all';if(sel)sel.innerHTML=rhProfileOptions(scope);"
    if workflows.count(profile_group_visibility) != 1:
        raise RuntimeError("Export-profile group visibility hook was missing or ambiguous")
    workflows = workflows.replace(
        profile_group_visibility,
        "if(container)container.hidden=!['group','smart','combination'].includes(scope);if(sel)sel.innerHTML=rhProfileOptions(scope);",
    )
    profile_view_option = '<option value="all">Alle Referenzen</option><option value="group">Eine Gruppe</option>'
    if workflows.count(profile_view_option) != 1:
        raise RuntimeError("Export-profile current-view option hook was missing or ambiguous")
    workflows = workflows.replace(
        profile_view_option,
        '<option value="all">Alle Referenzen</option><option value="view">Aktuelle Treffer/Ansicht (Suche und Filter dynamisch anwenden)</option><option value="group">Eine Gruppe</option>',
    )
    profile_group_select = "const group=scope!=='all'?document.getElementById('rh-profile-group-select')?.value:'';"
    if workflows.count(profile_group_select) != 1:
        raise RuntimeError("Export-profile group-selection hook was missing or ambiguous")
    workflows = workflows.replace(
        profile_group_select,
        "const group=['group','smart','combination'].includes(scope)?document.getElementById('rh-profile-group-select')?.value:'';",
    )
    core = core.replace("0.1.0", VERSION)
    workflows = workflows.replace("0.1.0", VERSION)

    ASSETS.mkdir(exist_ok=True)
    (ASSETS / "legacy-core.js").write_text(core, encoding="utf-8", newline="\n")
    (ASSETS / "legacy-workflows.js").write_text(workflows, encoding="utf-8", newline="\n")

    loader = '<script>window.RefHubPwa.loadLegacy(["assets/legacy-core.js","assets/legacy-workflows.js","assets/pwa-imports.js"]);</script>'
    output = source
    for index, match in reversed(list(enumerate(matches))):
        output = output[:match.start()] + (loader if index == 0 else "") + output[match.end():]

    output = output.replace("</head>", """<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#123047">
<meta name="description" content="Lokale Literaturverwaltung und Teamzusammenarbeit">
<script src="pwa-bootstrap.js"></script>
</head>""", 1)
    output = output.replace("</header>", '<div id="rh-pwa-controls" aria-label="Lokale Daten"></div></header>', 1)
    output = output.replace("DIERS RefHub — UI-Prototyp v0.16.6 · SQLite", "DIERS RefHub — PWA v0.1.0")
    output = output.replace("PROTOTYP v0.16.6", "PWA v0.1.0")
    output = output.replace("● Lokal · Demo-Modus", "● Lokal · Privat")
    output = output.replace("Demonstrationsdaten sind fiktiv", "Privatdaten bleiben lokal")
    output = output.replace("UI-Prototyp v0.16.6", "PWA v0.1.0")
    output = output.replace("Lokaler API-Dienst · Referenzen in SQLite, PDFs im lokalen Ordner",
                            "Privatdaten bleiben in diesem Browser · Teamserver separat")
    output = output.replace("SQLite: aktiv", "IndexedDB: aktiv")
    output = output.replace("SQLite: Fehler", "IndexedDB: Fehler")
    output = output.replace("0.1.0", VERSION)

    pwa_styles = """<style>
#rh-pwa-controls{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
#rh-pwa-controls .btn{padding:7px 9px;font-size:11px}
#rh-pwa-status{font-size:10px;color:#527183;white-space:nowrap}
#rh-pwa-import{display:none}
@media(max-width:900px){#rh-pwa-status{display:none}}
</style>"""
    output = output.replace("</head>", pwa_styles + "\n</head>", 1)
    (ROOT / "index.html").write_text(output, encoding="utf-8", newline="\n")
    worker = (ROOT / "service-worker.js").read_text(encoding="utf-8")
    cache_source, source_count = re.subn(
        r'const CACHE_NAME = "diers-refhub-pwa-v[0-9.]+(?:-[a-f0-9]+)?";',
        'const CACHE_NAME = "diers-refhub-pwa";',
        worker,
        count=1,
    )
    if source_count != 1:
        raise RuntimeError("Service worker cache name is missing or ambiguous")
    cache_id = hashlib.sha256(
        (output + core + workflows + (ROOT / "pwa-bootstrap.js").read_text(encoding="utf-8") +
         cache_source).encode("utf-8")
    ).hexdigest()[:12]
    worker, count = re.subn(
        r'const CACHE_NAME = "diers-refhub-pwa-v[0-9.]+(?:-[a-f0-9]+)?";',
        f'const CACHE_NAME = "diers-refhub-pwa-v{VERSION}-{cache_id}";',
        worker,
        count=1,
    )
    if count != 1:
        raise RuntimeError("Service worker cache name is missing or ambiguous")
    (ROOT / "service-worker.js").write_text(worker, encoding="utf-8", newline="\n")
    print(f"Built {ROOT / 'index.html'} from {SOURCE}")


if __name__ == "__main__":
    build()
