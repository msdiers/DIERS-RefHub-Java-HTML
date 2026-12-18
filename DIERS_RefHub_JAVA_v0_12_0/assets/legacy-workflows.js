/* v0.14.12 localization and interface preferences. Kept separate from bibliographic data. */
/* v0.14.20: locally stored reproducible research log and named export profiles.
   No data is sent to external endpoints by these features. Profiles are browser-local,
   not yet multi-user or IndexedDB synchronized. Source query and result counts are auditable. */
const RH_RESEARCH_LOG_KEY='refhub_research_history_v1';
const RH_EXPORT_PROFILES_KEY='refhub_export_profiles_v1';
function rhSafeList(key, limit=100){try{let v=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(v)?v.slice(0,limit):[]}catch{return []}}
let rhResearchHistory=rhSafeList(RH_RESEARCH_LOG_KEY,100);
let rhExportProfiles=rhSafeList(RH_EXPORT_PROFILES_KEY,60);
let rhActiveExportProfile=null;
let rhPendingResearchFilters=null;
let rhWorkspaceReady=false;
let rhWorkspaceSaveQueue=Promise.resolve();
function rhWorkspacePersist(kind,items){
 // Serialized writes avoid reordering multiple rapid edits; backup remains in browser on errors.
 rhWorkspaceSaveQueue=rhWorkspaceSaveQueue.catch(()=>{}).then(async()=>{
  const response=await fetch('/api/workspace',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,items})});
  if(!response.ok)throw Error((await response.json()).error||'IndexedDB-Speicherung fehlgeschlagen');
 });
 rhWorkspaceSaveQueue.catch(err=>{if(typeof notify==='function')notify('Lokale Speicherung fehlgeschlagen: '+err.message)});
 return rhWorkspaceSaveQueue;
}
async function rhWorkspaceLoad(){
 try{
  const response=await fetch('/api/workspace');if(!response.ok)throw Error('HTTP '+response.status);
  const data=await response.json();
  for(const [kind,key] of [['research',RH_RESEARCH_LOG_KEY],['profiles',RH_EXPORT_PROFILES_KEY]]){
   let items=data[kind];
   if(items===null){
    const old=rhSafeList(key,kind==='research'?500:100);
    if(old.length){
     const migr=await fetch('/api/workspace',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,items:old,migration:true})});
     if(!migr.ok)throw Error('Migration '+kind+' fehlgeschlagen');
     const received=await migr.json();items=received.items??old;
    }else items=[];
   }
   if(kind==='research')rhResearchHistory=items;else rhExportProfiles=items;
  }
  rhWorkspaceReady=true;rhUpdateSavedSearches();if(view==='export')render();
 }catch(err){rhWorkspaceReady=false;if(typeof notify==='function')notify('IndexedDB-Arbeitsdaten derzeit nicht verfügbar: '+err.message)}
}
function rhWriteResearchHistory(){localStorage.setItem(RH_RESEARCH_LOG_KEY,JSON.stringify(rhResearchHistory));if(rhWorkspaceReady)rhWorkspacePersist('research',rhResearchHistory.map(x=>({...x})));}
function rhResearchEntry(source,query,total,loaded,complete,filters,time){
 return {id:'search-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),source:String(source).slice(0,40),query:String(query).slice(0,600),timestamp:time||new Date().toISOString(),total:Math.max(0,Number(total)||0),loaded:Math.max(0,Number(loaded)||0),complete:!!complete,filters:JSON.parse(JSON.stringify(filters||{}))};
}
function rhResearchKey(entry){return JSON.stringify([entry.source,entry.query,entry.filters||{}]);}
function rhResearchGroups(history){
 const map=new Map();for(const x of history){const key=rhResearchKey(x);if(!map.has(key))map.set(key,{...x,runs:[]});map.get(key).runs.push(x)}
 return [...map.values()].map(g=>({...g,runs:g.runs.sort((a,b)=>Date.parse(b.timestamp)-Date.parse(a.timestamp))})).sort((a,b)=>Date.parse(b.runs[0].timestamp)-Date.parse(a.runs[0].timestamp));
}
function rhSaveCurrentResearchFilters(){if(!rhResearchSearched||!rhResearchLastQuery)return;rhCaptureResearchHistory(rhResearchComplete);rhUpdateSavedSearches();notify('Recherche mit aktuellen Filtern protokolliert.')}
function rhCaptureResearchHistory(complete){
 if(!['PubMed','Europe PMC','OpenAlex'].includes(rhResearchSource)||!rhResearchLastQuery)return;
 const item=rhResearchEntry(rhResearchSource,rhResearchLastQuery,rhResearchTotal,rhResearchItems.length,complete,rhFindingsFilters);
 rhResearchHistory.unshift(item);rhResearchHistory=rhResearchHistory.slice(0,500);rhWriteResearchHistory();
}
function rhSavedResearchHtml(){
 const grouped=rhResearchGroups(rhResearchHistory);
 return `<section class="panel section" aria-label="Saved research history"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">Gespeicherte Recherchen</h3><button class="btn" onclick="rhDownloadResearchLog()">Protokoll exportieren (JSON)</button></div><p class="small">Eine Zeile pro Suchstrategie · Ausführungsverlauf in der lokalen IndexedDB-Bibliothek</p><div class="rh-log-list">${grouped.slice(0,30).map(g=>{const x=g.runs[0];return `<div class="rh-log-item"><div style="min-width:0;flex:1"><strong>${esc(x.source)}</strong> · ${esc(x.query)}<br><span class="small">Zuletzt: ${esc(new Date(x.timestamp).toLocaleString())} · ${x.loaded}/${x.total} Treffer · ${g.runs.length} Durchläufe</span><details><summary>Verlauf (${g.runs.length})</summary>${g.runs.map(r=>`<div class="rh-run">${esc(new Date(r.timestamp).toLocaleString())} · ${r.complete?'Abgeschlossen':'Unvollständig'} · ${r.loaded}/${r.total} Treffer</div>`).join('')}</details></div><button class="btn" onclick="rhRerunSavedResearch('${esc(x.id)}')">Erneut ausführen</button></div>`}).join('')||'<span class="small">Noch keine protokollierte Recherche.</span>'}</div></section>`;
}
function rhUpdateSavedSearches(){const node=document.getElementById('rhSavedSearches');if(node)node.innerHTML=rhSavedResearchHtml();rhScheduleTranslation?.()}
function rhRerunSavedResearch(id){const x=rhResearchHistory.find(e=>e.id===id);if(!x||!['PubMed','Europe PMC','OpenAlex'].includes(x.source))return;
 researchPlatform=x.source;researchQuery=x.query;rhPendingResearchFilters={...x.filters};
 const select=document.getElementById('platform'),input=document.getElementById('researchQuery');
 if(select)select.value=researchPlatform;if(input)input.value=researchQuery;
 rhResearchSearch();
}
function rhDownloadResearchLog(){saveFile('DIERS_RefHub_Rechercheprotokoll.json',JSON.stringify({schema:2,exportedAt:new Date().toISOString(),searches:rhResearchHistory},null,2),'application/json;charset=utf-8')}
function rhStoreExportProfiles(){localStorage.setItem(RH_EXPORT_PROFILES_KEY,JSON.stringify(rhExportProfiles));if(rhWorkspaceReady)rhWorkspacePersist('profiles',rhExportProfiles.map(x=>({...x})));}
const RH_PROFILE_FORMATS=['txt','html','docx','pdf','csv','tsv','ris','bib'];
function rhProfileFormat(fmt){return RH_PROFILE_FORMATS.includes(fmt)?fmt:'txt'}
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
}
function rhCreateExportProfile(name,mode,sequence,fields,subtitle,scope,group,outputFormat='txt'){
 name=String(name||'').trim();if(!name||name.length>100)throw Error('Profilname muss zwischen 1 und 100 Zeichen enthalten.');
 if(!['apa','fields'].includes(mode))throw Error('Unbekanntes Ausgabeformat.');
 if(!['all','group','smart','combination','view'].includes(scope))throw Error('Unbekannter Referenzbereich.');
 if(['group','smart','combination'].includes(scope)&&!group)throw Error('Bitte eine Gruppe wählen.');if(scope==='view'&&(!rhExportViewContext||!['library','group','smart','combination'].includes(rhExportViewContext.view)))throw Error('Die aktuelle Bibliotheksansicht konnte nicht übernommen werden.');
 if(['html','docx','pdf'].includes(outputFormat)&&mode!=='apa')throw Error('DOCX, PDF und HTML erfordern das Literaturverzeichnis-Format.');
 return {id:'profile-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),name,mode,sequence:!!sequence,fields:fields.filter(x=>['authors','year','title','journal','doi'].includes(x)||String(x).startsWith('custom:')),formatRules:JSON.parse(JSON.stringify(typeof rhCustomFormat==='undefined'?{fields:[...fields],separator:'. ',recordSeparator:'\n\n',numbered:true,missing:'omit',authorStyle:'as-is'}:rhCustomFormat)),templateId:(typeof rhSelectedTemplate==='undefined'?'default':rhSelectedTemplate),subtitle:String(subtitle||'').slice(0,240),outputName:String(typeof rhProfileOutputName==='undefined'?'':rhProfileOutputName).slice(0,140),outputFormat:rhProfileFormat(outputFormat),scope,group:['group','smart','combination'].includes(scope)?group:'',viewFilters:scope==='view'?JSON.parse(JSON.stringify(rhExportViewContext)):null,createdAt:new Date().toISOString()};
}
function rhExportProfilesHtml(){return `<div class="rh-profile-section"><div class="row" style="justify-content:space-between;align-items:center"><h3>Gespeicherte Exportprofile</h3><button class="btn" onclick="rhSaveExportProfile()">Aktuelle Einstellungen speichern</button></div><p class="small">Profile werden lokal in IndexedDB gespeichert. Sie enthalten Einstellungen, keine fertigen Dokumente. Beim erneuten Export gilt die aktuelle Gruppenzugehörigkeit.</p><div class="rh-profile-controls"><select class="input" id="rh-export-profile-select" aria-label="Exportprofil auswählen"><option value="">Exportprofil wählen …</option>${rhExportProfiles.map(p=>`<option value="${esc(p.id)}" ${rhActiveExportProfile?.id===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select><button class="btn" onclick="rhApplyExportProfile()">Anwenden</button><button class="btn" onclick="rhChooseExportTarget()">Zielordner wählen</button><button class="btn primary" onclick="rhRunExportProfile()">Profil ausführen</button><button class="btn" onclick="rhDeleteExportProfile()">Löschen</button></div></div><hr>`}
function rhProfileOptions(scope){
 const values=scope==='group'?groups.map(g=>({id:g,name:g})):scope==='smart'?smartGroups.map(g=>({id:g.id,name:g.name})):scope==='combination'?combinationGroups.map(g=>({id:g.id,name:g.name})):[];
 return values.map(v=>`<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('');
}
function rhProfileScopeChanged(){
 const scope=document.getElementById('rh-profile-scope')?.value||'all';const container=document.getElementById('rh-profile-group');const sel=document.getElementById('rh-profile-group-select');
 if(container)container.hidden=!['group','smart','combination'].includes(scope);if(sel)sel.innerHTML=rhProfileOptions(scope);
}
function rhSaveExportProfile(){
 modal(`<h2>Exportprofil speichern</h2><p class="small">Aktuelles Ausgabeformat und Feldauswahl werden als wiederverwendbare Einstellungen gespeichert.</p><div class="field"><label>Profilname</label><input id="rh-profile-name" class="input" maxlength="100" placeholder="z. B. DIERS Publikationsliste"></div><div class="field"><label>Referenzbereich</label><select class="input" id="rh-profile-scope" onchange="rhProfileScopeChanged()"><option value="all">Alle Referenzen</option><option value="view">Aktuelle Treffer/Ansicht (Suche und Filter dynamisch anwenden)</option><option value="group">Eine Gruppe</option><option value="smart">Smart Group</option><option value="combination">Combination Group</option></select></div><div class="field" id="rh-profile-group" hidden><label>Gruppe</label><select class="input" id="rh-profile-group-select"></select></div><div class="field"><label>Dateiformat beim Ausführen</label><select class="input" id="rh-profile-format"><option value="txt">TXT</option><option value="html">HTML (Literaturverzeichnis)</option><option value="docx">DOCX</option><option value="pdf">PDF</option><option value="csv">CSV</option><option value="tsv">TSV</option><option value="ris">RIS</option><option value="bib">BibTeX</option></select></div><div class="field"><label>Dateiname beim Export (optional, ohne Endung)</label><input id="rh-profile-filename" class="input" maxlength="120" placeholder="DIERS_RefHub_Referenzen"></div><div class="toolbar"><button class="btn primary" onclick="rhCommitExportProfile()">Profil speichern</button><button class="btn" onclick="closeModal()">Abbrechen</button></div>`);
}
function rhCommitExportProfile(){try{
 const name=document.getElementById('rh-profile-name')?.value;
 const scope=document.getElementById('rh-profile-scope')?.value;
 const group=['group','smart','combination'].includes(scope)?document.getElementById('rh-profile-group-select')?.value:'';
 const filename=document.getElementById('rh-profile-filename')?.value||'';if(filename&&!/^[A-Za-z0-9 _.-]{1,120}$/.test(filename))throw Error('Ungültiger Dateiname.');rhProfileOutputName=filename;const p=rhCreateExportProfile(name,rhExportMode,rhExportShowSequence,exportFields,rhExportSubtitle,scope,group,document.getElementById('rh-profile-format')?.value);rhProfileOutputName='';
 rhExportProfiles.push(p);rhStoreExportProfiles();rhActiveExportProfile=p;rhExportScope='profile';checked.clear();closeModal();render();notify('Exportprofil gespeichert.');
 }catch(e){notify(e.message)}
}
function rhApplyExportProfile(){const id=document.getElementById('rh-export-profile-select')?.value;
 const p=rhExportProfiles.find(x=>x.id===id);if(!p){notify('Bitte ein Exportprofil auswählen.');return}
 rhActiveExportProfile=p;rhExportScope='profile';rhExportMode=p.mode;rhExportShowSequence=p.sequence;exportFields=[...p.fields];if(p.formatRules)rhCustomFormat=JSON.parse(JSON.stringify(p.formatRules));else rhCustomFormat={...rhCustomFormat,fields:[...p.fields]};rhExportSubtitle=p.subtitle;rhSelectedTemplate=p.templateId||'default';checked.clear();rhExportDraftKey='';render();notify('Exportprofil geladen.');
}
async function rhChooseExportTarget(){
 const id=document.getElementById('rh-export-profile-select')?.value;
 if(!id){notify('Bitte zuerst ein Exportprofil auswählen.');return}
 try{
  const res=await fetch('/api/export-targets/select',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({profileId:id})});
  const data=await res.json();if(!res.ok)throw Error(data.error||'Zielordner konnte nicht festgelegt werden');
  if(data.cancelled)return;
  notify('Lokaler Zielordner gespeichert: '+data.folder);
 }catch(e){notify('Zielordner: '+e.message)}
}
async function rhProfileSaveToTarget(p,items,fmt){
 const info=await fetch('/api/export-targets?profileId='+encodeURIComponent(p.id));
 if(!info.ok)return false;
 const state=await info.json();if(!state.folder)return false;
 let content='',documentPayload=null;
 if(fmt==='csv')content=rhDelimitedExport(items,',');
 else if(fmt==='tsv')content=rhDelimitedExport(items,'\t');
 else if(fmt==='ris')content=rhRisExport(items);
 else if(fmt==='bib')content=rhBibExport(items);
 else if(fmt==='txt')content=rhExportMode==='apa'?rhApaAllRecords().map(r=>rhApaFormat(r)).join('\n\n'):formatted(items);
 else if(fmt==='html')content='<!doctype html><html lang="de"><meta charset="utf-8"><body>'+items.map(r=>'<p>'+rhApaFormat(r,true)+'</p>').join('')+'</body></html>';
 else if(fmt==='docx'||fmt==='pdf')documentPayload=rhExportPayload();
 const payload={profileId:p.id,format:fmt};
 if(documentPayload)payload.document=documentPayload;else payload.content=content;
 const response=await fetch('/api/export/target',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
 const result=await response.json();if(!response.ok)throw Error(result.error||'Datei konnte nicht gespeichert werden');
 rhProfileDownloadName='';notify('Export gespeichert: '+result.folder+' / '+result.filename);
 return true;
}
async function rhRunExportProfile(){
 const id=document.getElementById('rh-export-profile-select')?.value;
 const p=rhExportProfiles.find(x=>x.id===id);
 if(!p){notify('Bitte ein Exportprofil auswählen.');return}
 // Apply reloads current group memberships and invalidates stale export previews.
 rhProfileDownloadName=(p.outputName&&/^[A-Za-z0-9 _.-]{1,120}$/.test(p.outputName))?p.outputName:'';rhActiveExportProfile=p;rhExportScope='profile';rhExportMode=p.mode;rhExportShowSequence=p.sequence;
 exportFields=[...p.fields];if(p.formatRules)rhCustomFormat=JSON.parse(JSON.stringify(p.formatRules));else rhCustomFormat={...rhCustomFormat,fields:[...p.fields]};rhExportSubtitle=p.subtitle;rhSelectedTemplate=p.templateId||'default';checked.clear();rhExportDraftKey='';
 const items=selectedExportRefs();
 if(!items.length){rhProfileDownloadName='';render();notify('Im aktuellen Referenzbereich sind keine Referenzen vorhanden.');return}
 // Direct profile export must not silently use manually edited content from another profile.
 render();
 const fmt=rhProfileFormat(p.outputFormat);
 try{if(await rhProfileSaveToTarget(p,items,fmt))return;}catch(e){rhProfileDownloadName='';notify('Lokaler Export fehlgeschlagen: '+e.message);return;}
 if(['csv','tsv','ris','bib'].includes(fmt))return rhExchangeDownload(fmt);
 if(fmt==='html')return rhExportHtml();
 if(fmt==='docx')return rhExportDocx();
 if(fmt==='pdf')return rhExportPdf();
 return rhExportTxt();
}
function rhDeleteExportProfile(){const id=document.getElementById('rh-export-profile-select')?.value;
 if(!id)return;if(!confirm('Dieses Exportprofil löschen?'))return;
 rhExportProfiles=rhExportProfiles.filter(x=>x.id!==id);rhStoreExportProfiles();if(rhActiveExportProfile?.id===id){rhActiveExportProfile=null;rhExportScope='all';}render();
}
// Migrate pre-existing browser data once, preserving IndexedDB as authority afterwards.
if(typeof fetch==='function')rhWorkspaceLoad();

/* Persistent UI settings. */
const RH_UI_PREFS_KEY='refhub_ui_preferences_v1';
const RH_UI_DEFAULTS={language:'de',theme:'light',sidebar:246,detail:340,font:100};
function rhReadUiPrefs(storage=localStorage){
 let value={};try{value=JSON.parse(storage.getItem(RH_UI_PREFS_KEY)||'{}')||{}}catch{}
 const num=(v,d,min,max)=>Number.isFinite(Number(v))?Math.min(max,Math.max(min,Math.round(Number(v)))):d;
 return {language:value.language==='en'?'en':'de',theme:value.theme==='dark'?'dark':'light',sidebar:num(value.sidebar,246,180,450),detail:num(value.detail,340,260,650),font:num(value.font,100,80,150)};
}
let rhUiPrefs=rhReadUiPrefs();
function rhStoreUiPrefs(){localStorage.setItem(RH_UI_PREFS_KEY,JSON.stringify(rhUiPrefs))}
// Keep enough room for the center list even at extreme panel settings or OS display scaling.
function rhEffectivePaneWidths(viewport,prefs){
  const width=Math.max(0,Number(viewport)||0);
  if(width<=700)return {sidebar:0,detail:0};
  if(width<=1120)return {sidebar:Math.max(180,Math.min(prefs.sidebar,width-360)),detail:0};
  let sidebar=prefs.sidebar,detail=prefs.detail;
  const maxCombined=Math.max(440,width-410);
  if(sidebar+detail>maxCombined){
    const excess=sidebar+detail-maxCombined;
    const sidebarRoom=Math.max(0,sidebar-180),detailRoom=Math.max(0,detail-260);
    const totalRoom=sidebarRoom+detailRoom;
    const sidebarCut=totalRoom?Math.min(sidebarRoom,Math.round(excess*sidebarRoom/totalRoom)):0;
    sidebar-=sidebarCut; detail-=Math.min(detailRoom,excess-sidebarCut);
    sidebar=Math.max(180,sidebar);detail=Math.max(260,detail);
  }
  return {sidebar,detail};
}
function rhResetUiPrefs(){rhUiPrefs={...RH_UI_DEFAULTS};rhStoreUiPrefs();rhApplyUiPrefs();if(typeof render==='function'&&view==='settings')render();}
window.addEventListener('resize',()=>{const widths=rhEffectivePaneWidths(window.innerWidth,rhUiPrefs);document.documentElement.style.setProperty('--rh-sidebar-width',widths.sidebar+'px');document.documentElement.style.setProperty('--rh-detail-width',widths.detail+'px');});
function rhApplyUiPrefs(){
 document.documentElement.style.setProperty('--rh-sidebar-width',rhUiPrefs.sidebar+'px');
 document.documentElement.style.setProperty('--rh-detail-width',rhUiPrefs.detail+'px');
 document.documentElement.style.setProperty('--rh-font-pct',rhUiPrefs.font+'%');
 document.documentElement.style.setProperty('--rh-font-scale',String(rhUiPrefs.font/100));
 document.body.classList.toggle('rh-dark',rhUiPrefs.theme==='dark');
 document.documentElement.lang=rhUiPrefs.language;
 let select=document.getElementById('rh-language-switch');if(select)select.value=rhUiPrefs.language;
 const settingSelect=document.getElementById('rh-pref-language');if(settingSelect)settingSelect.value=rhUiPrefs.language;
 let label=document.getElementById('rh-language-label');if(label)label.textContent=rhUiPrefs.language==='en'?'Language':'Sprache';
 rhApplyClinicalVisibility();
 const evalLabel=document.getElementById('rh-evaluation-nav-label');if(evalLabel)evalLabel.textContent=rhUiPrefs.language==='en'?'Clinical Evaluation':'Klinische Bewertung';
 rhLocalizePage();
}
/* Opt-in clinical module: only the UI is hidden, never assessment data deleted. */
const RH_CLINICAL_VISIBILITY_KEY='refhub_clinical_enabled_v1';
let rhClinicalEnabled=false;
function rhApplyClinicalVisibility(){
 const entry=document.querySelector('[data-view="evaluation"]');
 if(entry){entry.hidden=!rhClinicalEnabled;entry.style.display=rhClinicalEnabled?'':'none';}
 if(!rhClinicalEnabled&&view==='evaluation'){view='library';render();}
 const check=document.getElementById('rh-pref-clinical');if(check)check.checked=rhClinicalEnabled;
}
function rhSetClinicalEnabled(enabled){
 rhClinicalEnabled=Boolean(enabled);localStorage.setItem(RH_CLINICAL_VISIBILITY_KEY,rhClinicalEnabled?'true':'false');
 rhApplyClinicalVisibility();
}
async function rhInitClinicalVisibility(){
 const prior=localStorage.getItem(RH_CLINICAL_VISIBILITY_KEY);
 if(prior==='true'||prior==='false'){rhClinicalEnabled=prior==='true';rhApplyClinicalVisibility();return;}
 // Preserve access for existing 0.15 installations with clinical records.
 try{
  const [schemas,assessments]=await Promise.all([fetch('/api/evaluation/schemas'),fetch('/api/evaluation/assessments')]);
  if(schemas.ok&&assessments.ok){const s=await schemas.json(),a=await assessments.json();rhClinicalEnabled=Boolean((s.schemas||[]).length||(a.assessments||[]).length);}
 }catch(e){rhClinicalEnabled=false;}
 localStorage.setItem(RH_CLINICAL_VISIBILITY_KEY,rhClinicalEnabled?'true':'false');rhApplyClinicalVisibility();
}
function rhSetUiPreference(key,value){
 if(!Object.prototype.hasOwnProperty.call(RH_UI_DEFAULTS,key))return;
 const next={...rhUiPrefs,[key]:value};
 rhUiPrefs=rhReadUiPrefs({getItem:()=>JSON.stringify(next)});
 rhStoreUiPrefs();rhApplyUiPrefs();
}
function rhPreferencesPanel(){const p=rhUiPrefs;return `<section class="panel section rh-preferences" id="rh-ui-settings"><h3>Oberfläche / Interface</h3>
 <div class="rh-preference-row"><label for="rh-pref-language">Sprache / Language</label><select class="input" id="rh-pref-language" onchange="rhSetUiPreference('language',this.value)"><option value="de" ${p.language==='de'?'selected':''}>Deutsch</option><option value="en" ${p.language==='en'?'selected':''}>English</option></select></div>
 <div class="rh-preference-row"><label for="rh-pref-clinical">Klinische Bewertung / Clinical Evaluation (optional)</label><input id="rh-pref-clinical" type="checkbox" onchange="rhSetClinicalEnabled(this.checked)" ${rhClinicalEnabled?'checked':''} aria-label="Clinical Evaluation enabled"></div>
 <p class="small">Die klinische Bewertung ist ein optionaler Arbeitsbereich. Ausblenden löscht weder Schemata noch Bewertungen.</p>
 <div class="rh-preference-row"><label for="rh-pref-theme">Darstellung / Theme</label><select class="input" id="rh-pref-theme" onchange="rhSetUiPreference('theme',this.value)"><option value="light" ${p.theme==='light'?'selected':''}>Hell / Light</option><option value="dark" ${p.theme==='dark'?'selected':''}>Dunkel / Dark</option></select></div>
 <div class="rh-preference-row"><label for="rh-pref-sidebar">Navigationsbreite / Navigation width</label><input id="rh-pref-sidebar" aria-label="Navigation width" type="range" min="180" max="450" step="5" value="${p.sidebar}" oninput="rhSetUiPreference('sidebar',this.value)"></div>
 <div class="rh-preference-row"><label for="rh-pref-detail">Detailbereich / Detail width</label><input id="rh-pref-detail" aria-label="Detail width" type="range" min="260" max="650" step="10" value="${p.detail}" oninput="rhSetUiPreference('detail',this.value)"></div>
 <div class="rh-preference-row"><label for="rh-pref-font">Textgröße / Text size</label><select class="input" id="rh-pref-font" onchange="rhSetUiPreference('font',this.value)">${[80,90,100,110,120,130,140,150].map(v=>`<option value="${v}" ${p.font===v?'selected':''}>${v}%</option>`).join('')}</select></div>
 <div class="rh-preference-row"><button type="button" class="btn" onclick="rhResetUiPrefs()">Standardwerte wiederherstellen</button></div><p class="small">Diese Einstellungen werden nur in diesem Browser gespeichert. Group Sets und Gruppenzuordnungen bleiben unverändert.</p></section>`}
const RH_EN_STRINGS={
 'ARBEITSBEREICH':'WORKSPACE','Bibliothek':'Library','Meine Bibliothek':'My library','Einstellungen':'Settings',
 'KOLLABORATION':'COLLABORATION','Mit mir geteilt':'Shared with me','SYSTEM':'SYSTEM','GRUPPEN':'GROUPS',
 '▾ GRUPPEN':'▾ GROUPS','▸ GRUPPEN':'▸ GROUPS','SMART GROUPS':'SMART GROUPS',
 'COMBINATION GROUPS':'COMBINATION GROUPS','REFERENZVERWALTUNG':'REFERENCE MANAGEMENT',
 'KONFIGURATION':'CONFIGURATION','Prototyp':'Prototype','Oberfläche / Interface':'Interface',
 'Sprache / Language':'Language','Darstellung / Theme':'Theme','Navigationsbreite / Navigation width':'Navigation width',
 'Detailbereich / Detail width':'Details pane width','Textgröße / Text size':'Text size','Standardwerte wiederherstellen':'Restore defaults',
 'Datenbank: Verbindung wird geprüft …':'Database: checking connection …','● Lokal · Privat':'● Local · Private',
 'Datenbank: Einrichtung':'Database: setup','IndexedDB: aktiv':'IndexedDB: active','Gruppe organisieren':'Organize group',
 'Neue Gruppe':'New group','Group Sets verwalten':'Manage group sets','Group Set auflösen':'Dissolve group set',
 'Gruppen verwalten':'Manage groups','Group Set umbenennen':'Rename group set','Gruppe umbenennen':'Rename group',
 'Gruppe löschen':'Delete group','Gruppe duplizieren':'Duplicate group','Duplizieren':'Duplicate',
 'Umbenennen':'Rename','Löschen':'Delete','Zuordnen':'Assign','Ohne Group Set':'Without group set',
 'Aus Gruppe entfernen':'Remove from group','Gruppe zuordnen':'Assign to group',
 'Feldvorlagen':'Field templates','Feldvorlagen verwalten':'Manage field templates',
 'Weitere Importoptionen ▾':'More import options ▾','＋ DOI importieren':'＋ Import DOI','DOI importieren':'Import DOI',
 'Export ▾':'Export ▾','Export':'Export','Referenzen':'References','Referenz':'Reference','Referenz öffnen':'Open reference',
 'Referenz bearbeiten':'Edit reference','Referenz hinzufügen':'Add reference','Referenz auswählen':'Select reference',
 'Referenzen auswählen':'Select references','Bearbeiten':'Edit','Entfernen':'Remove','Abbrechen':'Cancel',
 'Speichern':'Save','Schließen':'Close','Zurück':'Back','Weiter':'Next','Bestätigen':'Confirm',
 'Übernehmen':'Apply','Alle auswählen':'Select all','Auswahl aufheben':'Clear selection',
 'Alle':'All','Neu':'New','Dubletten':'Duplicates','Zur Prüfung':'Review required',
 'Titel':'Title','Autoren':'Authors','Autor':'Author','Jahr':'Year','Typ':'Type','Status':'Status','Tags':'Tags',
 'Notizen':'Notes','Persönliche Notizen':'Personal notes','Lesestatus':'Reading status',
 'Ungelesen':'Unread','In Bearbeitung':'In progress','Gelesen':'Read','Quelle':'Source',
 'Erscheinungsjahr':'Publication year','Publikationsdatum':'Publication date','Sprache':'Language',
 'Erstautor':'First author','Seiten':'Pages','Seiten / Artikelnummer':'Pages / article number',
 'Herausgeber':'Editors','Verlag':'Publisher','Buchtitel':'Book title','Zeitschrift':'Journal',
 'Kurzbeschreibung':'Summary','Abstract':'Abstract','Stichwörter':'Keywords',
 'Schlagwörter':'Keywords','Band':'Volume','Heft':'Issue','Auswahl':'Selection',
 'Filter':'Filter','Filter zurücksetzen':'Reset filters','Suche':'Search','Suchen':'Search',
 'Suche starten':'Start search','Suchen…':'Search…','Suche löschen':'Clear search','Suchbegriff löschen':'Clear search',
 'Wert enthält …':'Value contains …','Wert enthält...':'Value contains...',
 'Referenztyp':'Reference type','Journal / Quelle':'Journal / source',
 'Noch keine Ergebnisse':'No results yet','Keine Treffer':'No results',
 'Keine Referenzen gefunden':'No references found','Keine Auswahl':'No selection',
 'Ausgewählt':'Selected','ausgewählt':'selected','Anzeigen':'View',
 'Mehrfachbearbeitung':'Bulk edit','Lesestatus ändern':'Change reading status',
 'Tags hinzufügen':'Add tags','Tags entfernen':'Remove tags',
 'Gruppenzuordnung':'Group assignment','Neue Referenz':'New reference',
 'Neue Publikation':'New publication','Metadaten':'Metadata','Metadaten ergänzen':'Complete metadata',
 'Fehlende Metadaten suchen':'Find missing metadata','Autoren strukturiert bearbeiten':'Edit structured authors',
 'Strukturierte Autoren':'Structured authors','Strukturierte Autorennamen übernehmen':'Apply structured author names',
 'Nachname':'Family name','Vorname':'Given name','Vorname(n)':'Given name(s)','Namenspräfix':'Name prefix',
 'Namenszusatz':'Name suffix','Autoren übernehmen':'Apply authors','Autor hinzufügen':'Add author',
 'Autor entfernen':'Remove author','Nach oben':'Move up','Nach unten':'Move down',
 'Dubletten zusammenführen':'Merge duplicates','Dubletten prüfen':'Review duplicates',
 'Volltextsuche nach DOI':'Full-text search by DOI','PDF vorhanden':'PDF available','Ohne PDF':'Without PDF',
 'Open-Access-Fundstellen suchen':'Find open-access sources','Open-Access-Recherche':'Open-access search',
 'OPEN-ACCESS-RECHERCHE':'OPEN-ACCESS SEARCH','Referenz öffnen / PDF anhängen':'Open reference / attach PDF',
 'Heruntergeladene PDF hinzufügen':'Attach downloaded PDF',
 'ResearchGate im Browser suchen ↗':'Search ResearchGate in browser ↗',
 'Automatischer PDF-Abruf nicht möglich':'Automatic PDF retrieval unavailable',
 'Recherche im Browser öffnen':'Open search in browser',
 'PubMed durchsuchen':'Search PubMed','Europe PMC durchsuchen':'Search Europe PMC',
 'OpenAlex durchsuchen':'Search OpenAlex','Suchen in':'Search in',
 'Recherche starten':'Start research','RECHERCHE':'RESEARCH','Suchanfrage':'Search query',
 'Treffer':'Results','Ergebnisse':'Results','Import prüfen':'Review import',
 'Neue Referenzen importieren':'Import new references',
 'Strukturierter Referenzexport (CSL-JSON)':'Structured reference export (CSL-JSON)',
 'CSL-JSON importieren':'Import CSL-JSON','Oder JSON einfügen':'Or paste JSON',
 'Markierte Referenzen':'Selected references','Alle Referenzen':'All references',
 'Verfügbare Felder':'Available fields','Felder':'Fields','Sortierung':'Sorting',
 'Sortieren':'Sort','Aufsteigend':'Ascending','Absteigend':'Descending',
 'Vorschau':'Preview','APA-Vorschau':'APA preview','Exportvorschau':'Export preview',
 'Publikationsliste':'Publication list','Word-Dokument':'Word document',
 'PDF-Dokument':'PDF document','Zwischenablage':'Clipboard','Kopieren':'Copy',
 'Herunterladen':'Download','Als Word exportieren':'Export to Word',
 'Als PDF exportieren':'Export to PDF','Daten als JSON herunterladen':'Download data as JSON',
 'Demodaten zurücksetzen':'Reset demo data','Noch kein Unternehmensserver verbunden.':'No company server connected.',
 'Team-Bibliotheken':'Team libraries','Gezielte Teamfreigaben über internen Server':'Controlled team sharing via internal server',
 'Persönlicher Arbeitsbereich':'Personal workspace','OPEN ACCESS':'OPEN ACCESS',
 'Meine Gruppen':'My groups','Datensatz':'Record','Neue Kombination':'New combination',
 'Neue Smart Group':'New smart group','Neue Combination Group':'New combination group',
 'Kombination bearbeiten':'Edit combination','Kombination löschen':'Delete combination',
 'Filter bearbeiten':'Edit filter','Neue Feldvorlage':'New field template','Feldtyp':'Field type',
 'Feldname':'Field name','Auswahlwerte':'Selection options','Zulässige Werte':'Allowed values',
 'Text':'Text','Zahl':'Number','Datum':'Date','Ja/Nein':'Yes/No','Ja':'Yes','Nein':'No',
 'Abbrechen':'Cancel','Speichern & schließen':'Save & close',
 'Die lokale IndexedDB-Datenbank ist die primäre Datenquelle. Browserdaten dienen nur als vorübergehende Ausfallsicherung.':'This browser stores the private library in IndexedDB. Private data are not sent to a team server.',
 'Diese Einstellungen werden nur in diesem Browser gespeichert. Group Sets und Gruppenzuordnungen bleiben unverändert.':'These preferences are saved only in this browser. Group sets and reference assignments remain unchanged.',
 'In der Desktop-Version werden die lokale Datenbank, Server-Verbindung, Sprache, Vorlagen und Synchronisationsoptionen hier konfiguriert.':'The desktop version will configure the local database, server connection, language, templates and synchronization options here.',
 'Noch kein Unternehmensserver verbunden.':'No company server connected.',
 'Private Daten bleiben lokal':'Private data remain local',
 'Lokaler API-Dienst · Referenzen in IndexedDB, PDFs im lokalen Ordner':'Local API service · references in IndexedDB, PDFs in the local folder',
 'Gruppe':'Group','Gruppe auswählen':'Select group','Gruppe erstellen':'Create group',
 'Group Set':'Group set','Group Sets':'Group sets',
 'Einen eindeutigen Namen eingeben':'Enter a unique name',
 'Gruppen und Referenzen bleiben erhalten.':'Groups and references are preserved.',
 'Angezeigte Referenzen':'Displayed references','Aktualisieren':'Refresh',
 'Bewertung':'Evaluation','Volltext':'Full text','Fundstellen':'Sources',
 'Login erforderlich':'Login required','Nicht gefunden':'Not found',
 'Fehlgeschlagen':'Failed','Fehler':'Error','Erfolgreich':'Successful',
 'Erneut versuchen':'Retry','Wird geladen …':'Loading …','Daten werden geladen …':'Loading data …',
 'Titel, Autor, Tags, Notizen, Felder durchsuchen …':'Search titles, authors, tags, notes, fields …',
 'Titel, Erstautor, DOI oder Laufnummer suchen …':'Search title, first author, DOI or sequence number …'
};
const RH_EN_EXTRA={
  "Tag": "Tag",
  "Alle Tags": "All tags",
  "Alle Status": "All statuses",
  "Eigenes Feld": "Custom field",
  "Alle Felder": "All fields",
  "Literaturübersicht": "Reference overview",
  "NR.": "NO.",
  "TITEL / AUTOREN": "TITLE / AUTHORS",
  "JAHR": "YEAR",
  "JOURNAL": "JOURNAL",
  "LESESTATUS": "READING STATUS",
  "Keine Referenzen gefunden.": "No references found.",
  "LITERATURRECHERCHE": "LITERATURE SEARCH",
  "Literaturrecherche": "Literature search",
  "Datenquelle": "Data source",
  "Suchbegriffe / Syntax der gewählten Datenbank (AND, OR, NOT)": "Search terms / syntax of the selected database (AND, OR, NOT)",
  "PubMed, Europe PMC und OpenAlex direkt durchsuchen und Treffer in die Bibliothek übernehmen": "Search PubMed, Europe PMC and OpenAlex directly and import results into your library",
  "PubMed, Europe PMC und OpenAlex: direkte Suche über offizielle Schnittstellen. Bei über 1.000 Fundstellen bitte die Suchanfrage eingrenzen. Google Scholar: Suche im Browser, BibTeX-Zitation in RefHub importieren. ResearchGate: Suche im Browser. Es werden keine automatisierten Scholar-Abfragen durchgeführt.": "PubMed, Europe PMC and OpenAlex use their official search interfaces. Narrow your query if it returns more than 1,000 results. Google Scholar and ResearchGate open in the browser; import supported citation exports into RefHub. Scholar is not scraped.",
  "Bitte eine Suchanfrage eingeben. Die Syntax richtet sich nach der ausgewählten Datenbank.": "Enter a search query. Syntax depends on the selected database.",
  "Freie Volltextfundstellen ermitteln und anschließend PDFs gezielt der Referenz zuordnen.": "Find legally accessible full-text sources, then assign PDFs to the correct reference.",
  "Für die erste Finder-Version: OpenAlex, Crossref und benannte Verlagsseiten werden nach PDF- und Repositoriumslinks durchsucht. PDF-Fundstellen können zunächst in der Vorschau geprüft und danach gezielt zugeordnet werden.": "The finder searches OpenAlex, Crossref and publisher pages for PDF and repository links. Review candidate sources before attaching a PDF.",
  "Noch keine Publikation ausgewählt.": "No publication selected.",
  "Wähle eine Referenz in der Bibliothek und klicke auf „Volltext suchen“. Alternativ kannst du hier eine Laufnummer, einen Titel, Autor oder eine DOI eingeben.": "Select a reference in the library and choose full-text search, or search here by sequence number, title, author or DOI.",
  "Literaturverzeichnis und bibliografische Datenqualität prüfen": "Check bibliographies and bibliographic data quality",
  "ZITATIONEN UND DOKUMENTE": "CITATIONS AND DOCUMENTS",
  "1 · Referenzen auswählen": "1 · Select references",
  "2 · Datenqualität": "2 · Data quality",
  "3 · Bearbeitbare Dokumentvorschau": "3 · Editable document preview",
  "Keine Markierung: vollständige Bibliothek": "Nothing selected: complete library",
  "Ausgabeformat": "Output format",
  "APA 7 – Literaturverzeichnis (mehrere Referenztypen)": "APA 7 – Bibliography (multiple reference types)",
  "Einfache Feldliste": "Simple field list",
  "Interne RefHub-Laufnummer am Ende jedes Eintrags anzeigen": "Show RefHub sequence number at the end of each entry",
  "Keine offenen Hinweise für die unterstützten Kernfelder. Die umfassende Recherche berücksichtigt auch ISBN, Auflagen, Herausgeber, Hochschulen und weitere verfügbare Quelldaten unabhängig von APA 7. Suchtreffer werden zur Prüfung angeboten.": "No outstanding warnings for the supported core fields. Metadata lookup also considers ISBN, editions, editors, institutions and other available source data. Candidates are offered for review.",
  "APA-7-Arbeitsausgabe: Zeitschriftenartikel, Bücher, Buchbeiträge und Abschlussarbeiten erhalten eigene Formatierungen. Die interne RefHub-Nummer ist optional. Dies ersetzt noch keinen vollständig validierten CSL-Zitierprozessor.": "APA 7 working output formats journal articles, books, chapters and theses separately. RefHub sequence numbers are optional. This is not yet a fully validated CSL citation processor.",
  "Private Bibliothek: Referenzen und Einstellungen werden lokal in IndexedDB dieses Browsers gespeichert. Nur ausdrücklich gewählte bibliografische Felder werden geteilt; Notizen, Tags, Bewertungen und PDFs bleiben privat.": "Private library: references and settings stay in this browser. Only explicitly selected bibliographic fields are shared; notes, tags, assessments and PDFs stay private.",
  "Geplant: Owner / Editor / Viewer, private Gruppen als Standard, Gruppenfreigaben mit ausgewählten Teammitgliedern, Versionskonflikte und Offline-Synchronisation. Der Prototyp sendet keine Daten an einen Server.": "Planned: owner/editor/viewer roles, private groups by default, controlled group sharing, conflict management and offline synchronization. The prototype does not send data to a team server.",
  "Dokumentvorschau zurückgesetzt.": "Document preview reset.",
  "Neue Referenz anlegen": "Create new reference",
  "Zur Bibliothek": "Back to library",
  "Referenzen importieren": "Import references",
  "Publikation bearbeiten": "Edit publication",
  "Bibliografische Angaben": "Bibliographic details",
  "Fehlende Angaben": "Missing fields",
  "Alle Referenzen anzeigen": "Show all references",
  "Noch keine Auswahl": "Nothing selected",
  "Gültige Auswahlwerte (ein Wert pro Zeile)": "Allowed selection values (one per line)",
  "Zulässige Auswahlwerte (ein Wert pro Zeile)": "Allowed options (one per line)",
  "Nur Text": "Text only",
  "Nummer": "Number",
  "Eigene Felder": "Custom fields",
  "Ja / Nein": "Yes / No",
  "Datum (TT.MM.JJJJ)": "Date (DD.MM.YYYY)",
  "Autoren strukturiert bearbeiten": "Edit structured authors",
  "Group Sets verwalten": "Manage group sets",
  "Gruppe organisieren": "Organize group",
  "Feldvorlage hinzufügen": "Add field template",
  "Feldvorlage bearbeiten": "Edit field template",
  "Vorhandene Feldvorlagen": "Existing field templates",
  "Feldvorlagen bearbeiten": "Edit field templates",
  "Keine passenden Referenzen": "No matching references",
  "Weitere Importoptionen": "More import options",
  "Feld auswählen": "Select field",
  "Umbenennen": "Rename",
  "Zuordnung entfernen": "Remove assignment",
  "Dieser Eintrag hat keinen PDF-Anhang.": "This entry has no PDF attachment.",
  'Aktuelle Filter protokollieren':'Save current filters', 'Rechercheprotokoll':'Research log', 'Protokoll exportieren (JSON)':'Export log (JSON)',
  'Noch keine protokollierte Recherche.':'No searches logged yet.',
  'Erneut ausführen':'Run again', 'Abgeschlossen':'Completed', 'Unvollständig':'Incomplete',
  'Gespeicherte Exportprofile':'Saved export profiles',
  'Aktuelle Einstellungen speichern':'Save current settings',
  'Exportprofil wählen …':'Choose export profile …',
  'Exportprofil auswählen':'Choose export profile',
  'Anwenden':'Apply', 'Löschen':'Delete',
  'Die gespeicherten Profile bleiben in diesem Browser erhalten. Gruppenauswahlen verwenden beim erneuten Export den aktuellen Bestand. Markierte Referenzen haben Vorrang.':'Profiles are stored in this browser. Group-based profiles use current group membership when exported again. Explicitly selected references take precedence.',
  'Gespeicherte Quellen, Suchstrings, Datum, Filter und Trefferzahlen · lokal in diesem Browser':'Saved sources, queries, date, filters and counts · local to this browser',
  'Gespeicherte Recherchen':'Saved searches','Eine Zeile pro Suchstrategie · Ausführungsverlauf in der lokalen IndexedDB-Bibliothek':'One row per search strategy · Run history in local IndexedDB',
  'Zuletzt:':'Last run:','Durchläufe':'runs','Verlauf':'History',
  'Profil speichern':'Save profile','Exportprofil speichern':'Save export profile','Profilname':'Profile name','Referenzbereich':'Reference scope','Eine Gruppe':'One group','Alle Referenzen':'All references','Gruppe':'Group',
  'Profile werden lokal in IndexedDB gespeichert. Sie enthalten Einstellungen, keine fertigen Dokumente. Beim erneuten Export gilt die aktuelle Gruppenzugehörigkeit.':'Profiles are saved locally in IndexedDB. They contain settings, not finished documents. Exports use current group membership.',
  'Literaturverzeichnis und bibliografische Datenqualität prüfen':'Review references and bibliographic data quality',
  '1 · Referenzen auswählen':'1 · Select references','2 · Datenqualität':'2 · Data quality','3 · Bearbeitbare Dokumentvorschau':'3 · Editable document preview',
  'Ausgabeformat':'Output format','Untertitel (optional)':'Subtitle (optional)','Kursiv':'Italic','Vorschau zurücksetzen':'Reset preview',
  'In Zwischenablage kopieren':'Copy to clipboard','TXT herunterladen':'Download TXT','Formatiertes HTML herunterladen':'Download formatted HTML',
  'Word-Dokument (.docx) erstellen':'Create Word document (.docx)','PDF-Dokument erstellen':'Create PDF document',
  '3 · Live-Vorschau':'3 · Live preview','2 · Felder für Textausgabe':'2 · Fields for text output',
  'Die Bearbeitung verändert nur das Exportdokument, nicht die gespeicherten Referenzen. Kursivschrift über die Schaltfläche bzw. Strg+I. Die PDF-/DOCX-Ausgabe verwendet die gleiche Vorschau.':'Editing changes only the exported document, not saved references. Use the Italic button or Ctrl+I. PDF and DOCX use the same preview.',
  'ZITATIONEN UND DOKUMENTE':'CITATIONS AND DOCUMENTS',
  'Weitere Importoptionen':'More import options',
};Object.assign(RH_EN_STRINGS,RH_EN_EXTRA);

// v0.16.6: missing controls and specialized views, without translating user data or citations.
const RH_EN_COMPLETION = {
 'Auswahl exportieren':'Export selection','PDFs als ZIP exportieren':'Export PDFs as ZIP','Aktuelle Treffer/Ansicht (Suche und Filter dynamisch anwenden)':'Current filtered results (reapply search and filters)','Volltext suchen':'Find full text',
 'Literaturübersicht':'Reference overview','Alle sichtbaren Einträge auswählen':'Select all visible references',
 'TITEL / AUTOREN':'TITLE / AUTHORS','JAHR':'YEAR','LESESTATUS':'READING STATUS',
 'Vorhanden':'Available','Fehlt':'Missing','PDF':'PDF','Alle Status':'All statuses',
 'Alle Tags':'All tags','Alle Felder':'All fields','Tag':'Tag','Eigene Felder':'Custom fields',
 'Datenquelle':'Database','Suchbegriffe / Syntax der gewählten Datenbank (AND, OR, NOT)':'Search terms / database syntax (AND, OR, NOT)',
 'Literaturrecherche':'Literature search','LITERATURRECHERCHE':'LITERATURE SEARCH',
 'PubMed, Europe PMC und OpenAlex direkt durchsuchen und Treffer in die Bibliothek übernehmen':'Search PubMed, Europe PMC and OpenAlex and import results into your library',
 'Freie Volltextfundstellen ermitteln und anschließend PDFs gezielt der Referenz zuordnen.':'Find accessible full texts and attach PDFs to the selected reference.',
 'Referenzen':'References','Titel, Erstautor, DOI oder Laufnummer suchen …':'Search by title, first author, DOI or reference number …',
 'Noch keine Publikation ausgewählt.':'No reference selected.',
 'Noch keine Referenzen gefunden':'No references found',
 'Keine passende Referenz gefunden.':'No matching reference found.',
 'DOI fehlt':'DOI missing','DOI vorhanden':'DOI available',
 'Wähle eine Referenz in der Bibliothek und klicke auf „Volltext suchen“. Alternativ kannst du hier eine Laufnummer, einen Titel, Autor oder eine DOI eingeben.':'Select a reference in the library and choose “Find full text”, or search here by reference number, title, author or DOI.',
 'Automatischer PDF-Abruf nicht möglich':'Automatic PDF retrieval unavailable',
 'Suchergebnisse':'Search results','Findings Filter':'Findings filters',
 'Alle Filter zurücksetzen':'Reset all filters','Nur mit Abstract':'With abstract only','Nur mit DOI':'With DOI only',
 'In Titel, Autoren, Abstract und Keywords suchen':'Search titles, authors, abstracts and keywords',
 'Suchbegriff in allen Treffern':'Search within all results',
 'Jahr ab':'Year from','Jahr bis':'Year to','Publikationstyp':'Publication type',
 'Alle Typen':'All types','Abstract anzeigen':'Show abstract','In Bibliothek übernehmen':'Import into library',
 'Bereits vorhanden':'Already in library','Nächste 20 →':'Next 20 →','← Zurück':'← Previous',
 'Keine Ergebnisse entsprechen diesen Filtern. Filter zurücksetzen.':'No results match these filters. Reset the filters.',
 '1 · Referenzen auswählen':'1 · Select references','2 · Datenqualität':'2 · Data quality',
 '3 · Bearbeitbare Dokumentvorschau':'3 · Editable document preview',
 '1 · Select references':'1 · Select references',
 'Kein Eintrag wurde ausgelassen.':'No references have been omitted.',
 'Keine offenen Hinweise für die unterstützten Kernfelder.':'No warnings for supported core fields.',
 'Die umfassende Recherche berücksichtigt auch ISBN, Auflagen, Herausgeber, Hochschulen und weitere verfügbare Quelldaten unabhängig von APA 7. Suchtreffer werden zur Prüfung angeboten.':'Metadata lookup also covers ISBN, editions, editors, universities and other available source data independently of APA 7. Matching candidates are presented for review.',
 'Typ derzeit nicht vollständig unterstützt.':'Type is not yet fully supported.',
 'Bibliografische Kernfelder vorhanden':'Core bibliographic fields available',
 'Keine Markierung: vollständige Bibliothek':'Nothing selected: complete library',
 'Datensätze':'records','Markierte Referenzen':'Selected references',
 'APA-7-Arbeitsausgabe:':'APA 7 working format:',
 'Zeitschriftenartikel, Bücher, Buchbeiträge und Abschlussarbeiten erhalten eigene Formatierungen. Die interne RefHub-Nummer ist optional. Dies ersetzt noch keinen vollständig validierten CSL-Zitierprozessor.':'Journal articles, books, chapters and theses have dedicated formatting. The RefHub sequence number is optional. This is not a fully validated CSL citation processor.',
 'andere Referenztypen erhalten eine gekennzeichnete APA-ähnliche Ersatzdarstellung. Kein Eintrag wurde ausgelassen.':'other reference types use a labeled APA-like fallback format. No references were omitted.',
 'Word-Vorlage:':'Word template:',
 'DOCX und PDF verwenden ExportTemplate.dotx; die bearbeiteten Einträge und der optionale Untertitel werden übernommen.  Kein Exportformat wird als vollständig CSL-validiert ausgegeben.':'DOCX and PDF use ExportTemplate.dotx; edited entries and the optional subtitle are retained. No output format is claimed to be fully CSL-validated.',
 'Die Bearbeitung verändert nur das Exportdokument, nicht die gespeicherten Referenzen. Kursivschrift über die Schaltfläche bzw. Strg+I. Die PDF-/DOCX-Ausgabe verwendet die gleiche Vorschau.':'Editing only affects the export document, not saved references. Use the Italic button or Ctrl+I. PDF and DOCX share the same preview.',
 'Persönlicher Arbeitsbereich':'Personal workspace',
 'Keine Tags':'No tags','Keine Notizen':'No notes','Keine Gruppen':'No groups',
 'Keine individuellen Felder':'No custom fields',
 'Einträge':'entries',
 'Die PDF gegebenenfalls im Browser herunterladen und direkt der ausgewählten Referenz zuordnen. Manuell gewählte PDFs bitte selbst auf Titel und Autoren prüfen:':'Download the PDF in your browser if needed and attach it to the selected reference. Verify titles and authors of manually selected PDFs.',
 'Band (falls vorhanden)':'Volume (if available)','Seiten/Artikelnummer (falls vorhanden)':'Pages/article number (if available)',
};
Object.assign(RH_EN_STRINGS,RH_EN_COMPLETION,{
 'Profil ausführen':'Run profile','Dateiformat beim Ausführen':'Output file format','Zielordner wählen':'Choose output folder','Bitte zuerst ein Exportprofil auswählen.':'Select an export profile first.',
 'Auflösen':'Dissolve','Ausgewählte Angaben übernehmen und speichern':'Apply selected fields and save','BibTeX prüfen':'Review BibTeX','Diese PDF übernehmen':'Attach this PDF','Einzelergebnis öffnen':'Open individual result','Export Studio öffnen':'Open Export Studio','Im Browser öffnen ↗':'Open in browser ↗','Im Editor prüfen':'Review in editor','Jetzt zusammenführen':'Merge now','Metadaten übernehmen und speichern':'Apply metadata and save','Nicht übernehmen':'Do not attach','PDF direkt übernehmen':'Attach PDF directly','PDF öffnen':'Open PDF','Referenz übernehmen':'Import reference','Schließen ✕':'Close ✕','Zurück zur Vorlage':'Back to template','✕ Schließen':'✕ Close','＋ Autor hinzufügen':'＋ Add author','＋ Feld hinzufügen':'＋ Add field','+ PDF(s) hinzufügen':'+ Add PDF(s)',
 'Formatiert kopieren':'Copy formatted','Listenformat bearbeiten':'Edit list format','Sortierung':'Sort by','Titel':'Title','Autoren':'Authors','Laufnummer':'Reference number','Fehlende Angaben':'Missing fields','Trennzeichen':'Separator','Datensatztrennung':'Record separator','Feldreihenfolge (ein Feld je Zeile)':'Field order (one per line)','Leerzeile':'Blank line','Zeilenumbruch':'Line break','Auslassen':'Omit','Als [–] kennzeichnen':'Mark as [–]','Nur erster Autor':'First author only','Alle Autoren (Originalformat)':'All authors (original format)','Autorenformat':'Author format','Interne Laufnummer':'Internal reference number','Dateiname beim Export (optional, ohne Endung)':'Export filename (optional, no extension)','Word-Vorlagen verwalten':'Manage Word templates','Word-Vorlagen':'Word templates','Vorlage für DOCX/PDF':'Template for DOCX/PDF','Zusätzliche DOTX importieren':'Import additional DOTX','DOTX importieren':'Import DOTX','Vorlage anwenden':'Use template','Aktive Vorlage:':'Active template:',
 'Im aktuellen Referenzbereich sind keine Referenzen vorhanden.':'No references in the current selection.',
 'HTML (Literaturverzeichnis)':'HTML (bibliography)',
 'DOCX, PDF und HTML erfordern das Literaturverzeichnis-Format.':'DOCX, PDF and HTML require bibliography mode.'
});
Object.assign(RH_EN_STRINGS,{
 'Meine Referenzverwaltung':'My reference management',
 'Diese Angaben dienen deiner eigenen Arbeit und werden nicht in die Literaturzitation übernommen.':'These details are for your own work and are not included in bibliographic citations.',
 'Tags (durch Komma getrennt)':'Tags (comma-separated)',
 'Individuelle Felder':'Custom fields',
 'Feld hinzufügen':'Add field',
 '＋ Feld hinzufügen':'＋ Add field',
 '＋ Feldvorlage verwenden':'＋ Use field template',
 'Feldvorlage verwenden':'Use field template',
 'Feldnamen müssen innerhalb einer Referenz eindeutig sein. Die Angaben werden in IndexedDB gespeichert.':'Field names must be unique within a reference. Entries are stored in IndexedDB.',
 'Bibliografische Angaben':'Bibliographic details',
 'REFERENZ BEARBEITEN':'EDIT REFERENCE',
 'REFERENZ ERSTELLEN':'CREATE REFERENCE',
 'Standardfelder plus optionale Metadaten':'Standard fields and optional metadata',
 'Weitere bibliografische Metadaten und Abstract':'Additional bibliographic metadata and abstract',
 'Speicherung in der lokalen IndexedDB-Bibliothek':'Saved to the local IndexedDB library',
 'Änderungen speichern':'Save changes',
 'Neue Referenz speichern':'Save new reference',
 'Artikelnummer':'Article number',
 'Persönliche Referenzverwaltung':'Personal reference management',
 'Notizen, Tags und Felder bearbeiten':'Edit notes, tags and fields',
 'PDF-Anhänge':'PDF attachments',
 'Auswahl: No':'Selection: No',
 'Datum:':'Date:',
 'Ja / Nein:':'Yes / No:',
 'Studiendesign:':'Study design:',
 'Referenz per DOI hinzufügen':'Add reference by DOI',
 'DOI-first: Datensatz identifizieren, Metadaten aus mehreren Quellen vergleichen und vor dem Speichern prüfen.':'DOI-first: Identify the record, compare metadata from multiple sources and review before saving.',
 'DOI oder doi.org-Link':'DOI or doi.org link',
 'Metadaten abrufen':'Retrieve metadata',
 'Für Metadatenabfragen wird der lokale RefHub-Dienst verwendet; dieser fragt Crossref und OpenAlex ab.':'Metadata lookups use the local RefHub service, which queries Crossref and OpenAlex.',
 'Bibliografische Quellen in RefHub übernehmen.':'Import bibliographic sources into RefHub.',
 'Manuell erfassen':'Enter manually',
 'Zuletzt':'Last run',
 'Zuletzt:':'Last run:',
 'Bibliografischer Datenaustausch:':'Bibliographic data exchange:',
 'Bibliografischer Datenaustausch':'Bibliographic data exchange',
 'Bitte zuerst eine Referenz auswählen.':'Please select a reference first.',
 'Bitte eine Referenz auswählen.':'Please select a reference.',
 'OpenAlex, Crossref und Verlagsmetadaten werden nach Volltextfundstellen durchsucht ...':'Searching OpenAlex, Crossref and publisher metadata for full-text sources ...',
 'Möglicher PDF-Link':'Possible PDF link',
 'Publikationsseite':'Publication page',
 'Version:':'Version:',
 'Lizenz:':'License:',
 'PDF-Vorschau':'Preview PDF',
 'Möglicher PDF-Link ·':'Possible PDF link ·',
 'Publikationsseite ·':'Publication page ·',
 'Unbekannt':'Unknown',
 'Zugriff nicht geprüft':'Access not verified',
 'Keine Referenz ausgewählt.':'No reference selected.',
 'Bitte zuerst eine Referenz auswählen':'Please select a reference first',
 'Word-Vorlagen verwalten':'Manage Word templates',
 'Word-Vorlagen':'Word templates',
 'Bibliografische Datenqualität prüfen':'Check bibliographic data quality',
 'Datensätze in der aktuellen Auswahl':'records in current selection',
 'Referenzumfang für Vorschau und Export':'References for preview and export',
 'Ausgewählte Referenzen':'Selected references',
 'Gesamte Bibliothek':'Entire library',
 'Die Vorschau und alle Downloadformate verwenden genau diesen Referenzumfang. Eine leere Auswahl wird nicht automatisch erweitert.':'The preview and all download formats use exactly this set of references. An empty selection is not automatically expanded.',
 'Keine Referenzen vorhanden.':'No references available.',
 'Keine Referenzen zum Export vorhanden.':'No references selected for export.',
 'Exportprofil:':'Export profile:',
 'Export & Sicherungen':'Export & backups',
 'Exportfunktionen und lokale Datensicherung.':'Export functions and local data backups.',
 'Vorlage für DOCX/PDF':'Template for DOCX/PDF',
 'Bitte eine DOTX-Vorlage auswählen.':'Please select a DOTX template.',
 'DOTX importieren':'Import DOTX',
 'Eigene DOTX-Vorlagen benötigen im Dokumenttext die Einfügemarke REFHUB_REFERENCES. Vorhandener Vorlageninhalt bleibt erhalten.':'Custom DOTX templates require the REFHUB_REFERENCES placeholder in the document. Existing template content is preserved.',
 'Word-Vorlage gespeichert.':'Word template saved.',
 'Exportprofil geladen.':'Export profile loaded.',
 'Dokumentvorschau zurückgesetzt.':'Document preview reset.',
 'Verlauf':'History',
 'Zuletzt ausgeführt':'Last run',
 'Gespeicherte Recherchen':'Saved searches',
 'Erneut ausführen':'Run again',
 'Offener Zugang':'Open access',
 'v0.16.6 sucht zunächst für eine Referenz mit DOI. OpenAlex, Crossref und Verlagsseiten melden mögliche Fundstellen; ein Link garantiert weder ein herunterladbares PDF noch die Nutzungsrechte. Es werden keine Paywalls umgangen. PDF-Downloads erfolgen nur auf ausdrücklichen Klick; Stapelsuche für mehrere ausgewählte Referenzen verfügbar; die Archivierung bleibt einzeln und kontrolliert.':'v0.16.6 first searches for a reference with a DOI. OpenAlex, Crossref and publisher sites provide potential sources; links do not guarantee downloadable PDFs or usage rights. Paywalls are not bypassed. PDF downloads require an explicit click; batch searching is available, while attachments remain individually controlled.'
});
Object.assign(RH_EN_STRINGS,{
 'APA-7-Vorschau':'APA 7 preview',
 'Zusätzliche Quelldaten (Crossref, OpenAlex, Open Library)':'Additional source metadata (Crossref, OpenAlex, Open Library)',
 'Übernommene Metadaten – Änderungsverlauf':'Imported metadata – change history',
 'Nicht vorhanden':'Not available',
 'Prüfen:':'Review:',
 'Private Daten bleiben lokal':'Private data remain local',
 'Referenzdetails':'Reference details',
 'REFERENZDETAILS':'REFERENCE DETAILS',
 'PDF-Anhänge':'PDF attachments',
 'Persönliche Referenzverwaltung':'Personal reference management',
 'Im Browser öffnen ↗':'Open in browser ↗',
 'PDF direkt anhängen':'Attach PDF directly',
 'PDF-Vorschau':'PDF preview',
 'Heruntergeladene PDF anhängen':'Attach downloaded PDF',
 'Unbekannte Lizenz':'Unknown license',
 'Lizenz:':'License:',
 'Version:':'Version:',
 'Veröffentlicht':'Published',
 'Schlüsselwort':'Keyword',
 'Notizen, Tags und Felder bearbeiten':'Edit notes, tags and fields',
 'Kernfelder vorhanden':'Core fields available',
 'Zu prüfen':'To review',
 'Bitte zuerst eine Referenz auswählen.':'Please select a reference first.',
 'Bitte eine Referenz in der Bibliothek auswählen.':'Please select a reference in the library.',
 'Zugriff nicht geprüft':'Access not verified',
 'Unbekannt':'Unknown',
 'Optionale Metadaten':'Optional metadata',
 'Zusätzliche bibliografische Angaben':'Additional bibliographic details',
 'Keine Angaben':'No entries',
 'Speicherung: Nachname, Vorname; Nachname, Vorname':'Stored as: Family, Given; Family, Given',
 'Persönliche Angaben':'Personal fields',
 'Neu':'New',
 'Weitere Importoptionen':'More import options',
 'DOI per Link ergänzen':'Add DOI from link',
 'Manuelle Erfassung':'Manual entry',
 'Dokument auswählen':'Choose document',
 'Kontrast':'Contrast',
 'Verlauf':'History',
 'Zuletzt':'Last',
 'Bibliografie':'Bibliography',
 'Literaturzitation':'Bibliographic citation',
 'Mehrere PDFs hinzufügen':'Attach multiple PDFs',
 'Lokaler API-Dienst · Referenzen in IndexedDB, PDFs im lokalen Ordner':'Local API service · references in IndexedDB, PDFs in the local folder',
 'DIERS RefHub · PWA v0.12.0 · Privatdaten bleiben lokal':'DIERS RefHub · PWA v0.12.0 · private data stay local',
 'PDF direkt öffnen':'Open PDF',
 'PDF-Anhang':'PDF attachment',
 'Die PDF gegebenenfalls im Browser herunterladen und direkt der ausgewählten Referenz zuordnen. Manuell gewählte PDFs bitte selbst auf Titel und Autoren prüfen:':'Download the PDF in your browser if needed and attach it to the selected reference. Verify titles and authors before attaching manually downloaded PDFs:'
});
// Consolidated review of composed labels and status messages (v0.16.6).
Object.assign(RH_EN_STRINGS,{
 'APA-7-Vorschau (nach Referenztyp)':'APA 7 preview (by reference type)',
 'Automatische Annäherung · kein CSL-Prozessor':'Automatic approximation · not a CSL processor',
 'Abweichung zur Feldvorlage – bestehende Werte wurden nicht verändert.':'Field-template mismatch – existing values were not changed.',
 'Gespeicherte Recherchen':'Saved searches',
 'Protokoll exportieren (JSON)':'Export log (JSON)',
 'Eine Zeile pro Suchstrategie · Ausführungsverlauf in der lokalen IndexedDB-Bibliothek':'One row per search strategy · run history in the local IndexedDB library',
 'Abgeschlossen':'Completed','Unvollständig':'Incomplete','Treffer':'results','Durchläufe':'runs',
 'Automatische Annäherung':'Automatic approximation',
 'Weitere bibliografische Metadaten und Abstract':'Additional bibliographic metadata and abstract',
 'Speicherung in der lokalen IndexedDB-Bibliothek':'Saved to the local IndexedDB library',
 'Individuelle Felder':'Custom fields',
 'Persönliche Referenzverwaltung':'Personal reference management',
 'Lesestatus':'Reading status',
 'Auswahl':'Selection',
 'Ja/Nein':'Yes/No',
 'Feldvorlage':'Field template',
 'APA-7-Vorschau':'APA 7 preview'
});
const rhOriginalText=new WeakMap(),rhOriginalAttrs=new WeakMap();
function rhTranslateLabel(text){
 const value=String(text);const m=value.match(/^(\s*)([\s\S]*?)(\s*)$/);if(!m)return value;
 const source=m[2];let result=RH_EN_STRINGS[source];
 if(result===undefined){
  let x;
  x=source.match(/^Bibliografische Angaben · Nr\. (\d+)$/);if(x)result='Bibliographic details · No. '+x[1];
  x=source.match(/^Gesamte Bibliothek \((\d+)\)$/);if(x)result='Entire library ('+x[1]+')';
  x=source.match(/^Ausgewählte Referenzen \((\d+)\)$/);if(x)result='Selected references ('+x[1]+')';
  x=source.match(/^(\d+) Datensätze in der aktuellen Auswahl$/);if(x)result=x[1]+' records in current selection';
  x=source.match(/^v0\.14\.18 sucht zunächst[\s\S]*$/);if(x)result=RH_EN_STRINGS['v0.16.6 sucht zunächst für eine Referenz mit DOI. OpenAlex, Crossref und Verlagsseiten melden mögliche Fundstellen; ein Link garantiert weder ein herunterladbares PDF noch die Nutzungsrechte. Es werden keine Paywalls umgangen. PDF-Downloads erfolgen nur auf ausdrücklichen Klick; Stapelsuche für mehrere ausgewählte Referenzen verfügbar; die Archivierung bleibt einzeln und kontrolliert.'];
  x=source.match(/^Möglicher PDF-Link · (.+)$/);if(x)result='Possible PDF link · '+x[1];
  x=source.match(/^Publikationsseite · (.+)$/);if(x)result='Publication page · '+x[1];
  x=source.match(/^Version: (.+?) · Lizenz: (.+)$/);if(x)result='Version: '+x[1]+' · License: '+x[2];
  x=source.match(/^Zuletzt: (.+)$/);if(x)result='Last run: '+x[1];
  x=source.match(/^Verlauf \(\d+\)$/);if(x)result='History ('+x[1]+')';
  x=source.match(/^Verlauf \((\d+)\)$/);if(x)result='History ('+x[1]+')';
  x=source.match(/^Zuletzt: (.+?) · (\d+)\/(\d+) Treffer · (\d+) Durchläufe$/);if(x)result='Last run: '+x[1]+' · '+x[2]+'/'+x[3]+' results · '+x[4]+' runs';
  x=source.match(/^(.+?) · (Abgeschlossen|Unvollständig) · (\d+)\/(\d+) Treffer$/);if(x)result=x[1]+' · '+(x[2]==='Abgeschlossen'?'Completed':'Incomplete')+' · '+x[3]+'/'+x[4]+' results';
  x=source.match(/^(\d+)\/(\d+) Treffer · (\d+) Durchläufe$/);if(x)result=x[1]+'/'+x[2]+' results · '+x[3]+' runs';

  x=source.match(/^Aktive Vorlage: (.+)$/);if(x)result='Active template: '+x[1];
  x=source.match(/^(\d+) von (\d+) Referenzen mit Hinweisen\. Die umfassende Recherche berücksichtigt auch ISBN, Auflagen, Herausgeber, Hochschulen und weitere verfügbare Quelldaten unabhängig von APA 7\. Suchtreffer werden zur Prüfung angeboten\.$/);
  if(x)result=x[1]+' of '+x[2]+' references have warnings. Metadata lookup also covers ISBN, editions, editors, universities and other available source data independent of APA 7. Search results are presented for review.';

  x=source.match(/^Prüfen: (.+)$/);if(x)result='Review: '+x[1].split(', ').map(z=>RH_EN_STRINGS[z]||z).join(', ');
  x=source.match(/^([0-9]+) von ([0-9]+) Referenzen mit Hinweisen\.$/);if(x)result=x[1]+' of '+x[2]+' references have warnings.';
  x=source.match(/^(\d+) Referenzen · Persönlicher Arbeitsbereich$/);
  if(x)result=x[1]+' references · Personal workspace';
  x=source.match(/^(\d+) ausgewählt$/);if(x)result=x[1]+' selected';
  x=source.match(/^(\d+) Referenzen$/);if(x)result=x[1]+' references';
  x=source.match(/^Markierte Referenzen \((\d+)\)$/);if(x)result='Selected references ('+x[1]+')';
  x=source.match(/^Alle Referenzen \((\d+)\)$/);if(x)result='All references ('+x[1]+')';
  x=source.match(/^([^:]+): (\d+) Referenzen$/);if(x)result=x[1]+': '+x[2]+' references';
  x=source.match(/^(\d+) markierte Referenzen$/);if(x)result=x[1]+' selected references';
  x=source.match(/^Keine Markierung: vollständige Bibliothek · (\d+) Datensätze$/);if(x)result='Nothing selected: complete library · '+x[1]+' records';
  x=source.match(/^(.+?) · Typ derzeit nicht vollständig unterstützt\. Bibliografische Kernfelder vorhanden$/);if(x)result=x[1]+' · Type not fully supported. Core bibliographic fields available';
  x=source.match(/^(.+?) · Prüfen: (.+)$/);if(x)result=x[1]+' · Review: '+x[2].split(' · ').map(z=>RH_EN_STRINGS[z]||z).join(' · ');

  x=source.match(/^(\d+) Datensätze$/);if(x)result=x[1]+' records';
  x=source.match(/^(\d+) von (\d+) Referenzen mit Hinweisen\.$/);if(x)result=x[1]+' of '+x[2]+' references have warnings.';
  x=source.match(/^(\d+) andere Referenztypen erhalten eine gekennzeichnete APA-ähnliche Ersatzdarstellung\. Kein Eintrag wurde ausgelassen\.$/);if(x)result=x[1]+' other reference types use a labeled APA-like fallback format. No references were omitted.';
  x=source.match(/^Literatureintrag (\d+) bearbeiten$/);if(x)result='Edit bibliography entry '+x[1];
  x=source.match(/^(\d+) mögliche Fundstellen$/);if(x)result=x[1]+' possible full-text sources';
  x=source.match(/^(\d+) weitere Treffer – Suche bitte präzisieren\.$/);if(x)result=x[1]+' additional results – refine your search.';

 }
 return m[1]+(result??source)+m[3];
}
function rhShouldTranslateNode(el){
 if(!el||!el.closest)return true;
 return !el.closest('script,style,textarea,pre,code,[contenteditable="true"],.preview,.rh-export-apa-preview,.rh-export-editable,.rh-ex-preview,.rh-scholar-instructions textarea');
}
let rhI18nBusy=false;
function rhLocalizePage(){
 if(rhI18nBusy)return;rhI18nBusy=true;
 try{
 const lang=rhUiPrefs.language;
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
 let node;while(node=walker.nextNode()){
  if(!node.parentElement||!rhShouldTranslateNode(node.parentElement))continue;
  let stored=rhOriginalText.get(node), current=node.nodeValue;
  if(stored&&current!==stored.source&&current!==stored.translated){stored=null;rhOriginalText.delete(node)}
  if(lang==='en'){
   const source=stored?.source??current;
   const translated=rhTranslateLabel(source);
   if(translated!==current){rhOriginalText.set(node,{source,translated});node.nodeValue=translated}
  }else if(stored&&current!==stored.source){node.nodeValue=stored.source}
 }
 for(const el of document.querySelectorAll('[placeholder],[title],[aria-label]')){
  if(!rhShouldTranslateNode(el))continue;
  for(const a of ['placeholder','title','aria-label']){
   if(!el.hasAttribute(a))continue;
   let record=rhOriginalAttrs.get(el)||{};
   let stored=record[a];const current=el.getAttribute(a);
   if(stored&&current!==stored.source&&current!==stored.translated){stored=null;delete record[a]}
   if(lang==='en'){
    const source=stored?.source??current;const translated=rhTranslateLabel(source);
    if(translated!==current){record[a]={source,translated};el.setAttribute(a,translated);rhOriginalAttrs.set(el,record)}
   }else if(stored&&current!==stored.source){el.setAttribute(a,stored.source)}
  }
 }
 }finally{rhI18nBusy=false}
}
let rhI18nScheduled=false;
function rhScheduleTranslation(){if(rhI18nScheduled)return;rhI18nScheduled=true;queueMicrotask(()=>{rhI18nScheduled=false;rhLocalizePage()})}
const rhI18nObserver=new MutationObserver(records=>{
 if(rhUiPrefs.language==='en'&&records.some(r=>r.type==='childList'||r.type==='characterData'||r.type==='attributes'))rhScheduleTranslation();
});
rhI18nObserver.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['placeholder','title','aria-label']});
document.getElementById('rh-language-switch')?.addEventListener('change',e=>rhSetUiPreference('language',e.target.value));
rhApplyUiPrefs();

async function rhTemplateManagerWord(){
 let items=[];try{const r=await fetch('/api/word/templates');if(!r.ok)throw Error('HTTP '+r.status);items=(await r.json()).templates||[]}
 catch(e){notify('Vorlagen konnten nicht geladen werden: '+e.message);return}
 modal(`<h2>Word-Vorlagen</h2><p class="small">Eigene DOTX-Vorlagen benötigen im Dokumenttext die Einfügemarke REFHUB_REFERENCES. Vorhandener Vorlageninhalt bleibt erhalten.</p><div class="field"><label>Vorlage für DOCX/PDF</label><select class="input" id="rh-template-select">${items.map(t=>`<option value="${esc(t.id)}" ${t.id===rhSelectedTemplate?'selected':''}>${esc(t.name)}</option>`).join('')}</select></div><div class="field"><label>Zusätzliche DOTX importieren</label><input id="rh-template-upload" type="file" accept=".dotx" class="input"></div><div class="toolbar"><button class="btn primary" onclick="rhChooseWordTemplate()">Vorlage anwenden</button><button class="btn" onclick="rhUploadWordTemplate()">DOTX importieren</button><button class="btn" onclick="closeModal()">Abbrechen</button></div>`)
}
function rhChooseWordTemplate(){rhSelectedTemplate=document.getElementById('rh-template-select')?.value||'default';rhActiveExportProfile=null;closeModal();render()}
async function rhUploadWordTemplate(){
 const f=document.getElementById('rh-template-upload')?.files?.[0];if(!f||!f.name.toLowerCase().endsWith('.dotx')){notify('Bitte eine DOTX-Vorlage auswählen.');return}
 if(f.size>5000000){notify('Vorlage darf maximal 5 MB groß sein.');return}
 try{const response=await fetch('/api/word/templates',{method:'POST',headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.template'},body:await f.arrayBuffer()});
 const data=await response.json();if(!response.ok)throw Error(data.error||'Import fehlgeschlagen');rhSelectedTemplate=data.id;closeModal();render();notify('Word-Vorlage gespeichert.');}
 catch(e){notify('Vorlagenimport fehlgeschlagen: '+e.message)}
}

rhInitClinicalVisibility();
/* v0.16.6 — localized clinical appraisal, graphical schema editor, preserved IndexedDB API. */
let rhEvalSchemas=[],rhEvalAssessments=[],rhEvalProjects=[],rhEvalConsensuses=[],rhEvalFilter={schema:'',project:'',status:'',inclusion:'',search:''};
let rhEvalSchemaDraft=[];
const rhEvalDefaultFields=[
 {key:'study_design',label:'Study design',type:'text',required:false},
 {key:'evidence_level',label:'Evidence level / classification',type:'text',required:false},
 {key:'product_relation',label:'Product relation',type:'text',required:false},
 {key:'method_quality',label:'Methodological quality',type:'text',required:false},
 {key:'clinical_relevance',label:'Clinical relevance',type:'text',required:false},
 {key:'inclusion',label:'Inclusion decision',type:'choice',options:['Include','Exclude','Unclear'],required:true},
 {key:'rationale',label:'Reason / rationale',type:'text',required:true},
 {key:'status',label:'Assessment status',type:'choice',options:['Draft','In review','Verified'],required:true}];
const RH_EVAL_DE={
 'Clinical Evaluation':'Klinische Bewertung','Clinical literature evaluation':'Klinische Literaturbewertung',
 'Manual, traceable scientific appraisals; no automated evidence claims.':'Manuelle, nachvollziehbare Bewertungen; keine automatischen Evidenzaussagen.',
 '+ New assessment':'+ Neue Bewertung','Manage assessment schemas':'Bewertungsschemata verwalten',
 'Export CSV':'CSV exportieren','Export JSON':'JSON exportieren','Schema':'Schema',
 'All schemas':'Alle Schemata','Assessment status':'Bewertungsstatus','All statuses':'Alle Status',
 'Inclusion':'Einschlussentscheidung','All decisions':'Alle Entscheidungen',
 'Search title, evaluator or values':'Titel, Bewerter oder Werte suchen',
 'Filter assessments …':'Bewertungen filtern …','Loading…':'Lädt …',
 'All appraisal fields require a human assessor. Classification and quality are not inferred from DOI, abstract, journal or reference metadata. Multiple assessors can evaluate the same reference independently.':'Alle Bewertungsangaben stammen von einer bewertenden Person. Evidenz und Qualität werden nicht aus DOI, Abstract oder Metadaten abgeleitet. Unabhängige Bewertungen derselben Referenz bleiben getrennt.',
 'assessments':'Bewertungen','schemas':'Schemata','stored in local IndexedDB':'in lokaler IndexedDB gespeichert',
 'Reference':'Referenz','Evaluator':'Bewerter','Decision':'Entscheidung','Status':'Status','Last updated':'Zuletzt geändert',
 'Edit':'Bearbeiten','No matching assessments. Create an evaluation to get started.':'Keine passenden Bewertungen. Lege eine neue Bewertung an.',
 'Assessment schemas':'Bewertungsschemata','An assessment schema defines typed manual appraisal fields. Used schemas are protected against unintentional modification.':'Bewertungsschemata definieren manuelle Felder mit Datentyp. Bereits verwendete Schemata sind vor Änderungen geschützt.',
 'No saved schemas yet.':'Noch keine Schemata vorhanden.','fields':'Felder','Create clinical default':'Klinische Standardvorlage anlegen',
 'Create custom schema':'Eigenes Schema erstellen','Close':'Schließen',
 'Create assessment schema':'Bewertungsschema erstellen','Name':'Name','Add field':'Feld hinzufügen',
 'Field label':'Feldbezeichnung','Technical key':'Technischer Schlüssel','Type':'Typ',
 'Options (one per line)':'Auswahlwerte (je Zeile ein Wert)','Required':'Pflichtfeld',
 'Remove':'Entfernen','Move up':'Nach oben','Move down':'Nach unten',
 'Save schema':'Schema speichern','Cancel':'Abbrechen',
 'Text':'Text','Number':'Zahl','Date':'Datum','Yes/No':'Ja/Nein','Selection':'Auswahl',
 'New clinical assessment':'Neue klinische Bewertung','Edit clinical assessment':'Klinische Bewertung bearbeiten',
 'Assessments are manually entered and attributed to their evaluator.':'Bewertungen werden manuell erfasst und einem Bewerter zugeordnet.',
 'Name / initials':'Name / Kürzel','Continue':'Weiter','Please enter an evaluator.':'Bitte einen Bewerter eintragen.',
 'Manual appraisal — not an automatically generated evidence claim':'Manuelle Bewertung – keine automatisch generierte Evidenzaussage',
 'Save assessment':'Bewertung speichern','Choose…':'Auswählen …','Not assessed':'Nicht bewertet',
 'Yes':'Ja','No':'Nein','Clinical assessment saved in the local browser database.':'Klinische Bewertung in IndexedDB gespeichert.',
 'Assessment schema saved.':'Bewertungsschema gespeichert.','Evaluation data unavailable: ':'Bewertungsdaten nicht verfügbar: ',
 '[Missing reference]':'[Referenz fehlt]','[Missing schema]':'[Schema fehlt]',
 'Draft':'Entwurf','In review':'In Prüfung','Verified':'Geprüft',
 'Include':'Einschließen','Exclude':'Ausschließen','Unclear':'Unklar',
 'Study design':'Studiendesign','Evidence level / classification':'Evidenzniveau / Klassifikation',
 'Product relation':'Produktbezug','Methodological quality':'Methodische Qualität',
 'Clinical relevance':'Klinische Relevanz','Inclusion decision':'Einschlussentscheidung',
 'Reason / rationale':'Begründung','Assessment status':'Bewertungsstatus',
 'Appraisal question':'Bewertungsfrage','Custom research appraisal':'Eigene Literaturbewertung',
 'Clinical literature appraisal':'Klinische Literaturbewertung',
 'A schema requires at least one valid field.':'Ein Schema benötigt mindestens ein gültiges Feld.',
 'Duplicate or invalid technical key: ':'Doppelter oder ungültiger Feldschlüssel: ',
 'Choice fields require options.':'Auswahlfelder benötigen Auswahlwerte.',
 'Use the original choice values in stored data; translations are display-only.':'Gespeicherte Auswahlwerte bleiben unverändert; die Übersetzung betrifft nur die Anzeige.',
 'Assessment data':'Bewertungsangaben','View details':'Angaben anzeigen','Hide details':'Angaben ausblenden',
 'Delete schema':'Schema löschen','Remove schema':'Schema entfernen','Show archived schemas':'Archivierte Schemata anzeigen','Hide archived schemas':'Archivierte Schemata ausblenden','Archive schema':'Schema archivieren','Archived':'Archiviert',
 'Delete assessment':'Bewertung löschen','Delete this clinical assessment? A local audit copy will be retained.':'Diese klinische Bewertung löschen? Ein lokaler Audit-Eintrag bleibt erhalten.',
 'Assessment deleted.':'Bewertung gelöscht.','Filter by schema field':'Nach Schemafeld filtern','All fields':'Alle Felder',
 'Comparison':'Vergleich','Contains':'Enthält','Equals':'Ist gleich','Greater than':'Größer als','Less than':'Kleiner als',
 'Field value':'Feldwert','Assessment report':'Bewertungsbericht','Download HTML report':'HTML-Bericht herunterladen',
 'Report of filtered clinical assessments':'Bericht der gefilterten klinischen Bewertungen','Number of assessments':'Anzahl Bewertungen',
 'Generated':'Erstellt','No value':'Keine Angabe','Study':'Studie','Filter':'Filter','All matching assessments':'Alle passenden Bewertungen',
 'Evaluation history':'Bewertungshistorie','Download audit JSON':'Auditprotokoll als JSON',
 'In use':'In Verwendung','No assessments':'Keine Bewertungen','Schema removed.':'Schema entfernt.',
 'Schema archived; existing assessments preserved.':'Schema archiviert; bestehende Bewertungen bleiben erhalten.',
 'Reactivate schema':'Schema reaktivieren','Schema reactivated.':'Schema reaktiviert.','Reactivate archived schema without modifying existing reviews?':'Archiviertes Schema reaktivieren? Bestehende Bewertungen werden nicht verändert.',
 'Compare assessments':'Bewertungen vergleichen','Assessment comparison':'Bewertungsvergleich','Comparison of independent evaluations':'Vergleich unabhängiger Bewertungen',
 'No comparable assessments for current filter.':'Keine vergleichbaren Bewertungen für den aktuellen Filter.',
 'Different':'Unterschiedlich','Same':'Gleich','Missing':'Fehlend','Comparison status':'Vergleichsstatus',
 'Independent ratings; differences are not an automatic consensus or evidence judgement.':'Unabhängige Bewertungen: Abweichungen sind weder ein automatischer Konsens noch ein Evidenzurteil.',
 'Download comparison CSV':'Vergleich als CSV herunterladen','Project':'Projekt','All projects':'Alle Projekte','Without project':'Ohne Projekt','Create assessment project':'Bewertungsprojekt erstellen','Project name':'Projektname','Description':'Beschreibung','Create project':'Projekt erstellen','Project created.':'Projekt erstellt.','Document consensus':'Konsens dokumentieren','Manual resolution only — no automatic consensus.':'Manuelle Entscheidung – kein automatischer Konsens.','Decision':'Entscheidung','Resolved by':'Entschieden von','Rationale':'Begründung','Save consensus':'Konsens speichern','Consensus saved.':'Konsens gespeichert.','Consensus decisions':'Konsensentscheidungen','No consensus decisions recorded.':'Noch keine Konsensentscheidungen dokumentiert.','Download consensus JSON':'Konsens als JSON herunterladen','Updated':'Aktualisiert','Download consensus history':'Konsensverlauf herunterladen','Previous consensus decisions are retained in the local history when revised.':'Frühere Konsensentscheidungen bleiben bei Änderungen im lokalen Verlauf erhalten.',
 'Project overview & report':'Projektübersicht und Bericht',
 'Clinical workspace':'Arbeitsbereiche der klinischen Bewertung','Assessments':'Bewertungen','Comparisons':'Vergleiche','Projects':'Projekte','Schemas':'Schemata','Reports & export':'Berichte & Export',
 'Download project details CSV':'Bewertungsdetails als CSV','Download project summary CSV':'Projektübersicht als CSV',
 'Project evaluation overview':'Projektbezogene Bewertungsauswertung',
 'Distinct references':'Unterschiedliche Publikationen',
 'Assessment groups':'Bewertungsgruppen',
 'Independent assessments':'Einzelbewertungen',
 'Comparable groups':'Vergleichbare Gruppen',
 'Open consensus':'Offene Konsensentscheidungen',
 'Consensus requires review':'Konsens erneut prüfen',
 'Needs review':'Erneut prüfen',
 'Documented consensus':'Dokumentierte Konsensentscheidungen',
 'Different fields':'Abweichende Felder',
 'Reviewers':'Bewerter',
 'Decision status':'Konsensstatus',
 'Pending':'Offen',
 'Not comparable':'Nicht vergleichbar',
 'Download project report HTML':'Projektbericht als HTML',
 'Download project report CSV':'Projektbericht als CSV',
 'The figures are descriptive, based on manually entered reviews and do not represent clinical evidence grades.':'Die Angaben beschreiben ausschließlich manuell erfasste Bewertungen und stellen keine automatisch ermittelten Evidenzgrade dar.',
 'No assessments in this project.':'Keine Bewertungen in diesem Projekt vorhanden.',
 'Delete unused schema?':'Unbenutztes Schema endgültig löschen?',
 'Archive schema? Existing assessments and field definitions will be preserved.':'Dieses verwendete Schema aus der aktiven Auswahl entfernen (archivieren)? Bestehende Bewertungen und Felddefinitionen bleiben erhalten.',
 'No fields recorded':'Keine Angaben erfasst','Cannot create new assessments with archived schemas.':'Mit archivierten Schemata können keine neuen Bewertungen erstellt werden.'
};
function rhEvalT(s){return rhUiPrefs.language==='de'?(RH_EVAL_DE[s]||s):s;}
function rhEvalOpts(items,selected){return items.map(x=>`<option value="${esc(x)}" ${x===selected?'selected':''}>${esc(rhEvalT(x))}</option>`).join('');}
async function rhEvalRequest(path,obj){
 const opts=obj===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(obj)};
 const res=await fetch(path,opts),body=await res.json();if(!res.ok)throw Error(body.error||'HTTP '+res.status);return body;
}
function rhEvalProjectLabel(id){return id?(rhEvalProjects.find(p=>p.id===id)?.name||id):rhEvalT('Without project');}
async function rhEvalNewProject(){const T=rhEvalT;modal(`<h2>${T('Create assessment project')}</h2><div class="field"><label>${T('Project name')}</label><input id="rh-eval-project-name" class="input" maxlength="120"></div><div class="field"><label>${T('Description')}</label><textarea id="rh-eval-project-desc" class="input" maxlength="3000"></textarea></div><div class="toolbar"><button class="btn primary" onclick="rhEvalSaveProject()">${T('Create project')}</button><button class="btn" onclick="closeModal()">${T('Cancel')}</button></div>`);}
async function rhEvalSaveProject(){try{const name=document.getElementById('rh-eval-project-name').value.trim(),description=document.getElementById('rh-eval-project-desc').value;await rhEvalRequest('/api/evaluation/projects',{name,description});closeModal();await rhEvalRefresh();notify(rhEvalT('Project created.'));}catch(e){notify(e.message);}}
let rhEvalActiveTab='assessments';
function rhEvalSwitchTab(tab){
 const allowed=['assessments','comparisons','projects','schemas','reports'];if(!allowed.includes(tab))return;
 rhEvalActiveTab=tab;
 for(const name of allowed){
  const button=document.getElementById('rh-eval-tab-'+name),pane=document.getElementById('rh-eval-panel-'+name);
  if(button){button.classList.toggle('active',name===tab);button.setAttribute('aria-selected',String(name===tab));button.tabIndex=name===tab?0:-1;}
  if(pane)pane.hidden=name!==tab;
 }
}
function rhEvalMarkup(){const T=rhEvalT;return `<div class="heading"><div><div class="eyebrow">${T('Clinical literature evaluation').toUpperCase()}</div><h1>${T('Clinical Evaluation')}</h1><p class="sub">${T('Manual, traceable scientific appraisals; no automated evidence claims.')}</p></div></div><nav class="rh-clinical-tabs" role="tablist" aria-label="${esc(T('Clinical workspace'))}">${[['assessments','Assessments'],['comparisons','Comparisons'],['projects','Projects'],['schemas','Schemas'],['reports','Reports & export']].map(([key,title])=>`<button type="button" class="rh-clinical-tab ${rhEvalActiveTab===key?'active':''}" id="rh-eval-tab-${key}" role="tab" aria-selected="${rhEvalActiveTab===key}" aria-controls="rh-eval-panel-${key}" onclick="rhEvalSwitchTab('${key}')">${esc(T(title))}</button>`).join('')}</nav><div class="rh-clinical-actions" id="rh-eval-panel-assessments" role="tabpanel" aria-labelledby="rh-eval-tab-assessments"><button class="btn primary" onclick="rhEvalOpenNew()">${T('+ New assessment')}</button></div><div class="rh-clinical-actions" id="rh-eval-panel-comparisons" role="tabpanel" aria-labelledby="rh-eval-tab-comparisons"><button class="btn primary" onclick="rhEvalCompare()">${T('Compare assessments')}</button><button class="btn" onclick="rhEvalConsensusOverview()">${T('Consensus decisions')}</button><button class="btn" onclick="rhEvalComparisonCSV()">${T('Download comparison CSV')}</button></div><div class="rh-clinical-actions" id="rh-eval-panel-projects" role="tabpanel" aria-labelledby="rh-eval-tab-projects"><button class="btn primary" onclick="rhEvalProjectReport()">${T('Project overview & report')}</button><button class="btn" onclick="rhEvalNewProject()">${T('Create assessment project')}</button></div><div class="rh-clinical-actions" id="rh-eval-panel-schemas" role="tabpanel" aria-labelledby="rh-eval-tab-schemas"><button class="btn primary" onclick="rhEvalSchemaDialog()">${T('Manage assessment schemas')}</button></div><div class="rh-clinical-actions" id="rh-eval-panel-reports" role="tabpanel" aria-labelledby="rh-eval-tab-reports"><button class="btn primary" onclick="rhEvalProjectReport()">${T('Project overview & report')}</button><button class="btn" onclick="rhEvalExport('csv')">${T('Export CSV')}</button><button class="btn" onclick="rhEvalExport('json')">${T('Export JSON')}</button><button class="btn" onclick="rhEvalReport()">${T('Download HTML report')}</button><button class="btn" onclick="rhEvalComparisonCSV()">${T('Download comparison CSV')}</button><button class="btn" onclick="rhEvalAuditExport()">${T('Download audit JSON')}</button></div><div class="panel section"><div class="row" style="align-items:flex-end"><div style="flex:1;min-width:170px"><label class="small">${T('Project')}</label><select class="input" id="eval-filter-project" onchange="rhEvalApplyFilters()"><option value="">${T('All projects')}</option></select></div><div style="flex:1;min-width:170px"><label class="small">${T('Schema')}</label><select class="input" id="eval-filter-schema" onchange="rhEvalApplyFilters()"><option value="">${T('All schemas')}</option></select></div><div style="flex:1;min-width:155px"><label class="small">${T('Assessment status')}</label><select class="input" id="eval-filter-status" onchange="rhEvalApplyFilters()"><option value="">${T('All statuses')}</option>${rhEvalOpts(['Draft','In review','Verified'])}</select></div><div style="flex:1;min-width:155px"><label class="small">${T('Inclusion')}</label><select class="input" id="eval-filter-inclusion" onchange="rhEvalApplyFilters()"><option value="">${T('All decisions')}</option>${rhEvalOpts(['Include','Exclude','Unclear'])}</select></div><div style="flex:2;min-width:200px"><label class="small">${T('Search title, evaluator or values')}</label><input class="input" id="eval-filter-search" oninput="rhEvalApplyFilters()" placeholder="${T('Filter assessments …')}"></div></div><div class="row" style="align-items:flex-end;gap:10px;flex-wrap:wrap;margin-top:12px"><div style="flex:1;min-width:190px"><label class="small">${T('Filter by schema field')}</label><select class="input" id="eval-field-name" onchange="rhEvalFieldChanged()"><option value="">${T('All fields')}</option></select></div><div style="min-width:135px"><label class="small">${T('Comparison')}</label><select class="input" id="eval-field-op" onchange="rhEvalApplyFilters()"><option value="contains">${T('Contains')}</option><option value="eq">${T('Equals')}</option><option value="gt">${T('Greater than')}</option><option value="lt">${T('Less than')}</option></select></div><div style="flex:1;min-width:165px"><label class="small">${T('Field value')}</label><input class="input" id="eval-field-value" oninput="rhEvalApplyFilters()" placeholder="${T('Field value')}"></div></div><p class="small" id="eval-status" role="status">${T('Loading…')}</p><div id="eval-table" class="tablewrap"></div></div><div class="note">${T('All appraisal fields require a human assessor. Classification and quality are not inferred from DOI, abstract, journal or reference metadata. Multiple assessors can evaluate the same reference independently.')}</div>`;}
async function rhEvalRefresh(){try{
 const [schemas,assessments,projects,consensuses]=await Promise.all([rhEvalRequest('/api/evaluation/schemas'),rhEvalRequest('/api/evaluation/assessments'),rhEvalRequest('/api/evaluation/projects'),rhEvalRequest('/api/evaluation/consensus')]);
 rhEvalSchemas=schemas.schemas||[];rhEvalAssessments=assessments.assessments||[];rhEvalProjects=projects.projects||[];rhEvalConsensuses=consensuses.consensus||[];
 const selector=document.getElementById('eval-filter-schema');if(!selector)return;
 selector.innerHTML='<option value="">'+rhEvalT('All schemas')+'</option>'+rhEvalSchemas.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
 const projectSelect=document.getElementById('eval-filter-project');projectSelect.innerHTML='<option value="">'+rhEvalT('All projects')+'</option><option value="__unassigned__">'+rhEvalT('Without project')+'</option>'+rhEvalProjects.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');projectSelect.value=rhEvalFilter.project||'';
 selector.value=rhEvalFilter.schema;document.getElementById('eval-filter-status').value=rhEvalFilter.status;document.getElementById('eval-filter-inclusion').value=rhEvalFilter.inclusion;document.getElementById('eval-filter-search').value=rhEvalFilter.search;
 rhEvalUpdateFieldChoices();rhEvalDrawTable();
 }catch(e){const el=document.getElementById('eval-status');if(el)el.textContent=rhEvalT('Evaluation data unavailable: ')+e.message;}}
function rhEvalFieldDefinitions(){const result=new Map();for(const schema of rhEvalSchemas){if(rhEvalFilter.schema && schema.id!==rhEvalFilter.schema)continue;for(const f of schema.fields||[]){result.set(schema.id+':'+f.key,{schema:schema.name,field:f});}}return result;}
function rhEvalUpdateFieldChoices(){const select=document.getElementById('eval-field-name');if(!select)return;const previous=rhEvalFilter.field||'';select.innerHTML='<option value="">'+rhEvalT('All fields')+'</option>'+[...rhEvalFieldDefinitions()].map(([key,v])=>`<option value="${esc(key)}">${esc(v.schema+' · '+rhEvalT(v.field.label))}</option>`).join('');select.value=[...rhEvalFieldDefinitions().keys()].includes(previous)?previous:'';rhEvalFilter.field=select.value;
 const input=document.getElementById('eval-field-value');if(input)input.value=rhEvalFilter.value||'';const op=document.getElementById('eval-field-op');if(op)op.value=rhEvalFilter.op||'contains';}
function rhEvalFieldChanged(){rhEvalFilter.field=document.getElementById('eval-field-name').value;rhEvalFilter.value='';document.getElementById('eval-field-value').value='';rhEvalApplyFilters();}
function rhEvalFieldMatches(a){if(!rhEvalFilter.field)return true;const [schemaId,key]=rhEvalFilter.field.split(':');if(a.schema_id!==schemaId)return false;const val=a.values?.[key],query=(rhEvalFilter.value||'').trim();if(!query)return val!==null&&val!==undefined&&val!=='';
 const op=rhEvalFilter.op||'contains';if(op==='contains')return String(val??'').toLocaleLowerCase().includes(query.toLocaleLowerCase());
 if(op==='eq')return String(val??'').toLocaleLowerCase()===query.toLocaleLowerCase();
 const f=rhEvalFieldDefinitions().get(rhEvalFilter.field)?.field;
 if(!f||val===null||val===undefined||!['number','text','date'].includes(f.type))return false;
 let left,right;
 if(f.type==='date'){left=String(val);right=query;if(!/^\d{4}-\d{2}-\d{2}$/.test(left)||!/^\d{4}-\d{2}-\d{2}$/.test(right))return false;}
 else { // Text fields can hold numeric scores (e.g. Methodological quality = "2").
   const parseNumeric=v=>{const t=String(v).trim().replace(',','.');return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(t)?Number(t):NaN;};
   left=parseNumeric(val);right=parseNumeric(query);
   if(!Number.isFinite(left)||!Number.isFinite(right))return false;
 }
 return op==='gt'?left>right:op==='lt'?left<right:false;}
function rhEvalFiltered(){return rhEvalAssessments.filter(a=>{
 const r=refs.find(x=>x.id===a.ref_id),hay=[r?.title||'',r?.authors||'',a.evaluator,JSON.stringify(a.values)].join(' ').toLowerCase();
 return (!rhEvalFilter.project||(rhEvalFilter.project==='__unassigned__'?!a.project_id:a.project_id===rhEvalFilter.project))&&(!rhEvalFilter.schema||a.schema_id===rhEvalFilter.schema)&&(!rhEvalFilter.status||a.values.status===rhEvalFilter.status)&&(!rhEvalFilter.inclusion||a.values.inclusion===rhEvalFilter.inclusion)&&hay.includes((rhEvalFilter.search||'').toLowerCase())&&rhEvalFieldMatches(a);
 });}
function rhEvalApplyFilters(){rhEvalFilter={...rhEvalFilter,project:document.getElementById('eval-filter-project').value,schema:document.getElementById('eval-filter-schema').value,status:document.getElementById('eval-filter-status').value,inclusion:document.getElementById('eval-filter-inclusion').value,search:document.getElementById('eval-filter-search').value,field:document.getElementById('eval-field-name').value,op:document.getElementById('eval-field-op').value,value:document.getElementById('eval-field-value').value};rhEvalUpdateFieldChoices();rhEvalDrawTable();}
function rhEvalDetailsMarkup(a,schema){
 const T=rhEvalT,fields=schema?.fields||[];
 const content=fields.map(f=>{
   const value=a.values?.[f.key];
   if(value===null||value===undefined||value==='')return '';
   const display=typeof value==='boolean'?T(value?'Yes':'No'):String(value);
   return `<div style="margin:4px 0;overflow-wrap:anywhere"><strong>${esc(T(f.label))}:</strong> ${esc(T(display))}</div>`;
 }).filter(Boolean).join('');
 return content||`<span class="small">${T('No fields recorded')}</span>`;
}
function rhEvalToggleDetails(id){const row=document.getElementById('rh-eval-details-'+id);if(!row)return;row.hidden=!row.hidden;}
function rhEvalDrawTable(){const el=document.getElementById('eval-table');if(!el)return;const list=rhEvalFiltered(),T=rhEvalT;
 document.getElementById('eval-status').textContent=`${list.length} / ${rhEvalAssessments.length} ${T('assessments')} · ${rhEvalSchemas.filter(s=>!s.archived).length} ${T('schemas')} · ${rhEvalConsensuses.length} ${T('Consensus decisions')} · ${T('stored in local IndexedDB')}`;
 el.innerHTML=`<table><thead><tr>${['Reference','Project','Schema','Evaluator','Decision','Status','Last updated','Assessment data',''].map(h=>`<th>${T(h)}</th>`).join('')}</tr></thead><tbody>${list.map(a=>{
 const r=refs.find(x=>x.id===a.ref_id),s=rhEvalSchemas.find(x=>x.id===a.schema_id);
 return `<tr><td>${esc(r?.title||T('[Missing reference]'))}</td><td>${esc(rhEvalProjectLabel(a.project_id))}</td><td>${esc(s?.name||T('[Missing schema]'))}${s?.archived?' · '+T('Archived'):''}</td><td>${esc(a.evaluator)}</td><td>${esc(T(a.values.inclusion||'—'))}</td><td>${esc(T(a.values.status||'—'))}</td><td>${esc(a.updated_at)}</td><td><button class="btn" onclick="rhEvalToggleDetails('${esc(a.id)}')">${T('View details')}</button></td><td><button class="btn" onclick="rhEvalOpenEdit('${esc(a.id)}')">${T('Edit')}</button> <button class="btn" onclick="rhEvalDeleteAssessment('${esc(a.id)}')">${T('Delete assessment')}</button></td></tr><tr id="rh-eval-details-${esc(a.id)}" hidden><td colspan="9"><div class="panel section" style="padding:12px">${rhEvalDetailsMarkup(a,s)}</div></td></tr>`;
 }).join('')}</tbody></table>${list.length?'':'<p class="empty">'+T('No matching assessments. Create an evaluation to get started.')+'</p>'}`;}
let rhEvalShowArchived=false;
function rhEvalToggleArchived(){rhEvalShowArchived=!rhEvalShowArchived;rhEvalSchemaDialog();}
function rhEvalSchemaDialog(){const T=rhEvalT,schemas=rhEvalSchemas.filter(s=>rhEvalShowArchived||!s.archived).map(s=>{
 const usage=rhEvalAssessments.filter(a=>a.schema_id===s.id).length;
 const fields=s.fields.map(f=>`<div class="small" style="margin:3px 0">${esc(T(f.label))} (${esc(T(f.type==='choice'?'Selection':f.type==='boolean'?'Yes/No':f.type==='text'?'Text':f.type==='number'?'Number':'Date'))})${f.required?' *':''}${f.type==='choice'?' · '+f.options.map(x=>esc(T(x))).join(', '):''}</div>`).join('');
 return `<div class="panel section" style="padding:12px;margin:8px 0"><div class="row" style="justify-content:space-between;align-items:center"><strong>${esc(s.name)}${s.archived?' · '+T('Archived'):''}</strong><span>${usage} ${T('assessments')}</span></div><details><summary>${s.fields.length} ${T('fields')}</summary>${fields}</details>${s.archived?`<button type="button" class="btn" style="margin-top:8px" onclick="rhEvalReactivateSchema('${esc(s.id)}')">${T('Reactivate schema')}</button>`:`<button type="button" class="btn" style="margin-top:8px" onclick="rhEvalDeleteSchema('${esc(s.id)}')">${T('Remove schema')}</button>`}</div>`;
 }).join('');
 modal(`<h2>${T('Assessment schemas')}</h2><p class="small">${T('An assessment schema defines typed manual appraisal fields. Used schemas are protected against unintentional modification.')}</p><div style="max-height:58vh;overflow:auto">${schemas||'<p class="small">'+T('No saved schemas yet.')+'</p>'}</div><div class="toolbar"><button class="btn" onclick="rhEvalToggleArchived()">${rhEvalShowArchived?T('Hide archived schemas'):T('Show archived schemas')}</button><button class="btn primary" onclick="rhEvalSchemaEditor(false)">${T('Create clinical default')}</button><button class="btn" onclick="rhEvalSchemaEditor(true)">${T('Create custom schema')}</button><button class="btn" onclick="closeModal()">${T('Close')}</button></div>`);}
async function rhEvalDeleteSchema(id){const s=rhEvalSchemas.find(x=>x.id===id);if(!s||s.archived)return;const used=rhEvalAssessments.some(a=>a.schema_id===id),T=rhEvalT;
 if(!confirm(T(used?'Archive schema? Existing assessments and field definitions will be preserved.':'Delete unused schema?')))return;
 try{const response=await fetch('/api/evaluation/schemas/'+encodeURIComponent(id),{method:'DELETE'});const body=await response.json();if(!response.ok)throw Error(body.error||'HTTP '+response.status);
 await rhEvalRefresh();rhEvalSchemaDialog();notify(T(body.action==='archived'?'Schema archived; existing assessments preserved.':'Schema removed.'));
 }catch(e){notify(e.message);}}
async function rhEvalReactivateSchema(id){
 const s=rhEvalSchemas.find(x=>x.id===id);if(!s||!s.archived)return;
 const T=rhEvalT;if(!confirm(T('Reactivate archived schema without modifying existing reviews?')))return;
 try{const res=await fetch('/api/evaluation/schemas/'+encodeURIComponent(id)+'/reactivate',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
 const body=await res.json();if(!res.ok)throw Error(body.error||'HTTP '+res.status);
 await rhEvalRefresh();rhEvalSchemaDialog();notify(T('Schema reactivated.'));
 }catch(e){notify(e.message);}
}
function rhEvalSchemaEditor(custom){const T=rhEvalT;rhEvalSchemaDraft=JSON.parse(JSON.stringify(custom?[{key:'question',label:'Appraisal question',type:'text',required:true}]:rhEvalDefaultFields));
 modal(`<h2>${T('Create assessment schema')}</h2><div class="field"><label>${T('Name')}</label><input class="input" id="rh-eval-schema-name" maxlength="120" value="${esc(T(custom?'Custom research appraisal':'Clinical literature appraisal'))}"></div><p class="small">${T('Use the original choice values in stored data; translations are display-only.')}</p><div id="rh-eval-schema-rows" style="max-height:54vh;overflow:auto"></div><p class="small" id="rh-eval-schema-error" role="alert"></p><div class="toolbar"><button class="btn" onclick="rhEvalAddField()">+ ${T('Add field')}</button><button class="btn primary" onclick="rhEvalSaveSchema()">${T('Save schema')}</button><button class="btn" onclick="rhEvalSchemaDialog()">${T('Cancel')}</button></div>`);
 rhEvalRenderSchemaFields();}
function rhEvalSyncSchemaFields(){document.querySelectorAll('[data-schema-row]').forEach(row=>{
 const ix=Number(row.dataset.schemaRow),f=rhEvalSchemaDraft[ix];if(!f)return;
 f.key=row.querySelector('[data-part="key"]').value.trim();f.label=row.querySelector('[data-part="label"]').value.trim();f.type=row.querySelector('[data-part="type"]').value;f.required=row.querySelector('[data-part="required"]').checked;
 f.options=row.querySelector('[data-part="options"]').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 });}
function rhEvalRenderSchemaFields(){const T=rhEvalT,root=document.getElementById('rh-eval-schema-rows');if(!root)return;
 root.innerHTML=rhEvalSchemaDraft.map((f,i)=>`<div class="panel section" data-schema-row="${i}" style="padding:12px;margin:8px 0"><div class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap"><div style="flex:2;min-width:140px"><label class="small">${T('Field label')}</label><input class="input" data-part="label" maxlength="120" value="${esc(f.label)}"></div><div style="flex:1;min-width:120px"><label class="small">${T('Technical key')}</label><input class="input" data-part="key" maxlength="64" value="${esc(f.key)}"></div><div style="flex:1;min-width:120px"><label class="small">${T('Type')}</label><select class="input" data-part="type" onchange="rhEvalSchemaTypeChanged(${i})">${[['text','Text'],['choice','Selection'],['number','Number'],['date','Date'],['boolean','Yes/No']].map(([value,label])=>`<option value="${value}" ${value===f.type?'selected':''}>${T(label)}</option>`).join('')}</select></div></div><div class="field" style="margin-top:8px"><label class="small">${T('Options (one per line)')}</label><textarea class="input" rows="2" data-part="options" ${f.type==='choice'?'':'disabled'}>${esc((f.options||[]).join('\n'))}</textarea></div><div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><label><input type="checkbox" data-part="required" ${f.required?'checked':''}> ${T('Required')}</label><div class="toolbar" style="margin:0"><button type="button" class="btn" onclick="rhEvalShiftField(${i},-1)" ${i===0?'disabled':''} title="${T('Move up')}">↑</button><button type="button" class="btn" onclick="rhEvalShiftField(${i},1)" ${i===rhEvalSchemaDraft.length-1?'disabled':''} title="${T('Move down')}">↓</button><button type="button" class="btn" onclick="rhEvalRemoveField(${i})">${T('Remove')}</button></div></div></div>`).join('');}
function rhEvalSchemaTypeChanged(ix){rhEvalSyncSchemaFields();rhEvalRenderSchemaFields();}
function rhEvalAddField(){rhEvalSyncSchemaFields();if(rhEvalSchemaDraft.length>=30)return;rhEvalSchemaDraft.push({key:'new_field_'+(rhEvalSchemaDraft.length+1),label:'',type:'text',required:false,options:[]});rhEvalRenderSchemaFields();}
function rhEvalRemoveField(ix){rhEvalSyncSchemaFields();rhEvalSchemaDraft.splice(ix,1);rhEvalRenderSchemaFields();}
function rhEvalShiftField(ix,dir){rhEvalSyncSchemaFields();const to=ix+dir;if(to<0||to>=rhEvalSchemaDraft.length)return;[rhEvalSchemaDraft[ix],rhEvalSchemaDraft[to]]=[rhEvalSchemaDraft[to],rhEvalSchemaDraft[ix]];rhEvalRenderSchemaFields();}
function rhEvalValidateDraft(fields){const seen=new Set();if(!fields.length)throw Error(rhEvalT('A schema requires at least one valid field.'));
 for(const f of fields){if(!/^[A-Za-z][A-Za-z0-9_]*$/.test(f.key)||seen.has(f.key))throw Error(rhEvalT('Duplicate or invalid technical key: ')+f.key);seen.add(f.key);if(!f.label)throw Error(rhEvalT('Field label')+': '+f.key);if(f.type==='choice'&&!f.options.length)throw Error(rhEvalT('Choice fields require options.'));}return fields;}
async function rhEvalSaveSchema(){try{rhEvalSyncSchemaFields();const name=document.getElementById('rh-eval-schema-name').value.trim(),fields=rhEvalValidateDraft(rhEvalSchemaDraft).map(f=>({...f,options:f.type==='choice'?f.options:[]}));await rhEvalRequest('/api/evaluation/schemas',{name,fields});closeModal();await rhEvalRefresh();notify(rhEvalT('Assessment schema saved.'));}catch(e){document.getElementById('rh-eval-schema-error').textContent=e.message;}}
function rhEvalOpenNew(){if(!rhEvalSchemas.some(s=>!s.archived)){rhEvalSchemaEditor(false);return;}
 const T=rhEvalT,options=refs.slice().sort((a,b)=>String(a.title).localeCompare(String(b.title))).map(r=>`<option value="${esc(r.id)}">${esc(r.title)} (${esc(r.year||'')})</option>`).join('');
 modal(`<h2>${T('New clinical assessment')}</h2><p class="small">${T('Assessments are manually entered and attributed to their evaluator.')}</p><div class="field"><label>${T('Reference')}</label><select class="input" id="eval-new-ref">${options}</select></div><div class="field"><label>${T('Schema')}</label><select class="input" id="eval-new-schema">${rhEvalSchemas.filter(s=>!s.archived).map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select></div><div class="field"><label>${T('Project')}</label><select class="input" id="eval-new-project"><option value="">${T('Without project')}</option>${rhEvalProjects.map(p=>`<option value="${esc(p.id)}" ${rhEvalFilter.project===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></div><div class="field"><label>${T('Evaluator')}</label><input class="input" id="eval-new-evaluator" maxlength="120" placeholder="${T('Name / initials')}"></div><div class="toolbar"><button class="btn primary" onclick="rhEvalStartNew()">${T('Continue')}</button><button class="btn" onclick="closeModal()">${T('Cancel')}</button></div>`);}
function rhEvalStartNew(){const ref_id=document.getElementById('eval-new-ref').value,schema_id=document.getElementById('eval-new-schema').value,evaluator=document.getElementById('eval-new-evaluator').value.trim();if(!evaluator){notify(rhEvalT('Please enter an evaluator.'));return;}rhEvalForm({ref_id,schema_id,evaluator,project_id:document.getElementById('eval-new-project').value,values:{}});}
function rhEvalOpenEdit(id){const a=rhEvalAssessments.find(x=>x.id===id);if(a)rhEvalForm(a);}
function rhEvalInput(field,value){const id='eval-field-'+field.key,v=value??'',T=rhEvalT,base=`id="${esc(id)}" data-eval-key="${esc(field.key)}" data-eval-type="${esc(field.type)}"`;
 if(field.type==='choice')return `<select class="input" ${base}><option value="">${T('Choose…')}</option>${(field.options||[]).map(o=>`<option value="${esc(o)}" ${o===v?'selected':''}>${esc(T(o))}</option>`).join('')}</select>`;
 if(field.type==='boolean')return `<select class="input" ${base}><option value="">${T('Not assessed')}</option><option value="true" ${v===true?'selected':''}>${T('Yes')}</option><option value="false" ${v===false?'selected':''}>${T('No')}</option></select>`;
 if(field.type==='text')return `<textarea class="input" rows="2" ${base}>${esc(v)}</textarea>`;
 return `<input class="input" ${base} type="${field.type==='date'?'date':'number'}" ${field.type==='number'?'step="any"':''} value="${esc(v)}">`;
}
function rhEvalForm(a){const schema=rhEvalSchemas.find(x=>x.id===a.schema_id),ref=refs.find(x=>x.id===a.ref_id),T=rhEvalT;if(!schema)return;
 modal(`<h2>${T(a.id?'Edit clinical assessment':'New clinical assessment')}</h2><p class="small"><strong>${esc(ref?.title||a.ref_id)}</strong><br>${T('Schema')}: ${esc(schema.name)} · ${T('Project')}: ${esc(rhEvalProjectLabel(a.project_id))} · ${T('Evaluator')}: ${esc(a.evaluator)}</p><p class="small">${T('Manual appraisal — not an automatically generated evidence claim')}</p><div style="max-height:58vh;overflow:auto">${schema.fields.map(f=>`<div class="field"><label>${esc(T(f.label))}${f.required?' *':''}</label>${rhEvalInput(f,a.values[f.key])}</div>`).join('')}</div><p class="small" id="rh-eval-error" role="alert"></p><div class="toolbar"><button class="btn primary" onclick="rhEvalSaveForm()">${T('Save assessment')}</button><button class="btn" onclick="closeModal()">${T('Cancel')}</button></div>`);
 window.rhEvalDraft={id:a.id||'',ref_id:a.ref_id,schema_id:a.schema_id,evaluator:a.evaluator,project_id:a.project_id||''};}
async function rhEvalSaveForm(){const draft=window.rhEvalDraft;if(!draft)return;const values={};document.querySelectorAll('[data-eval-key]').forEach(el=>{let v=el.value;if(el.dataset.evalType==='boolean')v=v===''?null:v==='true';else if(el.dataset.evalType==='number')v=v===''?null:Number(v);values[el.dataset.evalKey]=v===''?null:v;});try{await rhEvalRequest('/api/evaluation/assessments',{...draft,values});closeModal();await rhEvalRefresh();notify(rhEvalT('Clinical assessment saved in the local browser database.'));}catch(e){document.getElementById('rh-eval-error').textContent=e.message;}}
async function rhEvalDeleteAssessment(id){const a=rhEvalAssessments.find(x=>x.id===id);if(!a)return;if(!confirm(rhEvalT('Delete this clinical assessment? A local audit copy will be retained.')))return;
 try{const res=await fetch('/api/evaluation/assessments/'+encodeURIComponent(id),{method:'DELETE'});const body=await res.json();if(!res.ok)throw Error(body.error||'HTTP '+res.status);await rhEvalRefresh();notify(rhEvalT('Assessment deleted.'));}catch(e){notify(e.message);}}
function rhEvalDownload(filename,content,mime){const blob=new Blob([content],{type:mime}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=filename;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);}
async function rhEvalAuditExport(){try{const result=await rhEvalRequest('/api/evaluation/audit');rhEvalDownload('RefHub_Clinical_Audit.json',JSON.stringify(result.events,null,2),'application/json');}catch(e){notify(e.message);}}
function rhEvalComparisonGroups(){
 const groups=new Map();for(const a of rhEvalFiltered()){
  const key=(a.project_id||'')+'|'+a.ref_id+'|'+a.schema_id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(a);
 }
 return [...groups.values()].filter(items=>new Set(items.map(a=>a.evaluator)).size>=2);
}
function rhEvalComparisonRows(){const output=[];
 for(const items of rhEvalComparisonGroups()){
  const schema=rhEvalSchemas.find(s=>s.id===items[0].schema_id);
  for(const field of schema?.fields||[]){
   const values=items.map(a=>a.values?.[field.key]??null);
   const filled=values.filter(v=>v!==null&&v!=='');
   const canonical=filled.map(v=>JSON.stringify(v));
   const status=filled.length!==values.length?'Missing':new Set(canonical).size>1?'Different':'Same';
   output.push({project_id:items[0].project_id||'',ref_id:items[0].ref_id,schema_id:items[0].schema_id,field,status,ratings:items.map((a,i)=>({evaluator:a.evaluator,id:a.id,value:values[i]}))});
  }
 }
 return output;
}
function rhEvalCompare(){const T=rhEvalT,rows=rhEvalComparisonRows();
 const grouped=new Map();for(const row of rows){const key=(row.project_id||'')+'|'+row.ref_id+'|'+row.schema_id;if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(row);}
 const body=[...grouped.values()].map(group=>{const r=refs.find(x=>x.id===group[0].ref_id),s=rhEvalSchemas.find(x=>x.id===group[0].schema_id),ratings=group[0].ratings;
  return `<section class="panel section" style="padding:12px;margin:10px 0"><h3>${esc(r?.title||group[0].ref_id)}</h3><div class="small">${esc(s?.name||group[0].schema_id)} · ${esc(T('Project'))}: ${esc(rhEvalProjectLabel(group[0].project_id))}</div><div class="tablewrap"><table><thead><tr><th>${T('Field label')}</th>${ratings.map(a=>`<th>${esc(a.evaluator)}</th>`).join('')}<th>${T('Comparison status')}</th></tr></thead><tbody>${group.map(row=>`<tr><td>${esc(T(row.field.label))}</td>${row.ratings.map(a=>`<td style="overflow-wrap:anywhere">${esc(a.value===null?'—':typeof a.value==='boolean'?T(a.value?'Yes':'No'):T(String(a.value)))}</td>`).join('')}<td><strong>${esc(T(row.status))}</strong></td></tr>`).join('')}</tbody></table></div><div class="toolbar"><button class="btn primary" onclick="rhEvalConsensusDialog('${esc(group[0].project_id)}','${esc(group[0].ref_id)}','${esc(group[0].schema_id)}')">${T('Document consensus')}</button></div></section>`;
 }).join('');
 modal(`<h2>${T('Assessment comparison')}</h2><p class="small">${T('Independent ratings; differences are not an automatic consensus or evidence judgement.')}</p><div style="max-height:58vh;overflow:auto">${body||'<p class="small">'+T('No comparable assessments for current filter.')+'</p>'}</div><div class="toolbar"><button class="btn" onclick="rhEvalComparisonCSV()">${T('Download comparison CSV')}</button><button class="btn" onclick="closeModal()">${T('Close')}</button></div>`);
}
function rhEvalComparisonCSV(){const rows=rhEvalComparisonRows(),cols=['project_id','reference_id','schema_id','field_key','field_label','status','assessment_id','evaluator','value'];
 const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';const output=[cols,...rows.flatMap(row=>row.ratings.map(r=>[row.project_id,row.ref_id,row.schema_id,row.field.key,row.field.label,row.status,r.id,r.evaluator,r.value]))];
 rhEvalDownload('RefHub_Clinical_Comparison.csv','\uFEFF'+output.map(r=>r.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8');
}
function rhEvalConsensusOverview(){const T=rhEvalT,visible=rhEvalConsensuses.filter(c=>!rhEvalFilter.project||(rhEvalFilter.project==='__unassigned__'?!c.project_id:c.project_id===rhEvalFilter.project));
 const table=visible.length?`<div class="tablewrap"><table><thead><tr>${['Project','Reference','Schema','Decision','Resolved by','Rationale','Updated'].map(x=>`<th>${esc(T(x))}</th>`).join('')}</tr></thead><tbody>${visible.map(c=>{const r=refs.find(x=>x.id===c.ref_id),sch=rhEvalSchemas.find(x=>x.id===c.schema_id);return `<tr><td>${esc(rhEvalProjectLabel(c.project_id))}</td><td>${esc(r?.title||c.ref_id)}</td><td>${esc(sch?.name||c.schema_id)}</td><td>${esc(T(c.decision))}</td><td>${esc(c.resolved_by)}</td><td style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(c.rationale)}</td><td>${esc(c.updated_at)}</td></tr>`;}).join('')}</tbody></table></div>`:`<p class="small">${T('No consensus decisions recorded.')}</p>`;
 modal(`<h2>${T('Consensus decisions')}</h2>${table}<div class="toolbar"><button class="btn" onclick="rhEvalDownloadConsensus()">${T('Download consensus JSON')}</button><button class="btn" onclick="rhEvalDownloadConsensusHistory()">${T('Download consensus history')}</button><button class="btn" onclick="closeModal()">${T('Close')}</button></div>`);
}
function rhEvalDownloadConsensus(){rhEvalDownload('RefHub_Clinical_Consensus.json',JSON.stringify(rhEvalConsensuses,null,2),'application/json;charset=utf-8');}
async function rhEvalDownloadConsensusHistory(){try{const result=await rhEvalRequest('/api/evaluation/consensus/history');rhEvalDownload('RefHub_Clinical_Consensus_History.json',JSON.stringify(result.events||[],null,2),'application/json;charset=utf-8');}catch(e){notify(e.message);}}
function rhEvalConsensusDialog(project_id,ref_id,schema_id){const T=rhEvalT,existing=rhEvalConsensuses.find(c=>c.project_id===project_id&&c.ref_id===ref_id&&c.schema_id===schema_id);
 const ref=refs.find(r=>r.id===ref_id);window.rhEvalConsensusDraft={project_id,ref_id,schema_id};
 modal(`<h2>${T('Document consensus')}</h2><p class="small">${esc(ref?.title||ref_id)} · ${esc(rhEvalProjectLabel(project_id))}</p><p class="small">${T('Manual resolution only — no automatic consensus.')}</p><div class="field"><label>${T('Decision')}</label><select class="input" id="rh-cons-decision">${rhEvalOpts(['Include','Exclude','Unclear'],existing?.decision)}</select></div><div class="field"><label>${T('Resolved by')}</label><input class="input" id="rh-cons-reviewer" maxlength="120" value="${esc(existing?.resolved_by||'')}"></div><div class="field"><label>${T('Rationale')}</label><textarea class="input" id="rh-cons-rationale" rows="4">${esc(existing?.rationale||'')}</textarea></div><p class="small">${T('Previous consensus decisions are retained in the local history when revised.')}</p><div class="toolbar"><button class="btn primary" onclick="rhEvalSaveConsensus()">${T('Save consensus')}</button><button class="btn" onclick="closeModal()">${T('Cancel')}</button></div>`);
 const el=document.getElementById('rh-cons-decision');if(existing)el.value=existing.decision;}
async function rhEvalSaveConsensus(){const a=window.rhEvalConsensusDraft;if(!a)return;try{await rhEvalRequest('/api/evaluation/consensus',{...a,decision:document.getElementById('rh-cons-decision').value,resolved_by:document.getElementById('rh-cons-reviewer').value,rationale:document.getElementById('rh-cons-rationale').value});closeModal();await rhEvalRefresh();notify(rhEvalT('Consensus saved.'));}catch(e){notify(e.message);}}
/* v0.16.6 — read-only, project-scoped appraisal summary and audit-friendly exports. */
let rhEvalCurrentReport=null;
async function rhEvalProjectReport(){
 const T=rhEvalT;try{
  const pid=rhEvalFilter.project||'';
  const url='/api/evaluation/report'+(pid?'?project_id='+encodeURIComponent(pid==='__unassigned__'?'':pid):'');
  const res=await rhEvalRequest(url);
  rhEvalCurrentReport=res;
  const sm=res.summary,counts=[['Distinct references',sm.references],['Assessment groups',sm.assessment_groups],['Independent assessments',sm.assessments],['Comparable groups',sm.comparable_groups],['Open consensus',sm.consensus_pending],['Documented consensus',sm.consensus_documented],['Consensus requires review',sm.consensus_needs_review]];
  const cells=counts.map(([label,val])=>`<div class="panel" style="padding:12px;min-width:120px;flex:1"><div class="small">${esc(T(label))}</div><strong style="font-size:23px">${Number(val)}</strong></div>`).join('');
  const data=res.groups||[];
  const rows=data.map(g=>`<tr><td>${esc(g.project_name)}</td><td>${esc(g.reference_title)}</td><td>${esc(g.schema_name)}</td><td>${g.assessment_count} / ${g.reviewer_count}</td><td>${esc((g.differing_fields||[]).join(', ')||'—')}</td><td>${esc(g.consensus?T(g.consensus.decision)+(g.consensus.needs_review?' · '+T('Needs review'):''):T(g.comparison_ready?'Pending':'Not comparable'))}</td></tr>`).join('');
  modal(`<div class="rh-clinical-report-header"><h2 id="rh-report-heading">${esc(T('Project evaluation overview'))}</h2><p class="small">${esc(T('The figures are descriptive, based on manually entered reviews and do not represent clinical evidence grades.'))}</p><div class="rh-clinical-report-stats">${cells}</div></div><div class="tablewrap rh-clinical-report-table" tabindex="0" role="region" aria-label="${esc(T('Project evaluation overview'))}"><table><thead><tr>${['Project','Reference','Schema','Independent assessments','Different fields','Decision status'].map(v=>`<th>${esc(T(v))}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>${rows?'':`<p class="small">${esc(T('No assessments in this project.'))}</p>`}</div><div class="toolbar rh-clinical-report-actions"><button class="btn primary" onclick="rhEvalProjectReportHTML()">${esc(T('Download project report HTML'))}</button><button class="btn" onclick="rhEvalProjectReportCSV()">${esc(T('Download project summary CSV'))}</button><button class="btn" onclick="rhEvalProjectReportDetailsCSV()">${esc(T('Download project details CSV'))}</button><button class="btn" onclick="closeModal()">${esc(T('Close'))}</button></div>`);
  document.querySelector('#modalroot .modal')?.classList.add('rh-clinical-report-modal');
 }catch(e){notify(e.message);}
}
function rhEvalProjectReportCSV(){const report=rhEvalCurrentReport;if(!report)return;const cols=['project_id','project','reference_id','reference_title','schema_id','schema','assessment_count','reviewer_count','comparison_ready','differing_fields','consensus_decision','consensus_by','consensus_rationale','consensus_needs_review','assessment_ids'];
 const data=(report.groups||[]).map(g=>[g.project_id,g.project_name,g.ref_id,g.reference_title,g.schema_id,g.schema_name,g.assessment_count,g.reviewer_count,g.comparison_ready,(g.differing_fields||[]).join('; '),g.consensus?.decision||'',g.consensus?.resolved_by||'',g.consensus?.rationale||'',g.consensus?.needs_review||false,g.assessments.map(a=>a.id).join('; ')]);
 const csv=[cols,...data].map(line=>line.map(v=>{let str=String(v??'');if(/^\s*[=+@-]/.test(str))str="'"+str;return '"'+str.replaceAll('"','""')+'"';}).join(',')).join('\r\n');
 rhEvalDownload('RefHub_Clinical_Project_Report.csv','\uFEFF'+csv,'text/csv;charset=utf-8');}
function rhEvalCsvCell(v){
 let value=v===undefined||v===null?'':typeof v==='object'?JSON.stringify(v):String(v);
 // Mitigate spreadsheet formula injection in exported text fields while preserving numeric values.
 if(/^\s*[=+@-]/.test(value) && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()))value="'"+value;
 return '"'+value.replaceAll('"','""')+'"';
}
function rhEvalProjectReportDetailsCSV(){
 const report=rhEvalCurrentReport;if(!report)return;
 const groups=report.groups||[];
 const fields=[...new Set(groups.flatMap(g=>(g.assessments||[]).flatMap(a=>Object.keys(a.values||{}))))].sort();
 const cols=['project_id','project','reference_id','reference_title','schema_id','schema','assessment_id','evaluator','created_at','updated_at',
 'comparison_ready','differing_fields','consensus_decision','consensus_by','consensus_rationale','consensus_needs_review',...fields.map(k=>'field_'+k)];
 const rows=groups.flatMap(g=>(g.assessments||[]).map(a=>[
  g.project_id,g.project_name,g.ref_id,g.reference_title,g.schema_id,g.schema_name,a.id,a.evaluator,
  a.created_at||'',a.updated_at||'',g.comparison_ready,(g.differing_fields||[]).join('; '),
  g.consensus?.decision||'',g.consensus?.resolved_by||'',g.consensus?.rationale||'',g.consensus?.needs_review||false,
  ...fields.map(k=>a.values?.[k]??'')]));
 const csv='\uFEFF'+[cols,...rows].map(row=>row.map(rhEvalCsvCell).join(',')).join('\r\n');
 rhEvalDownload('RefHub_Clinical_Project_Details.csv',csv,'text/csv;charset=utf-8');
}
function rhEvalProjectReportHTML(){const report=rhEvalCurrentReport;if(!report)return;const T=rhEvalT,sm=report.summary;const f=v=>esc(String(v??''));const cells=[['Distinct references',sm.references],['Independent assessments',sm.assessments],['Comparable groups',sm.comparable_groups],['Open consensus',sm.consensus_pending],['Documented consensus',sm.consensus_documented],['Consensus requires review',sm.consensus_needs_review]].map(([label,v])=>`<li><strong>${f(T(label))}:</strong> ${Number(v)}</li>`).join('');
 const sections=(report.groups||[]).map(g=>`<section><h2>${f(g.reference_title)}</h2><p><strong>${f(T('Project'))}:</strong> ${f(g.project_name)} · <strong>${f(T('Schema'))}:</strong> ${f(g.schema_name)}</p><p><strong>${f(T('Reviewers'))}:</strong> ${f(g.assessments.map(a=>a.evaluator).join(', '))} · <strong>${f(T('Different fields'))}:</strong> ${f((g.differing_fields||[]).join(', ')||'—')}</p><p><strong>${f(T('Decision status'))}:</strong> ${f(g.consensus?T(g.consensus.decision)+(g.consensus.needs_review?' · '+T('Needs review'):''):T(g.comparison_ready?'Pending':'Not comparable'))}</p>${g.consensus?`<p><strong>${f(T('Resolved by'))}:</strong> ${f(g.consensus.resolved_by)} · <strong>${f(T('Rationale'))}:</strong> ${f(g.consensus.rationale)}</p>`:''}<table><thead><tr><th>${f(T('Evaluator'))}</th><th>${f(T('Last updated'))}</th><th>${f(T('Field value'))}</th></tr></thead><tbody>${g.assessments.map(a=>`<tr><td>${f(a.evaluator)}</td><td>${f(a.updated_at)}</td><td>${f(Object.entries(a.values||{}).map(([k,v])=>k+': '+String(v??'—')).join(' | '))}</td></tr>`).join('')}</tbody></table></section>`).join('');
 const lang=rhUiPrefs.language==='de'?'de':'en';const html=`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${f(T('Project evaluation overview'))}</title><style>body{font:12pt/1.5 Arial,sans-serif;max-width:980px;margin:35px auto;color:#222}h1{font-size:22pt}h2{font-size:15pt}section{border-top:1px solid #bbb;padding:14px 0;break-inside:avoid}table{border-collapse:collapse;width:100%;font-size:9pt}th,td{border:1px solid #bbb;padding:6px;vertical-align:top;overflow-wrap:anywhere}p{overflow-wrap:anywhere}@media print{body{margin:0}}</style></head><body><h1>${f(T('Project evaluation overview'))}</h1><p>${f(report.generated_at)}</p><p>${f(T('The figures are descriptive, based on manually entered reviews and do not represent clinical evidence grades.'))}</p><ul>${cells}</ul>${sections}</body></html>`;
 rhEvalDownload('RefHub_Clinical_Project_Report.html',html,'text/html;charset=utf-8');}

function rhEvalReport(){const T=rhEvalT,filtered=rhEvalFiltered(),date=new Date().toLocaleString(rhUiPrefs.language==='de'?'de-DE':'en-GB');const entries=filtered.map(a=>{const r=refs.find(x=>x.id===a.ref_id),schema=rhEvalSchemas.find(s=>s.id===a.schema_id);return `<section><h2>${esc(r?.title||a.ref_id)}</h2><p><strong>${esc(T('Schema'))}:</strong> ${esc(schema?.name||a.schema_id)} · <strong>${esc(T('Project'))}:</strong> ${esc(rhEvalProjectLabel(a.project_id))} · <strong>${esc(T('Evaluator'))}:</strong> ${esc(a.evaluator)} · <strong>${esc(T('Last updated'))}:</strong> ${esc(a.updated_at)}</p><dl>${(schema?.fields||[]).map(f=>`<dt>${esc(T(f.label))}</dt><dd>${esc(a.values?.[f.key]===null||a.values?.[f.key]===undefined?'—':typeof a.values[f.key]==='boolean'?T(a.values[f.key]?'Yes':'No'):T(String(a.values[f.key])))}</dd>`).join('')}</dl></section>`;}).join('');const doc=`<!doctype html><html lang="${rhUiPrefs.language==='de'?'de':'en'}"><head><meta charset="utf-8"><title>${esc(T('Assessment report'))}</title><style>body{font:12pt/1.5 Arial,sans-serif;max-width:900px;margin:35px auto;color:#222}h1{font-size:22pt}h2{font-size:15pt;margin-bottom:4px}section{border-top:1px solid #bbb;padding:15px 0;break-inside:avoid}dt{font-weight:bold;display:inline}dt:after{content:': '}dd{display:inline;margin:0}dd:after{content:'';display:block;margin-bottom:5px}p{color:#444} @media print{body{margin:0}}</style></head><body><h1>${esc(T('Assessment report'))}</h1><p>${esc(T('Generated'))}: ${esc(date)} · ${esc(T('Number of assessments'))}: ${filtered.length}</p>${entries}</body></html>`;rhEvalDownload('RefHub_Clinical_Report.html',doc,'text/html;charset=utf-8');}
function rhEvalExport(type){const rows=rhEvalFiltered().map(a=>{const r=refs.find(x=>x.id===a.ref_id),s=rhEvalSchemas.find(x=>x.id===a.schema_id);return {reference_id:a.ref_id,reference_title:r?.title||'',schema:s?.name||'',project:rhEvalProjectLabel(a.project_id),evaluator:a.evaluator,created_at:a.created_at,updated_at:a.updated_at,source:a.source,...a.values};});
 let content,mime,ext;if(type==='json'){content=JSON.stringify(rows,null,2);mime='application/json';ext='json';}
 else {const cols=[...new Set(rows.flatMap(r=>Object.keys(r)))];const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';content='\uFEFF'+[cols.map(quote).join(','),...rows.map(r=>cols.map(c=>quote(r[c])).join(','))].join('\r\n');mime='text/csv;charset=utf-8';ext='csv';}
 const blob=new Blob([content],{type:mime}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='RefHub_Clinical_Evaluations.'+ext;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);}