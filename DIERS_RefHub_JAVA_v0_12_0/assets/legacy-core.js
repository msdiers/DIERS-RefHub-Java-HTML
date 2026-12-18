const seed=[];
let refs=load('refhub_refs_v1',[]),groups=load('refhub_groups_v1',['Klinische Bewertung','Ganganalyse','Validierungsstudien','Prothesenversorgung']);let groupSets=load('refhub_group_sets_v1',[]);let smartGroups=[],smartLoadError='';let combinationGroups=[],comboLoadError='';let activeComboId='';let activeSmartId='';let view='library',activeGroup='',selected='',query='',checked=new Set(),researchPlatform='PubMed',researchQuery='',exportFields=['authors','year','title','journal','doi'];var rhSelectedTemplate='default';function load(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}let rhFieldTemplates=rhNormalizeTemplates(load('refhub_field_templates_v1',[])),rhTagFilter='',rhReadFilter='',rhCustomFilterKey='',rhCustomFilterValue='';let rhDbReady=false,rhDbPending=false,rhDbInFlight=false,rhDbError='',rhDbTimer=null;
function rhStorageIndicator(){let x=document.getElementById('dbState');if(x)x.textContent=!rhDbReady?'Datenbank: Einrichtung':rhDbError?'IndexedDB: Fehler – '+rhDbError:'IndexedDB: aktiv'+(rhDbPending||rhDbInFlight?' · speichert …':' · gespeichert')}
function persist(){
  localStorage.setItem('refhub_refs_v1',JSON.stringify(refs));
  localStorage.setItem('refhub_groups_v1',JSON.stringify(groups));localStorage.setItem('refhub_group_sets_v1',JSON.stringify(groupSets));
  localStorage.setItem('refhub_field_templates_v1',JSON.stringify(rhFieldTemplates));
  if(!rhDbReady)return;
  rhDbPending=true;rhStorageIndicator();
  clearTimeout(rhDbTimer);rhDbTimer=setTimeout(rhCommitDb,120);
}
async function rhCommitDb(){
 if(!rhDbReady||!rhDbPending||rhDbInFlight)return;
 rhDbPending=false;rhDbInFlight=true;rhStorageIndicator();
 let body=JSON.stringify({refs,groups,groupSets,fieldTemplates:rhFieldTemplates,nextSequence:Number(localStorage.getItem('refhub_seq_next_v1'))||1,baseRevision:window.RefHubPwa.revision});
 try{let response=await fetch('/api/library/save',{method:'POST',headers:{'Content-Type':'application/json'},body});let json=await response.json();if(!response.ok)throw Error(json.error||'HTTP '+response.status);rhDbError=''}
 catch(ex){rhDbError=ex.message;rhDbPending=true;}
 finally{rhDbInFlight=false;rhStorageIndicator();if(rhDbPending&&!rhDbError)setTimeout(rhCommitDb,100)}
}
async function rhBootDatabase(){
 try{
  let resp=await fetch('/api/library',{cache:'no-store'});if(!resp.ok)throw Error('HTTP '+resp.status);
  let data=await resp.json();
  if(!data.initialized){
    // Explicit one-time migration: existing browser library or shipped demo seed.
    const accept=confirm('DIERS RefHub PWA v0.12.0: Lokale IndexedDB-Datenbank erstmals einrichten?\n\nDie vorhandene Browserbibliothek ('+refs.length+' Referenzen) wird einmalig übernommen. Bereits archivierte PDFs bleiben erhalten.');
    if(!accept){rhDbError='Einrichtung nicht bestätigt';rhStorageIndicator();return}
    resp=await fetch('/api/library/initialize',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refs,groups,groupSets,fieldTemplates:rhFieldTemplates,nextSequence:Number(localStorage.getItem('refhub_seq_next_v1'))||1,baseRevision:window.RefHubPwa.revision})});
    data=await resp.json();if(!resp.ok)throw Error(data.error||'Initialisierung fehlgeschlagen');
  }else{
    refs=data.refs.map(rhNormalizeRecord);groups=data.groups;groupSets=rhValidGroupSets(data.groupSets||[],groups);localStorage.setItem('refhub_group_sets_v1',JSON.stringify(groupSets));rhApplyRecoveredTemplates(data.fieldTemplates);localStorage.setItem('refhub_field_templates_v1',JSON.stringify(rhFieldTemplates));
    localStorage.setItem('refhub_seq_next_v1',String(data.nextSequence));
    localStorage.setItem('refhub_refs_v1',JSON.stringify(refs));localStorage.setItem('refhub_groups_v1',JSON.stringify(groups));localStorage.setItem('refhub_group_sets_v1',JSON.stringify(groupSets));
  }
  rhDbReady=true;rhDbError='';rhStorageIndicator();await rhLoadSmart();await rhLoadCombos();checked.clear();selected=refs[0]?.id||'';render();
 }catch(ex){rhDbError=ex.message;rhStorageIndicator();alert('IndexedDB-Datenbank konnte nicht geladen werden: '+ex.message+'\nBitte keine Änderungen vornehmen, bis die Verbindung wieder funktioniert.')}
}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}function notify(t){
 let root=document.getElementById('rh-toast-region');
 if(!root){root=document.createElement('div');root.id='rh-toast-region';root.setAttribute('aria-live','polite');document.body.appendChild(root)}
 const item=document.createElement('div');item.className='rh-toast';item.textContent=String(t);root.appendChild(item);
 const close=document.createElement('button');close.textContent='×';close.setAttribute('aria-label','Meldung schließen');close.onclick=()=>item.remove();item.appendChild(close);
 setTimeout(()=>item.remove(),/Fehler|fehlgeschlagen|ungültig|nicht|Konflikt/i.test(String(t))?12000:4500);
}function button(label,fn,primary=false){return `<button class="btn ${primary?'primary':''}" ${fn?`onclick="${fn}"`:''}>${label}</button>`}const RH_COLLAPSE_KEY='refhub_sidebar_collapsed_v1';
let rhCollapsedSections=(()=>{try{const v=JSON.parse(localStorage.getItem(RH_COLLAPSE_KEY)||'{}');return {manual:!!v.manual,smart:!!v.smart,combination:!!v.combination}}catch{return {manual:false,smart:false,combination:false}}})();
function rhToggleSection(section){if(!Object.prototype.hasOwnProperty.call(rhCollapsedSections,section))return;rhCollapsedSections[section]=!rhCollapsedSections[section];localStorage.setItem(RH_COLLAPSE_KEY,JSON.stringify(rhCollapsedSections));groupNav()}
function rhCollapseHeader(section,label,action){return `<div class="sidehead rh-side-heading" style="padding-top:18px"><button type="button" class="rh-collapse-toggle" data-collapse="${section}" aria-expanded="${!rhCollapsedSections[section]}">${rhCollapsedSections[section]?'▸':'▾'} ${label}</button>${action||''}</div>`}
// v0.16.6: Group Sets are hierarchy metadata, not duplicates of bibliographic records.
function rhValidGroupSets(input,validGroups=groups){
 if(!Array.isArray(input))return [];
 const seen=new Set(),out=[];
 for(const x of input){if(!x||typeof x!=='object')continue;
  const name=String(x.name||'').trim();const id=String(x.id||'').trim();
  if(!id||!name||name.length>100||seen.has(id))continue;
  seen.add(id);out.push({id,name,groups:[...new Set((Array.isArray(x.groups)?x.groups:[]).filter(g=>validGroups.includes(g)))]});
 }
 return out.slice(0,150);
}
function rhSetNameForGroup(g){return groupSets.find(x=>x.groups.includes(g))?.id||''}
function rhEditGroupSets(){const opts=groupSets.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');modal(`<h2>Group Sets verwalten</h2><p class="sub">Ein Group Set ordnet bestehende Gruppen in einer Hierarchie. Referenzen bleiben unverändert.</p><label>Neues Group Set</label><input id="rh-set-new" class="input" maxlength="100" placeholder="z. B. Klinische Studien"><div class="toolbar"><button class="btn primary" onclick="rhCreateSet()">Group Set erstellen</button></div><label>Bestehendes Group Set</label><select id="rh-set-existing" class="input"><option value="">Bitte wählen</option>${opts}</select><div class="toolbar"><button class="btn" onclick="rhRenameSet()">Umbenennen</button><button class="btn" onclick="rhDeleteSet()">Auflösen</button><button class="btn" onclick="closeModal()">Schließen</button></div>`)}
function rhCreateSet(){const name=document.getElementById('rh-set-new')?.value.trim();if(!name||groupSets.some(x=>x.name.toLowerCase()===name.toLowerCase())){notify('Bitte einen eindeutigen Namen eingeben.');return}groupSets.push({id:'set-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),name,groups:[]});persist();rhEditGroupSets();groupNav()}
function rhRenameSet(){const id=document.getElementById('rh-set-existing')?.value,x=groupSets.find(s=>s.id===id);if(!x)return;const name=prompt('Group Set umbenennen',x.name)?.trim();if(!name)return;if(groupSets.some(s=>s!==x&&s.name.toLowerCase()===name.toLowerCase())){notify('Name bereits vergeben.');return}x.name=name;persist();rhEditGroupSets();groupNav()}
function rhDeleteSet(){const id=document.getElementById('rh-set-existing')?.value,x=groupSets.find(s=>s.id===id);if(!x||!confirm('Group Set auflösen? Alle Gruppen und Referenzen bleiben erhalten.'))return;groupSets=groupSets.filter(s=>s!==x);persist();rhEditGroupSets();groupNav()}
function rhMoveGroupToSet(group,id){if(!groups.includes(group))return false;groupSets.forEach(s=>s.groups=s.groups.filter(g=>g!==group));const dest=groupSets.find(s=>s.id===id);if(dest)dest.groups.push(group);persist();groupNav();return true}
function rhSetGroupMenu(group){const current=rhSetNameForGroup(group);const opts=`<option value="">Ohne Group Set</option>`+groupSets.map(s=>`<option value="${esc(s.id)}" ${s.id===current?'selected':''}>${esc(s.name)}</option>`).join('');modal(`<h2>Gruppe organisieren</h2><p class="sub">${esc(group)}</p><label>Group Set</label><select id="rh-group-set-choice" class="input">${opts}</select><div class="toolbar"><button class="btn primary" onclick="rhMoveGroupToSet(${JSON.stringify(group).replaceAll('\"','&quot;')},document.getElementById('rh-group-set-choice').value);closeModal()">Zuordnen</button><button class="btn" onclick="rhRenameGroup(${JSON.stringify(group).replaceAll('\"','&quot;')})">Umbenennen</button><button class="btn" onclick="rhDuplicateGroup(${JSON.stringify(group).replaceAll('\"','&quot;')})">Duplizieren</button><button class="btn" onclick="rhDeleteGroup(${JSON.stringify(group).replaceAll('\"','&quot;')})">Löschen</button></div>`)}
function rhRenameGroup(old){if(combinationGroups.some(c=>(c.definition?.sources||[]).some(s=>s.type==='manual'&&s.id===old))){notify('Die Gruppe ist Quelle einer Combination Group. Bitte diese zuerst bearbeiten.');return}const name=prompt('Gruppe umbenennen',old)?.trim();if(!name||name===old)return;if(groups.some(g=>g.toLowerCase()===name.toLowerCase())||smartGroups.some(g=>g.name===name)||combinationGroups.some(g=>g.name===name)){notify('Gruppenname bereits vergeben.');return}groups[groups.indexOf(old)]=name;refs.forEach(r=>{r.group=(r.group||[]).map(g=>g===old?name:g)});groupSets.forEach(s=>s.groups=s.groups.map(g=>g===old?name:g));activeGroup=activeGroup===old?name:activeGroup;persist();closeModal();render()}
function rhDuplicateGroup(old){const name=prompt('Name der Gruppenkopie',old+' – Kopie')?.trim();if(!name)return;if(groups.some(g=>g.toLowerCase()===name.toLowerCase())||smartGroups.some(s=>s.name.toLowerCase()===name.toLowerCase())||combinationGroups.some(s=>s.name.toLowerCase()===name.toLowerCase())){notify('Gruppenname bereits vergeben.');return}groups.push(name);refs.forEach(r=>{if((r.group||[]).includes(old)&&!r.group.includes(name))r.group.push(name)});const set=groupSets.find(s=>s.groups.includes(old));if(set)set.groups.push(name);persist();closeModal();showGroup(name)}
function rhDeleteGroup(group){if(combinationGroups.some(c=>(c.definition?.sources||[]).some(s=>s.type==='manual'&&s.id===group))){notify('Die Gruppe wird in einer Combination Group verwendet und kann zunächst nicht gelöscht werden.');return}if(!confirm('Gruppe '+group+' löschen? Die Referenzen bleiben erhalten.'))return;groups=groups.filter(g=>g!==group);refs.forEach(r=>r.group=(r.group||[]).filter(g=>g!==group));groupSets.forEach(s=>s.groups=s.groups.filter(g=>g!==group));persist();closeModal();nav('library')}
function rhRemoveFromGroup(group,ids){
 if(!groups.includes(group)||!Array.isArray(ids)||!ids.length)return 0;
 const idsSet=new Set(ids.map(String));let changed=0;
 refs.forEach(r=>{if(!idsSet.has(String(r.id))||!(r.group||[]).includes(group))return;
   r.group=r.group.filter(g=>g!==group);changed++});
 return changed;
}
function rhRemoveSelectedFromCurrentGroup(){
 if(view!=='group'||!groups.includes(activeGroup)||!checked.size){notify('Bitte eine Gruppe öffnen und Referenzen auswählen.');return;}
 const group=activeGroup,ids=[...checked].filter(id=>refs.some(r=>String(r.id)===String(id)&&(r.group||[]).includes(group)));
 if(!ids.length){notify('Keine ausgewählte Referenz gehört zu dieser Gruppe.');return;}
 if(!confirm(ids.length+' Referenz(en) aus „'+group+'“ entfernen? Die Bibliothek und andere Gruppen bleiben unverändert.'))return;
 const changed=rhRemoveFromGroup(group,ids);
 if(!changed)return;
 checked.clear();persist();render();notify(changed+' Referenz(en) aus der Gruppe entfernt.');
}
function rhGroupDrop(event,group){event.preventDefault();const ids=(event.dataTransfer?.getData('application/x-refhub-ids')||'').split(',').filter(Boolean);if(!ids.length||!groups.includes(group))return;refs.filter(r=>ids.includes(r.id)).forEach(r=>{if(!r.group.includes(group))r.group.push(group)});persist();render();notify(ids.length+' Referenz(en) zugeordnet.')}
function rhGroupSetDrop(event,id){event.preventDefault();const group=event.dataTransfer?.getData('application/x-refhub-group');if(group)rhMoveGroupToSet(group,id)}
function groupNav(){
 const rhGroupItem=g=>`<div class="rh-nav-group"><button draggable="true" ondragstart="event.dataTransfer.setData('application/x-refhub-group',this.dataset.group)" ondragover="event.preventDefault()" ondrop="rhGroupDrop(event,this.dataset.group)" class="sitem gitem ${view==='group'&&activeGroup===g?'active':''}" data-group="${esc(g)}" title="${esc(g)}" aria-label="${esc(g)}"><span class="rh-groupicon rh-manual" aria-hidden="true"><svg class="rh-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></span><span class="rh-group-label">${esc(g)}</span><span class="count">${refs.filter(r=>(r.group||[]).includes(g)).length}</span></button><button type="button" class="rh-group-menu" title="Gruppe verwalten" onclick="rhSetGroupMenu(${JSON.stringify(g).replaceAll('\"','&quot;')})"><svg class="rh-icon-svg" style="width:17px;height:17px" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg></button></div>`;
 const loose=groups.filter(g=>!rhSetNameForGroup(g)).map(rhGroupItem).join('');
 const manual=groupSets.map(s=>`<div class="rh-set" ondragover="event.preventDefault()" ondrop="rhGroupSetDrop(event,${JSON.stringify(s.id).replaceAll('\"','&quot;')})"><div class="rh-set-title"><svg class="rh-icon-svg" style="display:inline-block;width:15px;height:15px;vertical-align:-3px;margin-right:6px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 7h7l2 2h9v10H3z"/><path d="M3 9V5h7l2 2"/></svg><span class="rh-group-label" title="${esc(s.name)}">${esc(s.name)}</span></div>${s.groups.filter(g=>groups.includes(g)).map(rhGroupItem).join('')}</div>`).join('')+loose;
 const smart=smartGroups.map(g=>`<button class="sitem gitem ${view==='smart'&&activeSmartId===g.id?'active':''}" data-smart="${esc(g.id)}" title="${esc(g.name)}"><span class="rh-groupicon rh-smart" aria-hidden="true"><svg class="rh-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h8v5M3 7v12h9"/><path d="m17 14 3 0-2.5 3 0 3-2 1v-4l-2.5-3z"/></svg></span><span class="rh-group-label">${esc(g.name)}</span><span class="count">${refs.filter(r=>rhMatchesSmart(r,g.definition)).length}</span></button>`).join('');
 const combos=combinationGroups.map(g=>`<button class="sitem gitem ${view==='combination'&&activeComboId===g.id?'active':''}" data-combo="${esc(g.id)}" title="${esc(g.name)}"><span class="rh-groupicon rh-combo" aria-hidden="true"><svg class="rh-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="11" height="11" rx="2"/><rect x="10" y="9" width="11" height="11" rx="2"/></svg></span><span class="rh-group-label">${esc(g.name)}</span><span class="count">${refs.filter(r=>rhMatchesCombination(r,g.definition)).length}</span></button>`).join('');
 const manualHeader=document.querySelector('[data-collapse="manual"]');if(manualHeader){manualHeader.setAttribute('aria-expanded',String(!rhCollapsedSections.manual));manualHeader.textContent=(rhCollapsedSections.manual?'▸':'▾')+' GRUPPEN'}
 document.getElementById('groupnav').innerHTML=`<div class="${rhCollapsedSections.manual?'rh-groups-hidden':''}">${manual}</div>`+
 rhCollapseHeader('smart','SMART GROUPS','<button class="btn ghost" style="color:#90cff2;padding:0;margin-left:8px" onclick="rhSmartEditor()" title="Neue Smart Group">＋</button>')+
 `<div class="${rhCollapsedSections.smart?'rh-groups-hidden':''}">${smart}</div>`+
 rhCollapseHeader('combination','COMBINATION GROUPS','<button class="btn ghost" style="color:#90cff2;padding:0;margin-left:8px" onclick="rhComboEditor()" title="Neue Combination Group">＋</button>')+
 `<div class="${rhCollapsedSections.combination?'rh-groups-hidden':''}">${combos}</div>`;
 document.getElementById('totalCount').textContent=refs.length;
}
function showSmart(id){view='smart';activeGroup='';activeSmartId=id;checked.clear();render()}
function showCombo(id){view='combination';activeGroup='';activeComboId=id;checked.clear();render()}
function rhSortedBySequence(records){return records.slice().sort((a,b)=>{const na=Number(a.sequence),nb=Number(b.sequence),va=Number.isInteger(na)&&na>0,vb=Number.isInteger(nb)&&nb>0;if(va!==vb)return va?-1:1;if(va&&na!==nb)return na-nb;return String(a.title||'').localeCompare(String(b.title||''),'de')||String(a.id||'').localeCompare(String(b.id||''));})}
function rhFocusLibraryEntry(id){requestAnimationFrame(()=>{const row=Array.from(document.querySelectorAll('.library-row')).find(el=>el.dataset.refId===String(id));if(!row)return;row.scrollIntoView({block:'center',behavior:'auto'});row.focus({preventScroll:true});});}
function nav(v){view=v;activeGroup='';render()}function showGroup(g){view='group';activeGroup=g;render()}function rhClearLibrarySearch(){query='';render();const el=document.getElementById('libsearch');if(el)el.focus()}
// v0.14.3: visible filters, persistent field templates, bulk workflow and author normalization.
// v0.16.6: Field-specific filter inputs; existing free-text templates remain compatible.
// v0.16.6: Named template definitions migrate legacy string templates without changing reference data.
function rhNormalizeTemplates(input){
 if(!Array.isArray(input))return [];
 const out=[],seen=new Set();
 for(const item of input){
  const name=String(typeof item==='string'?item:item?.name||'').trim();
  if(!name||name.length>100||seen.has(name.toLocaleLowerCase()))continue;
  const rawType=typeof item==='string'?'text':item?.type;const type=['text','date','number','boolean','select'].includes(rawType)?rawType:'text';const def={type,options:Array.isArray(item?.options)?item.options.map(x=>String(x).trim()).filter(Boolean).slice(0,30):[]};
  const options=def.type==='select'?[...new Set(def.options)].slice(0,30):[];
  out.push({name,type:def.type,options});seen.add(name.toLocaleLowerCase());
  if(out.length>=100)break;
 }
 return out.sort((a,b)=>a.name.localeCompare(b.name,'de'));
}
// Legacy templates carried a name only; recover a unanimous type from reference data.
// Ambiguous historical definitions are left untouched and explicitly reported.
function rhRecoverTemplateTypes(templates,records){
 const result=rhNormalizeTemplates(templates),ambiguous=[];
 for(const t of result){
  const legacy=templates.some(x=>(typeof x==='string'?x:x?.name)?.toLocaleLowerCase?.()===t.name.toLocaleLowerCase() && (typeof x==='string'||!x.type));
  const observed=records.filter(r=>Object.keys(r.customFields||{}).some(k=>k.toLocaleLowerCase()===t.name.toLocaleLowerCase())).map(r=>{
   const k=Object.keys(r.customFields).find(k=>k.toLocaleLowerCase()===t.name.toLocaleLowerCase());
   return rhCustomDef(r.customFieldTypes?.[k]||'text');
  });
  const kinds=[...new Set(observed.map(o=>o.type))];
  if(kinds.length>1){ambiguous.push(t.name);continue}
  if(kinds.length===1&&(legacy||t.type==='text'&&kinds[0]!=='text')){
   // Preserve old definition when there is no reliable structured evidence.
   t.type=kinds[0];t.options=t.type==='select'?[...new Set(observed.flatMap(o=>o.options||[]))]:[];
  }
 }
 return {templates:result,ambiguous};
}
function rhApplyRecoveredTemplates(raw){
 const x=rhRecoverTemplateTypes(raw,refs);rhFieldTemplates=x.templates;
 if(x.ambiguous.length)notify('Feldvorlagen mit widersprüchlichen Typen bitte manuell prüfen: '+x.ambiguous.join(', '));
}
function rhTemplateFor(key){return rhFieldTemplates.find(x=>x.name.toLocaleLowerCase()===String(key).toLocaleLowerCase())||null}
function rhTemplateConflictItems(name,type,options){
 const incompatible=[];
 for(const r of refs){
  const key=Object.keys(r.customFields||{}).find(k=>k.toLocaleLowerCase()===name.toLocaleLowerCase());
  if(!key)continue;
  const def=rhCustomDef(r.customFieldTypes?.[key]||'text');
  const value=String(r.customFields[key]??'');
  if(def.type!==type||(type==='select'&&value&&!options.includes(value)))
   incompatible.push({id:r.id,title:String(r.title||'(ohne Titel)'),type:def.type,value});
 }
 return incompatible;
}
function rhTemplateConflicts(name,type,options){return rhTemplateConflictItems(name,type,options).length}
function rhTemplateConflictNotice(name,type,options){
 const items=rhTemplateConflictItems(name,type,options);
 if(!items.length)return '';
 return `<div class="note" style="margin:5px 0"><b>${items.length} Bestandsreferenz(en) weichen von dieser Vorlage ab.</b> Keine Daten werden überschrieben. Bitte die betroffenen Referenzen später einzeln prüfen.</div>`;
}
function rhFieldFilterDefinition(key){
 const template=rhTemplateFor(key);if(template)return {type:template.type,options:template.options||[]};
 const candidates=refs.filter(r=>Object.prototype.hasOwnProperty.call(r.customFields||{},key)).map(r=>rhCustomDef(r.customFieldTypes?.[key]||'text'));
 if(!candidates.length)return {type:'text',options:[]};
 const types=[...new Set(candidates.map(x=>x.type))];
 // If different references use different types for the same field, do not guess.
 if(types.length!==1)return {type:'text',options:[],mixed:true};
 return {type:types[0],options:[...new Set(candidates.flatMap(x=>x.options))].sort((a,b)=>a.localeCompare(b,'de'))};
}
function rhDateFilterISO(value){
 const s=String(value||'').trim();if(!s)return '';
 let m=/^(\d{2})\.(\d{2})\.(\d{4})$/.exec(s);
 const iso=m?`${m[3]}-${m[2]}-${m[1]}`:s;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))return null;
 const d=new Date(iso+'T00:00:00Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===iso?iso:null;
}
function rhCustomFilterMatches(r,key=rhCustomFilterKey,value=rhCustomFilterValue){
 if(!key)return true;
 if(!Object.prototype.hasOwnProperty.call(r.customFields||{},key))return false;
 const raw=String(r.customFields[key]??'');
 const val=String(value||'').trim();if(!val)return true;
 const def=rhFieldFilterDefinition(key);
 if(def.type==='date'){const iso=rhDateFilterISO(val);return iso!==null&&raw===iso;}
 if(def.type==='number'){
  if(!/^-?\d+(?:[.,]\d+)?$/.test(val))return false;
  const n=Number(val.replace(',','.'));return Number.isFinite(n)&&Number(raw)===n;
 }
 if(def.type==='boolean'||def.type==='select')return raw===val;
 return rhFoldSearch(raw).includes(rhFoldSearch(val));
}
let rhExportViewRefs=[];let rhExportViewContext=null;function rhFilteredLibrary(){const filtered=rhSortedBySequence(refs.filter(r=>(view!=='group'||(r.group||[]).includes(activeGroup))&&(view!=='smart'||rhMatchesSmart(r,smartGroups.find(g=>g.id===activeSmartId)?.definition))&&(view!=='combination'||rhMatchesCombination(r,combinationGroups.find(g=>g.id===activeComboId)?.definition))&&rhFoldSearch(rhLibrarySearchText(r)).includes(rhFoldSearch(query))&&(!rhTagFilter||(r.tags||[]).includes(rhTagFilter))&&(!rhReadFilter||r.readStatus===rhReadFilter)&&rhCustomFilterMatches(r)));if(['library','group','smart','combination'].includes(view)){rhExportViewRefs=filtered.map(r=>r.id);rhExportViewContext={view,group:activeGroup,smartId:activeSmartId,combinationId:activeComboId,query:String(query||''),tag:String(rhTagFilter||''),readStatus:String(rhReadFilter||''),customKey:String(rhCustomFilterKey||''),customValue:String(rhCustomFilterValue||'')}}return filtered}
function rhCustomFilterInputHtml(){
 if(!rhCustomFilterKey)return '';
 const d=rhFieldFilterDefinition(rhCustomFilterKey),v=String(rhCustomFilterValue||'');
 const base='class="input" style="width:180px" id="rh-custom-filter-value"';
 if(d.type==='boolean')return `<select ${base} aria-label="Ja/Nein filtern"><option value="">Alle Werte</option><option value="Ja" ${v==='Ja'?'selected':''}>Ja</option><option value="Nein" ${v==='Nein'?'selected':''}>Nein</option></select>`;
 if(d.type==='select')return `<select ${base} aria-label="Auswahlwert filtern"><option value="">Alle Werte</option>${d.options.map(o=>`<option value="${esc(o)}" ${v===o?'selected':''}>${esc(o)}</option>`).join('')}</select>`;
 if(d.type==='date')return `<input ${base} type="text" inputmode="numeric" maxlength="10" aria-label="Datum TT.MM.JJJJ" placeholder="TT.MM.JJJJ" value="${esc(v)}" title="Datum als TT.MM.JJJJ eingeben">`;
 if(d.type==='number')return `<input ${base} type="number" step="any" aria-label="Zahlenwert" placeholder="Zahl =" value="${esc(v)}">`;
 return `<input ${base} type="text" aria-label="Feldwert enthält" placeholder="Wert enthält …" value="${esc(v)}">${d.mixed?'<span class="small" title="Dieses Feld besitzt bei verschiedenen Referenzen unterschiedliche Feldtypen; Textsuche wird verwendet.">Gemischte Feldtypen</span>':''}`;
}
function rhFiltersHtml(){const tags=[...new Set(refs.flatMap(r=>r.tags||[]))].sort((a,b)=>a.localeCompare(b,'de'));const keys=[...new Set([...rhFieldTemplates.map(t=>t.name),...refs.flatMap(r=>Object.keys(r.customFields||{}))])].sort((a,b)=>a.localeCompare(b,'de'));return `<div class="toolbar" style="gap:8px;padding-top:0;flex-wrap:wrap"><label class="small" for="rh-tag-filter">Tag</label><select class="input" id="rh-tag-filter" style="width:155px" onchange="rhTagFilter=this.value;checked.clear();render()"><option value="">Alle Tags</option>${tags.map(t=>`<option value="${esc(t)}" ${rhTagFilter===t?'selected':''}>${esc(t)}</option>`).join('')}</select><label class="small" for="rh-read-filter">Lesestatus</label><select class="input" id="rh-read-filter" style="width:160px" onchange="rhReadFilter=this.value;checked.clear();render()"><option value="">Alle Status</option>${Object.entries(RH_READ_STATUS).map(([v,t])=>`<option value="${v}" ${rhReadFilter===v?'selected':''}>${esc(t)}</option>`).join('')}</select><label class="small" for="rh-custom-filter">Eigenes Feld</label><select class="input" id="rh-custom-filter" style="width:155px" onchange="rhCustomFilterKey=this.value;rhCustomFilterValue='';checked.clear();render()"><option value="">Alle Felder</option>${keys.map(k=>`<option value="${esc(k)}" ${rhCustomFilterKey===k?'selected':''}>${esc(k)}</option>`).join('')}</select>${rhCustomFilterInputHtml()}${rhTagFilter||rhReadFilter||rhCustomFilterKey?`<button class="btn" onclick="rhTagFilter='';rhReadFilter='';rhCustomFilterKey='';rhCustomFilterValue='';render()">Filter zurücksetzen</button>`:''}</div>`}
function rhTemplateManager(){
 modal(`<h2>Feldvorlagen verwalten</h2><p class="small">Feldname, Typ und Auswahlwerte gelten bibliotheksweit. Vorhandene Referenzwerte werden nicht automatisch geändert.</p><div style="max-height:300px;overflow:auto">${rhFieldTemplates.map((t,i)=>`<div class="toolbar" style="justify-content:space-between"><span><b>${esc(t.name)}</b> · ${esc(RH_CUSTOM_TYPES[t.type])}${t.type==='select'?' · '+esc(t.options.join(', ')):''}${rhTemplateConflictNotice(t.name,t.type,t.options)}</span><span><button class="btn" onclick="rhTemplateEdit(${i})">Bearbeiten</button><button class="btn" onclick="rhTemplateDelete(${i})">Entfernen</button></span></div>`).join('')||'<p class="small">Noch keine Feldvorlagen.</p>'}</div><div class="toolbar"><button class="btn primary" onclick="rhTemplateEdit(-1)">＋ Feldvorlage</button><button class="btn" onclick="closeModal()">Schließen</button></div>`);
}
function rhTemplateEdit(index){
 const t=index>=0?rhFieldTemplates[index]:null;
 modal(`<h2>${t?'Feldvorlage bearbeiten':'Feldvorlage hinzufügen'}</h2><p class="small">Feldtyp und zulässige Werte werden zentral definiert. Bestehende Referenzwerte werden nicht verändert.</p>
 <label for="rh-template-name">Feldname</label><input id="rh-template-name" class="input" maxlength="100" value="${esc(t?.name||'')}" ${t?'readonly title="Vorlagen mit bestehenden Referenzen können nicht umbenannt werden"':''}>
 <label for="rh-template-type" style="display:block;margin-top:12px">Feldtyp</label><select id="rh-template-type" class="input" onchange="rhTemplateTypeToggle()">${Object.entries(RH_CUSTOM_TYPES).map(([k,v])=>`<option value="${k}" ${k===(t?.type||'text')?'selected':''}>${esc(v)}</option>`).join('')}</select>
 <div id="rh-template-options-wrap" style="margin-top:12px"><label for="rh-template-options">Zulässige Auswahlwerte (ein Wert pro Zeile)</label><textarea class="input" id="rh-template-options" rows="6" placeholder="RCT\nKohortenstudie\nFallstudie">${esc((t?.options||[]).join('\n'))}</textarea><p class="small">Mit Enter einen weiteren Auswahlwert hinzufügen (maximal 30).</p></div>
 <div class="toolbar" style="margin-top:16px"><button class="btn primary" onclick="rhTemplateSave(${index})">Speichern</button><button class="btn" onclick="rhTemplateManager()">Abbrechen</button></div>`);
 rhTemplateTypeToggle();
}
function rhTemplateTypeToggle(){
 const wrap=document.getElementById('rh-template-options-wrap');if(wrap)wrap.hidden=document.getElementById('rh-template-type')?.value!=='select';
}
function rhTemplateSave(index){
 const original=index>=0?rhFieldTemplates[index]:null;
 const clean=(document.getElementById('rh-template-name')?.value||'').trim();
 const kind=document.getElementById('rh-template-type')?.value;
 if(!clean||clean.length>100){notify('Feldname muss 1–100 Zeichen enthalten.');return}
 if(rhFieldTemplates.some((t,i)=>i!==index&&t.name.toLocaleLowerCase()===clean.toLocaleLowerCase())){notify('Feldname bereits vorhanden.');return}
 if(original&&original.name!==clean){notify('Vorhandene Vorlagen können nicht umbenannt werden.');return}
 if(!RH_CUSTOM_TYPES[kind]){notify('Unbekannter Feldtyp.');return}
 const values=(document.getElementById('rh-template-options')?.value||'').split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
 if(kind==='select'&&(!values.length||values.length>30)){notify('Bitte 1 bis 30 Auswahlwerte eintragen.');return}
 const options=kind==='select'?[...new Set(values)]:[];
 const conflicts=rhTemplateConflictItems(clean,kind,options);
 if(conflicts.length){
  const rows=conflicts.slice(0,12).map(x=>`<li>${esc(x.title)} · ${esc(RH_CUSTOM_TYPES[x.type]||x.type)} · bisheriger Wert: ${esc(x.value||'(leer)')}</li>`).join('');
  modal(`<h2>Abweichende Bestandsfelder</h2><p>Die neue Vorlage „${esc(clean)}“ (${esc(RH_CUSTOM_TYPES[kind])}) weicht bei <b>${conflicts.length} Referenz(en)</b> von bestehenden Angaben ab.</p><p><b>Es wird nichts automatisch geändert oder gelöscht.</b> Du kannst die Vorlage für zukünftige Einträge speichern und die Bestandsfelder später einzeln korrigieren.</p><div style="max-height:230px;overflow:auto"><ul>${rows}</ul>${conflicts.length>12?`<p>… weitere ${conflicts.length-12} Referenzen</p>`:''}</div><div class="toolbar"><button type="button" class="btn" onclick="rhTemplateEdit(${index})">Zurück zur Vorlage</button><button type="button" class="btn primary" id="rh-template-conflict-accept">Vorlage speichern, Abweichungen behalten</button></div>`);
  document.getElementById('rh-template-conflict-accept').onclick=()=>rhTemplateCommit(index,clean,kind,options);
  return;
 }
 rhTemplateCommit(index,clean,kind,options);
}
function rhTemplateCommit(index,clean,kind,options){
 if(index<0&&rhFieldTemplates.length>=100){notify('Maximal 100 Feldvorlagen.');return}
 if(index>=0)rhFieldTemplates[index]={name:clean,type:kind,options};else rhFieldTemplates.push({name:clean,type:kind,options});
 rhFieldTemplates=rhNormalizeTemplates(rhFieldTemplates);persist();rhTemplateManager();notify('Feldvorlage gespeichert.');
}
function rhTemplateDelete(index){const t=rhFieldTemplates[index];if(!t)return;if(!confirm(`Feldvorlage „${t.name}“ entfernen? Bereits gespeicherte Referenzfelder bleiben unverändert.`))return;rhFieldTemplates.splice(index,1);persist();rhTemplateManager();}
function rhAddTemplateField(name){
 const t=rhTemplateFor(name);if(!t)return;
 const rows=[...document.querySelectorAll('#rh-custom-list [data-custom-key]')];if(rows.some(x=>x.value.toLocaleLowerCase()===name.toLocaleLowerCase())){notify('Dieses Feld ist bereits vorhanden.');return}
 const root=document.getElementById('rh-custom-list');if(root&&root.children.length<40)root.insertAdjacentHTML('beforeend',rhCustomRow(t.name,'',t));
}
function rhBulkWorkflow(){const chosen=refs.filter(r=>checked.has(r.id));if(!chosen.length){notify('Bitte zuerst Referenzen auswählen.');return}const statusOptions=Object.entries(RH_READ_STATUS).map(([id,n])=>`<option value="${id}">${esc(n)}</option>`).join('');modal(`<h2>${chosen.length} Referenzen bearbeiten</h2><p class="small">Nicht ausgewählte Eigenschaften werden unverändert belassen. Tags können ergänzt oder entfernt werden.</p><label>Lesestatus</label><select class="input" id="rh-bulk-status"><option value="">Unverändert</option>${statusOptions}</select><label style="display:block;margin-top:12px">Tags ergänzen (Komma getrennt)</label><input class="input" id="rh-bulk-add" placeholder="z. B. Validierung"><label style="display:block;margin-top:12px">Tags entfernen (Komma getrennt)</label><input class="input" id="rh-bulk-remove" placeholder="z. B. Offen"><div class="toolbar" style="margin-top:20px"><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn primary" onclick="rhApplyBulk()">Änderungen für ${chosen.length} Referenzen speichern</button></div>`)}
function rhApplyBulk(){const status=document.getElementById('rh-bulk-status')?.value||'';const add=rhTagList(document.getElementById('rh-bulk-add')?.value);const remove=new Set(rhTagList(document.getElementById('rh-bulk-remove')?.value));if(!status&&!add.length&&!remove.size){notify('Keine Änderungen angegeben.');return}const ids=new Set(checked);for(const r of refs){if(!ids.has(r.id))continue;if(status)r.readStatus=status;r.tags=[...new Set([...(r.tags||[]),...add])].filter(t=>!remove.has(t))}persist();closeModal();render();notify(ids.size+' Referenzen aktualisiert.')}
// v0.16.6: Inline author editor. Raw author text remains the persisted interchange format.
function rhAuthorsToRows(s){return String(s||'').split(/\s*;\s*|\n/).map(x=>x.trim()).filter(Boolean).map(n=>{const idx=n.indexOf(',');if(idx>=0)return [n.slice(0,idx).trim(),n.slice(idx+1).trim()];const a=n.split(/\s+/);return a.length===2?[a[1],a[0]]:[n,'']})}
function rhValidOrcid(input){const digits=String(input||'').trim().replace(/^https?:\/\/orcid\.org\//i,'').replace(/-/g,'');if(!/^\d{15}[\dX]$/.test(digits))return false;let total=0;for(const d of digits.slice(0,15))total=(total+Number(d))*2;const check=(12-total%11)%11;return digits.at(-1)===(check===10?'X':String(check));}
function rhAuthorRow(last='',first='',prefix='',suffix='',orcid=''){
 return `<div class="rh-author-row" style="border:1px solid #d6e4eb;border-radius:8px;padding:9px;margin:9px 0"><div style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px"><input class="input" data-last aria-label="Nachname" placeholder="Nachname" value="${esc(last)}"><input class="input" data-first aria-label="Vorname(n)" placeholder="Vorname(n)" value="${esc(first)}"><div style="display:flex;gap:4px"><button type="button" class="btn" aria-label="Autor nach oben" onclick="rhMoveAuthor(this,-1)">↑</button><button type="button" class="btn" aria-label="Autor nach unten" onclick="rhMoveAuthor(this,1)">↓</button><button type="button" class="btn" aria-label="Autor entfernen" onclick="this.closest('.rh-author-row').remove()">×</button></div></div><div style="display:grid;grid-template-columns:1fr 1fr 1.5fr;gap:8px;margin-top:7px"><input class="input" data-prefix aria-label="Namenspräfix" placeholder="Präfix (z. B. van)" value="${esc(prefix)}"><input class="input" data-suffix aria-label="Namenszusatz" placeholder="Suffix (z. B. Jr.)" value="${esc(suffix)}"><input class="input" data-orcid aria-label="ORCID" placeholder="ORCID (optional)" value="${esc(orcid)}"></div></div>`;
}
function rhMoveAuthor(btn,step){const row=btn.closest('.rh-author-row'),parent=row?.parentNode;if(!parent)return;const other=step<0?row.previousElementSibling:row.nextElementSibling;if(!other)return;if(step<0)parent.insertBefore(row,other);else parent.insertBefore(other,row)}
function rhNormalizeAuthorsField(){
 const field=document.getElementById('rh-authors'),panel=document.getElementById('rh-author-editor'),rows=document.getElementById('rh-author-rows');
 if(!field||!panel||!rows)return;
 if(!panel.hidden){panel.hidden=true;return}
 const raw=String(field.value||'');const people=rhAuthorsToRows(raw);
 const stored=Array.isArray(rhEditorDraft.authorsStructured)?rhEditorDraft.authorsStructured:[];
 const currentText=stored.map(x=>[x.prefix,x.family].filter(Boolean).join(' ')+(x.given?', '+x.given:'')+(x.suffix?' '+x.suffix:'')).join('; ');
 const useStored=stored.length&&currentText===raw.trim();
 rows.innerHTML=useStored?stored.map(x=>rhAuthorRow(x.family,x.given,x.prefix,x.suffix,x.orcid)).join(''):(people.length?people.map(([l,f])=>rhAuthorRow(l,f)).join(''):rhAuthorRow());
 const uncertain=raw.split(/\s*;\s*|\n/).map(x=>x.trim()).filter(x=>x&&!x.includes(','));
 const hint=document.getElementById('rh-author-hint');
 hint.textContent=uncertain.length?'Hinweis: Bei Namen ohne Komma ist die Zuordnung nicht eindeutig. Bitte Vor- und Nachnamen prüfen, besonders bei Namenszusätzen, Doppelnamen und Organisationen.':'Bitte Namen und Reihenfolge prüfen. Die Reihenfolge der Autoren ist bibliografisch relevant.';
 panel.hidden=false;
}
function rhApplyAuthors(){
 const rows=[...document.querySelectorAll('#rh-author-rows .rh-author-row')];const values=[],structured=[];
 for(const row of rows){const last=row.querySelector('[data-last]').value.trim(),first=row.querySelector('[data-first]').value.trim();
  if(!last&&!first)continue;
  if(!last){notify('Jeder Autor benötigt einen Nachnamen.');row.querySelector('[data-last]').focus();return false}
  if(/[;,\r\n]/.test(last)||/[;,\r\n]/.test(first)){notify('Komma, Semikolon und Zeilenumbrüche sind in einzelnen Namensfeldern nicht erlaubt.');return false}
  const prefix=row.querySelector('[data-prefix]').value.trim(),suffix=row.querySelector('[data-suffix]').value.trim(),orcid=row.querySelector('[data-orcid]').value.trim();
  if([prefix,suffix].some(v=>/[;,\r\n]/.test(v))){notify('Namenszusätze dürfen keine Kommas oder Semikolons enthalten.');return false}
  if(orcid&&!rhValidOrcid(orcid)){notify('ORCID ungültig: Bitte 16 Ziffern inklusive Prüfziffer kontrollieren.');return false}
  const family=[prefix,last].filter(Boolean).join(' ');values.push(family+(first?', '+first:'')+(suffix?' '+suffix:''));structured.push({family:last,given:first,prefix,suffix,orcid});
 }
 const input=document.getElementById('rh-authors');if(!input)return false;
 input.value=values.join('; ');rhEditorDraft.authorsStructured=structured;document.getElementById('rh-author-editor').hidden=true;rhRefreshPreview();return true;
}
function rhCancelAuthors(){const panel=document.getElementById('rh-author-editor');if(panel)panel.hidden=true}
function rhAuthorEditorHtml(){return `<div id="rh-author-editor" class="editor-section" hidden style="margin:10px 0;padding:14px;border:1px solid #b5d5e7;border-radius:9px"><strong>Autoren strukturiert bearbeiten</strong><p class="hint">Nachname, Vorname(n), Namenszusätze und optionale ORCID getrennt erfassen; mit ↑/↓ die Reihenfolge ändern. Bei abgekürzten Vornamen fehlende Angaben nicht erraten.</p><p class="hint" id="rh-author-hint"></p><div id="rh-author-rows"></div><div class="toolbar" style="flex-wrap:wrap"><button type="button" class="btn" onclick="document.getElementById('rh-author-rows').insertAdjacentHTML('beforeend',rhAuthorRow())">＋ Autor hinzufügen</button><button type="button" class="btn" onclick="rhCancelAuthors()">Abbrechen</button><button type="button" class="btn primary" onclick="rhApplyAuthors()">Autoren übernehmen</button></div></div>`}
function render(){window.RefHubPwa.setSelectedPrivateReference(selected);groupNav();document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));const main=document.getElementById('main'),right=document.getElementById('right');right.innerHTML='';if(view==='library'||view==='group'||view==='smart'||view==='combination'){let items=refs.filter(r=>(view!=='group'||(r.group||[]).includes(activeGroup))&&(view!=='smart'||rhMatchesSmart(r,smartGroups.find(g=>g.id===activeSmartId)?.definition))&&(view!=='combination'||rhMatchesCombination(r,combinationGroups.find(g=>g.id===activeComboId)?.definition))&&(rhFoldSearch(rhLibrarySearchText(r)).includes(rhFoldSearch(query))));items=rhFilteredLibrary();main.innerHTML=`<div class="rh-library-fixed"><div class="heading"><div><div class="eyebrow">REFERENZVERWALTUNG</div><h1>${view==='combination'?esc(combinationGroups.find(g=>g.id===activeComboId)?.name||'Combination Group'):view==='smart'?esc(smartGroups.find(g=>g.id===activeSmartId)?.name||'Smart Group'):view==='group'?esc(activeGroup):'Meine Bibliothek'}</h1><div class="sub">${items.length} Referenzen · Persönlicher Arbeitsbereich</div></div><div class="row">${button('＋ DOI importieren','doiModal()',true)}${button('Weitere Importoptionen ▾','rhImportMenu()')}${view==='smart'?button('Filter bearbeiten',`rhSmartEditor('${activeSmartId}')`)+button('Gruppe löschen',`rhSmartDelete('${activeSmartId}')`):view==='combination'?button('Kombination bearbeiten',`rhComboEditor('${activeComboId}')`)+button('Kombination löschen',`rhComboDelete('${activeComboId}')`):''}${button('Feldvorlagen','rhTemplateManager()')}${button('Export ▾','rhExportMenu()')}</div></div><div class="toolbar library-toolbar"><span class="rh-lib-searchwrap"><input class="search" id="libsearch" placeholder="Titel, Autor, Tags, Notizen, Felder durchsuchen …" value="${esc(query)}"><button type="button" class="rh-lib-searchclear" id="libsearch-clear" aria-label="Suchbegriff löschen" title="Suchbegriff löschen" ${query?"":"hidden"} onclick="rhClearLibrarySearch()">×</button></span>${checked.size?`<span class="rh-context-actions"><span class="rh-selected-count">${checked.size} ausgewählt</span><button class="btn" onclick="rhBulkWorkflow()">Mehrfachbearbeitung</button>${checked.size===2?button('Dubletten zusammenführen','rhMergeModal()'):''}<button class="btn" onclick="exportSelected()">Auswahl exportieren</button><button class="btn" onclick="rhExportSelectedPdfs()">PDFs als ZIP exportieren</button><button class="btn" onclick="assignSelected()">Gruppe zuordnen</button>${view==='group'?button('Aus Gruppe entfernen','rhRemoveSelectedFromCurrentGroup()'):''}<button class="btn primary" onclick="rhFulltextFromLibrary()">Volltext suchen</button></span>`:""}</div>${rhFiltersHtml()}</div><div class="panel"><div class="panelhead"><span>Literaturübersicht</span><span class="small">${checked.size} ausgewählt</span></div><div class="tablewrap"><table><thead><tr><th style="width:40px"><input type="checkbox" aria-label="Alle sichtbaren Einträge auswählen" ${items.length&&items.every(r=>checked.has(r.id))?'checked':''} ${items.length&&!items.every(r=>checked.has(r.id))&&items.some(r=>checked.has(r.id))?'data-indeterminate="true"':''} onchange="toggleAll(this.checked)"></th><th>NR.</th><th>TITEL / AUTOREN</th><th>JAHR</th><th>JOURNAL</th><th>LESESTATUS</th><th>PDF</th></tr></thead><tbody>${items.map(r=>`<tr draggable="true" ondragstart="event.dataTransfer.setData('application/x-refhub-ids',[...checked].includes(r.id)?[...checked].join(','):r.id)" class="library-row ${r.id===selected?'selected':''}" data-ref-id="${esc(r.id)}" tabindex="-1" onclick="selectRef('${r.id}')"><td onclick="event.stopPropagation()"><input type="checkbox" ${checked.has(r.id)?'checked':''} onchange="toggleRef('${r.id}',this.checked)"></td><td><strong>${rhSequenceText(r)}</strong></td><td><strong>${esc(r.title)}</strong>${esc(r.authors)}</td><td>${esc(r.year)}</td><td>${esc(r.journal)}</td><td><span class="status rh-library-badge rh-reading-badge ${r.readStatus==='read'?'ok':''}">${esc(RH_READ_STATUS[r.readStatus]||'Ungelesen')}</span></td><td><span class="status rh-library-badge rh-pdf-badge ${r.pdf?'ok':''}">${r.pdf?'Vorhanden':'Fehlt'}</span></td></tr>`).join('')}</tbody></table>${items.length?'':'<div class="empty">Keine Referenzen gefunden.</div>'}</div></div><div class="note">Private Bibliothek: Referenzen und Einstellungen werden lokal in IndexedDB dieses Browsers gespeichert. Nur ausdrücklich gewählte bibliografische Felder werden geteilt; Notizen, Tags, Bewertungen und PDFs bleiben privat.</div>`;const customValueInput=document.getElementById('rh-custom-filter-value');if(customValueInput){const handler=e=>{rhCustomFilterValue=e.target.value;checked.clear();const pos=(e.target.type==='text'?e.target.selectionStart:null);render();const el=document.getElementById('rh-custom-filter-value');if(el){el.focus();if(pos!==null&&el.type==='text')el.setSelectionRange(pos,pos)}};customValueInput.addEventListener(customValueInput.tagName==='SELECT'?'change':'input',handler);}document.getElementById('libsearch').addEventListener('input',e=>{query=e.target.value;const pos=e.target.selectionStart;render();const el=document.getElementById('libsearch');el.focus();el.setSelectionRange(pos,pos)});const master=main.querySelector('thead input[type="checkbox"]');if(master)master.indeterminate=master.dataset.indeterminate==='true';renderDetails()}else if(view==='evaluation'){main.innerHTML=rhEvalMarkup();rhEvalSwitchTab(rhEvalActiveTab);rhEvalRefresh();}else if(view==='research'){main.innerHTML=`<div class="heading"><div><div class="eyebrow">LITERATURRECHERCHE</div><h1>Research Hub</h1><div class="sub">PubMed, Europe PMC und OpenAlex durchsuchen; Scholar/ResearchGate im Browser öffnen</div></div></div><div class="panel section"><h3>Literaturrecherche</h3><label class="small">Datenquelle</label><select id="platform" class="input" style="margin:8px 0 15px"><option>PubMed</option><option>Europe PMC</option><option>OpenAlex</option><option>Google Scholar</option><option>ResearchGate</option></select><label class="small">Suchbegriffe / Syntax der gewählten Datenbank (AND, OR, NOT)</label><textarea class="input" id="researchQuery" rows="3" placeholder='z. B. ("gait analysis" OR "spinal posture") AND reliability'>${esc(researchQuery)}</textarea><div class="toolbar"><button class="btn primary" id="rhResearchSubmit">${['PubMed','Europe PMC','OpenAlex'].includes(researchPlatform)?researchPlatform+' durchsuchen':'Recherche im Browser öffnen'}</button>${button('DOI importieren','doiModal()')}</div><p class="small" id="rhResearchStatus" role="status"></p><div class="note">PubMed, Europe PMC und OpenAlex verwenden offizielle Schnittstellen; Suchanfragen werden an die gewählte Quelle gesendet. Maximal 1.000 Treffer. Scholar und ResearchGate öffnen sich im Browser; kein Scraping.</div></div><div id="rhSavedSearches">${rhSavedResearchHtml()}</div><div id="rhScholarImport"></div><div id="rhResearchResults">${rhResearchMarkup()}</div>`;document.getElementById('platform').value=researchPlatform;document.getElementById('platform').onchange=e=>{researchPlatform=e.target.value;document.getElementById('rhResearchSubmit').textContent=['PubMed','Europe PMC','OpenAlex'].includes(researchPlatform)?researchPlatform+' durchsuchen':'Recherche im Browser öffnen';rhScholarPanel()};document.getElementById('researchQuery').oninput=e=>researchQuery=e.target.value;document.getElementById('rhResearchSubmit').onclick=()=>rhResearchSearch();rhScholarPanel();}else if(view==='fulltext'){main.innerHTML=`<div class="heading"><div><div class="eyebrow">OPEN-ACCESS-RECHERCHE</div><h1>Full Text Finder</h1><div class="sub">Freie Volltextfundstellen ermitteln und anschließend PDFs gezielt der Referenz zuordnen.</div></div></div><div class="cardgrid"><div class="tile"><div class="small">Referenzen</div><div class="num">${refs.length}</div></div><div class="tile"><div class="small">PDF vorhanden</div><div class="num">${refs.filter(r=>r.pdf).length}</div></div><div class="tile"><div class="small">Ohne PDF</div><div class="num">${refs.filter(r=>!r.pdf).length}</div></div></div><div class="panel section"><h3>Volltextsuche nach DOI</h3><p class="sub">Für die erste Finder-Version: OpenAlex, Crossref und benannte Verlagsseiten werden nach PDF- und Repositoriumslinks durchsucht. PDF-Fundstellen können zunächst in der Vorschau geprüft und danach gezielt zugeordnet werden.</p><div class="field"><label>Referenz auswählen</label><div id="rh-fulltext-current" class="rh-ft-current"></div><input class="input" id="rh-fulltext-filter" type="search" placeholder="Titel, Erstautor, DOI oder Laufnummer suchen …" oninput="rhFulltextFilter()" autocomplete="off"><div id="rh-fulltext-matches" class="rh-ft-matches"></div></div><div class="toolbar"><button class="btn primary" onclick="rhFulltextSearch()">Open-Access-Fundstellen suchen</button><button class="btn" onclick="rhFulltextOpenReference()">Referenz öffnen / PDF anhängen</button><button class="btn" onclick="rhFulltextResearchGate()">ResearchGate im Browser suchen ↗</button></div><p class="small" id="rh-fulltext-status" role="status"></p><div id="rh-fulltext-fallback" class="rh-ft-fallback" hidden><strong>Automatischer PDF-Abruf nicht möglich</strong><p class="small rh-ft-fallback-error"></p><p class="small">Die PDF gegebenenfalls im Browser herunterladen und direkt der ausgewählten Referenz zuordnen. Manuell gewählte PDFs bitte selbst auf Titel und Autoren prüfen:</p><button type="button" class="btn primary" onclick="rhFulltextAttachDownloaded()">Heruntergeladene PDF hinzufügen</button></div><div id="rh-fulltext-results"></div><div id="rh-fulltext-batch" class="rh-ft-batch" hidden></div><div class="note">v0.16.6 sucht zunächst für eine Referenz mit DOI. OpenAlex, Crossref und Verlagsseiten melden mögliche Fundstellen; ein Link garantiert weder ein herunterladbares PDF noch die Nutzungsrechte. Es werden keine Paywalls umgangen. PDF-Downloads erfolgen nur auf ausdrücklichen Klick; Stapelsuche für mehrere ausgewählte Referenzen verfügbar; die Archivierung bleibt einzeln und kontrolliert.</div></div>`;rhFulltextRenderPicker();rhFulltextRenderSaved();rhFulltextBatchRender()}else if(view==='export'){main.innerHTML=rhExportViewHtml();document.querySelectorAll('[data-exportfield]').forEach(el=>el.onchange=e=>{exportFields=e.target.checked?[...exportFields,e.target.dataset.exportfield]:exportFields.filter(x=>x!==e.target.dataset.exportfield);render()})}else if(view==='shared'){window.RefHubPwa.renderTeamView(main)}else{main.innerHTML=`<div class="heading"><div><div class="eyebrow">KONFIGURATION</div><h1>Einstellungen</h1></div></div><div class="panel section"><h3>PWA v0.12.0</h3><p class="sub">Die private Bibliothek wird lokal in IndexedDB gespeichert. Private Daten werden nicht an einen Teamserver übertragen.</p><div class="toolbar">${button('Feldvorlagen verwalten','rhTemplateManager()')}</div><div class="note">Recherche und klinische Bewertung bleiben lokal. Teamreferenzen werden explizit freigegeben; einzelne PDFs können separat und bewusst für eine Teamsammlung geteilt werden. CSL-Stile und klinische Teamdaten bleiben lokal.</div></div>${rhPreferencesPanel()}`}}
function selectRef(id){selected=id;render()}function toggleRef(id,on){on?checked.add(id):checked.delete(id);render()}function toggleAll(on){rhFilteredLibrary().forEach(r=>on?checked.add(r.id):checked.delete(r.id));render()}/* Export Studio v0.14.3: conservative APA 7 journal-article bibliography. */
let rhExportMode='apa';
function rhApaJournalPerson(raw){
 const value=String(raw||'').trim();if(!value)return '';
 let surname='',forenames='';
 if(value.includes(',')){const at=value.indexOf(',');surname=value.slice(0,at).trim();forenames=value.slice(at+1).trim()}
 else {const words=value.split(/\s+/);if(words.length<2)return value;surname=words.pop();forenames=words.join(' ')}
 const initials=forenames.split(/[\s-]+/).filter(Boolean).map(part=>{let x=part.replace(/\./g,'');if(!x)return '';return x.length===1?x.toLocaleUpperCase()+'.':x[0].toLocaleUpperCase()+'.'}).join(' ');
 return surname+(initials?', '+initials:'');
}
function rhApaJournalAuthors(input){
 const a=String(input||'').split(/\s*;\s*|\n/).map(rhApaJournalPerson).filter(Boolean);
 if(!a.length)return '[Autor fehlt]';
 if(a.length>20)return a.slice(0,19).join(', ')+', … '+a.at(-1);
 return a.length===1?a[0]:a.slice(0,-1).join(', ')+', & '+a.at(-1);
}
function rhApaJournalParts(r){
 const authors=rhApaJournalAuthors(r.authors),year=String(r.year||'n.d.').trim();
 const title=String(r.title||'[Titel fehlt]').trim().replace(/[.!?]+$/,'')+'.';
 const journal=String(r.journal||'[Zeitschrift fehlt]').trim();
 const volume=String(r.volume||'').trim(),issue=String(r.issue||'').trim();
 const pages=String(r.pages||'').trim()|| (r.articleNumber?'Article '+String(r.articleNumber).trim():'');
 const doi=rhNormalizeDoi(r.doi||'');const url=doi?'https://doi.org/'+doi:String(r.url||'').trim();
 return {authors,year,title,journal,volume,issue,pages,url};
}
function rhApaJournalPlain(r){const p=rhApaJournalParts(r);return `${p.authors} (${p.year}). ${p.title} ${p.journal}${p.volume?', '+p.volume:''}${p.issue?'('+p.issue+')':''}${p.pages?', '+p.pages:''}.`+(p.url?' '+p.url:'')}
function rhApaJournalHtml(r){const p=rhApaJournalParts(r);return `${esc(p.authors)} (${esc(p.year)}). ${esc(p.title)} <i>${esc(p.journal)}${p.volume?', '+esc(p.volume):''}</i>${p.issue?'('+esc(p.issue)+')':''}${p.pages?', '+esc(p.pages):''}.`+(p.url?' <a href="'+esc(p.url)+'" target="_blank" rel="noopener noreferrer">'+esc(p.url)+'</a>':'')}
function rhApaJournalSort(arr){return arr.slice().sort((a,b)=>{
 const af=String(a.authors||'').split(';')[0].trim(),bf=String(b.authors||'').split(';')[0].trim();
 const surname=x=>x.includes(',')?x.split(',')[0].trim():x.split(/\s+/).at(-1)||'';
 return surname(af).localeCompare(surname(bf),'de',{sensitivity:'base'})||String(a.year||'').localeCompare(String(b.year||''))||String(a.title||'').localeCompare(String(b.title||''),'de');
})}
// v0.14.3: All records remain visible, including unsupported reference types.
let rhExportShowSequence=true;
function rhApaType(r){return ['Journal Article','Book','Book Section','Thesis'].includes(r.type)?r.type:'fallback'}
function rhApaClean(v){return String(v||'').trim().replace(/[.!?]+$/u,'')}
function rhApaSourceUrl(r){const doi=rhNormalizeDoi(r.doi||'');if(doi)return 'https://doi.org/'+encodeURI(doi);const raw=String(r.url||'').trim();return /^https?:\/\/[^\s]+$/i.test(raw)?raw:''}
function rhApaFinish(parts,url){return parts.filter(Boolean).join(' ').replace(/\s+\./g,'.').trim()+(url?' '+url:'')}
function rhApaEscLink(url){return url?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(url)+'</a>':''}
function rhApaRefNumber(r){return rhExportShowSequence&&Number(r.sequence)>0?' ['+rhSequenceText(r)+']':''}
function rhApaFormat(r,html=false){
 const type=rhApaType(r),authors=rhApaJournalAuthors(r.authors),year=String(r.year||'n.d.').trim(),title=rhApaClean(r.title)||'[Titel fehlt]';
 const doiUrl=rhApaSourceUrl(r),url=html?rhApaEscLink(doiUrl):doiUrl;
 const it=x=>html?'<i>'+esc(x)+'</i>':x;
 const t=x=>html?esc(x):x;
 let pieces=[];
 if(type==='Journal Article'){
  const p=rhApaJournalParts(r);const journal=t(p.journal),vol=p.volume?(', '+t(p.volume)):'';
  const source=html?'<i>'+journal+vol+'</i>':journal+vol;
  pieces=[t(p.authors)+' ('+t(p.year)+').',t(p.title),source+(p.issue?'('+t(p.issue)+')':'')+(p.pages?', '+t(p.pages):'')+'.'];
 }else if(type==='Book'){
  const edition=rhApaClean(r.edition),editionSuffix=edition?' ('+t(edition)+(edition.toLowerCase().endsWith('ed')?'.':'')+')':'';
  pieces=[t(authors)+' ('+t(year)+').',it(title)+editionSuffix+'.',t(r.publisher||'[Verlag fehlt]')+'.'];
 }else if(type==='Book Section'){
  const edRaw=String(r.editors||'').trim();
  const editors=edRaw?rhApaEditorNames(edRaw):'[Herausgeber fehlen]';
  const label=edRaw?(edRaw.split(/\s*;\s*|\n/).filter(Boolean).length===1?'(Ed.)':'(Eds.)'):'';
  const book=rhApaClean(r.bookTitle)||'[Buchtitel fehlt]';
  const pg=String(r.pages||'').trim();
  const bookPart=it(book)+(pg?' (pp. '+t(pg)+')':'');
  pieces=[t(authors)+' ('+t(year)+').',t(title)+'.','In '+t(editors)+' '+label+', '+bookPart+'.',t(r.publisher||'[Verlag fehlt]')+'.'];
 }else if(type==='Thesis'){
  const kind=rhApaClean(r.thesisType)||'Thesis';const school=rhApaClean(r.institution);
  if(doiUrl){pieces=[t(authors)+' ('+t(year)+').',it(title)+' ['+t(kind)+(school?', '+t(school):'')+'].'];}
  else {pieces=[t(authors)+' ('+t(year)+').',it(title)+' [Unpublished '+t(kind)+'].',t(school||'[Hochschule fehlt]')+'.'];}
 }else {
  const source=rhApaClean(r.journal||r.bookTitle||r.institution||r.publisher||r.website)||'[Publikationsquelle fehlt]';
  pieces=[t(authors)+' ('+t(year)+').',t(title)+'.',t(source)+'.'];
 }
 const composed=rhApaFinish(pieces,url).replace(/\s+/g,' ').trim();
 return composed+(html?'<span class="rh-citation-sequence">'+esc(rhApaRefNumber(r))+'</span>':rhApaRefNumber(r));
}
function rhApaEditorNames(input){
 const people=String(input||'').split(/\s*;\s*|\n/).filter(Boolean).map(p=>{
  const x=rhApaJournalPerson(p.trim());const m=x.match(/^(.*?),\s*(.*)$/);
  return m?m[2]+' '+m[1]:x;
 });
 return people.length<=1?people.join(''):people.length===2?people.join(' & '):people.slice(0,-1).join(', ')+', & '+people.at(-1);
}
function rhApaAllRecords(){return rhApaJournalSort(selectedExportRefs())}
function rhApaQuality(r){
 const missing=[];const have=f=>String(r[f]||'').trim();
 for(const [k,label] of [['authors','Autoren'],['year','Jahr'],['title','Titel']])if(!have(k))missing.push(label);
 switch(rhApaType(r)){
  case 'Journal Article':if(!have('journal'))missing.push('Zeitschrift');if(!have('volume'))missing.push('Band (falls vorhanden)');if(!have('pages')&&!have('articleNumber'))missing.push('Seiten/Artikelnummer (falls vorhanden)');break;
  case 'Book':if(!have('publisher'))missing.push('Verlag');break;
  case 'Book Section':for(const [k,label] of [['bookTitle','Buchtitel'],['editors','Herausgeber'],['publisher','Verlag'],['pages','Kapitelseiten (falls vorhanden)']])if(!have(k))missing.push(label);break;
  case 'Thesis':for(const [k,label] of [['thesisType','Abschlussarbeitstyp'],['institution','Hochschule']])if(!have(k))missing.push(label);break;
 }
 return {record:r,missing,unsupported:rhApaType(r)==='fallback'};
}
function rhExportAudit(records){return records.map(rhApaQuality).filter(q=>q.missing.length||q.unsupported)}
function rhExportJournalRecords(){return rhApaAllRecords()}
let rhExportSubtitle='';
let rhExportDraftKey='';
let rhExportDraftEntries=[];
function rhExportPrepareDraft(){
 const records=rhApaAllRecords(),key=JSON.stringify(records.map(r=>[r.id,rhApaFormat(r,true)]))+'|'+rhExportShowSequence;
 if(key!==rhExportDraftKey){rhExportDraftKey=key;rhExportDraftEntries=records.map(r=>rhApaFormat(r,true));}
}
function rhExportSaveDraft(){
 const list=document.querySelectorAll('.rh-export-editable');
 if(list.length)rhExportDraftEntries=Array.from(list).map(el=>el.innerHTML);
}
function rhExportResetDraft(){rhExportDraftKey='';render();notify('Dokumentvorschau zurückgesetzt.');}
function rhExportItalic(){
 const sel=window.getSelection(); if(!sel||!sel.rangeCount)return;
 const el=sel.anchorNode?.parentElement?.closest('.rh-export-editable');
 if(!el)return;
 document.execCommand('italic',false,null);rhExportSaveDraft();
}
function rhExportCleanHtml(html){
 // Imported/editable text is converted to Word runs by the server HTML parser.
 return String(html||'').replace(/<div\b[^>]*>/gi,' ').replace(/<\/div>/gi,' ').replace(/<br\s*\/?>/gi,' ');
}
function rhExportPayload(){
 rhExportSaveDraft();rhExportPrepareDraft();
 return {entries:rhExportDraftEntries.map(html=>({html:rhExportCleanHtml(html)})),subtitle:rhExportSubtitle.trim(),templateId:rhSelectedTemplate};
}
async function rhExportDownloadDocument(kind){
 const payload=rhExportPayload();
 if(!payload.entries.length){notify('Keine Referenzen zum Export vorhanden.');return;}
 try{
  const response=await fetch('/api/export/'+kind,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(!response.ok){let error='HTTP '+response.status;try{const data=await response.json();error=data.error||error}catch{}throw Error(error)}
  const blob=await response.blob();if(!blob.size)throw Error('Leere Exportdatei');
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(rhProfileDownloadName||'DIERS_RefHub_Literaturverzeichnis')+'.'+kind;rhProfileDownloadName='';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  notify(kind.toUpperCase()+'-Literaturverzeichnis erstellt.');
 }catch(error){rhProfileDownloadName='';notify(kind.toUpperCase()+'-Export fehlgeschlagen: '+(error.message||error));}
}
function rhExportCopy(){const value=rhExportMode==='apa'?rhApaAllRecords().map(r=>rhApaFormat(r)).join('\n\n'):formatted(selectedExportRefs());navigator.clipboard.writeText(value).then(()=>notify('Literaturliste kopiert.')).catch(()=>notify('Zwischenablage nicht verfügbar.'))}
async function rhExportCopyFormatted(){
 const items=selectedExportRefs(), plain=rhExportMode==='apa'?items.map(rhApaFormat).join('\n\n'):formatted(items);
 const content=rhExportMode==='apa'?items.map(r=>'<p>'+rhApaFormat(r,true)+'</p>').join(''):'<pre>'+esc(plain)+'</pre>';
 try{
  if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined')throw Error('Rich clipboard not supported');
  await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob(['<html><body>'+content+'</body></html>'],{type:'text/html'}),'text/plain':new Blob([plain],{type:'text/plain'})})]);
  notify('Literaturliste formatiert kopiert.');
 }catch(error){notify('Formatierte Zwischenablage nicht verfügbar; reinen Text verwenden.');}
}

/* v0.14.20: open bibliographic exchange formats are separate from formatted publication lists. */
const RH_EXCHANGE_COLUMNS=['type','title','authors','year','journal','volume','issue','pages','doi','pmid','pmcid','isbn','issn','publisher','url'];
function rhExchangeValue(r,k){return String(r?.[k]??'')}
function rhDelimitedExport(items,delimiter=','){
 const escapeValue=x=>{const s=String(x??'');return /["\r\n]/.test(s)||s.includes(delimiter)?'"'+s.replace(/"/g,'""')+'"':s};
 return [RH_EXCHANGE_COLUMNS.join(delimiter),...items.map(r=>RH_EXCHANGE_COLUMNS.map(k=>escapeValue(rhExchangeValue(r,k))).join(delimiter))].join('\r\n')+'\r\n';
}
const RH_RIS_TYPE={"Journal Article":"JOUR","Book":"BOOK","Book Section":"CHAP","Conference Paper":"CONF","Thesis":"THES","Report":"RPRT","Preprint":"UNPB","Dataset":"DATA","Web Page":"ELEC","Standard":"STD","Patent":"PAT","Generic":"GEN"};
function rhRisExport(items){
 const clean=x=>String(x??'').replace(/[\r\n]+/g,' ').trim();
 const out=[];
 for(const r of items){
  const lines=['TY  - '+(RH_RIS_TYPE[r.type]||'GEN')];
  const add=(code,value)=>{if(clean(value))lines.push(code+'  - '+clean(value))};
  add('TI',r.title);
  const authors=Array.isArray(r.authorsStructured)&&r.authorsStructured.length?r.authorsStructured.map(a=>[a.family,a.given].filter(Boolean).join(', ')):String(r.authors||'').split(';');
  authors.filter(x=>clean(x)).forEach(a=>add('AU',a));
  add('PY',r.year);add('JO',r.journal);add('VL',r.volume);add('IS',r.issue);
  const pages=clean(r.pages).split(/\s*[-–]\s*/,2);add('SP',pages[0]);if(pages.length>1)add('EP',pages[1]);
  add('DO',r.doi);add('UR',r.url);add('AB',r.abstract);add('PB',r.publisher);
  add('SN',r.isbn||r.issn);add('N1',r.notes);
  lines.push('ER  -');out.push(lines.join('\r\n'));
 }
 return out.join('\r\n\r\n')+'\r\n';
}
function rhBibExport(items){
 const kind={"Journal Article":"article","Book":"book","Book Section":"incollection","Conference Paper":"inproceedings","Thesis":"phdthesis","Report":"techreport","Preprint":"misc","Dataset":"misc","Web Page":"online","Standard":"manual","Patent":"misc","Generic":"misc"};
 const tex=x=>String(x??'').replace(/\\/g,'\\textbackslash{}').replace(/[{}]/g,c=>c==='{'?'\\{':'\\}').replace(/\r?\n/g,' ');
 return items.map((r,i)=>{
  const key='refhub_'+String(r.sequence||i+1).replace(/[^A-Za-z0-9_-]/g,'_')+'_'+(i+1);
  const authors=Array.isArray(r.authorsStructured)&&r.authorsStructured.length?r.authorsStructured.map(a=>[a.family,a.given].filter(Boolean).join(', ')).join(' and '):String(r.authors||'').split(';').map(x=>x.trim()).filter(Boolean).join(' and ');
  const pairs=[['title',r.title],['author',authors],['year',r.year],['journal',r.journal],['volume',r.volume],['number',r.issue],['pages',r.pages],['doi',r.doi],['url',r.url],['publisher',r.publisher],['isbn',r.isbn],['issn',r.issn],['abstract',r.abstract]];
  return '@'+(kind[r.type]||'misc')+'{'+key+',\n'+pairs.filter(([,v])=>String(v||'').trim()).map(([k,v])=>'  '+k+' = {'+tex(v)+'}').join(',\n')+'\n}';
 }).join('\n\n')+'\n';
}
function rhExchangeDownload(format){
 const items=selectedExportRefs();if(!items.length){notify('Keine Referenzen zum Export vorhanden.');return}
 const f={csv:['csv',rhDelimitedExport(items,','),'text/csv;charset=utf-8'],tsv:['tsv',rhDelimitedExport(items,'\t'),'text/tab-separated-values;charset=utf-8'],ris:['ris',rhRisExport(items),'application/x-research-info-systems;charset=utf-8'],bib:['bib',rhBibExport(items),'application/x-bibtex;charset=utf-8']}[format];
 if(!f)return;saveFile('DIERS_RefHub_Referenzen.'+f[0],f[1],f[2]);
}

function rhExportTxt(){const value=rhExportMode==='apa'?rhApaAllRecords().map(r=>rhApaFormat(r)).join('\n\n'):formatted(selectedExportRefs());saveFile(rhExportMode==='apa'?'DIERS_RefHub_APA7_Literaturverzeichnis.txt':'DIERS_RefHub_Referenzen.txt',value,'text/plain;charset=utf-8')}
function rhExportHtml(){const records=rhApaAllRecords();const entries=records.map(r=>'<p class="entry">'+rhApaFormat(r,true)+'</p>').join('\n');const text='<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Literaturverzeichnis – APA-7-Vorschau</title><style>body{font-family:Arial,Calibri,sans-serif;font-size:11pt;line-height:2;max-width:18cm;margin:2cm auto}.entry{padding-left:1.27cm;text-indent:-1.27cm;margin:0 0 .6em}a{color:inherit;text-decoration:none}.warning{color:#994f00;font-size:9pt}.rh-citation-sequence{white-space:nowrap}.modal:has(#rh-enrich-candidates){max-width:940px;max-height:92vh;overflow:auto}.rh-meta-candidate{margin:14px 0;padding:16px;border:1px solid #dfe7ed;border-radius:10px}.rh-meta-candidate .doi-metadata{max-height:310px}.rh-meta-candidate table{min-width:650px}</style></head><body><h1>Literaturverzeichnis</h1>'+entries+'</body></html>';saveFile('DIERS_RefHub_APA7_Literaturverzeichnis.html',text,'text/html;charset=utf-8')}
async function rhExportDocx(){return rhExportDownloadDocument('docx')}
async function rhExportPdf(){return rhExportDownloadDocument('pdf')}
function rhExportEnrichRef(id){rhEnrichCurrent(id)}
function rhExportEditRef(id){const r=refs.find(x=>x.id===id);if(r)rhOpenEditor(r)}
function rhExportViewHtml(){
 rhExportPrepareDraft();
 const records=rhApaAllRecords(),audits=rhExportAudit(records),unsupported=records.filter(r=>rhApaType(r)==='fallback');
 const selected=selectedExportRefs();
 return `<div class="heading"><div><div class="eyebrow">ZITATIONEN UND DOKUMENTE</div><h1>Export Studio</h1><div class="sub">Literaturverzeichnis und bibliografische Datenqualität prüfen</div></div></div><div class="panel section">${typeof rhExportProfilesHtml==='function'?rhExportProfilesHtml():''}<div class="toolbar"><button class="btn" onclick="rhTemplateManagerWord()">Word-Vorlagen verwalten</button><span class="small">Aktive Vorlage: ${esc((typeof rhSelectedTemplate==='undefined'||rhSelectedTemplate==='default')?'ExportTemplate.dotx':rhSelectedTemplate.slice(0,12)+'…')}</span></div><h3>1 · Referenzen auswählen</h3>${rhExportScopeControls()}<p class="sub">${records.length} Datensätze in der aktuellen Auswahl</p><div class="field"><label>Ausgabeformat</label><select id="rh-export-mode" class="input" onchange="rhExportMode=this.value;render()"><option value="apa" ${rhExportMode==='apa'?'selected':''}>APA 7 – Literaturverzeichnis (mehrere Referenztypen)</option><option value="fields" ${rhExportMode==='fields'?'selected':''}>Einfache Feldliste</option></select></div>${rhExportMode==='apa'?`<div class="note"><strong>APA-7-Arbeitsausgabe:</strong> Zeitschriftenartikel, Bücher, Buchbeiträge und Abschlussarbeiten erhalten eigene Formatierungen. Die interne RefHub-Nummer ist optional. Dies ersetzt noch keinen vollständig validierten CSL-Zitierprozessor.</div><label class="rh-export-sequence-toggle"><input type="checkbox" id="rh-export-seq" ${rhExportShowSequence?'checked':''} onchange="rhExportShowSequence=this.checked;render()"> Interne RefHub-Laufnummer am Ende jedes Eintrags anzeigen</label>${unsupported.length?`<p class="rh-export-warning">${unsupported.length} andere Referenztypen erhalten eine gekennzeichnete APA-ähnliche Ersatzdarstellung. Kein Eintrag wurde ausgelassen.</p>`:''}<h3 style="margin-top:21px">2 · Datenqualität</h3><p class="sub">${audits.length?`${audits.length} von ${records.length} Referenzen mit Hinweisen.`:'Keine offenen Hinweise für die unterstützten Kernfelder.'} Die umfassende Recherche berücksichtigt auch ISBN, Auflagen, Herausgeber, Hochschulen und weitere verfügbare Quelldaten unabhängig von APA 7. Suchtreffer werden zur Prüfung angeboten.</p>${audits.length?`<div class="rh-export-audit">${audits.map(x=>`<div><strong>Nr. ${esc(rhSequenceText(x.record))} · ${esc(x.record.title||'[Titel fehlt]')}</strong><div class="small">${esc(x.record.type)} · ${x.unsupported?'Typ derzeit nicht vollständig unterstützt. ':''}${x.missing.length?'Prüfen: '+esc(x.missing.join(' · ')):'Bibliografische Kernfelder vorhanden'}</div><div class="rh-export-actions"><button class="btn" onclick="rhExportEnrichRef('${esc(x.record.id)}')">Fehlende Metadaten suchen</button><button class="btn" onclick="rhExportEditRef('${esc(x.record.id)}')">Referenz bearbeiten</button></div></div>`).join('')}</div>`:''}<h3 style="margin-top:21px">3 · Bearbeitbare Dokumentvorschau</h3><div class="field"><label>Untertitel (optional)</label><input class="input" maxlength="240" placeholder="z. B. Surface Topography & Spinal Analysis" value="${esc(rhExportSubtitle)}" oninput="rhExportSubtitle=this.value"></div><p class="small">Die Bearbeitung verändert nur das Exportdokument, nicht die gespeicherten Referenzen. Kursivschrift über die Schaltfläche bzw. Strg+I. Die PDF-/DOCX-Ausgabe verwendet die gleiche Vorschau.</p><div class="toolbar"><button class="btn" onclick="rhExportItalic()">Kursiv</button><button class="btn" onclick="rhExportResetDraft()">Vorschau zurücksetzen</button></div><div class="rh-export-apa-preview" id="exportpreview">${records.length?rhExportDraftEntries.map((html,i)=>`<p class="rh-export-entry rh-export-editable" contenteditable="true" spellcheck="false" aria-label="Literatureintrag ${i+1} bearbeiten" oninput="rhExportSaveDraft()">${html}</p>`).join(''):(rhUiPrefs.language==='en'?'No references available.':'Keine Referenzen vorhanden.')}</div>`:`<h3 style="margin-top:24px">2 · Felder für Textausgabe</h3><div class="toolbar"><button class="btn primary" onclick="rhFormatEditor()">Listenformat bearbeiten</button></div><p class="small">Aktuelle Felder: ${esc(rhCustomFormat.fields.join(" → "))}</p><h3 style="margin-top:24px">3 · Live-Vorschau</h3><div class="preview" id="exportpreview">${esc(formatted(selected))}</div>`}<div class="toolbar"><button class="btn primary" onclick="rhExportCopy()">In Zwischenablage kopieren</button><button class="btn" onclick="rhExportCopyFormatted()">Formatiert kopieren</button><button class="btn" onclick="rhExportTxt()">TXT herunterladen</button>${rhExportMode==='apa'?`<button class="btn" onclick="rhExportHtml()">Formatiertes HTML herunterladen</button><button class="btn primary" onclick="rhExportDocx()">Word-Dokument (.docx) erstellen</button><button class="btn primary" onclick="rhExportPdf()">PDF-Dokument erstellen</button>`:''}</div><div class="toolbar rh-exchange-toolbar"><span class="small">Bibliografischer Datenaustausch:</span><button class="btn" onclick="rhExchangeDownload('csv')">CSV</button><button class="btn" onclick="rhExchangeDownload('tsv')">TSV</button><button class="btn" onclick="rhExchangeDownload('ris')">RIS</button><button class="btn" onclick="rhExchangeDownload('bib')">BibTeX</button></div><div class="note"><strong>Word-Vorlage:</strong> DOCX und PDF verwenden ExportTemplate.dotx; die bearbeiteten Einträge und der optionale Untertitel werden übernommen.  Kein Exportformat wird als vollständig CSL-validiert ausgegeben.</div></div>`;
}
function rhProfileIncludes(r,profile){
 if(!profile||profile.scope==='all')return true;
 if(profile.scope==='view')return rhProfileViewIncludes(r,profile.viewFilters);
 if(profile.scope==='group')return (r.group||[]).includes(profile.group);
 if(profile.scope==='smart'){const g=smartGroups.find(g=>g.id===profile.group);return g?rhMatchesSmart(r,g.definition):false;}
 if(profile.scope==='combination'){const g=combinationGroups.find(g=>g.id===profile.group);return g?rhMatchesCombination(r,g.definition):false;}
 return false;
}
/* v0.14.20: ordered free-form bibliographic list formatter. Does NOT mutate source references. */
let rhCustomFormat={separator:'. ',recordSeparator:'\n\n',numbered:true,missing:'omit',fields:['authors','year','title','journal','doi'],authorStyle:'as-is',sort:'title'};
const RH_FORMAT_FIELDS=['authors','year','title','journal','doi','pmid','pmcid','isbn','issn','publisher','volume','issue','pages','abstract','keywords','language','url','type','notes','readStatus'];
function rhFieldValue(r,key){
 if(key.startsWith('custom:'))return String((r.customFields||{})[key.slice(7)]??'');
 if(key==='authors'&&rhCustomFormat.authorStyle==='first')return String(r.authors||'').split(';')[0].trim();
 return String(r[key]??'');
}
function rhFormattedRecords(arr,format=rhCustomFormat){
 const sep=String(format.separator??'. '), recordSep=String(format.recordSeparator??'\n\n');
 return arr.map((r,i)=>{
  const fields=(format.fields||[]).map(k=>rhFieldValue(r,k).trim());
  const pieces=fields.filter(Boolean);
  if(format.missing==='placeholder')for(let j=0;j<fields.length;j++)if(!fields[j])fields[j]='[–]';
  const prefix=format.numbered?'['+rhSequenceText(r)+'] ':'';
  return prefix+(format.missing==='placeholder'?fields:pieces).join(sep);
 }).join(recordSep)||'Keine Referenzen ausgewählt.';
}
function rhFormatAvailableFields(){
 const custom=new Set();refs.forEach(r=>Object.keys(r.customFields||{}).forEach(k=>custom.add(k)));
 rhFieldTemplates.forEach(t=>{if(t?.name)custom.add(t.name)});
 return [...RH_FORMAT_FIELDS,...[...custom].sort().map(k=>'custom:'+k)];
}
function rhFormatEditor(){
 const f=rhCustomFormat;
 modal(`<h2>Listenformat bearbeiten</h2><p class="small">Metadaten und eigene Felder in beliebiger Reihenfolge; leere Felder auslassen oder markieren.</p>
 <div class="field"><label>Feldreihenfolge (ein Feld je Zeile)</label><textarea class="input" rows="9" id="rh-format-fields">${esc(f.fields.join('\n'))}</textarea></div>
 <p class="small">Verfügbare Felder: ${esc(rhFormatAvailableFields().join(' · '))}</p>
 <div class="field"><label>Trennzeichen</label><input class="input" id="rh-format-sep" maxlength="40" value="${esc(f.separator)}"></div>
 <div class="field"><label>Datensatztrennung</label><select class="input" id="rh-format-record-sep"><option value="paragraph">Leerzeile</option><option value="line">Zeilenumbruch</option></select></div>
 <div class="field"><label>Fehlende Angaben</label><select class="input" id="rh-format-missing"><option value="omit">Auslassen</option><option value="placeholder">Als [–] kennzeichnen</option></select></div>
 <div class="field"><label>Autorenformat</label><select class="input" id="rh-format-authors"><option value="as-is">Alle Autoren (Originalformat)</option><option value="first">Nur erster Autor</option></select></div>
 <div class="field"><label>Sortierung</label><select class="input" id="rh-format-sort"><option value="title">Titel</option><option value="year">Jahr</option><option value="authors">Autoren</option><option value="sequence">Laufnummer</option></select></div><label><input type="checkbox" id="rh-format-numbered" ${f.numbered?'checked':''}> Interne Laufnummer</label>
 <div class="toolbar"><button class="btn primary" onclick="rhCommitFormatEditor()">Übernehmen</button><button class="btn" onclick="closeModal()">Abbrechen</button></div>`);
 document.getElementById('rh-format-record-sep').value=f.recordSeparator==='\n'?'line':'paragraph';
 document.getElementById('rh-format-missing').value=f.missing;
 document.getElementById('rh-format-authors').value=f.authorStyle;document.getElementById('rh-format-sort').value=f.sort||'title';
}
function rhCommitFormatEditor(){
 const fields=document.getElementById('rh-format-fields').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const available=new Set(rhFormatAvailableFields());
 if(fields.length<1||fields.length>45||fields.some(k=>!available.has(k))||new Set(fields).size!==fields.length){notify('Ungültige, doppelte oder unbekannte Feldbezeichnung.');return}
 rhCustomFormat={...rhCustomFormat,fields,separator:document.getElementById('rh-format-sep').value,recordSeparator:document.getElementById('rh-format-record-sep').value==='line'?'\n':'\n\n',missing:document.getElementById('rh-format-missing').value,authorStyle:document.getElementById('rh-format-authors').value,sort:document.getElementById('rh-format-sort').value,numbered:document.getElementById('rh-format-numbered').checked};
 exportFields=[...fields];closeModal();render();
}
let rhExportScope='all';
function rhExportScopeChange(scope){
 rhExportScope=['all','selected','view','profile'].includes(scope)?scope:'all';
 if(rhExportScope==='profile'&&!rhActiveExportProfile)rhExportScope='all';
 rhExportDraftKey='';render();
}
function rhExportScopeControls(){
 const count=refs.filter(r=>checked.has(r.id)).length;const viewCount=refs.filter(r=>rhExportViewRefs.includes(r.id)).length;const english=document.getElementById('rh-language-switch')?.value==='en';
 const scope=rhExportScope==='profile'&&!rhActiveExportProfile?'all':rhExportScope;
 return `<div class="field rh-export-scope"><label for="rh-export-scope">Referenzumfang für Vorschau und Export</label><select class="input" id="rh-export-scope" onchange="rhExportScopeChange(this.value)">
 <option value="all" ${scope==='all'?'selected':''}>Gesamte Bibliothek (${refs.length})</option>
 <option value="selected" ${scope==='selected'?'selected':''}>Ausgewählte Referenzen (${count})</option>
 <option value="view" ${scope==='view'?'selected':''}>${english?'Current filtered results':'Aktuelle Treffer/Ansicht'} (${viewCount})</option>
 ${rhActiveExportProfile?`<option value="profile" ${scope==='profile'?'selected':''}>Exportprofil: ${esc(rhActiveExportProfile.name)}</option>`:''}
 </select><p class="small">${english?'Preview and downloads use this exact reference scope. An empty selection is never expanded; current results are captured when opening Export Studio.':'Vorschau und Downloads verwenden genau diesen Umfang. Eine leere Auswahl wird nicht erweitert; aktuelle Treffer werden beim Öffnen des Export Studio übernommen.'}</p></div>`;
}
function selectedExportRefs(){let arr=refs.filter(r=>rhExportScope==='selected'?checked.has(r.id):rhExportScope==='view'?rhExportViewRefs.includes(r.id):rhExportScope==='profile'?rhProfileIncludes(r,rhActiveExportProfile):true);return arr.slice().sort((a,b)=>{const key=(rhCustomFormat.sort||'title');if(key==='sequence')return Number(a.sequence||0)-Number(b.sequence||0);return String(a[key]||'').localeCompare(String(b[key]||''),'de')})}function formatted(arr){return rhFormattedRecords(arr,rhCustomFormat)}function exportSelected(){nav('export')}async function rhExportSelectedPdfs(){try{notify(document.getElementById('rh-language-switch')?.value==='en'?'Creating PDF ZIP…':'PDF-ZIP wird erstellt …');const result=await window.RefHubPwa.exportSelectedPdfs([...checked]);const english=document.getElementById('rh-language-switch')?.value==='en';notify(english?`ZIP created: ${result.files} PDF(s) from ${result.references} selected reference(s).${result.withoutPdfs?` ${result.withoutPdfs} had no PDF.`:''}`:`ZIP erstellt: ${result.files} PDF(s) aus ${result.references} markierten Einträgen.${result.withoutPdfs?` ${result.withoutPdfs} ohne PDF.`:''}`)}catch(error){const english=document.getElementById('rh-language-switch')?.value==='en';notify((english?'PDF export failed: ':'PDF-Export fehlgeschlagen: ')+error.message)}}function copyExport(){navigator.clipboard.writeText(formatted(selectedExportRefs())).then(()=>notify('Literaturliste wurde kopiert.')).catch(()=>notify('Zwischenablage konnte nicht angesprochen werden.'))}var rhProfileDownloadName='';var rhProfileOutputName='';function saveFile(name,text,type){if(rhProfileDownloadName)name=rhProfileDownloadName+'.'+name.split('.').pop();rhProfileDownloadName='';const blob=new Blob([text],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}function downloadTxt(){saveFile('DIERS_RefHub_Referenzen.txt',formatted(selectedExportRefs()),'text/plain;charset=utf-8')}function downloadJson(){saveFile('DIERS_RefHub_Demo.json',JSON.stringify({refs,groups},null,2),'application/json')}function modal(html){document.getElementById('modalroot').innerHTML=`<div class="modalbg" onclick="if(event.target===this)closeModal()"><div class="modal">${html}</div></div>`}function closeModal(){document.getElementById('modalroot').innerHTML=''}function newGroup(){modal(`<h2>Neue Gruppe erstellen</h2><p class="sub">Neue Gruppen sind standardmäßig privat.</p><input id="groupname" class="input" placeholder="Gruppenname"><div class="toolbar" style="justify-content:flex-end">${button('Abbrechen','closeModal()')} ${button('Gruppe erstellen','createGroup()',true)}</div>`)}function createGroup(){let g=document.getElementById('groupname').value.trim();if(!g||groups.includes(g)||smartGroups.some(s=>s.name===g)){notify('Bitte einen neuen, eindeutigen Gruppennamen eingeben.');return}groups.push(g);persist();closeModal();showGroup(g)}function assignSelected(){if(!checked.size){notify('Bitte zuerst eine oder mehrere Referenzen markieren.');return}modal(`<h2>Referenzen einer Gruppe zuordnen</h2><p class="sub">${checked.size} markierte Referenzen · bestehende Gruppenzugehörigkeiten bleiben erhalten.</p><select id="assignGroup" class="input">${groups.map(g=>`<option>${esc(g)}</option>`).join('')}</select><div class="toolbar" style="justify-content:flex-end">${button('Abbrechen','closeModal()')} ${button('Zuordnen','commitAssign()',true)}</div>`)}function commitAssign(){let g=document.getElementById('assignGroup').value;refs.filter(r=>checked.has(r.id)).forEach(r=>{if(!r.group.includes(g))r.group.push(g)});persist();closeModal();render()}
function doiModal(){modal(`<h2>Referenz per DOI hinzufügen</h2><p class="sub">Öffentliche Crossref-Metadaten werden direkt abgerufen. Dafür benötigt der Browser Internetzugang.</p><label class="small">DOI / doi.org-Link</label><input id="doiinput" class="input" placeholder="10.xxxx/xxxxx" style="margin-top:8px"><div class="toolbar" style="justify-content:flex-end">${button('Abbrechen','closeModal()')} ${button('Metadaten abrufen','fetchDoi()',true)}</div><p class="small" id="doiMessage"></p>`);document.getElementById('doiinput').focus()}
async function fetchDoi(){const v=document.getElementById('doiinput').value.trim(),doi=v.replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:)/i,'').trim();if(!/^10\.\d{4,9}\/\S+$/i.test(doi)){document.getElementById('doiMessage').textContent='Bitte eine gültig formatierte DOI eingeben.';return}if(refs.some(r=>r.doi.toLowerCase()===doi.toLowerCase())){document.getElementById('doiMessage').textContent='Diese DOI ist bereits in der lokalen Bibliothek vorhanden.';return}document.getElementById('doiMessage').textContent='Crossref wird abgefragt …';try{let response=await fetch('/api/crossref/'+encodeURIComponent(doi),{headers:{Accept:'application/json'}});if(!response.ok)throw Error('HTTP '+response.status);let m=(await response.json()).message;let title=Array.isArray(m.title)?m.title[0]:m.title;if(!title)throw Error('Kein Titel im Metadatensatz');const author=(m.author||[]).map(a=>[a.family,a.given].filter(Boolean).join(', ')).join('; '),year=(m.published?.['date-parts']?.[0]?.[0]||m.issued?.['date-parts']?.[0]?.[0]||''),journal=m['container-title']?.[0]||m.publisher||'',type=m.type||'Journal Article';modal(`<h2>Metadaten-Vorschau</h2><p class="sub">Quelle: Crossref · Daten bitte vor Übernahme prüfen.</p><div class="field"><label>Titel</label><div class="value">${esc(title)}</div></div><div class="field"><label>Autoren</label><div class="value">${esc(author)}</div></div><div class="field"><label>Journal · Jahr</label><div class="value">${esc(journal)} · ${esc(year)}</div></div><div class="field"><label>DOI</label><div class="value">${esc(doi)}</div></div><div class="toolbar" style="justify-content:flex-end">${button('Abbrechen','closeModal()')} ${button('Referenz übernehmen','commitDoi()',true)}</div>`);window.pendingDoi={id:'ref-'+Date.now(),title,authors:author,year,journal,doi,type,abstract:'',pdf:false,group:view==='group'&&activeGroup?[activeGroup]:[],shared:false}}catch(e){document.getElementById('doiMessage').textContent='Abruf nicht möglich: '+e.message+' · Prüfe Internetzugang oder DOI.'}}
function commitDoi(){if(!window.pendingDoi)return;refs.unshift(window.pendingDoi);selected=window.pendingDoi.id;persist();closeModal();nav('library');window.pendingDoi=null}function manualModal(){modal(`<h2>Referenz manuell anlegen</h2><div class="field"><label>Titel *</label><input class="input" id="m-title"></div><div class="field"><label>Autoren</label><input class="input" id="m-authors"></div><div class="row"><div style="flex:1"><label class="small">Jahr</label><input class="input" id="m-year" type="number" placeholder="2026"></div><div style="flex:2"><label class="small">Journal</label><input class="input" id="m-journal"></div></div><div class="toolbar" style="justify-content:flex-end">${button('Abbrechen','closeModal()')} ${button('Anlegen','commitManual()',true)}</div>`)}function commitManual(){let title=document.getElementById('m-title').value.trim();if(!title){notify('Ein Titel ist erforderlich.');return}let r={id:'ref-'+Date.now(),title,authors:document.getElementById('m-authors').value.trim(),year:document.getElementById('m-year').value,journal:document.getElementById('m-journal').value,doi:'',type:'Journal Article',abstract:'',pdf:false,group:view==='group'&&activeGroup?[activeGroup]:[],shared:false};refs.unshift(r);selected=r.id;persist();closeModal();nav('library')}
function editRef(id){let r=refs.find(r=>r.id===id);if(!r)return;modal(`<h2>Referenz bearbeiten</h2><div class="field"><label>Titel</label><input class="input" id="e-title" value="${esc(r.title)}"></div><div class="field"><label>Autoren</label><input class="input" id="e-authors" value="${esc(r.authors)}"></div><div class="field"><label>Jahr</label><input class="input" id="e-year" value="${esc(r.year)}"></div><div class="field"><label>Journal</label><input class="input" id="e-journal" value="${esc(r.journal)}"></div><div class="field"><label>Abstract</label><textarea class="input" id="e-abstract">${esc(r.abstract)}</textarea></div><div class="toolbar" style="justify-content:flex-end">${button('Abbrechen','closeModal()')} ${button('Speichern',`commitEdit('${id}')`,true)}</div>`)}function commitEdit(id){let r=refs.find(r=>r.id===id);if(!r)return;r.title=document.getElementById('e-title').value.trim()||r.title;r.authors=document.getElementById('e-authors').value;r.year=document.getElementById('e-year').value;r.journal=document.getElementById('e-journal').value;r.abstract=document.getElementById('e-abstract').value;persist();closeModal();render()}function deleteRef(id){if(!confirm('Diese Referenz aus der privaten Bibliothek löschen?'))return;refs=refs.filter(r=>r.id!==id);checked.delete(id);selected=refs[0]?.id;persist();render()}function researchOpen(){let p=researchPlatform,q=researchQuery.trim();if(!q){notify('Bitte einen Suchbegriff eingeben.');return}let url=p==='PubMed'?'https://pubmed.ncbi.nlm.nih.gov/?term='+encodeURIComponent(q):p==='Europe PMC'?'https://europepmc.org/search?query='+encodeURIComponent(q):p==='OpenAlex'?'https://openalex.org/works?search='+encodeURIComponent(q):p==='Google Scholar'?'https://scholar.google.com/scholar?q='+encodeURIComponent(q):'https://www.researchgate.net/search?q='+encodeURIComponent(q);window.open(url,'_blank','noopener,noreferrer')}function resetData(){notify('Daten zurücksetzen ist in v0.12.0 nicht verfügbar.')}


/* v0.14.3 integrated PubMed Research Hub and lightweight post-hoc findings filter */
let rhResearchSource='PubMed';let rhResearchItems=[],rhResearchTotal=0,rhResearchOffset=0,rhFindingsPage=0,rhResearchError='',rhResearchBusy=false,rhResearchSearched=false,rhResearchLastQuery='',rhResearchCursor='*',rhResearchComplete=false;
let rhFindingsFilters={term:'',yearFrom:'',yearTo:'',type:'all',abstractOnly:false,doiOnly:false};
function rhResearchDuplicate(item){const doi=rhNormalizeDoi(item.doi||'').toLowerCase();return refs.find(r=>(doi&&rhNormalizeDoi(r.doi).toLowerCase()===doi)||(item.pmid&&String(r.pmid||'')===String(item.pmid))||(item.pmcid&&String(r.pmcid||'')===String(item.pmcid)))}
function rhFindingsMatch(r,f=rhFindingsFilters){
 const needle=String(f.term||'').toLocaleLowerCase().trim();
 const searchable=[r.title,r.authors,r.abstract,r.keywords].map(v=>Array.isArray(v)?v.join(' '):String(v||'')).join(' ').toLocaleLowerCase();
 if(needle&&!searchable.includes(needle))return false;
 const yr=Number(r.year);const hasYear=/^\d{4}$/.test(String(r.year||''));
 if(f.yearFrom&&(!hasYear||yr<Number(f.yearFrom)))return false;
 if(f.yearTo&&(!hasYear||yr>Number(f.yearTo)))return false;
 if(f.type!=='all'&&String(r.type||'Unbekannt')!==f.type)return false;
 if(f.abstractOnly&&!String(r.abstract||'').trim())return false;
 if(f.doiOnly&&!String(r.doi||'').trim())return false;
 return true;
}
function rhFindingsRowsMarkup(){
 const matches=rhResearchItems.map((r,i)=>({r,i})).filter(({r})=>rhFindingsMatch(r));
 const maxPage=Math.max(0,Math.ceil(matches.length/20)-1);rhFindingsPage=Math.min(rhFindingsPage,maxPage);
 const pageMatches=matches.slice(rhFindingsPage*20,(rhFindingsPage+1)*20);
 const rows=pageMatches.map(({r,i})=>{const dup=rhResearchDuplicate(r);return `<div class="panel section" style="margin-bottom:10px"><div class="row" style="align-items:flex-start;justify-content:space-between;gap:12px"><div style="flex:1;min-width:0"><strong>${esc(r.title)}</strong><div class="small" style="margin-top:6px">${esc(r.authors||'Autoren nicht verfügbar')} · ${esc(r.year||'o. J.')} · ${esc(r.type||'Typ unbekannt')}</div><div class="small">${esc(r.journal||'Journal unbekannt')}${r.doi?' · DOI: '+esc(r.doi):''}${r.pmid?' · PMID: '+esc(r.pmid):''}${r.pmcid?' · PMCID: '+esc(r.pmcid):''}</div></div><div>${dup?'<span class="status ok">Bereits vorhanden</span>':button('In Bibliothek übernehmen',`rhResearchImport(${i})`,true)}</div></div>${r.abstract?`<details style="margin-top:9px"><summary class="small">Abstract anzeigen</summary><p class="small" style="white-space:pre-wrap">${esc(r.abstract)}</p></details>`:''}<div class="toolbar"><a href="${esc(r.url||(rhResearchSource==='PubMed'?'https://pubmed.ncbi.nlm.nih.gov/'+encodeURIComponent(r.pmid):rhResearchSource==='OpenAlex'?'https://openalex.org/'+encodeURIComponent(r.openalexId||r.sourceId||''):'https://europepmc.org/article/'+encodeURIComponent(r.source||'MED')+'/'+encodeURIComponent(r.sourceId||r.pmid)))}" target="_blank" rel="noopener noreferrer" class="small">${esc(rhResearchSource)}-Eintrag öffnen</a></div></div>`}).join('');
 return `<div class="heading" style="margin-top:18px"><div><h2>Suchergebnisse</h2><div class="sub">${rhResearchComplete?'':'UNVOLLSTÄNDIG · '}${matches.length} passende Treffer aus ${rhResearchItems.length} geladenen von ${rhResearchTotal} ${esc(rhResearchSource)}-Fundstellen · Seite ${matches.length?rhFindingsPage+1:0} von ${Math.ceil(matches.length/20)}</div></div></div>${rows||'<div class="panel section">Keine Ergebnisse entsprechen diesen Filtern. Filter zurücksetzen.</div>'}<div class="toolbar">${rhFindingsPage>0?button('← Zurück',`rhGoFindingsPage(${rhFindingsPage-1})`):''}${(rhFindingsPage+1)*20<matches.length?button('Nächste 20 →',`rhGoFindingsPage(${rhFindingsPage+1})`,true):''}</div>`;
}
function rhFindingsFilterMarkup(){
 const f=rhFindingsFilters;
 const types=[...new Set(rhResearchItems.map(r=>String(r.type||'Unbekannt')))].sort();
 return `<div class="panel section" style="margin-top:14px"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">Findings Filter</h3>${button('Aktuelle Filter protokollieren','rhSaveCurrentResearchFilters()')}${button('Alle Filter zurücksetzen','rhResetFindings()')}</div><p class="small">Filter wirken auf alle bisher abgerufenen Ergebnisse; erst nach vollständigem Abruf auf die gesamte Fundstellenliste. Erst danach erfolgt die Seitenaufteilung in 20er-Schritte. Sie verändern keine Referenzen.</p><div class="field"><label>In Titel, Autoren, Abstract und Keywords suchen</label><input class="input" id="rhFilterText" value="${esc(f.term)}" placeholder="Suchbegriff in allen Treffern" oninput="rhSetFindings('term',this.value)"></div><div class="row" style="gap:10px;flex-wrap:wrap"><div class="field" style="flex:1;min-width:110px"><label>Jahr ab</label><input class="input" type="number" min="1800" max="2200" id="rhFilterFrom" value="${esc(f.yearFrom)}" placeholder="z. B. 2020" oninput="rhSetFindings('yearFrom',this.value)"></div><div class="field" style="flex:1;min-width:110px"><label>Jahr bis</label><input class="input" type="number" min="1800" max="2200" id="rhFilterTo" value="${esc(f.yearTo)}" placeholder="Optional" oninput="rhSetFindings('yearTo',this.value)"></div><div class="field" style="flex:2;min-width:180px"><label>Publikationstyp</label><select class="input" id="rhFilterType" onchange="rhSetFindings('type',this.value)"><option value="all">Alle Typen</option>${types.map(t=>`<option value="${esc(t)}" ${f.type===t?'selected':''}>${esc(t)}</option>`).join('')}</select></div></div><div class="row" style="gap:20px;flex-wrap:wrap;margin-top:7px"><label class="small"><input type="checkbox" ${f.abstractOnly?'checked':''} onchange="rhSetFindings('abstractOnly',this.checked)"> Nur mit Abstract</label><label class="small"><input type="checkbox" ${f.doiOnly?'checked':''} onchange="rhSetFindings('doiOnly',this.checked)"> Nur mit DOI</label></div></div>`;
}
function rhSetFindings(key,value){if(!Object.prototype.hasOwnProperty.call(rhFindingsFilters,key))return;rhFindingsFilters[key]=value;rhFindingsPage=0;const rows=document.getElementById('rhFindingsRows');if(rows)rows.innerHTML=rhFindingsRowsMarkup()}
function rhGoFindingsPage(page){rhFindingsPage=Math.max(0,page);const rows=document.getElementById('rhFindingsRows');if(rows)rows.innerHTML=rhFindingsRowsMarkup()}
function rhResetFindings(){rhFindingsPage=0;rhFindingsFilters={term:'',yearFrom:'',yearTo:'',type:'all',abstractOnly:false,doiOnly:false};const out=document.getElementById('rhResearchResults');if(out)out.innerHTML=rhResearchMarkup()}
function rhResearchMarkup(){if(!rhResearchSearched)return '<div class="panel section"><p class="sub">Bitte eine Suchanfrage eingeben. Die Syntax richtet sich nach der ausgewählten Datenbank.</p></div>';
 if(rhResearchError)return '<div class="panel section"><p class="status">'+esc(rhResearchError)+'</p>'+(rhResearchOffset>0?'<p class="small">Bereits geladene Treffer bleiben erhalten. Post-hoc-Filter sind bis zum vollständigen Abruf vorläufig.</p>'+button('Abruf fortsetzen','rhResearchSearch(true)',true):'')+'</div>'+(rhResearchItems.length?rhFindingsFilterMarkup()+'<div id="rhFindingsRows">'+rhFindingsRowsMarkup()+'</div>':'');
 return rhFindingsFilterMarkup()+'<div id="rhFindingsRows">'+rhFindingsRowsMarkup()+'</div>';
}
const RH_PUBMED_LIMIT=1000;
const RH_PUBMED_BATCH=100;
async function rhResearchSearch(resume=false){
 const input=document.getElementById('researchQuery');if(input)researchQuery=input.value;
 const platform=document.getElementById('platform');if(platform)researchPlatform=platform.value;
 if(!['PubMed','Europe PMC','OpenAlex'].includes(researchPlatform)){researchOpen();return}
 const q=researchQuery.trim();if(!q){notify('Bitte Suchbegriffe eingeben.');return}
 if(q.length>600){notify('Suchanfrage zu lang (max. 600 Zeichen).');return}
 if(rhResearchBusy)return;
 // A changed query/source must never silently reuse an older result cursor.
 resume=!!resume&&rhResearchLastQuery===q&&rhResearchSource===researchPlatform&&!rhResearchComplete&&rhResearchOffset>0;
 if(!resume){rhResearchItems=[];rhResearchTotal=0;rhResearchOffset=0;rhResearchCursor='*';rhFindingsPage=0;rhResearchLastQuery=q;rhResearchComplete=false;
  rhFindingsFilters={term:'',yearFrom:'',yearTo:'',type:'all',abstractOnly:false,doiOnly:false};}
 rhResearchBusy=true;rhResearchSearched=false;rhResearchError='';rhResearchSource=researchPlatform;
 const status=document.getElementById('rhResearchStatus'),btn=document.getElementById('rhResearchSubmit');if(btn)btn.disabled=true;
 try{
  let offset=rhResearchOffset;let total=resume?rhResearchTotal:null;let cursor=rhResearchCursor;
  const items=resume?[...rhResearchItems]:[];
  const seen=new Set(items.map(r=>String(r.doi||r.pmid||r.pmcid||r.id||r.sourceId)));
  while(total===null||offset<total){
   if(status)status.textContent=`${rhResearchSource}-Fundstellen werden geladen … ${offset} von ${total===null?'?':total}`;
   const isEurope=rhResearchSource==='Europe PMC';const isOpenAlex=rhResearchSource==='OpenAlex';
   const cursorArg=isEurope?'&cursorMark='+encodeURIComponent(cursor):'';
   const data=await rhFetchJson((isEurope?'/api/europepmc/search':isOpenAlex?'/api/openalex/search':'/api/pubmed/search')+'?term='+encodeURIComponent(q)+'&retstart='+offset+'&retmax='+RH_PUBMED_BATCH+cursorArg,isEurope?95000:isOpenAlex?45000:45000);
   if(total===null){total=Math.max(0,Number(data.total)||0);rhResearchTotal=total;
    if(total>RH_PUBMED_LIMIT)throw new Error(`Die Recherche enthält ${total} Treffer. Maximal ${RH_PUBMED_LIMIT} Treffer werden unterstützt. Bitte die Suche eingrenzen.`)}
   const page=Array.isArray(data.results)?data.results:[];
   if(offset<total&&!page.length)throw new Error('Ein leerer Ergebnisblock wurde empfangen.');
   for(const r of page){const key=String(r.doi||r.pmid||r.pmcid||r.id||r.sourceId);if(!seen.has(key)){seen.add(key);items.push(r)}}
   const nextOffset=offset+page.length;
   if(nextOffset<=offset&&offset<total)throw new Error('Abruf ohne Fortschritt.');
   if(isEurope){
    if(nextOffset<total&&(!data.nextCursorMark||data.nextCursorMark===cursor))throw new Error('Europe PMC lieferte keinen gültigen Fortsetzungs-Cursor.');
    cursor=data.nextCursorMark||cursor;
   }
   offset=nextOffset;rhResearchOffset=offset;rhResearchCursor=cursor;rhResearchItems=[...items];rhResearchTotal=total;
   if(offset<total)await new Promise(resolve=>setTimeout(resolve,750));
  }
  rhResearchItems=items;rhResearchComplete=true;rhResearchError='';rhResearchSearched=true;if(rhPendingResearchFilters){rhFindingsFilters=rhPendingResearchFilters;rhPendingResearchFilters=null;}rhCaptureResearchHistory(true);
  const out=document.getElementById('rhResearchResults');if(out)out.innerHTML=rhResearchMarkup();
  if(status)status.textContent=`Recherche abgeschlossen: ${items.length} Datensätze geladen; ${total} ${rhResearchSource}-Fundstellen.`;rhUpdateSavedSearches();
 }catch(e){rhResearchSearched=true;rhResearchComplete=false;rhCaptureResearchHistory(false);
  rhResearchError=rhResearchSource+'-Abruf nicht abgeschlossen: '+e.message;
  const out=document.getElementById('rhResearchResults');if(out)out.innerHTML=rhResearchMarkup();
  if(status)status.textContent=`Recherche unvollständig: ${rhResearchOffset} von ${rhResearchTotal||'?'} Treffern verarbeitet. Bisher geladene Ergebnisse sind verfügbar.`;rhUpdateSavedSearches();
 }finally{rhResearchBusy=false;if(btn)btn.disabled=false}
}

function rhResearchImport(index){if(!rhDbReady){notify('IndexedDB-Datenbank ist noch nicht bereit.');return}if(rhDbError){notify('IndexedDB-Fehler: '+rhDbError);return}const item=rhResearchItems[index];if(!item)return;const existing=rhResearchDuplicate(item);if(existing){notify('Die Publikation ist bereits in deiner Bibliothek vorhanden.');return}const r=rhNormalizeRecord({...item,id:rhId(),sequence:rhNextSequence(),group:[],shared:false,pdf:false,metadataSources:[rhResearchSource],metadataRetrievedAt:new Date().toISOString()});refs.push(r);selected=r.id;checked.clear();query='';persist();nav('library');rhFocusLibraryEntry(r.id);}

/* v0.14.3 Google Scholar: browser-based search + user-supplied BibTeX import; no scraping. */
let rhScholarPending=[];
function rhScholarPanel(){
 const box=document.getElementById('rhScholarImport');if(!box)return;
 if(researchPlatform!=='Google Scholar'){box.innerHTML='';return}
 box.innerHTML=`<section class="rh-scholar-instructions"><h3 style="margin:0 0 9px">Google Scholar – Literatur übernehmen</h3>
 <p class="sub">Google Scholar bietet keine offizielle öffentliche Such-API. Die Suche öffnet sich daher in deinem Browser; die bibliografischen Angaben lassen sich über BibTeX in RefHub importieren.</p>
 <ol><li>Oben Suchbegriff eingeben und <b>Recherche im Browser öffnen</b> auswählen.</li><li>Beim gewünschten Scholar-Treffer auf <b>Zitieren</b> und anschließend <b>BibTeX</b> klicken.</li><li>Den BibTeX-Inhalt hier einfügen oder eine <code>.bib</code>-Datei auswählen.</li><li>Vorschau prüfen und Referenz(en) importieren.</li></ol>
 <label class="small" for="rhScholarBib">BibTeX-Inhalt (auch mehrere Einträge möglich)</label>
 <textarea class="input" id="rhScholarBib" placeholder="@article{key,&#10;  title={Titel},&#10;  author={Muster, Anna},&#10;  year={2025}&#10;}"></textarea>
 <div class="toolbar"><input type="file" id="rhScholarFile" accept=".bib,.txt,text/plain" aria-label="BibTeX-Datei auswählen" style="max-width:225px;font-size:12px"><button class="btn" onclick="rhScholarPreview()">BibTeX prüfen</button></div>
 <div id="rhScholarPreview" role="status" class="small"></div></section>`;
 const file=box.querySelector('#rhScholarFile');file.onchange=async()=>{const f=file.files?.[0];if(!f)return;if(f.size>1024*1024){notify('Datei zu groß (maximal 1 MB).');return}box.querySelector('#rhScholarBib').value=await f.text();rhScholarPreview()};
}
function rhFoldSearch(v){return String(v||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[łŁ]/g,'l').replace(/[øØ]/g,'o').replace(/[đĐ]/g,'d').replace(/[ß]/g,'ss').toLocaleLowerCase()}
function rhBibClean(x){
 let s=String(x||'').trim();
 if((s.startsWith('{')&&s.endsWith('}'))||(s.startsWith('"')&&s.endsWith('"')))s=s.slice(1,-1);
 const accents={"'":'\u0301','`':'\u0300','"':'\u0308','^':'\u0302','~':'\u0303','.':'\u0307','=':'\u0304','u':'\u0306','v':'\u030c','H':'\u030b','c':'\u0327','k':'\u0328','r':'\u030a','b':'\u0331','d':'\u0323'};
 // BibTeX allows both \\'{S} and \\'S; compose to Unicode NFC.
 s=s.replace(/\\(['`"^~.=uvHckrbd])\s*(?:\{\s*(\\?[A-Za-z])\s*\}|(\\?[A-Za-z]))/g,(_,accent,braced,bare)=>{
  let base=(braced||bare).replace(/^\\/,'');if(base==='i')base='ı';if(base==='j')base='ȷ';
  return (base+accents[accent]).normalize('NFC');
 });
 const symbols={L:'Ł',l:'ł',ss:'ß',SS:'ẞ',ae:'æ',AE:'Æ',oe:'œ',OE:'Œ',o:'ø',O:'Ø',aa:'å',AA:'Å',dh:'ð',DH:'Ð',th:'þ',TH:'Þ'};
 s=s.replace(/\\(ss|SS|ae|AE|oe|OE|aa|AA|dh|DH|th|TH|[LlOo])\b\s*/g,(_,name)=>symbols[name]||'');
 s=s.replace(/\\([&%_$#{}])/g,'$1').replace(/[{}]/g,'').replace(/\\[a-zA-Z]+\s*/g,' ').replace(/\s+/g,' ').trim();
 return s.normalize('NFC');
}
function rhBibEntries(src){
 const text=String(src||'');if(text.length>1024*1024)throw Error('Maximal 1 MB BibTeX-Inhalt');const items=[];let pos=0;
 while(pos<text.length){const at=text.indexOf('@',pos);if(at<0)break;const match=/^@([a-zA-Z]+)\s*([({])/.exec(text.slice(at));if(!match){pos=at+1;continue}
 const type=match[1].toLowerCase();const open=match[2],close=open==='{'?'}':')';let start=at+match[0].length,depth=1,quoted=false,escaped=false,end=-1;
 for(let i=start;i<text.length;i++){const c=text[i];if(escaped){escaped=false;continue}if(c==='\\'){escaped=true;continue}if(c==='"'){quoted=!quoted;continue}if(quoted)continue;if(c===open)depth++;else if(c===close&&--depth===0){end=i;break}}
 if(end<0)throw Error('BibTeX-Eintrag nicht vollständig geschlossen');pos=end+1;if(['comment','string','preamble'].includes(type))continue;
 const inside=text.slice(start,end);let firstComma=inside.indexOf(',');if(firstComma<0)continue;let body=inside.slice(firstComma+1);const fields={};let i=0;
 while(i<body.length){while(i<body.length&&/[\s,]/.test(body[i]))i++;const fm=/^([a-zA-Z][\w-]*)\s*=\s*/.exec(body.slice(i));if(!fm){if(i<body.length)i++;continue}i+=fm[0].length;let value='';if(body[i]==='{'){let d=1;i++;const st=i;for(;i<body.length;i++){if(body[i]==='{')d++;else if(body[i]==='}'&&--d===0)break}if(d!==0)throw Error('BibTeX-Feld '+fm[1]+' ist nicht geschlossen');value=body.slice(st,i);i++}else if(body[i]==='"'){i++;const st=i;let back=false;for(;i<body.length;i++){if(body[i]==='"'&&!back)break;back=body[i]==='\\'&&!back}value=body.slice(st,i);i++}else{const st=i;while(i<body.length&&body[i]!==',')i++;value=body.slice(st,i)}fields[fm[1].toLowerCase()]=rhBibClean(value)}
 const types={article:'Journal Article',book:'Book',incollection:'Book Section',inproceedings:'Conference Paper',phdthesis:'Thesis',mastersthesis:'Thesis',techreport:'Report',misc:'Generic',unpublished:'Preprint'};
 const title=fields.title||'';if(!title)continue;let authors=(fields.author||'').split(/\s+and\s+/i).map(a=>a.trim()).filter(Boolean).join('; ');
 items.push({title,authors,year:(fields.year||fields.date||'').match(/\d{4}/)?.[0]||'',journal:fields.journal||fields.booktitle||'',volume:fields.volume||'',issue:fields.number||'',pages:fields.pages||'',articleNumber:fields.eid||fields.articleno||fields['article-number']||'',doi:rhNormalizeDoi(fields.doi||''),url:fields.url||'',publisher:fields.publisher||'',issn:fields.issn||'',publicationDate:fields.date||'',abstract:fields.abstract||'',keywords:fields.keywords||'',type:types[type]||'Generic',bibtexKey:inside.slice(0,firstComma).trim()});
 if(items.length>200)throw Error('Maximal 200 BibTeX-Einträge pro Import')
 }
 if(!items.length)throw Error('Keine gültigen BibTeX-Publikationen mit Titel erkannt');return items;
}

/* v0.14.3: BibTeX import from the library – same validation and DOI lookup as Research Hub. */
function rhScholarQuickModal(){
 rhScholarPending=[];
 modal(`<h2>BibTeX importieren</h2><p class="sub">Scholar-Zitation direkt hier einfügen oder .bib-Datei auswählen. Fehlende Angaben bleiben leer; diese Local-First-PWA fragt keine Metadatenserver ab. Unklare Zuordnungen bleiben zur Prüfung.</p>
 <textarea class="input" id="rhScholarBib" aria-label="BibTeX-Inhalt" placeholder="@article{key, title={...}, author={...}, year={...}}" style="min-height:155px;width:100%;font-family:Consolas,monospace"></textarea>
 <div class="toolbar"><input type="file" id="rhScholarFile" accept=".bib,.txt,text/plain" style="max-width:215px;font-size:12px"><button class="btn primary" onclick="rhScholarPreview()">BibTeX prüfen</button><button class="btn" onclick="closeModal()">Schließen</button></div>
 <div id="rhScholarPreview" role="status" class="small" style="max-height:45vh;overflow:auto"></div>`);
 const file=document.getElementById('rhScholarFile');file.onchange=async()=>{const f=file.files?.[0];if(!f)return;if(f.size>1024*1024){notify('Datei zu groß (maximal 1 MB).');return}document.getElementById('rhScholarBib').value=await f.text();rhScholarPreview()};
}
function rhEnrichCandidateCard(c, i, target, chooseAction){
 const compare=[['Titel','title'],['Erstautor','authors'],['Jahr','year'],['Journal','journal'],['Band','volume'],['Heft','issue'],['Seiten','pages'],['Artikelnummer','articleNumber']];
 const rows=compare.map(([name,k])=>{
  const a=String(target?.[k]||'').trim(), b=String(c?.[k]||'').trim();
  if(!a&&!b)return '';
  const conflict=a&&b&&((k==='title'?rhIdentityText(a)!==rhIdentityText(b):k==='authors'?rhFirstSurname(a)!==rhFirstSurname(b):rhIdentityText(a)!==rhIdentityText(b)));
  return `<div class="rh-meta-line${conflict?' rh-meta-conflict':''}"><span>${name}</span><span>${esc(b||'Nicht angegeben')}${conflict?`<small>Vorhanden: ${esc(a)}</small>`:''}</span></div>`;
 }).join('');
 const doi=rhNormalizeDoi(c.doi||'');if(!/^10\.\d{4,9}\/[^\s<>"']+$/i.test(doi))return '';
 const url='https://doi.org/'+encodeURI(doi).replace(/'/g,'%27');
 return `<div class="rh-meta-candidate"><div class="rh-meta-head"><strong>${esc(c.source||'Datenquelle')}</strong> <span class="status">${c.match==='strong'?'Titel, Autor und Jahr passend':'Bitte bibliografisch prüfen'}</span></div>
 <div class="rh-meta-doi">${esc(doi)} <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">DOI öffnen ↗</a></div>
 <div class="rh-meta-comparison">${rows}</div><div class="toolbar"><button class="btn primary" onclick="${chooseAction}${i})">Metadaten übernehmen und speichern</button></div></div>`;
}
function rhScholarRenderPreview(){
 const target=document.getElementById('rhScholarPreview');if(!target)return;
 const known=rhScholarPending.filter(r=>rhScholarIdentity(r).status==='duplicate').length;
 const reviews=rhScholarPending.filter(r=>rhScholarIdentity(r).status==='review').length;
 target.innerHTML=`<p><b>${rhScholarPending.length} Einträge erkannt</b> · ${known} Dubletten · ${reviews} mögliche Dubletten</p><div class="rh-scholar-review">${rhScholarPending.map((r,i)=>{
 const quality=rhBibApaStatus(r);
 const qualityHtml=r.type==='Journal Article'?`<div class="rh-bib-quality ${quality.state==='core'?'rh-bib-ok':'rh-bib-warning'}"><strong>${esc(quality.label)}</strong>${quality.missing.length?`<div>Fehlend: ${esc(quality.missing.join(', '))}</div>`:''}${quality.notes.length?`<div class="small">${esc(quality.notes.join(' · '))}</div>`:''}</div>`:`<div class="small">${esc(quality.label)}</div>`;
 return `<div class="rh-scholar-entry"><b>${i+1}. ${esc(r.title)}</b><div class="small">${esc(r.authors||'')} · ${esc(r.year)} · ${esc(r.doi||'DOI fehlt')}</div><p class="small">${esc(r.enrichNote||'')}</p>${qualityHtml}<div class="small">${rhScholarDisplayStatus(r)}</div>${rhDuplicateComparison(r,rhScholarIdentity(r))}${r.enrichCandidates?.length?`<details><summary>${r.enrichCandidates.length} Metadaten-Kandidat(en) vergleichen und auswählen</summary>${r.enrichCandidates.map((c,j)=>rhEnrichCandidateCard(c,j,r,`rhScholarChooseCandidate(${i},`)).join('')}</details>`:''}</div>`;
 }).join('')}</div><button class="btn primary" style="margin-top:12px" onclick="rhScholarCommit()">Eindeutig neue Referenzen importieren</button><p class="hint">Kernfelder werden lokal geprüft; fehlende Angaben bleiben unverändert leer. Keine erfundenen Angaben und kein automatisches Überschreiben. Die APA-7-Ausgabe bleibt eine Journal-Vorschau, noch kein vollständiger CSL-Prozessor.</p>`;
}

function rhScholarChooseCandidate(itemIndex, candidateIndex){
 const item=rhScholarPending[itemIndex],c=item?.enrichCandidates?.[candidateIndex];if(!item||!c)return;
 const doi=rhNormalizeDoi(c.doi);if(!/^10\.\d{4,9}\/\S+$/i.test(doi))return;
 // The comparison card is the informed user decision. One click merges only blanks.
 if(item.doi && rhNormalizeDoi(item.doi).toLowerCase()!==doi.toLowerCase()){
   notify('Vorhandene DOI weicht ab – keine automatische Änderung.');return;
 }
 rhBibFillMissing(item,c);
 item.enrichCandidates=[];item.enrichNote='Bibliografische Angaben manuell ausgewählt ('+(c.source||'Metadatenquelle')+')';
 rhScholarRenderPreview();
}

function rhBibFillMissing(item,c){
 if(!item||!c)return [];
 const added=[];
 for(const f of ['doi','title','authors','year','journal','volume','issue','pages','articleNumber','publisher','issn','url']){
   const value=String(c[f]||'').trim();
   if(value && !String(item[f]||'').trim()){
     item[f]=f==='doi'?rhNormalizeDoi(value):value;added.push(f);
   }
 }
 if(added.length){item.metadataSources=[...new Set([...(item.metadataSources||[]),c.source||'Metadatenrecherche'])];}
 return added;
}
function rhBibApaStatus(item){
 if(item.type!=='Journal Article')return {state:'other',missing:[],label:'APA-7-Prüfung für diesen Publikationstyp folgt im Export Studio'};
 const missing=[];
 for(const [key,label] of [['title','Titel'],['authors','Autoren'],['year','Jahr'],['journal','Zeitschrift']])if(!String(item[key]||'').trim())missing.push(label);
 if(!String(item.pages||'').trim()&&!String(item.articleNumber||'').trim())missing.push('Seiten / Artikelnummer (falls vergeben)');
 const notes=[];
 if(!String(item.volume||'').trim())notes.push('Band prüfen (falls vergeben)');
 if(!String(item.issue||'').trim())notes.push('Heft prüfen (falls vergeben)');
 if(!String(item.doi||'').trim())notes.push('DOI nicht vorhanden / nicht ermittelt');
 return {state:missing.length?'incomplete':'core',missing,notes,label:missing.length?'Bibliografische Kernfelder fehlen':'Journal-Kernfelder für die APA-7-Vorschau vorhanden'};
}

/* BibTeX may omit DOI; conservative cross-source identity resolution. */
function rhIdentityText(v){return String(v||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/<[^>]*>/g,' ').replace(/&[a-z]+;/gi,' ').replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ')}
function rhFirstSurname(v){let a=String(v||'').split(/\s*;\s*|\s+and\s+/i)[0].trim();if(!a)return '';if(a.includes(','))return rhIdentityText(a.split(',')[0].split(/\s+/)[0]);const words=a.replace(/\./g,' ').trim().split(/\s+/);return rhIdentityText(words.length>1?words[words.length-1]:words[0])}
function rhIdentitySimilarity(a,b){
 const aa=rhIdentityText(a),bb=rhIdentityText(b);if(!aa||!bb)return 0;if(aa===bb)return 1;
 const left=new Set(aa.split(' ')),right=new Set(bb.split(' '));let intersection=0;for(const w of left)if(right.has(w))intersection++;
 return 2*intersection/(left.size+right.size);
}
function rhIdNumber(v){return String(v||'').replace(/\D/g,'').replace(/^0+(?=\d)/,'')}
function rhScholarIdentity(item, pool=refs){
 const doi=rhNormalizeDoi(item.doi||'').toLowerCase(),pmid=rhIdNumber(item.pmid),title=rhIdentityText(item.title),year=String(item.year||'').trim(),author=rhFirstSurname(item.authors);
 for(const r of pool){const d=rhNormalizeDoi(r.doi||'').toLowerCase();if(doi&&d&&doi===d)return {status:'duplicate',ref:r,reason:'identische DOI'};
  if(pmid&&rhIdNumber(r.pmid)&&pmid===rhIdNumber(r.pmid))return {status:'duplicate',ref:r,reason:'identische PMID'};
 }
 if(!title)return {status:'new'};
 let candidate=null,score=0,reason='';
 for(const r of pool){const rt=rhIdentityText(r.title);if(!rt)continue;
  const sim=rhIdentitySimilarity(title,rt);if(sim<0.86)continue;
  const ry=String(r.year||'').trim(),ra=rhFirstSurname(r.authors),hasSameYear=!!(year&&ry&&year===ry),hasSameAuthor=!!(author&&ra&&author===ra);
  // A different DOI, year or first author never permits automatic deduplication.
  if(sim===1&&hasSameYear&&hasSameAuthor&&!(doi&&r.doi&&doi!==rhNormalizeDoi(r.doi).toLowerCase()))
    return {status:'duplicate',ref:r,reason:'identischer Titel, Jahr und Erstautor'};
  if(sim===1 || (sim>=0.86 && (hasSameYear||hasSameAuthor))){if(sim>score){candidate=r;score=sim;reason=sim===1?'Gleicher Titel mit widersprüchlichen/fehlenden Angaben':'Ähnlicher Titel; bibliografische Angaben prüfen'}}
 }
 return candidate?{status:'review',ref:candidate,reason,similarity:score}:{status:'new'};
}
function rhDuplicateComparison(item,match){
 if(!match?.ref||match.status==='new')return '';
 const fields=[['Titel','title'],['Autoren','authors'],['Jahr','year'],['DOI','doi'],['PMID','pmid'],['Journal','journal'],['Band','volume'],['Heft','issue'],['Seiten','pages']];
 const rows=fields.map(([label,k])=>`<tr><th>${esc(label)}</th><td>${esc(String(item[k]||'—'))}</td><td>${esc(String(match.ref[k]||'—'))}</td></tr>`).join('');
 return `<details class="rh-duplicate-compare"><summary>Referenzen vergleichen (${esc(match.reason||'Dublettenprüfung')})</summary><div style="overflow-x:auto"><table><thead><tr><th>Feld</th><th>Import</th><th>Bibliothek (Nr. ${esc(String(match.ref.sequence||'—'))})</th></tr></thead><tbody>${rows}</tbody></table></div><p class="small">Es werden keine Daten automatisch zusammengeführt oder gelöscht. Mögliche Dubletten werden beim Import zurückgestellt.</p></details>`;
}
// v0.16.6: merge two existing records with explicit per-field conflict choices.
const RH_MERGE_EXCLUDE=new Set(['id','sequence','group','tags','notes','pdf','shared','customFields','customFieldTypes','metadataSources','authorsStructured','mergeHistory']);
async function rhMergeHash(r){
 // Server hashes recursive key sorting; sort deeply to match Python json.dumps(sort_keys=True).
 const sortDeep=x=>Array.isArray(x)?x.map(sortDeep):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,sortDeep(x[k])])):x;
 const raw=new TextEncoder().encode(JSON.stringify(sortDeep(r)));
 return [...new Uint8Array(await crypto.subtle.digest('SHA-256',raw))].map(x=>x.toString(16).padStart(2,'0')).join('');}
let rhMergePair=[];
function rhMergeConflicts(a,b){return [...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>!RH_MERGE_EXCLUDE.has(k)&&['string','number','boolean'].includes(typeof a[k])&&['string','number','boolean'].includes(typeof b[k])&&a[k]!==''&&b[k]!==''&&a[k]!==b[k]).sort()}
function rhMergeModal(){if(checked.size!==2){notify('Bitte genau zwei vorhandene Referenzen markieren.');return}
 rhMergePair=[...checked];const [a,b]=rhMergePair.map(id=>refs.find(r=>r.id===id));if(!a||!b)return;
 const fields=rhMergeConflicts(a,b);
 const rows=fields.map(k=>`<tr><th>${esc(k)}</th><td>${esc(String(a[k]))}</td><td>${esc(String(b[k]))}</td><td><select class="input" data-merge-choice="${esc(k)}"><option value="target">Nr. ${esc(String(a.sequence))}</option><option value="source">Nr. ${esc(String(b.sequence))}</option></select></td></tr>`).join('');
 modal(`<h2>Dubletten kontrolliert zusammenführen</h2><p class="sub">Nur verwenden, wenn beide Referenzen dieselbe Publikation beschreiben. Nr. ${esc(String(a.sequence))} bleibt als Referenz erhalten, Nr. ${esc(String(b.sequence))} wird nach Sicherung entfernt.</p><p><strong>${esc(a.title)}</strong> / <strong>${esc(b.title)}</strong></p><div style="overflow:auto;max-height:330px"><table><thead><tr><th>Feld</th><th>Nr. ${esc(String(a.sequence))}</th><th>Nr. ${esc(String(b.sequence))}</th><th>Übernehmen</th></tr></thead><tbody>${rows||'<tr><td colspan="4">Keine widersprüchlichen skalaren Felder</td></tr>'}</tbody></table></div><p class="small">Leere Felder werden ergänzt, Gruppen und Tags vereinigt, Notizen zusammengeführt, individuelle Feldkonflikte getrennt erhalten und PDFs neu zugeordnet. Beide Originaldatensätze werden im lokalen IndexedDB-Merge-Protokoll gesichert. Die Zusammenführung ist nicht automatisch rückgängig zu machen.</p><label><input type="checkbox" id="rh-merge-confirm"> Ich habe geprüft, dass beide Datensätze dieselbe Veröffentlichung beschreiben.</label><div class="toolbar">${button('Jetzt zusammenführen','rhMergeCommit()',true)}${button('Abbrechen','closeModal()')}</div><p id="rh-merge-status" class="small"></p>`);}
async function rhMergeCommit(){const status=document.getElementById('rh-merge-status');if(!status||!document.getElementById('rh-merge-confirm')?.checked){if(status)status.textContent='Bitte die Identität ausdrücklich bestätigen.';return}
 if(rhDbError||!rhDbReady){status.textContent='IndexedDB ist nicht bereit.';return}
 const [a,b]=rhMergePair.map(id=>refs.find(r=>r.id===id));if(!a||!b)return;
 const choices={};document.querySelectorAll('[data-merge-choice]').forEach(el=>choices[el.dataset.mergeChoice]=el.value);
 status.textContent='Speicherung und Zusammenführung laufen …';
 try{
  // Flush existing pending writes; avoid racing the server-side transaction.
  if(rhDbPending||rhDbInFlight){if(rhDbInFlight)throw Error('Bitte Speichervorgang abwarten und erneut versuchen.');await rhCommitDb();}
  if(rhDbError||rhDbPending||rhDbInFlight)throw Error('Bibliothek noch nicht vollständig gespeichert.');
  const previewResponse=await fetch('/api/library',{cache:'no-store'});if(!previewResponse.ok)throw Error('Bibliothek konnte nicht geprüft werden');
  const preview=await previewResponse.json(),rawA=preview.refs?.find(x=>x.id===a.id),rawB=preview.refs?.find(x=>x.id===b.id);
  if(!rawA||!rawB)throw Error('Ein Datensatz existiert nicht mehr.');
  // Compare normalized values rather than object key insertion order.
  const stable=x=>JSON.stringify(x,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  if(stable(rhNormalizeRecord(rawA))!==stable(a)||stable(rhNormalizeRecord(rawB))!==stable(b))throw Error('Referenzdaten haben sich geändert. Bitte Ansicht aktualisieren.');
  const body={target_id:a.id,source_id:b.id,choices,confirmation:'ZUSAMMENFUEHREN',target_before:await rhMergeHash(rawA),source_before:await rhMergeHash(rawB)};
  const response=await fetch('/api/library/merge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const result=await response.json();if(!response.ok)throw Error(result.error||'HTTP '+response.status);
  const fresh=await fetch('/api/library',{cache:'no-store'});if(!fresh.ok)throw Error('Zusammenführung abgeschlossen, bitte Seite neu laden');
  const data=await fresh.json();refs=data.refs.map(rhNormalizeRecord);groups=data.groups;groupSets=rhValidGroupSets(data.groupSets||[],groups);localStorage.setItem('refhub_group_sets_v1',JSON.stringify(groupSets));localStorage.setItem('refhub_refs_v1',JSON.stringify(refs));localStorage.setItem('refhub_groups_v1',JSON.stringify(groups));localStorage.setItem('refhub_group_sets_v1',JSON.stringify(groupSets));
  selected=a.id;checked.clear();closeModal();nav('library');notify('Zusammenführung abgeschlossen. Sicherungs-ID: '+result.audit_id.slice(0,8));
 }catch(err){status.textContent='Keine erneute Zusammenführung starten: '+err.message+' Bei unklarem Zustand Seite neu laden.';}
}
function rhScholarDisplayStatus(item){const result=rhScholarIdentity(item);return result.status==='duplicate'?`<strong style="color:#187f61">Bereits vorhanden (${esc(result.reason)})</strong>`:result.status==='review'?`<strong style="color:#a36116">Mögliche Dublette – manuell prüfen</strong>`:'<span style="color:#187f61">Neu</span>'}
async function rhScholarPreview(){const target=document.getElementById('rhScholarPreview');if(!target)return;try{
 rhScholarPending=rhBibEntries(document.getElementById('rhScholarBib').value);
 // Extract DOI even if Google Scholar BibTeX supplies only a doi.org URL.
 rhScholarPending.forEach(r=>{if(!r.doi&&r.url){const m=String(r.url).match(/(?:https?:\/\/)?(?:dx\.)?doi\.org\/(10\.\d{4,9}\/[^\s?#]+)/i);if(m)r.doi=rhNormalizeDoi(m[1])}});
 if(window.RefHubPwa)rhScholarPending.forEach(r=>{r.enrichNote='Kein automatischer Metadatenabruf; es werden nur Angaben aus der lokalen BibTeX-Datei importiert.'});else await rhScholarEnrichPending(target);
 rhScholarRenderPreview();
 }catch(e){rhScholarPending=[];target.textContent='Importprüfung: '+e.message}}

let rhScholarEnrichBusy=false;
async function rhEnrichLookup(r){
 const q=new URLSearchParams({title:String(r.title||''),year:String(r.year||''),authors:String(r.authors||'')});
 const res=await fetch('/api/metadata/enrich?'+q.toString(),{cache:'no-store'});const j=await res.json();if(!res.ok)throw Error(j.error||'HTTP '+res.status);return j;
}
function rhMergeEnriched(r,candidate){
 if(!candidate?.doi)return false;
 const doi=rhNormalizeDoi(candidate.doi);
 if(!/^10\.\d{4,9}\/\S+$/i.test(doi))return false;
 const other=refs.find(x=>x.id!==r.id&&rhNormalizeDoi(x.doi).toLowerCase()===doi.toLowerCase());
 if(other)return false;
 if(r.doi&&rhNormalizeDoi(r.doi).toLowerCase()!==doi.toLowerCase())return false;
 for(const f of ['doi','title','authors','year','journal','volume','issue','pages','articleNumber','publisher','bookTitle','editors','institution','thesisType'])if(!String(r[f]||'').trim()&&candidate[f])r[f]=candidate[f];
 r.metadataSources=[...new Set([...(r.metadataSources||[]),candidate.source||'Bibliografische Suche'])];r.metadataRetrievedAt=new Date().toISOString();return true;
}
async function rhScholarEnrichPending(target){
 rhScholarEnrichBusy=true;
 const list=rhScholarPending.filter(r=>rhScholarIdentity(r).status!=='duplicate' && r.type==='Journal Article' && (
  !r.doi || !r.authors || !r.year || !r.journal || !r.volume || !r.issue || (!r.pages&&!r.articleNumber)));
 let count=0;
 target.innerHTML='<p class="small">Bibliografische Kernfelder werden geprüft (0/'+list.length+'). Bitte noch nicht importieren.</p>';
 try{
  // Sequential requests: avoid flooding Crossref/OpenAlex, preserve each entry if a provider fails.
  for(const item of list){
   try{
    let result;
    if(item.doi){
      const res=await fetch('/api/metadata/by-doi?'+new URLSearchParams({doi:rhNormalizeDoi(item.doi)}),{cache:'no-store'});
      result=await res.json();if(!res.ok)throw Error(result.error||'HTTP '+res.status);
      const matching=(result.candidates||[]).filter(c=>rhNormalizeDoi(c.doi||'').toLowerCase()===rhNormalizeDoi(item.doi).toLowerCase());
      if(matching.length){
       // A known DOI identifies a work; choose provider with greatest coverage, fill only blanks.
       const preferred=[...matching].sort((a,b)=>rhBibCoverage(b)-rhBibCoverage(a));
       const filled=[];for(const c of preferred)filled.push(...rhBibFillMissing(item,c));
       item.enrichNote=filled.length?'Bestehende DOI: '+[...new Set(filled)].join(', ')+' ergänzt':'Vorhandene DOI geprüft; keine weiteren Angaben verfügbar';
      }else item.enrichNote='Zur vorhandenen DOI keine Metadaten gefunden';
    }else{
      result=await rhEnrichLookup(item);
      if(result.status==='automatic'&&result.candidate){
       const c=result.candidate,duplicate=refs.find(x=>rhNormalizeDoi(x.doi).toLowerCase()===rhNormalizeDoi(c.doi).toLowerCase());
       const filled=rhBibFillMissing(item,c);
       item.enrichNote=(duplicate?'Bereits vorhandene DOI erkannt':'Identität eindeutig zugeordnet')+(filled.length?' · ergänzt: '+filled.join(', '):'');
      }else{
       item.enrichCandidates=(result.candidates||[]);
       item.enrichNote=result.status==='review'?'Metadaten-Kandidaten prüfen – kein automatisches Überschreiben':result.errors?.length&&!result.providers?.length?'Metadatensuche nicht erreichbar':'Kein sicherer Metadatentreffer ('+Number((result.diagnostic?.examined?.Crossref||0)+(result.diagnostic?.examined?.OpenAlex||0))+' Kandidaten geprüft)';
      }
    }
   }catch(e){item.enrichNote='Metadatenabfrage fehlgeschlagen: '+e.message}
   count++;target.textContent='Metadaten werden geprüft: '+count+'/'+list.length;
  }
 }finally{rhScholarEnrichBusy=false}
}
function rhBibCoverage(c){return ['title','authors','year','journal','volume','issue','pages','articleNumber','publisher'].reduce((n,k)=>n+(c[k]?1:0),0)}

let rhEnrichReviewCache=null;
function rhEnrichSelectCurrent(index){
 const cache=rhEnrichReviewCache;if(!cache)return;
 const r=refs.find(x=>x.id===cache.id),c=cache.candidates[index];if(!r||!c)return;
 const doi=rhNormalizeDoi(c.doi);
 const other=refs.find(x=>x.id!==r.id&&rhNormalizeDoi(x.doi).toLowerCase()===doi.toLowerCase());
 if(other){notify('Diese DOI gehört bereits zur Referenz Nr. '+rhSequenceText(other)+'. Keine Änderung.');return}
 // The card shows discrepancies before this action. Never overwrite any filled field.
 if(rhMergeEnriched(r,c)){persist();rhEnrichReviewCache=null;closeModal();render();notify('Fehlende Angaben gespeichert.')}else notify('DOI konnte wegen eines Konflikts nicht übernommen werden.');
}

// v0.14.3: comprehensive metadata, regardless of reference type or DOI presence.
let rhMetadataReview=null;
const RH_METADATA_FIELDS=['doi','title','authors','year','journal','volume','issue','pages','articleNumber','publisher','bookTitle','editors','edition','isbn','issn','institution','thesisType','conferenceName','conferenceLocation','conferenceDate','publicationDate','language','url','abstract','keywords','shortTitle','journalAbbr','pmid','pmcid','series','seriesNumber','repository'];
function rhMetadataMissing(r,c){return RH_METADATA_FIELDS.filter(k=>String(c[k]??'').trim()&&!String(r[k]??'').trim())}
// v0.16.6: Keep author structures opt-in and avoid speculative person matching.
function rhMetaAuthorLabel(person){return [person.prefix,person.family].filter(Boolean).join(' ')+(person.given?', '+person.given:'')+(person.suffix?' '+person.suffix:'')}
function rhMetaAuthorKey(value){return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()}
function rhMetaAuthorEligible(r,c){
 const people=Array.isArray(c.authorsStructured)?c.authorsStructured:[];
 if(!people.length||!people.every(p=>p.family&&(!p.orcid||rhValidOrcid(p.orcid))))return false;
 if(Array.isArray(r.authorsStructured)&&r.authorsStructured.length)return false;
 const existing=String(r.authors||'').trim();
 if(!existing)return true; // Authors may be adopted along with structure from the same candidate.
 const oldNames=existing.split(/\s*;\s*/).filter(Boolean),newNames=people.map(rhMetaAuthorLabel);
 return oldNames.length===newNames.length&&oldNames.every((n,i)=>rhMetaAuthorKey(n)===rhMetaAuthorKey(newNames[i]));
}
function rhMetadataChoose(index){
 const state=rhMetadataReview;if(!state)return;const r=refs.find(x=>x.id===state.id),c=state.candidates[index];if(!r||!c)return;
 const card=document.getElementById('rh-meta-candidate-'+index);if(!card)return;
 const fields=[...card.querySelectorAll('input[data-meta-field]:checked')].map(el=>el.dataset.metaField);
 if(c.doi&&r.doi&&rhNormalizeDoi(r.doi).toLowerCase()!==rhNormalizeDoi(c.doi).toLowerCase()){notify('Dieser Kandidat hat eine abweichende DOI. Bitte bibliografische Identität zuerst klären.');return}
 if(fields.includes('doi')&&c.doi&&r.doi&&rhNormalizeDoi(r.doi).toLowerCase()!==rhNormalizeDoi(c.doi).toLowerCase()){notify('Abweichende DOI – bestehende Angabe bleibt geschützt.');return}
 const other=fields.includes('doi')&&c.doi&&refs.find(x=>x.id!==r.id&&rhNormalizeDoi(x.doi).toLowerCase()===rhNormalizeDoi(c.doi).toLowerCase());
 if(other){notify('DOI bereits einer anderen Referenz zugeordnet. Bitte Dublette prüfen.');return}
 const includeAuthors=!!card.querySelector('input[data-meta-authors]')?.checked;
 if(includeAuthors&&!rhMetaAuthorEligible(r,c)){notify('Autorennamen stimmen nicht eindeutig überein oder sind bereits strukturiert. Keine Änderung.');return}
 const saved=[];for(const k of fields){if(String(r[k]??'').trim()||!String(c[k]??'').trim())continue;r[k]=k==='doi'?rhNormalizeDoi(c[k]):c[k];saved.push({field:k,value:r[k],source:c.source||'Metadatenquelle'});}
 if(includeAuthors){
  if(!String(r.authors||'').trim()&&c.authors){r.authors=c.authors;saved.push({field:'authors',value:r.authors,source:c.source||'Metadatenquelle'});}
  r.authorsStructured=c.authorsStructured.map(p=>({family:p.family,given:p.given||'',prefix:p.prefix||'',suffix:p.suffix||'',orcid:p.orcid||''}));
  saved.push({field:'authorsStructured',value:'Strukturierte Autorennamen ('+r.authorsStructured.length+'), ORCID '+r.authorsStructured.filter(p=>p.orcid).length,source:c.source||'Metadatenquelle'});
 }
 // Provider originals are stored separately, not represented as APA fields.
 const importExtras=!!card.querySelector('input[data-meta-extra]')?.checked;
 if(importExtras){r.metadataExtra=r.metadataExtra||{};for(const [provider,raw] of Object.entries(c.metadataExtra||{}))if(!(provider in r.metadataExtra))r.metadataExtra[provider]=raw;}
 if(!saved.length&&!importExtras){notify('Keine Angaben zur Übernahme ausgewählt.');return}
 const timestamp=new Date().toISOString();r.metadataHistory=Array.isArray(r.metadataHistory)?r.metadataHistory:[];
 r.metadataHistory.push({at:timestamp,source:c.source||'Metadatenquelle',fields:saved,additionalSourceData:importExtras});
 r.metadataSources=[...new Set([...(r.metadataSources||[]),c.source||'Metadatenquelle'])];r.metadataRetrievedAt=timestamp;
 persist();rhMetadataReview=null;closeModal();render();notify(saved.length+' Felder ergänzt'+(importExtras?' · Quelldaten gespeichert':'')+'.');
}
function rhMetadataCandidateCard(c,i,r){
 const fields=rhMetadataMissing(r,c);
 const rows=fields.map(k=>`<tr><td><label><input type="checkbox" data-meta-field="${esc(k)}" checked> ${esc(RH_FIELDS[k]||k)}</label></td><td class="small">—</td><td>${esc(String(c[k]).slice(0,250))}</td><td class="small">${esc(c.source||'Unbekannt')}</td></tr>`).join('');
 const structuredAvailable=rhMetaAuthorEligible(r,c);
 const authorWidget=structuredAvailable?`<label style="display:block;margin:12px 0"><input type="checkbox" data-meta-authors> Strukturierte Autorennamen${c.authorsStructured.some(p=>p.orcid)?' und vorhandene ORCID-Kennungen':''} übernehmen (optional) – ${c.authorsStructured.length} Personen, Reihenfolge geprüft</label>`:`<p class="small">Strukturierte Autoren: ${Array.isArray(r.authorsStructured)&&r.authorsStructured.length?'bereits vorhanden – unverändert':'nicht eindeutig zuordenbar oder von der Quelle nicht verfügbar'}.</p>`;
 const noChange=RH_METADATA_FIELDS.filter(k=>c[k]&&r[k]).map(k=>`<div class="small" style="margin:4px 0"><b>${esc(RH_FIELDS[k]||k)}:</b> bereits vorhanden (${esc(String(r[k]).slice(0,140))})</div>`).join('');
 const url=String(c.url||'');const safeUrl=/^https:\/\/[a-z0-9.-]+(?:[:/]|$)/i.test(url)?url:'';
 return `<div class="rh-meta-candidate" id="rh-meta-candidate-${i}"><div class="rh-meta-head"><strong>${esc(c.source||'Datenquelle')}</strong><span class="status">${c.match==='doi'?'DOI-basierter Datensatz':c.match==='strong'?'Starke Übereinstimmung':'Bitte Identität prüfen'}</span></div><p class="small">${esc(c.title||'')} · ${esc(c.authors||'')} · ${esc(c.year||'')}</p>${safeUrl?`<a target="_blank" rel="noopener noreferrer" href="${esc(safeUrl)}">Quelle öffnen ↗</a>`:''}
 <h4 style="margin:12px 0 7px">Diese Angaben werden ergänzt (abwählbar)</h4>${fields.length?`<div class="doi-metadata"><table><thead><tr><th>Feld</th><th>Bisher</th><th>Neuer Wert</th><th>Quelle</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<p class="small">Keine fehlenden Standardfelder gefunden.</p>'}
 ${authorWidget}<details><summary>Bereits vorhandene Felder – unverändert</summary>${noChange||'<p class="small">Keine</p>'}</details>
 <label class="small" style="display:block;margin-top:10px"><input type="checkbox" data-meta-extra checked> Zusätzliche Originaldaten aus der Quelle speichern</label>
 <details><summary>Zusätzliche Originaldaten ansehen</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:180px;overflow:auto">${esc(JSON.stringify(c.metadataExtra||{},null,2).slice(0,6500))}</pre></details>
 <div class="toolbar"><button class="btn primary" onclick="rhMetadataChoose(${i})">Ausgewählte Angaben übernehmen und speichern</button></div></div>`;
}
async function rhEnrichCurrent(id){
 const r=refs.find(x=>x.id===id);if(!r)return;rhMetadataReview=null;
 modal('<h2>Alle fehlenden Metadaten suchen</h2><p class="sub">Pro Kandidat sind die neuen Felder mit bisherigen Werten und Datenquelle aufgeführt. Häkchen entfernen, wenn ein Feld nicht übernommen werden soll.</p><p id="rh-enrich-status" class="sub">Metadatenquellen werden abgefragt …</p><div id="rh-enrich-candidates"></div>');
 try{
  const q=new URLSearchParams({title:r.title||'',authors:r.authors||'',year:r.year||'',doi:rhNormalizeDoi(r.doi||''),type:r.type||''});
  const res=await fetch('/api/metadata/comprehensive?'+q,{cache:'no-store'});const data=await res.json();if(!res.ok)throw Error(data.error||'HTTP '+res.status);
  const status=document.getElementById('rh-enrich-status'),box=document.getElementById('rh-enrich-candidates');if(!status||!box)return;
  const c=data.candidates||[];rhMetadataReview={id,candidates:c};
  status.textContent=c.length?c.length+' Kandidat(en). Nur aktivierte fehlende Felder werden ergänzt. Bitte bibliografische Identität prüfen.':'Keine hinreichend passenden Metadaten gefunden.';
  if(data.errors?.length)status.textContent+=' Nicht erreichbar: '+data.errors.join(' · ');
  box.innerHTML=c.map((x,i)=>rhMetadataCandidateCard(x,i,r)).join('');
 }catch(e){const n=document.getElementById('rh-enrich-status');if(n)n.textContent='Metadatensuche fehlgeschlagen: '+e.message}
}
function rhScholarCommit(){if(rhScholarEnrichBusy){notify('Metadatenprüfung läuft noch.');return}if(!rhDbReady||rhDbError){notify('IndexedDB-Datenbank ist nicht bereit.');return}if(!rhScholarPending.length)return;let added=0,duplicates=0,review=0,last=null;const seenNew=[];
 for(const item of rhScholarPending){const identity=rhScholarIdentity(item,[...refs,...seenNew]);if(identity.status==='duplicate'){duplicates++;continue}if(identity.status==='review'){review++;continue}
 const r=rhNormalizeRecord({...item,id:rhId(),sequence:rhNextSequence(),group:[],shared:false,pdf:false,metadataSources:[...new Set(['Google Scholar (BibTeX)',...(item.metadataSources||[])])],metadataRetrievedAt:new Date().toISOString()});refs.push(r);seenNew.push(r);added++;last=r.id;
 }rhScholarPending=[];if(document.getElementById('rhScholarBib')?.closest('.modalbg'))closeModal();if(added){selected=last;checked.clear();query='';persist();nav('library');rhFocusLibraryEntry(last)}notify(added+' neue Referenz(en); '+duplicates+' Dubletten übersprungen; '+review+' zur Prüfung zurückgestellt.');}


/* DIERS RefHub v0.2: structured reference editor and DOI-first workflow */
const RH_FIELDS={title:'Titel',authors:'Autoren',year:'Erscheinungsjahr',journal:'Journal / Quelle',volume:'Volume',issue:'Issue',pages:'Seiten',articleNumber:'Artikelnummer',doi:'DOI',url:'URL',publisher:'Verlag',edition:'Auflage',bookTitle:'Buchtitel',editors:'Herausgeber',institution:'Hochschule / Institution',thesisType:'Art der Abschlussarbeit',website:'Website',abstract:'Abstract',keywords:'Keywords',pmid:'PMID',pmcid:'PMCID',issn:'ISSN',isbn:'ISBN',shortTitle:'Kurztitel',journalAbbr:'Journal-Abkürzung',publicationDate:'Publikationsdatum',language:'Sprache',notes:'Persönliche Notizen',articleType:'Artikeltyp',conferenceName:'Konferenz / Veranstaltung',conferenceLocation:'Konferenzort',conferenceDate:'Konferenzdatum',series:'Reihe',seriesNumber:'Reihennummer',repository:'Repositorium',standardNumber:'Normnummer',standardBody:'Normungsorganisation',patentNumber:'Patentnummer',patentCountry:'Patentland',patentAssignee:'Anmelder / Inhaber',patentFilingDate:'Anmeldedatum',patentGrantDate:'Erteilungsdatum',datasetVersion:'Datensatzversion',reportNumber:'Berichtsnummer',accessDate:'Zugriffsdatum'};
const RH_TYPES=['Journal Article','Book','Book Section','Thesis','Web Page','Report','Conference Paper','Preprint','Dataset','Standard','Patent','Generic'];
const RH_TYPES_FIELDS={
 'Journal Article':['title','authors','year','journal','volume','issue','pages','articleNumber','doi','url'],
 'Book':['title','authors','year','publisher','edition','isbn','doi','url'],
 'Book Section':['title','authors','year','bookTitle','editors','publisher','pages','edition','isbn','doi','url'],
 'Thesis':['title','authors','year','institution','thesisType','repository','doi','url'],
 'Web Page':['title','authors','year','website','url','doi'],
 'Report':['title','authors','year','institution','publisher','reportNumber','doi','url'],
 'Conference Paper':['title','authors','year','conferenceName','conferenceLocation','conferenceDate','bookTitle','editors','publisher','pages','doi','url'],
 'Preprint':['title','authors','year','publisher','doi','url'],
 'Dataset':['title','authors','year','publisher','datasetVersion','doi','url'],
 'Standard':['title','authors','year','standardBody','standardNumber','publisher','doi','url'],
 'Patent':['title','authors','year','patentNumber','patentCountry','patentAssignee','patentFilingDate','patentGrantDate','doi','url'],
 'Generic':['title','authors','year','publisher','doi','url']
};
const RH_MORE=['abstract','keywords','pmid','pmcid','issn','isbn','journalAbbr','shortTitle','publicationDate','language','articleType','conferenceName','conferenceLocation','conferenceDate','series','seriesNumber','repository','edition','publisher','bookTitle','editors','institution','thesisType','standardNumber','standardBody','patentNumber','patentCountry','patentAssignee','patentFilingDate','patentGrantDate','datasetVersion','reportNumber','accessDate','notes'];
const RH_INPUTTEXT=new Set(['authors','abstract','notes','keywords']);
function rhId(){return 'ref-'+(crypto.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2))}
function rhNormalizeDoi(raw){let doi=String(raw||'').trim().replace(/^(?:https?:\/\/)?(?:dx\.)?doi\.org\//i,'').replace(/^doi\s*:\s*/i,'').trim();try{doi=decodeURIComponent(doi)}catch{}return doi.replace(/[.\s]+$/,'')}
function rhNormalizeRecord(r){const out={type:'Journal Article',title:'',authors:'',year:'',journal:'',volume:'',issue:'',pages:'',articleNumber:'',doi:'',url:'',abstract:'',keywords:'',group:[],pdf:false,shared:false,...r};out.doi=rhNormalizeDoi(out.doi);
 out.authorsStructured=Array.isArray(out.authorsStructured)?out.authorsStructured.filter(x=>x&&typeof x==='object').map(x=>({family:String(x.family||''),given:String(x.given||''),prefix:String(x.prefix||''),suffix:String(x.suffix||''),orcid:String(x.orcid||'')})):[];
 out.readStatus=['unread','reading','read'].includes(out.readStatus)?out.readStatus:'unread';
 out.notes=String(out.notes||'');
 out.tags=Array.isArray(out.tags)?[...new Set(out.tags.map(x=>String(x).trim()).filter(Boolean))]:String(out.tags||'').split(/[,;\n]/).map(x=>x.trim()).filter(Boolean);
 out.customFields=out.customFields&&typeof out.customFields==='object'&&!Array.isArray(out.customFields)?out.customFields:{};
 out.customFieldTypes=out.customFieldTypes&&typeof out.customFieldTypes==='object'&&!Array.isArray(out.customFieldTypes)?out.customFieldTypes:{};
 return out}
refs=refs.map(rhNormalizeRecord);
/* v0.5: One immutable running number per reference, including old browser records. */
const RH_SEQ_KEY='refhub_seq_next_v1';
function rhMigrateSequences(){
  let used=new Set(), highest=0;
  for(const r of refs){let n=Number(r.sequence);if(Number.isSafeInteger(n)&&n>0&&!used.has(n)){used.add(n);highest=Math.max(highest,n)}else r.sequence=null}
  let next=Math.max(highest+1,Number(localStorage.getItem(RH_SEQ_KEY))||1);
  for(const r of refs){if(r.sequence===null){while(used.has(next))next++;r.sequence=next;used.add(next);next++}}
  localStorage.setItem(RH_SEQ_KEY,String(Math.max(next,highest+1)));
}
function rhNextSequence(){let n=Math.max(1,Number(localStorage.getItem(RH_SEQ_KEY))||1,...refs.map(r=>(Number(r.sequence)||0)+1));localStorage.setItem(RH_SEQ_KEY,String(n+1));return n}
function rhSequenceText(r){return String(Number(r.sequence)||0)}
function rhFirstAuthor(r){const first=String(r.authors||'').split(/\s*;\s*|\n/)[0]?.trim()||'';return first.includes(',')?first.split(',')[0].trim():(first.split(/\s+/).filter(Boolean).at(-1)||'Unbekannt')}
function rhFileSlug(s){return String(s||'').replace(/ä/g,'ae').replace(/Ä/g,'Ae').replace(/ö/g,'oe').replace(/Ö/g,'Oe').replace(/ü/g,'ue').replace(/Ü/g,'Ue').replace(/ß/g,'ss').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9-]/g,'').slice(0,65)||'Unbekannt'}
rhMigrateSequences();

function rhAuthors(a){let people=String(a||'').split(/\s*;\s*|\n/).map(v=>v.trim()).filter(Boolean);return people.map(p=>{let bits=p.split(',').map(x=>x.trim());if(bits.length>1){let initials=bits.slice(1).join(' ').match(/\p{L}+/gu)?.map(x=>x[0].toUpperCase()+'.').join(' ')||'';return bits[0]+(initials?', '+initials:'')}return p}).filter(Boolean)}
function rhApaText(r){const names=rhAuthors(r.authors),authors=names.length===0?'[Autor unbekannt]':names.length===1?names[0]:names.length<=20?names.slice(0,-1).join(', ')+', & '+names.at(-1):names.slice(0,19).join(', ')+', … '+names.at(-1);const year=r.year?String(r.year):'n.d.';let prefix=`${authors} (${year}). ${String(r.title||'[Titel fehlt]').trim().replace(/[.!?]+$/,'')}. `;const url=r.doi?'https://doi.org/'+rhNormalizeDoi(r.doi):String(r.url||'');if(r.type==='Journal Article'){let source=r.journal?String(r.journal).trim():'[Journal fehlt]';let volume=r.volume?`, ${String(r.volume).trim()}`:'';let issue=r.issue?`(${String(r.issue).trim()})`:'';let pages=r.pages?`, ${String(r.pages).trim()}`:r.articleNumber?`, Article ${String(r.articleNumber).trim()}`:'';return {prefix,source,volume,issue,pages,url}}return {prefix,source:r.bookTitle||r.publisher||r.institution||r.website||'',volume:'',issue:'',pages:r.pages?'. '+r.pages:'',url}}
function rhApaHtml(r){const p=rhApaText(r);return esc(p.prefix)+(r.type==='Journal Article'?`<i>${esc(p.source)}${p.volume?`, ${esc(p.volume.slice(2))}`:''}</i>${esc(p.issue)}${esc(p.pages)}.`:`<i>${esc(p.source)}</i>.`)+(p.url?' '+esc(p.url):'')}
function rhApaPlain(r){const p=rhApaText(r);if(r.type==='Journal Article')return p.prefix+p.source+p.volume+p.issue+p.pages+'.'+(p.url?' '+p.url:'');return p.prefix+p.source+'.'+(p.url?' '+p.url:'')}
function rhCheck(r){const missing=[];if(!r.title?.trim())missing.push('Titel');if(!r.authors?.trim())missing.push('Autoren');if(!r.year)missing.push('Jahr');if(r.type==='Journal Article'){if(!r.journal?.trim())missing.push('Journal');if(!r.volume?.trim())missing.push('Volume (falls vergeben)');if(!r.pages?.trim()&&!r.articleNumber?.trim())missing.push('Seiten/Artikelnummer (falls vergeben)')}return missing}
function rhField(id,val='',klass=''){return `<div class="edit-cell ${klass}"><label for="rh-${id}">${esc(RH_FIELDS[id]||id)}</label>${RH_INPUTTEXT.has(id)?`<textarea id="rh-${id}" class="input" rows="${id==='abstract'?4:id==='notes'?3:2}" data-rh-field="${id}">${esc(val||'')}</textarea>`:`<input id="rh-${id}" class="input" data-rh-field="${id}" value="${esc(val||'')}" ${id==='year'?'inputmode="numeric"':''} autocomplete="off">`}</div>`}
function rhFieldClass(f){return ['year','volume','issue','pages','articleNumber'].includes(f)?'quarter':['doi','url','isbn','issn','publisher','edition','institution','thesisType','website','pmid','pmcid','publicationDate','language','journalAbbr','shortTitle','articleType','editors'].includes(f)?'half':''}

// RefHub v0.14.3: private workflow fields, independent of bibliographic metadata.
const RH_READ_STATUS={unread:'Ungelesen',reading:'In Bearbeitung',read:'Gelesen'};
function rhTagList(text){return [...new Set(String(text||'').split(/[,;\n]/).map(x=>x.trim()).filter(Boolean))].slice(0,60)}
// v0.14.3: backward-compatible typed custom fields. Values stay plain strings for existing exports.
const RH_CUSTOM_TYPES={text:'Text',date:'Datum',number:'Zahl',boolean:'Ja/Nein',select:'Auswahl'};
function rhCustomDef(raw){if(typeof raw==='string')return {type:RH_CUSTOM_TYPES[raw]?raw:'text',options:[]};const type=RH_CUSTOM_TYPES[raw?.type]?raw.type:'text';return {type,options:Array.isArray(raw?.options)?raw.options.map(v=>String(v).trim()).filter(Boolean).slice(0,30):[]}}
function rhCustomValueControl(type,value='',options=[]){const val=String(value??'');if(type==='boolean')return `<select class="input" data-custom-value><option value="" ${!val?'selected':''}>Nicht angegeben</option><option value="Ja" ${val==='Ja'?'selected':''}>Ja</option><option value="Nein" ${val==='Nein'?'selected':''}>Nein</option></select>`;if(type==='select'){let opts=[...new Set(options.map(v=>String(v).trim()).filter(Boolean))];return `<select class="input" data-custom-value><option value="">Bitte auswählen</option>${opts.map(x=>`<option value="${esc(x)}" ${x===val?'selected':''}>${esc(x)}</option>`).join('')}${val&&!opts.includes(val)?`<option value="${esc(val)}" selected>${esc(val)} (bisheriger Wert)</option>`:''}</select>`;}return `<input class="input" data-custom-value maxlength="3000" type="${type==='date'?'date':type==='number'?'number':'text'}" ${type==='number'?'step="any"':''} value="${esc(val)}" placeholder="Wert">`}
function rhCustomRow(key='',value='',definition='text'){
 const template=rhTemplateFor(key),stored=rhCustomDef(definition), compatible=template&&(!value||stored.type===template.type)&&(!value||template.type!=='select'||template.options.includes(String(value)));
 const def=compatible?rhCustomDef(template):stored;const fixed=!!compatible;
 return `<div class="rh-custom-row" style="display:grid;grid-template-columns:minmax(100px,1fr) minmax(95px,.75fr) minmax(130px,1.5fr) auto;gap:8px;margin:7px 0"><input class="input" data-custom-key maxlength="100" placeholder="Feldname" value="${esc(key)}" ${fixed?'readonly title="Zentral definierte Feldvorlage"':''}><select class="input" data-custom-type onchange="rhCustomTypeChange(this)" ${fixed?'disabled title="Feldtyp zentral verwaltet"':''}>${Object.entries(RH_CUSTOM_TYPES).map(([k,v])=>`<option value="${k}" ${def.type===k?'selected':''}>${v}</option>`).join('')}</select><span data-custom-control>${rhCustomValueControl(def.type,value,def.options)}</span><button type="button" class="btn" onclick="this.closest('.rh-custom-row').remove()" aria-label="Feld entfernen">×</button><input type="hidden" data-custom-options value="${esc(def.options.join('\n'))}">${template&&!compatible?'<span class="small" style="grid-column:1/-1">Abweichung zur Feldvorlage – bestehende Werte wurden nicht verändert.</span>':''}</div>`;
}
function rhCustomTypeChange(select){const row=select.closest('.rh-custom-row'),old=row.querySelector('[data-custom-value]')?.value||'',next=select.value;let options=row.querySelector('[data-custom-options]').value.split('\n').filter(Boolean);if(next==='select'){const typed=prompt('Auswahlmöglichkeiten (eine pro Zeile):',options.join('\n'));if(typed===null){select.value='text';return rhCustomTypeChange(select)}options=[...new Set(typed.split('\n').map(x=>x.trim()).filter(Boolean))].slice(0,30);if(!options.length){notify('Bitte mindestens eine Auswahlmöglichkeit eingeben.');select.value='text';return rhCustomTypeChange(select)}}row.querySelector('[data-custom-options]').value=options.join('\n');row.querySelector('[data-custom-control]').innerHTML=rhCustomValueControl(next,next==='text'?old:'',options)}
function rhValidateCustom(type,value,key,options=[]){const v=String(value??'').trim();if(!v)return '';if(type==='date'){if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)throw Error('Ungültiges Datum im Feld '+key);return v;}if(type==='number'){if(!/^-?\d+(?:\.\d+)?$/.test(v)||!Number.isFinite(Number(v)))throw Error('Ungültige Zahl im Feld '+key);return String(Number(v));}if(type==='boolean'&&!['Ja','Nein'].includes(v))throw Error('Ungültiger Ja/Nein-Wert im Feld '+key);if(type==='select'&&!options.includes(v))throw Error('Ungültige Auswahl im Feld '+key);return v;}
function rhCustomAdd(){let root=document.getElementById('rh-custom-list');if(root&&root.children.length<40)root.insertAdjacentHTML('beforeend',rhCustomRow());else notify('Maximal 40 individuelle Felder pro Referenz.')}
function rhWorkflowHtml(r){return `<section class="editor-section" id="rh-workflow"><h3 style="margin:0 0 12px;font-size:14px">Meine Referenzverwaltung</h3><p class="small">Diese Angaben dienen deiner eigenen Arbeit und werden nicht in die Literaturzitation übernommen.</p><div class="edit-grid"><div class="edit-cell half"><label for="rh-read-status">Lesestatus</label><select class="input" id="rh-read-status">${Object.entries(RH_READ_STATUS).map(([id,label])=>`<option value="${id}" ${r.readStatus===id?'selected':''}>${label}</option>`).join('')}</select></div><div class="edit-cell"><label for="rh-tags">Tags (durch Komma getrennt)</label><input class="input" id="rh-tags" maxlength="3000" value="${esc((r.tags||[]).join(', '))}" placeholder="z. B. Validierung, Prothese"></div><div class="edit-cell"><label for="rh-work-notes">Persönliche Notizen</label><textarea class="input" id="rh-work-notes" rows="4" maxlength="20000">${esc(r.notes||'')}</textarea></div></div><h3 style="font-size:13px;margin:17px 0 7px">Individuelle Felder</h3><div id="rh-custom-list">${Object.entries(r.customFields||{}).map(([k,v])=>rhCustomRow(k,v,r.customFieldTypes?.[k]||'text')).join('')}</div><button type="button" class="btn" onclick="rhCustomAdd()">＋ Feld hinzufügen</button><select class="input" style="max-width:220px;display:inline-block;margin-left:8px" id="rh-use-template" onchange="if(this.value)rhAddTemplateField(this.value);this.value=''"><option value="">＋ Feldvorlage verwenden</option>${rhFieldTemplates.map(t=>`<option value="${esc(t.name)}">${esc(t.name)} (${esc(RH_CUSTOM_TYPES[t.type])})</option>`).join('')}</select><button class="btn" type="button" onclick="rhTemplateManager()">Feldvorlagen verwalten</button><p class="hint">Feldnamen müssen innerhalb einer Referenz eindeutig sein. Die Angaben werden in IndexedDB gespeichert.</p></section>`}
function rhWorkflowCollect(){
 let fields={},types={};for(const row of document.querySelectorAll('#rh-custom-list .rh-custom-row')){
 const key=row.querySelector('[data-custom-key]').value.trim(),value=row.querySelector('[data-custom-value]').value.trim();
 if(!key&&!value)continue;
 if(!key)throw Error('Bitte einen Namen für jedes individuelle Feld angeben.');
 if(Object.keys(fields).some(k=>k.toLocaleLowerCase()===key.toLocaleLowerCase()))throw Error('Doppelter individueller Feldname: '+key);
 const type=row.querySelector('[data-custom-type]').value;const options=row.querySelector('[data-custom-options]').value.split('\n').map(x=>x.trim()).filter(Boolean);
 if(type==='select'&&!options.length)throw Error('Auswahlfeld ohne Optionen: '+key);
 fields[key]=rhValidateCustom(type,value,key,options);
 if(type!=='text')types[key]={type,options:type==='select'?options:[]};
 }
 return {readStatus:document.getElementById('rh-read-status').value,tags:rhTagList(document.getElementById('rh-tags').value),notes:document.getElementById('rh-work-notes').value,customFields:fields,customFieldTypes:types};
}
function rhLibrarySearchText(r){return [r.title,r.authors,r.year,r.journal,r.doi,r.notes,(r.tags||[]).join(' '),Object.entries(r.customFields||{}).flat().join(' '),RH_READ_STATUS[r.readStatus]||''].join(' ')}
let rhEditingId=null;
function rhEditorHtml(r,mode){let basics=RH_TYPES_FIELDS[r.type]||RH_TYPES_FIELDS.Generic;return `<div class="editor-top"><div class="row" style="justify-content:space-between"><div><div class="eyebrow">${mode==='create'?'NEUE REFERENZ':'REFERENZ BEARBEITEN'}</div><h2 style="margin:5px 0 0">Bibliografische Angaben ${mode==='edit'?`· Nr. ${rhSequenceText(r)}`:''}</h2></div><button class="btn" onclick="closeModal()">✕ Schließen</button></div><div class="row" style="margin-top:12px"><label class="small" for="rh-type">Referenztyp</label><select id="rh-type" class="input" style="width:min(350px,100%)" onchange="rhChangeType(this.value)">${RH_TYPES.map(t=>`<option ${r.type===t?'selected':''}>${t}</option>`).join('')}</select><span class="hint">Standardfelder plus optionale Metadaten</span></div></div><div class="editor-body"><div id="rh-fields" class="edit-grid">${basics.map(f=>rhField(f,r[f],rhFieldClass(f))).join('')}</div><div class="toolbar"><button type="button" class="btn" onclick="rhNormalizeAuthorsField()">Autoren strukturiert bearbeiten</button><span class="hint">Speicherung: Nachname, Vorname; Nachname, Vorname</span></div>${rhAuthorEditorHtml()}<details class="editor-section" id="rh-extras"><summary>Weitere bibliografische Metadaten und Abstract</summary><div class="edit-grid">${([...new Set([...RH_MORE,...Object.keys(RH_FIELDS)])]).filter(x=>x!=='notes'&&!basics.includes(x)).map(f=>rhField(f,r[f],rhFieldClass(f))).join('')}</div></details>${rhWorkflowHtml(r)}<div class="editor-section"><div class="row" style="justify-content:space-between"><strong style="font-size:13px">APA-7-Vorschau (nach Referenztyp)</strong><span class="hint">Automatische Annäherung · kein CSL-Prozessor</span></div><div id="rh-apa" class="preview-apa" style="margin-top:11px"></div><div id="rh-quality" class="quality"></div></div></div><div class="editor-actions"><span class="hint" style="margin-right:auto">Speicherung in der lokalen IndexedDB-Bibliothek</span><button class="btn" onclick="closeModal()">Abbrechen</button><button class="btn primary" onclick="rhSaveEditor()">${mode==='create'?'Referenz anlegen':'Änderungen speichern'}</button></div>`}
function rhCollect(){const data={type:document.getElementById('rh-type')?.value||'Journal Article'};document.querySelectorAll('[data-rh-field]').forEach(el=>data[el.dataset.rhField]=el.value.trim());data.doi=rhNormalizeDoi(data.doi);return data}
function rhRefreshPreview(){const r=rhCollect();document.getElementById('rh-apa').innerHTML=rhApaFormat(r,true);const missing=rhApaQuality(r).missing;document.getElementById('rh-quality').innerHTML=missing.length?`<span class="status">Prüfen: ${missing.map(esc).join(' · ')}</span>`:`<span class="status ok">Bibliografische Kernfelder vorhanden</span>`;}
let rhEditorDraft={};function rhChangeType(next){const r={...rhEditorDraft,...rhCollect()};rhEditorDraft={...r};r.type=next;document.getElementById('rh-fields').innerHTML=(RH_TYPES_FIELDS[next]||RH_TYPES_FIELDS.Generic).map(f=>rhField(f,r[f],rhFieldClass(f))).join('');document.getElementById('rh-extras').querySelector('.edit-grid').innerHTML=([...new Set([...RH_MORE,...Object.keys(RH_FIELDS)])]).filter(f=>f!=='notes'&&!(RH_TYPES_FIELDS[next]||RH_TYPES_FIELDS.Generic).includes(f)).map(f=>rhField(f,r[f],rhFieldClass(f))).join('');rhRefreshPreview()}
function rhOpenEditor(record){rhEditorDraft={...(record||{})};rhEditingId=record?.id||null;const r=rhNormalizeRecord(record||{id:rhId(),type:'Journal Article',group:view==='group'&&activeGroup?[activeGroup]:[]});modal(rhEditorHtml(r,rhEditingId?'edit':'create'));document.querySelector('.modal').classList.add('editor-modal');document.querySelector('.editor-modal').addEventListener('input',e=>{if(e.target.matches('[data-rh-field]'))rhRefreshPreview()});rhRefreshPreview()}
function rhSaveEditor(){if(document.getElementById('rh-author-editor')&&!document.getElementById('rh-author-editor').hidden){notify('Bitte die Autorenbearbeitung zuerst übernehmen oder abbrechen.');return}let workflow;try{workflow=rhWorkflowCollect()}catch(ex){notify(ex.message);return}const data={...rhEditorDraft,...rhCollect(),...workflow};
 const authorText=(data.authorsStructured||[]).map(x=>[x.prefix,x.family].filter(Boolean).join(' ')+(x.given?', '+x.given:'')+(x.suffix?' '+x.suffix:'')).join('; ');
 if(authorText!==String(data.authors||'').trim())data.authorsStructured=[];
 if(!data.title?.trim()){notify('Bitte einen Titel eingeben.');document.getElementById('rh-title')?.focus();return}if(data.doi&&!/^10\.\d{4,9}\/\S+$/i.test(data.doi)){notify('Die DOI scheint ungültig zu sein. Bitte prüfen.');return}if(data.doi){const dup=refs.find(x=>x.id!==rhEditingId&&rhNormalizeDoi(x.doi).toLowerCase()===data.doi.toLowerCase());if(dup){notify('Diese DOI ist bereits vorhanden: '+dup.title);return}}if(rhEditingId){let idx=refs.findIndex(r=>r.id===rhEditingId);if(idx>=0)refs[idx]=rhNormalizeRecord({...refs[idx],...data})}else{let r=rhNormalizeRecord({id:rhId(),sequence:rhNextSequence(),...data,group:view==='group'&&activeGroup?[activeGroup]:[]});refs.unshift(r);selected=r.id}persist();closeModal();nav('library')}
function manualModal(){rhOpenEditor(null)}
function editRef(id){const r=refs.find(x=>x.id===id);if(r)rhOpenEditor(r)}
function renderDetails(){
  const r=refs.find(r=>r.id===selected),right=document.getElementById('right');
  if(!r){right.innerHTML='<div class="empty">Wähle eine Referenz aus.</div>';return}
  const missing=rhCheck(r);
  const bibliographic=[['Autoren',r.authors],['Jahr',r.year],['Journal / Quelle',r.journal||r.publisher],['Volume',r.volume],['Issue',r.issue],['Seiten',r.pages],['Artikelnummer',r.articleNumber],['DOI',r.doi||'Nicht vorhanden'],['PMID',r.pmid]];
  right.innerHTML=`<div class="eyebrow">REFERENZDETAILS</div><h2 style="margin-top:14px">${esc(r.title)}</h2><span class="status">${esc(r.type)}</span> <span class="status ok">Nr. ${rhSequenceText(r)}</span><h3>APA-7-Vorschau</h3><div class="preview-apa">${rhApaFormat(r,true)}</div><div class="quality">${missing.length?`<span class="status">Prüfen: ${esc(missing.join(', '))}</span>`:'<span class="status ok">Kernfelder vorhanden</span>'}</div><h3>Bibliografische Angaben</h3>${bibliographic.filter(([k,v])=>v!==undefined&&v!==null&&v!=='').map(([k,v])=>`<div class="field"><label>${esc(k)}</label><div class="value">${esc(v)}</div></div>`).join('')}<div class="toolbar"><button class="btn" onclick="rhEnrichCurrent('${r.id}')">Fehlende Metadaten suchen</button></div><details class="editor-section"><summary>Zusätzliche Quelldaten (Crossref, OpenAlex, Open Library)</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:240px;overflow:auto">${esc(JSON.stringify(r.metadataExtra||{},null,2))}</pre></details><details class="editor-section"><summary>Übernommene Metadaten – Änderungsverlauf</summary><div class="small">${(r.metadataHistory||[]).length?(r.metadataHistory||[]).slice().reverse().map(x=>`<div style="margin:8px 0;padding:8px;border-bottom:1px solid #ddd"><b>${esc(x.at||'')} · ${esc(x.source||'')}</b>${(x.fields||[]).map(f=>`<div>${esc(RH_FIELDS[f.field]||f.field)}: ${esc(String(f.value||''))}</div>`).join('')||'<div>Nur ergänzende Quelldaten</div>'}</div>`).join(''):'Noch keine protokollierten Ergänzungen.'}</div></details><h3>Persönliche Referenzverwaltung</h3><div class="field"><label>Lesestatus</label><div class="value">${esc(RH_READ_STATUS[r.readStatus]||'Ungelesen')}</div></div><div class="field"><label>Tags</label><div>${(r.tags||[]).map(t=>`<span class="chip">${esc(t)}</span>`).join('')||'<span class="small">Keine Tags</span>'}</div></div><div class="field"><label>Notizen</label><div class="value" style="white-space:pre-wrap">${esc(r.notes||'Keine Notizen')}</div></div><div class="field"><label>Individuelle Felder</label>${Object.entries(r.customFields||{}).map(([key,val])=>`<div class="value"><strong>${esc(key)}:</strong> ${esc(val)}</div>`).join('')||'<span class="small">Keine individuellen Felder</span>'}</div><div class="toolbar"><button class="btn" onclick="editRef('${r.id}')">Notizen, Tags und Felder bearbeiten</button></div><h3>PDF-Anhänge</h3><div class="toolbar"><button class="btn primary" onclick="rhChoosePdf('${r.id}')">+ PDF(s) hinzufügen</button></div><div id="rh-pdf-list" class="small">Dateien werden geladen …</div><div class="hint" style="margin-top:8px">Mehrere PDF-Dateien möglich; gespeichert werden Kopien. „PDF öffnen“ startet den Standard-PDF-Viewer dieses Rechners. Dateinamen werden erst nach erfolgreichem Import angezeigt.</div><h3>Abstract</h3><div class="value">${esc(r.abstract||'Kein Abstract vorhanden')}</div><h3>Gruppen</h3><div>${r.group.map(g=>`<span class="chip">${esc(g)}</span>`).join('')||'<span class="small">Keine Gruppen</span>'}</div><div class="toolbar" style="margin-top:23px">${button('Bearbeiten',`editRef('${r.id}')`,true)}${button('Löschen',`deleteRef('${r.id}')`)}</div><div class="note">Private Referenz · keine Freigabe aktiviert</div>`;
  rhRefreshPdfList(r.id);
}
function rhChoosePdf(refid){
  const r=refs.find(x=>x.id===refid);if(!r)return;
  const input=document.createElement('input');input.type='file';input.accept='.pdf,application/pdf';input.multiple=true;
  input.onchange=async()=>{if(!input.files?.length)return;let success=0,errors=[];
    for(const file of Array.from(input.files)){
      try{await rhUploadPdf(r,file);success++}catch(e){errors.push(file.name+': '+e.message)}
    }
    await rhRefreshPdfList(refid);
    notify(success+' PDF-Datei(en) hinzugefügt.'+(errors.length?' Fehler: '+errors.join(' | '):''));
  };input.click();
}
async function rhUploadPdf(r,file){
  if(!/\.pdf$/i.test(file.name)||file.size>30*1024*1024||file.size<8)throw Error('Bitte eine PDF-Datei zwischen 8 Byte und 30 MB auswählen.');
  const response=await fetch('/api/pdfs/'+encodeURIComponent(r.id),{method:'POST',headers:{'Content-Type':'application/pdf','X-Ref-Sequence':String(r.sequence),'X-Ref-Author':encodeURIComponent(rhFirstAuthor(r)),'X-Ref-Year':String(r.year||''),'X-Original-Filename':encodeURIComponent(file.name)},body:file});
  const result=await response.json();if(!response.ok)throw Error(result.error||'HTTP '+response.status);
  r.pdf=true;persist();return result;
}
async function rhRefreshPdfList(refid){
  const node=document.getElementById('rh-pdf-list');if(!node||selected!==refid)return;
  try{
    const res=await fetch('/api/pdfs/'+encodeURIComponent(refid),{cache:'no-store'});
    const result=await res.json();if(!res.ok)throw Error(result.error||'HTTP '+res.status);
    if(selected!==refid||!document.getElementById('rh-pdf-list'))return;
    const list=result.attachments||[];
    document.getElementById('rh-pdf-list').innerHTML=list.length?list.map((a,i)=>`<div class="field" style="margin:7px 0"><div style="font-size:12px;font-weight:650;overflow-wrap:anywhere">${esc(a.filename)}</div><div class="toolbar" style="margin:5px 0"><button class="btn" onclick="rhOpenPdf('${refid}','${a.id}')">PDF öffnen</button><button class="btn" onclick="rhRemovePdf('${refid}','${a.id}')">Entfernen</button></div></div>`).join(''):'<div class="small">Noch keine PDF-Datei importiert.</div>';
  }catch(error){if(selected===refid){const x=document.getElementById('rh-pdf-list');if(x)x.textContent='Anhänge nicht verfügbar: '+error.message}}
}
async function rhOpenPdf(refid,attachmentId){
  try{const res=await fetch('/api/pdfs/'+encodeURIComponent(refid)+'/open/'+encodeURIComponent(attachmentId),{method:'POST'});const result=await res.json();if(!res.ok)throw Error(result.error||'HTTP '+res.status)}
  catch(e){notify('PDF konnte nicht geöffnet werden: '+e.message)}
}
async function rhRemovePdf(refid,attachmentId){
  if(!confirm('Diese PDF-Kopie aus dem RefHub-Archiv entfernen? Die ursprüngliche Datei bleibt erhalten.'))return;
  try{const res=await fetch('/api/pdfs/'+encodeURIComponent(refid)+'/attachments/'+encodeURIComponent(attachmentId),{method:'DELETE'});const result=await res.json();if(!res.ok)throw Error(result.error||'HTTP '+res.status);await rhRefreshPdfList(refid)}
  catch(e){notify('Entfernen fehlgeschlagen: '+e.message)}
}
/* DOI workflow: Crossref primary, OpenAlex fallback + gap-filling, Europe PMC optional supplement. */
let rhDoiCandidate=null;
function doiModal(){rhDoiCandidate=null;modal(`<h2>Referenz per DOI hinzufügen</h2><p class="sub">DOI-first: Datensatz identifizieren, Metadaten aus mehreren Quellen vergleichen und vor dem Speichern prüfen.</p><label class="small">DOI oder doi.org-Link</label><input class="input" id="doiinput" placeholder="10.xxxx/xxxxx" style="margin-top:8px" onkeydown="if(event.key==='Enter')fetchDoi()"><div class="toolbar" style="justify-content:flex-end">${button('Abbrechen','closeModal()')}${button('Metadaten abrufen','fetchDoi()',true)}</div><div id="doiMessage" class="doi-status">Für Metadatenabfragen wird der lokale RefHub-Dienst verwendet; dieser fragt Crossref und OpenAlex ab.</div>`);document.getElementById('doiinput').focus()}
function rhCrossref(m,doi){const date=m.published?.['date-parts']?.[0]||m.issued?.['date-parts']?.[0]||[];return rhNormalizeRecord({type:({'journal-article':'Journal Article','book':'Book','book-chapter':'Book Section','posted-content':'Preprint','proceedings-article':'Conference Paper','dissertation':'Thesis','report':'Report'})[m.type]||'Generic',title:m.title?.[0]||'',authors:(m.author||[]).map(a=>[a.family,a.given].filter(Boolean).join(', ')).join('; '),year:date[0]||'',journal:m['container-title']?.[0]||'',volume:m.volume||'',issue:m.issue||'',pages:m.page||'',articleNumber:m['article-number']||'',doi:m.DOI||doi,url:m.URL||'',publisher:m.publisher||'',issn:(m.ISSN||[]).join('; '),isbn:(m.ISBN||[]).join('; '),abstract:(m.abstract||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim(),publicationDate:date.join('-'),language:m.language||''})}
function rhOpenAlex(w,doi){const year=w.publication_year||'',loc=w.primary_location||{},source=loc.source||{},biblio=w.biblio||{};return rhNormalizeRecord({title:w.display_name||w.title||'',authors:(w.authorships||[]).map(x=>{const n=x.author?.display_name||'';const a=n.trim().split(' ');return a.length>1?a.at(-1)+', '+a.slice(0,-1).join(' '):n}).join('; '),year,journal:source.display_name||'',volume:biblio.volume||'',issue:biblio.issue||'',pages:biblio.first_page?(biblio.last_page&&biblio.first_page!==biblio.last_page?biblio.first_page+'–'+biblio.last_page:biblio.first_page):'',doi:doi,abstract:'',url:loc.landing_page_url||'',pmid:w.ids?.pmid?.split('/').at(-1)||'',pmcid:w.ids?.pmcid?.split('/').at(-1)||'',type:w.type==='article'?'Journal Article':'Generic'})}
async function rhFetchJson(url,timeout=9000){let ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeout);try{const res=await fetch(url,{signal:ctrl.signal,headers:{Accept:'application/json'}});const data=await res.json();if(!res.ok)throw Error(data.error||'HTTP '+res.status);return data}finally{clearTimeout(timer)}}
async function fetchDoi(){const input=document.getElementById('doiinput'),status=document.getElementById('doiMessage');if(!input||!status)return;const doi=rhNormalizeDoi(input.value);if(!/^10\.\d{4,9}\/\S+$/i.test(doi)){status.textContent='Ungültige DOI. Erwartet wird beispielsweise 10.1234/beispiel.';return}const existing=refs.find(r=>rhNormalizeDoi(r.doi).toLowerCase()===doi.toLowerCase());if(existing){status.innerHTML=`<b>Dublette erkannt:</b> ${esc(existing.title)}<div class="toolbar">${button('Vorhandene Referenz anzeigen',`closeModal();selectRef('${existing.id}');nav('library')`,true)}</div>`;return}status.textContent='Crossref und OpenAlex werden abgefragt …';let sourceResults=[],errors=[];const queries=[['Crossref','/api/crossref/'+encodeURIComponent(doi),data=>rhCrossref(data.message,doi)],['OpenAlex','/api/openalex/'+encodeURIComponent(doi),data=>rhOpenAlex(data,doi)]];const fetched=await Promise.allSettled(queries.map(async([name,url,transform])=>({name,record:transform(await rhFetchJson(url))})));fetched.forEach((result,i)=>{if(result.status==='fulfilled'&&result.value.record.title)sourceResults.push(result.value);else errors.push(queries[i][0]+': '+(result.reason?.message||'kein Treffer'))});if(!sourceResults.length){status.textContent='Metadatenabruf fehlgeschlagen. '+errors.join(' · ')+' · Bitte Serververbindung bzw. Proxy/Firewall prüfen.';return}const order=['Crossref','OpenAlex'];sourceResults.sort((a,b)=>order.indexOf(a.name)-order.indexOf(b.name));const combined={...sourceResults[0].record};let conflicts=[],filled=[];for(const src of sourceResults.slice(1)){for(const key of Object.keys(RH_FIELDS)){const v=String(src.record[key]??'').trim(),old=String(combined[key]??'').trim();if(!v)continue;if(!old){combined[key]=v;filled.push([key,src.name])}else if(['title','year','journal','volume','issue','pages','doi'].includes(key)&&old.toLowerCase().replace(/\W/g,'')!==v.toLowerCase().replace(/\W/g,'')){conflicts.push({field:key,from:src.name,existing:old,alternate:v})}}}combined.doi=doi;rhDoiCandidate={record:combined,sources:sourceResults.map(x=>x.name),conflicts,filled};rhDoiPreview()}
function rhDoiPreview(){const x=rhDoiCandidate,r=x.record;if(!x)return;const list=['title','authors','year','journal','volume','issue','pages','articleNumber','doi','pmid','pmcid','url','abstract'];const details=list.filter(k=>r[k]||x.conflicts.some(c=>c.field===k)).map(k=>{const c=x.conflicts.find(v=>v.field===k),add=x.filled.find(v=>v[0]===k);return `<tr class="${c?'conflict':add?'added':''}"><td>${esc(RH_FIELDS[k]||k)}</td><td>${esc(String(r[k]||'').slice(0,280))}${add?`<div class="hint">Ergänzt aus ${esc(add[1])}</div>`:''}</td><td>${c?`<span class="hint">Abweichung aus ${esc(c.from)}:</span><br>${esc(String(c.alternate).slice(0,180))}<br><label class="hint"><input type="checkbox" data-doi-alt="${esc(k)}"> Alternative übernehmen</label>`:'—'}</td></tr>`}).join('');modal(`<h2>DOI-Metadaten prüfen</h2><p class="sub">Gefunden über: ${esc(x.sources.join(', '))}. Datensätze werden nicht ohne Prüfung zusammengeführt.</p><div class="doi-metadata"><table><thead><tr><th>Feld</th><th>Primäre Angabe</th><th>Quellenabweichung</th></tr></thead><tbody>${details}</tbody></table></div><p class="hint" style="margin-top:10px">Gelb = widersprüchliche Angaben. Grün = Feld aus zusätzlicher Quelle ergänzt. Abweichungen können einzeln übernommen werden.</p><h3 style="font-size:13px;margin-bottom:6px">APA-Vorschau (Journalartikel)</h3><div class="preview-apa">${rhApaFormat(r,true)}</div><div class="quality">${rhCheck(r).length?`<span class="status">Bitte prüfen: ${esc(rhCheck(r).join(', '))}</span>`:'<span class="status ok">Kernfelder vorhanden</span>'}</div><div class="toolbar" style="justify-content:flex-end">${button('Abbrechen','closeModal()')}${button('Im Editor prüfen','rhDoiEdit()')}${button('Referenz übernehmen','commitDoi()',true)}</div><p class="hint">Die Vorschau für APA 7 bildet häufige Journalartikel ab, ist aber noch keine vollständige CSL-Implementierung.</p>`);document.querySelector('.modal').style.maxWidth='900px';document.querySelector('.modal').style.maxHeight='90vh';document.querySelector('.modal').style.overflow='auto'}
function rhDoiResolve(){if(!rhDoiCandidate)return null;let r={...rhDoiCandidate.record};document.querySelectorAll('[data-doi-alt]:checked').forEach(el=>{let c=rhDoiCandidate.conflicts.find(x=>x.field===el.dataset.doiAlt);if(c)r[c.field]=c.alternate});return r}
function rhDoiEdit(){let r=rhDoiResolve();if(!r)return;rhOpenEditor({...r,group:view==='group'&&activeGroup?[activeGroup]:[]})}
function commitDoi(){let r=rhDoiResolve();if(!r)return;const dup=refs.find(x=>rhNormalizeDoi(x.doi).toLowerCase()===r.doi.toLowerCase());if(dup){notify('Diese DOI ist bereits vorhanden.');return}r=rhNormalizeRecord({...r,id:rhId(),sequence:rhNextSequence(),group:view==='group'&&activeGroup?[activeGroup]:[],metadataSources:rhDoiCandidate.sources,metadataRetrievedAt:new Date().toISOString()});refs.unshift(r);selected=r.id;persist();rhDoiCandidate=null;closeModal();nav('library')}
function rhExportApa(){const records=selectedExportRefs(),missing=records.filter(r=>r.type!=='Journal Article');if(missing.length){notify('APA-7-Export ist in v0.2 nur für Journalartikel verfügbar. Es sind '+missing.length+' andere Referenztypen ausgewählt.');return}saveFile('DIERS_RefHub_APA7_Vorschau.txt',records.map(rhApaPlain).join('\n\n'),'text/plain;charset=utf-8')}

// v0.7: IndexedDB backup bridge. The browser store remains authoritative until the migration is explicitly accepted.
async function rhStorageStatus(){const r=await fetch('/api/storage/status',{cache:'no-store'});if(!r.ok)throw Error('Status HTTP '+r.status);return r.json()}
async function rhStorageModal(){
  modal(`<h2>Lokale IndexedDB-Datenbank / Sicherungen</h2><p class="sub">Zwischenschritt zur dauerhaften lokalen Datenbank. IndexedDB ist die aktive Datenbank; hier kannst du zusätzlich manuelle Sicherungspunkte erstellen.</p><div id="rh-storage-status" class="note">Datenbank wird geprüft …</div><div class="toolbar">${button('Bibliothek jetzt in IndexedDB sichern','rhStorageSave()',true)}${button('Sicherung wiederherstellen','rhStorageRestore()')}${button('Schließen','closeModal()')}</div><p class="hint">Enthält Referenzen, Gruppen und Laufnummernzähler. PDF-Dateien bleiben separat in RefHub_PDFs und müssen zusätzlich gesichert werden. Bei Wiederherstellung wird die aktuelle Browserbibliothek ersetzt – nur nach Bestätigung.</p>`);
  try{const status=await rhStorageStatus();const e=document.getElementById('rh-storage-status');if(e)e.textContent=status.has_backup?`Letzte Sicherung: ${status.latest.saved_at} · ${status.latest.refs_count} Referenzen · ${status.latest.groups_count} Gruppen · ${status.versions} gespeicherte Version(en).`:'Noch keine IndexedDB-Datenbank / Sicherungen vorhanden.'}catch(ex){const e=document.getElementById('rh-storage-status');if(e)e.textContent='Datenbank nicht erreichbar: '+ex.message}
}
async function rhStorageSave(){
  try{const response=await fetch('/api/storage/snapshot',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refs,groups,groupSets,fieldTemplates:rhFieldTemplates,nextSequence:Number(localStorage.getItem(RH_SEQ_KEY))||1,createdBy:'DIERS RefHub v0.7'})});const obj=await response.json();if(!response.ok)throw Error(obj.error||'HTTP '+response.status);notify(`${obj.refs_count} Referenzen in IndexedDB gesichert (Sicherung Nr. ${obj.id}).`);rhStorageModal()}
  catch(e){notify('IndexedDB-Datenbank / Sicherungen fehlgeschlagen: '+e.message)}
}
async function rhStorageRestore(){
 try{const response=await fetch('/api/storage/latest',{cache:'no-store'});const obj=await response.json();if(!response.ok)throw Error(obj.error||'HTTP '+response.status);if(!Array.isArray(obj.refs)||!Array.isArray(obj.groups)||!Number.isInteger(obj.nextSequence))throw Error('Ungültige Sicherung');
 const proceed=confirm(`IndexedDB-Datenbank / Sicherungen vom ${obj._backup.saved_at} mit ${obj.refs.length} Referenzen laden? ACHTUNG: Der aktuelle IndexedDB-Datenbestand wird durch den Sicherungsstand ersetzt. PDF-Anhänge werden nicht verändert.`);if(!proceed)return;
 refs=obj.refs;groups=obj.groups;groupSets=rhValidGroupSets(obj.groupSets||[],groups);localStorage.setItem('refhub_group_sets_v1',JSON.stringify(groupSets));localStorage.setItem(RH_SEQ_KEY,String(Math.max(obj.nextSequence,1,...refs.map(r=>(Number(r.sequence)||0)+1))));checked.clear();selected=refs[0]?.id||'';persist();closeModal();nav('library');notify('IndexedDB-Datenbank / Sicherungen wiederhergestellt.');
 }catch(e){notify('Wiederherstellung fehlgeschlagen: '+e.message)}
}

// v0.7: IndexedDB is authoritative once initialized; never overwrite it during initial rendering.

document.addEventListener('click',e=>{let v=e.target.closest('[data-view]'),g=e.target.closest('[data-group]');if(v){nav(v.dataset.view)}if(g){showGroup(g.dataset.group)}let sg=e.target.closest('[data-smart]');if(sg){showSmart(sg.dataset.smart)}let cg=e.target.closest('[data-combo]');if(cg){showCombo(cg.dataset.combo)}let toggle=e.target.closest('[data-collapse]');if(toggle){rhToggleSection(toggle.dataset.collapse)}});document.getElementById('newGroup').onclick=newGroup;render();rhBootDatabase();


// v0.14.3: Dynamic Smart Groups. Filter definitions live exclusively in IndexedDB.
const RH_SMART_FIELDS=[['title','Titel'],['authors','Autoren'],['year','Jahr'],['journal','Journal'],['doi','DOI'],['abstract','Abstract'],['keywords','Keywords'],['type','Referenztyp'],['volume','Volume'],['issue','Issue'],['pmid','PMID'],['language','Sprache']];
const RH_SMART_OPS=[['contains','enthält'],['equals','ist gleich'],['not_contains','enthält nicht'],['starts_with','beginnt mit'],['after','Jahr größer als'],['before','Jahr kleiner als']];
function rhMatchesSmart(r,def){
 if(!def||!Array.isArray(def.rules)||!def.rules.length)return false;
 const test=rule=>{
  let v=r[rule.field]??'';if(Array.isArray(v))v=v.join(' ');
  const actual=String(v).trim().toLocaleLowerCase('de'),wanted=String(rule.value||'').trim().toLocaleLowerCase('de');
  if(!wanted)return false;
  let match=false;
  if(rule.op==='contains')match=actual.includes(wanted);
  else if(rule.op==='not_contains')match=!actual.includes(wanted);
  else if(rule.op==='equals')match=actual===wanted;
  else if(rule.op==='starts_with')match=actual.startsWith(wanted);
  else if(rule.op==='after'||rule.op==='before'){
   const a=Number(actual),b=Number(wanted);match=/^\d{4}$/.test(actual)&&/^\d{4}$/.test(wanted)&&(rule.op==='after'?a>b:a<b);
  }
  return rule.negate?!match:match;
 };
 return def.logic==='OR'?def.rules.some(test):def.rules.every(test);
}
async function rhLoadSmart(){try{let response=await fetch('/api/smart-groups',{cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);smartGroups=(await response.json()).groups||[];smartLoadError=''}catch(e){smartLoadError=e.message;notify('Smart Groups konnten nicht geladen werden: '+e.message)}}
let rhEditingSmart=null;
function rhSmartRuleHtml(rule={},i=0){
 const select=(id,list,current)=>`<select class="input" data-smart-${id}>${list.map(([v,label])=>`<option value="${esc(v)}" ${v===current?'selected':''}>${esc(label)}</option>`).join('')}</select>`;
 return `<div class="rh-smart-rule" style="display:grid;grid-template-columns:repeat(3,minmax(120px,1fr)) auto auto;gap:8px;align-items:center;margin:9px 0">${select('field',RH_SMART_FIELDS,rule.field||'title')}${select('op',RH_SMART_OPS,rule.op||'contains')}<input class="input" data-smart-value value="${esc(rule.value||'')}" placeholder="Suchwert"><label class="small" style="white-space:nowrap"><input type="checkbox" data-smart-negate ${rule.negate?'checked':''}> NOT</label><button class="btn" type="button" onclick="rhSmartRemoveRule(this)">✕</button></div>`;
}
function rhSmartEditor(id=''){
 if(!rhDbReady){notify('IndexedDB-Datenbank noch nicht bereit');return}
 rhEditingSmart=smartGroups.find(g=>g.id===id)||null;
 const d=rhEditingSmart?.definition||{logic:'AND',rules:[{field:'title',op:'contains',value:'',negate:false}]};
 modal(`<h2>${rhEditingSmart?'Smart Group bearbeiten':'Neue Smart Group'}</h2><p class="sub">Automatisch aktualisierte Referenzliste. Die Zuordnungen werden nicht manuell gespeichert.</p><label class="small">Name</label><input class="input" id="rh-smart-name" maxlength="120" value="${esc(rhEditingSmart?.name||'')}" placeholder="z. B. Publikationen ab 2020"><label class="small" style="display:block;margin-top:14px">Bedingungen verknüpfen</label><select class="input" id="rh-smart-logic"><option value="AND" ${d.logic==='AND'?'selected':''}>AND – alle Bedingungen</option><option value="OR" ${d.logic==='OR'?'selected':''}>OR – mindestens eine Bedingung</option></select><div class="small" style="margin-top:12px">NOT invertiert eine einzelne Bedingung. Maximal 12 Bedingungen.</div><div id="rh-smart-rules">${d.rules.map(rhSmartRuleHtml).join('')}</div><div class="toolbar"><button class="btn" onclick="rhSmartAddRule()">＋ Bedingung</button><span class="small" id="rh-smart-count"></span></div><div class="toolbar" style="justify-content:flex-end">${button('Abbrechen','closeModal()')} ${button('Smart Group speichern','rhSmartSave()',true)}</div>`);
 document.getElementById('rh-smart-name').focus();
}
function rhSmartAddRule(){const box=document.getElementById('rh-smart-rules');if(box.children.length>=12){notify('Maximal 12 Bedingungen.');return}box.insertAdjacentHTML('beforeend',rhSmartRuleHtml());}
function rhSmartRemoveRule(btn){const box=document.getElementById('rh-smart-rules');if(box.children.length<=1){notify('Mindestens eine Bedingung ist erforderlich.');return}btn.closest('.rh-smart-rule').remove()}
async function rhSmartSave(){
 const name=document.getElementById('rh-smart-name').value.trim();
 const rules=[...document.querySelectorAll('.rh-smart-rule')].map(el=>({field:el.querySelector('[data-smart-field]').value,op:el.querySelector('[data-smart-op]').value,value:el.querySelector('[data-smart-value]').value.trim(),negate:el.querySelector('[data-smart-negate]').checked}));
 if(!name||rules.some(r=>!r.value)){notify('Bitte einen Namen und alle Suchwerte eingeben.');return}
 if(rules.some(r=>(r.op==='after'||r.op==='before')&&(r.field!=='year'||!/^\d{4}$/.test(r.value)))){notify('Jahresvergleiche erfordern das Feld Jahr und eine vierstellige Jahreszahl.');return}
 const g={id:rhEditingSmart?.id||'sg-'+(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)),name,definition:{logic:document.getElementById('rh-smart-logic').value,rules}};
 try{const resp=await fetch('/api/smart-groups',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(g)}),data=await resp.json();if(!resp.ok)throw Error(data.error||'Fehler');await rhLoadSmart();closeModal();showSmart(data.id)}catch(e){notify('Smart Group nicht gespeichert: '+e.message)}
}
async function rhSmartDelete(id){const group=smartGroups.find(g=>g.id===id);if(!group||!confirm('Smart Group "'+group.name+'" löschen? Die Referenzen bleiben erhalten.'))return;try{const r=await fetch('/api/smart-groups/'+encodeURIComponent(id),{method:'DELETE'});if(!r.ok)throw Error('HTTP '+r.status);await rhLoadSmart();nav('library')}catch(e){notify('Gruppe konnte nicht gelöscht werden: '+e.message)}}


// v0.10: Combination Groups – computed from existing manual and Smart Groups.
function rhMatchesCombination(r,definition){
 if(!definition||!Array.isArray(definition.sources)||definition.sources.length<2)return false;
 const matches=definition.sources.map(src=>{
   if(src.type==='manual')return (r.group||[]).includes(src.id);
   if(src.type==='smart')return rhMatchesSmart(r,smartGroups.find(x=>x.id===src.id)?.definition);
   return false;
 });
 if(definition.operation==='UNION')return matches.some(Boolean);
 if(definition.operation==='INTERSECTION')return matches.every(Boolean);
 if(definition.operation==='DIFFERENCE')return matches[0]&&!matches.slice(1).some(Boolean);
 return false;
}
async function rhLoadCombos(){try{
 const resp=await fetch('/api/combination-groups',{cache:'no-store'});
 if(!resp.ok)throw Error('HTTP '+resp.status);
 combinationGroups=(await resp.json()).groups||[];comboLoadError='';
 }catch(ex){comboLoadError=ex.message;notify('Combination Groups konnten nicht geladen werden: '+ex.message)}}
let rhEditingCombo=null;
function rhComboEditor(id=''){
 if(!rhDbReady){notify('IndexedDB-Datenbank noch nicht bereit.');return}
 rhEditingCombo=combinationGroups.find(g=>g.id===id)||null;
 const sourceChoices=[...groups.map(g=>({type:'manual',id:g,label:'Manuell: '+g})),...smartGroups.map(g=>({type:'smart',id:g.id,label:'Smart: '+g.name}))];
 if(sourceChoices.length<2){notify('Mindestens zwei manuelle Gruppen oder Smart Groups sind erforderlich.');return}
 const d=rhEditingCombo?.definition||{operation:'UNION',sources:sourceChoices.slice(0,2).map(x=>({type:x.type,id:x.id}))};
 modal(`<h2>${rhEditingCombo?'Combination Group bearbeiten':'Neue Combination Group'}</h2><p class="sub">Dynamische Kombination bestehender Gruppen. Referenzen werden nicht dupliziert.</p><label class="small">Name</label><input class="input" id="rh-combo-name" maxlength="120" value="${esc(rhEditingCombo?.name||'')}" placeholder="z. B. Relevante Validierungsstudien"><label class="small" style="display:block;margin-top:12px">Operation</label><select class="input" id="rh-combo-operation"><option value="UNION" ${d.operation==='UNION'?'selected':''}>Vereinigung (A ODER B)</option><option value="INTERSECTION" ${d.operation==='INTERSECTION'?'selected':''}>Schnittmenge (A UND B)</option><option value="DIFFERENCE" ${d.operation==='DIFFERENCE'?'selected':''}>Differenz (A OHNE B)</option></select><p class="small">Bei Differenz gilt: erste Gruppe minus alle weiteren Gruppen. Reihenfolge ist deshalb wichtig.</p><div id="rh-combo-sources">${d.sources.map(src=>rhComboSourceHtml(src,sourceChoices)).join('')}</div><div class="toolbar"><button class="btn" onclick="rhComboAddSource()">＋ Quellgruppe</button><span class="small">2 bis 12 Gruppen</span></div><div class="toolbar" style="justify-content:flex-end">${button('Abbrechen','closeModal()')} ${button('Kombination speichern','rhComboSave()',true)}</div>`);
 window.rhComboOptions=sourceChoices;
}
function rhComboSourceHtml(src,choices){const key=(src.type||'manual')+':'+(src.id||'');return `<div class="rh-combo-source" style="display:flex;gap:8px;align-items:center;margin:9px 0"><select class="input" data-combo-source style="flex:1">${choices.map(x=>`<option value="${esc(x.type+':'+x.id)}" ${x.type+':'+x.id===key?'selected':''}>${esc(x.label)}</option>`).join('')}</select><button class="btn" type="button" onclick="rhComboRemoveSource(this)">✕</button></div>`}
function rhComboAddSource(){const box=document.getElementById('rh-combo-sources');if(box.children.length>=12){notify('Maximal 12 Quellgruppen.');return}box.insertAdjacentHTML('beforeend',rhComboSourceHtml({},window.rhComboOptions))}
function rhComboRemoveSource(btn){const box=document.getElementById('rh-combo-sources');if(box.children.length<=2){notify('Mindestens zwei Quellgruppen erforderlich.');return}btn.closest('.rh-combo-source').remove()}
async function rhComboSave(){
 const name=document.getElementById('rh-combo-name').value.trim();
 const sources=[...document.querySelectorAll('[data-combo-source]')].map(e=>{let k=e.value;let i=k.indexOf(':');return {type:k.slice(0,i),id:k.slice(i+1)}});
 if(!name){notify('Bitte Gruppennamen eingeben.');return}
 if(new Set(sources.map(x=>x.type+':'+x.id)).size!==sources.length){notify('Quellgruppen nicht mehrfach auswählen.');return}
 const g={id:rhEditingCombo?.id||'cg-'+(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)),name,definition:{operation:document.getElementById('rh-combo-operation').value,sources}};
 try{const resp=await fetch('/api/combination-groups',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(g)}),data=await resp.json();if(!resp.ok)throw Error(data.error||'Fehler');await rhLoadCombos();closeModal();showCombo(data.id)}catch(ex){notify('Combination Group nicht gespeichert: '+ex.message)}
}
async function rhComboDelete(id){const g=combinationGroups.find(x=>x.id===id);if(!g||!confirm('Combination Group "'+g.name+'" löschen? Referenzen bleiben erhalten.'))return;try{const resp=await fetch('/api/combination-groups/'+encodeURIComponent(id),{method:'DELETE'});if(!resp.ok)throw Error('HTTP '+resp.status);await rhLoadCombos();nav('library')}catch(ex){notify('Kombination konnte nicht gelöscht werden: '+ex.message)}}

// Diagnose: HTML-Datei darf nicht per Doppelklick direkt (file://) geöffnet werden.
(async function refhubConnectivityCheck(){
  const show = (msg) => {
    const bar=document.createElement('div');
    bar.style.cssText='position:fixed;top:0;left:0;right:0;z-index:999999;background:#fff1db;color:#78350f;padding:12px 18px;font:600 14px system-ui;box-shadow:0 2px 8px #0002;text-align:center';
    bar.textContent=msg;document.body.appendChild(bar);
  };
  if(location.protocol==='file:'){
    show('RefHub wurde direkt als HTML-Datei geöffnet. Bitte RefHub_starten.bat ausführen – DOI- und PDF-Import benötigen den lokalen Dienst.');
    return;
  }
  try{
    const res=await fetch('/api/health',{cache:'no-store'});
    if(!res.ok)throw Error('HTTP '+res.status);
    const data=await res.json();
    if(!window.RefHubPwa&&(data.app!=='DIERS RefHub'||data.version!=='0.16.6'))
      show('Falscher RefHub-Dienst aktiv ('+(data.version||'ältere Version')+'). Bitte alte Serverfenster schließen und v0.16.6 neu starten.');
  }catch(e){show('Lokaler RefHub-Dienst nicht erreichbar. Bitte RefHub_starten.bat starten und das Konsolenfenster geöffnet lassen.');}
})();


/* v0.14.3: compact library import/export menus. */


/* v0.14.3: file-based RIS and EndNote import, no scraping or external dependencies. */
function rhImportStructuredRisAuthors(people){
 if(!Array.isArray(people)||!people.length)return [];
 const names=people.map(raw=>{
  const name=String(raw||'').trim(),p=name.indexOf(',');
  // No guessing for unstructured forms like "John Smith" or organizations.
  if(p<=0||!name.slice(p+1).trim())return null;
  return {family:name.slice(0,p).trim(),given:name.slice(p+1).trim(),prefix:'',suffix:'',orcid:''};
 });return names.every(Boolean)?names:[];
}
let rhExchangePending=[];
const RH_RIS_TYPES={JOUR:'Journal Article',JFULL:'Journal Article',EJOUR:'Journal Article',BOOK:'Book',CHAP:'Book Section',ECHAP:'Book Section',THES:'Thesis',CONF:'Conference Paper',CPAPER:'Conference Paper',RPRT:'Report',ELEC:'Web Page',WEB:'Web Page',DATA:'Dataset',STD:'Standard',PAT:'Patent',UNPB:'Preprint',GEN:'Generic'};
function rhExchangeJoin(arr,sep='; '){return (arr||[]).filter(Boolean).join(sep)}
function rhExchangeRis(src){
 const items=[];let row=null;let tag='';
 const flush=()=>{if(!row)return;const g=k=>rhExchangeJoin(row[k],' '), one=k=>(row[k]||[])[0]||'';
  const date=one('PY')||one('Y1')||one('DA');const year=(date.match(/\b(?:18|19|20|21)\d{2}\b/)||[])[0]||'';
  const type=RH_RIS_TYPES[one('TY').toUpperCase()]||'Generic';
  const issn=one('SN');const isBook=['Book','Book Section'].includes(type);
  const obj={type,title:one('TI')||one('T1')||one('CT')||one('BT')||'',authors:rhExchangeJoin([...((row.AU&&row.AU.length)?row.AU:(row.A1||[])) ]),editors:rhExchangeJoin(row.A2||row.ED),year,journal:one('JO')||one('JF')||one('T2')||one('JA')||'',bookTitle:type==='Book Section'?(one('T2')||one('BT')):'',volume:one('VL'),issue:one('IS'),pages:one('SP')?one('SP')+(one('EP')&&one('EP')!==one('SP')?'-'+one('EP'):''):one('PG'),doi:rhNormalizeDoi(one('DO')),url:one('UR')||one('L1'),publisher:one('PB'),edition:one('ET'),isbn:isBook?issn:'',issn:isBook?'':issn,abstract:g('AB')||g('N2'),keywords:rhExchangeJoin(row.KW),institution:type==='Thesis'?one('PB'):'',thesisType:type==='Thesis'?'Thesis':'',conferenceName:type==='Conference Paper'?(one('T2')||one('BT')):'',conferenceLocation:one('CY'),language:one('LA'),notes:g('N1'),metadataExtra:{RIS:row}};
  if(obj.title){obj.authorsStructured=rhImportStructuredRisAuthors((row.AU&&row.AU.length)?row.AU:(row.A1||[]));items.push(obj)}row=null;tag='';};
 for(const line of String(src||'').replace(/\r\n?/g,'\n').split('\n')){
  const m=/^([A-Z][A-Z0-9])\s{0,2}-\s?(.*)$/.exec(line);
  if(m){tag=m[1];if(tag==='TY'){flush();row={TY:[m[2]]};continue}if(tag==='ER'){flush();continue}if(!row)row={};(row[tag] ||= []).push(m[2]);}
  else if(row&&tag&&line.trim()&&row[tag]?.length){row[tag][row[tag].length-1]+=' '+line.trim()}
 }
 flush();return items;
}
function rhExchangeTagged(src){
 const items=[];let row=null,tag='';const finish=()=>{if(!row)return;const one=k=>(row[k]||[])[0]||'';const group=k=>rhExchangeJoin(row[k]);let kind=(one('0')||'').toLowerCase();const type=kind.includes('journal')?'Journal Article':kind.includes('book section')||kind.includes('book chapter')?'Book Section':kind.includes('book')?'Book':kind.includes('thesis')||kind.includes('dissertation')?'Thesis':kind.includes('conference')?'Conference Paper':kind.includes('report')?'Report':'Generic';const date=one('D')||one('8');const obj={type,title:one('T'),authors:group('A'),editors:group('E'),year:(date.match(/\b(?:18|19|20|21)\d{2}\b/)||[])[0]||'',journal:one('J')||one('B'),bookTitle:type==='Book Section'?one('B'):'',volume:one('V'),issue:one('N'),pages:one('P'),doi:rhNormalizeDoi(one('R')),url:one('U'),publisher:one('I'),isbn:one('@'),abstract:one('X'),keywords:group('K'),institution:type==='Thesis'?one('I'):'',notes:one('Z'),metadataExtra:{EndNoteTagged:row}};if(obj.title){obj.authorsStructured=rhImportStructuredRisAuthors(row.A||[]);items.push(obj)}row=null;};
 for(const line of String(src||'').replace(/\r\n?/g,'\n').split('\n')){const m=/^%([A-Za-z0-9@!?])\s?(.*)$/.exec(line);if(m){tag=m[1];if(tag==='0'){finish();row={};}if(!row)row={};(row[tag] ||= []).push(m[2])}else if(row&&tag&&line.trim()){row[tag][row[tag].length-1]+=' '+line.trim()}}finish();return items;
}
function rhExchangeXml(src){
 if(typeof DOMParser==='undefined')throw Error('Der Browser unterstützt keine XML-Verarbeitung.');
 const doc=new DOMParser().parseFromString(src,'application/xml');if(doc.querySelector('parsererror'))throw Error('Ungültige EndNote-XML-Datei');
 const pick=(el,selector)=>el.querySelector(selector)?.textContent?.replace(/\s+/g,' ').trim()||'';
 const collect=(el,selector)=>[...el.querySelectorAll(selector)].map(x=>x.textContent?.replace(/\s+/g,' ').trim()).filter(Boolean).join('; ');
 const items=[];
 for(const el of doc.querySelectorAll('record')){
  const rawType=el.querySelector('ref-type')?.getAttribute('name')||pick(el,'ref-type');const t=rawType.toLowerCase();
  const type=t.includes('journal')?'Journal Article':t.includes('book section')||t.includes('book chapter')?'Book Section':t.includes('book')?'Book':t.includes('thesis')||t.includes('dissertation')?'Thesis':t.includes('conference')?'Conference Paper':t.includes('report')?'Report':'Generic';
  const title=pick(el,'titles > title')||pick(el,'title');if(!title)continue;
  items.push({type,title,authors:collect(el,'contributors > authors > author'),editors:collect(el,'contributors > secondary-authors > author')||collect(el,'contributors > editors > author'),year:pick(el,'dates > year')||pick(el,'year'),journal:pick(el,'periodical > full-title')||pick(el,'periodical > abbrev-1'),bookTitle:pick(el,'titles > secondary-title'),volume:pick(el,'volume'),issue:pick(el,'number'),pages:pick(el,'pages'),doi:rhNormalizeDoi(pick(el,'electronic-resource-num')||pick(el,'doi')),url:pick(el,'urls > related-urls > url')||pick(el,'urls > web-urls > url'),publisher:pick(el,'publisher'),edition:pick(el,'edition'),isbn:pick(el,'isbn'),abstract:pick(el,'abstract'),keywords:collect(el,'keywords > keyword'),institution:type==='Thesis'?pick(el,'publisher'):'',thesisType:type==='Thesis'?rawType:'',conferenceName:type==='Conference Paper'?pick(el,'titles > secondary-title'):'',notes:pick(el,'notes'),metadataExtra:{EndNoteXML:{recordNumber:pick(el,'rec-number'),accessionNumber:pick(el,'accession-num'),referenceType:rawType,originalXML:el.outerHTML?.slice(0,40000)||''}}});
 }
 return items;
}
// v0.16.6: PubMed MEDLINE/NBIB (.nbib) file parser. No metadata guessing.
function rhExchangeNbib(src){
 const records=[];let current=null,lastTag='';
 const finish=()=>{if(!current)return;
  const first=k=>(current[k]||[])[0]||'';
  const all=k=>(current[k]||[]).filter(Boolean);
  const combined=k=>all(k).join(' ');
  const title=combined('TI').trim();
  if(!title){current=null;lastTag='';return;}
  const date=first('DP'),year=(date.match(/\b(?:18|19|20|21)\d{2}\b/)||[])[0]||'';
  const tags=[...all('AID'),...all('LID')];
  let doi='';for(const t of tags){const match=t.match(/(10\.\d{4,9}\/\S+)\s*\[doi\]/i);if(match){doi=rhNormalizeDoi(match[1].replace(/[.,;]+$/,''));break}}
  const fullAuthors=all('FAU'),shortAuthors=all('AU'),authors=fullAuthors.length?fullAuthors:shortAuthors;
  const kinds=all('PT').join(' ').toLowerCase();
  const type=kinds.includes('preprint')?'Preprint':kinds.includes('dataset')?'Dataset':kinds.includes('technical report')?'Report':'Journal Article';
  const record={type,title,authors:rhExchangeJoin(authors),authorsStructured:fullAuthors.length?rhImportStructuredRisAuthors(fullAuthors):[],year,
   publicationDate:'',journal:first('JT')||first('TA'),volume:first('VI'),issue:first('IP'),pages:first('PG'),doi,
   pmid:first('PMID'),pmcid:first('PMC')||((all('AID').join(' ').match(/PMC\d+/i)||[])[0]||''),
   issn:first('IS').replace(/\s*\([^)]*\)\s*$/,''),abstract:combined('AB'),keywords:rhExchangeJoin(all('OT')),
   language:first('LA'),metadataExtra:{PubMedNBIB:current}};
  records.push(record);current=null;lastTag='';
 };
 for(const line of String(src||'').replace(/\r\n?/g,'\n').split('\n')){
  const m=/^([A-Z][A-Z0-9]{1,3})\s*-\s?(.*)$/.exec(line);
  if(m){if(m[1]==='PMID'){finish();current={}}if(!current)current={};lastTag=m[1];(current[lastTag] ||= []).push(m[2].trim());}
  else if(/^\s+\S/.test(line)&&current&&lastTag&&current[lastTag]?.length){current[lastTag][current[lastTag].length-1]+=' '+line.trim();}
  else if(!line.trim())lastTag='';
 }
 finish();return records;
}
function rhExchangeParse(src,format){if(String(src||'').length>5_000_000)throw Error('Maximal 5 MB pro Import');const items=format==='ris'?rhExchangeRis(src):format==='tagged'?rhExchangeTagged(src):format==='xml'?rhExchangeXml(src):format==='nbib'?rhExchangeNbib(src):[];if(!items.length)throw Error('Keine Publikationen mit Titel erkannt. Dateiformat prüfen.');if(items.length>1500)throw Error('Maximal 1.500 Referenzen pro Import. Datei bitte teilen.');return items.map(x=>rhNormalizeRecord(x));}
function rhExchangeModal(){rhExchangePending=[];modal(`<h2>RIS / EndNote / PubMed-NBIB importieren</h2><p class="sub">RIS (.ris), EndNote Tagged (.enw/.txt) oder EndNote XML (.xml) oder PubMed-NBIB (.nbib) lokal einlesen. Die Vorschau prüft Dubletten; unbekannte Originalfelder bleiben als zusätzliche Quelldaten erhalten. EndNote-Gruppen und PDF-Dateianhänge werden in dieser Version nicht migriert.</p><div class="field"><label>Importformat</label><select class="input" id="rh-ex-format"><option value="ris">RIS (.ris)</option><option value="tagged">EndNote Tagged (.enw/.txt)</option><option value="xml">EndNote XML (.xml)</option><option value="nbib">PubMed-NBIB (.nbib)</option></select></div><div class="field"><label>Datei wählen</label><input type="file" class="input" id="rh-ex-file" accept=".ris,.enw,.txt,.xml,.nbib,text/plain,application/xml"></div><div class="field"><label>Oder Inhalt einfügen</label><textarea class="input" id="rh-ex-input" rows="5" placeholder="TY  - JOUR&#10;TI  - Titel&#10;AU  - Autor&#10;ER  -"></textarea></div><div class="toolbar"><button class="btn primary" onclick="rhExchangePreview()">Import prüfen</button><button class="btn" onclick="closeModal()">Abbrechen</button></div><div id="rh-ex-preview"></div>`)}
async function rhExchangePreview(){const box=document.getElementById('rh-ex-preview');if(!box)return;try{const fmt=document.getElementById('rh-ex-format').value,file=document.getElementById('rh-ex-file').files[0];let txt=document.getElementById('rh-ex-input').value;if(file){if(file.size>5_000_000)throw Error('Datei ist größer als 5 MB');txt=await file.text()}rhExchangePending=rhExchangeParse(txt,fmt);let counts={new:0,duplicate:0,review:0};for(const item of rhExchangePending)counts[rhScholarIdentity(item).status]++;box.innerHTML=`<h3>Importvorschau</h3><p class="small">${rhExchangePending.length} Datensätze · ${counts.new} neu · ${counts.duplicate} bereits vorhanden · ${counts.review} zu prüfen. Unklare Dubletten werden nicht automatisch importiert.</p><div style="max-height:330px;overflow:auto"><table><thead><tr><th>Titel / Erstautor</th><th>Typ · Jahr · DOI</th><th>Status</th></tr></thead><tbody>${rhExchangePending.slice(0,200).map(r=>`<tr><td>${esc(r.title)}<div class="small">${esc(r.authors.slice(0,100))}</div></td><td>${esc(r.type)} · ${esc(r.year)}<div class="small">${esc(r.doi)}</div></td><td>${rhScholarDisplayStatus(r)}${rhDuplicateComparison(r,rhScholarIdentity(r))}</td></tr>`).join('')}</tbody></table></div>${rhExchangePending.length>200?'<p class="small">Vorschau auf die ersten 200 Einträge begrenzt.</p>':''}<div class="toolbar"><button class="btn primary" onclick="rhExchangeCommit()">Neue Referenzen importieren</button></div>`}catch(ex){rhExchangePending=[];box.textContent='Importprüfung fehlgeschlagen: '+ex.message}}
function rhExchangeCommit(){if(!rhDbReady||rhDbError){notify('IndexedDB nicht bereit');return}const newly=[];let dup=0,review=0;for(const item of rhExchangePending){const match=rhScholarIdentity(item,[...refs,...newly]);if(match.status==='duplicate'){dup++;continue}if(match.status==='review'){review++;continue}newly.push(rhNormalizeRecord({...item,id:rhId(),sequence:rhNextSequence(),group:[],pdf:false,shared:false,metadataSources:['Bibliografische Importdatei'],metadataRetrievedAt:new Date().toISOString()}));}if(newly.length){refs.push(...newly);selected=newly.at(-1).id;checked.clear();query='';persist()}rhExchangePending=[];closeModal();if(newly.length)nav('library');notify(`${newly.length} neue Referenzen · ${dup} Dubletten übersprungen · ${review} zur Prüfung zurückgestellt`)}

function rhImportMenu(){modal(`<h2>Weitere Importoptionen</h2><p class="sub">Bibliografische Quellen in RefHub übernehmen.</p><div class="rh-action-menu"><button onclick="closeModal();manualModal()">Manuell erfassen</button><button onclick="closeModal();rhScholarQuickModal()">BibTeX (.bib)</button><button onclick="closeModal();rhExchangeModal()">RIS / EndNote / PubMed-NBIB (.ris/.enw/.xml/.nbib)</button><button onclick="closeModal();rhCslImportModal()">CSL-JSON (.json)</button></div><div class="toolbar">${button('Schließen','closeModal()')}</div>`)}
function rhExportMenu(){modal(`<h2>Export & Sicherungen</h2><p class="sub">Exportfunktionen und lokale Datensicherung.</p><div class="rh-action-menu"><button onclick="closeModal();rhStorageModal()">IndexedDB-Datenbank / Sicherungen</button><button onclick="closeModal();nav('export')">Export Studio öffnen</button><button onclick="closeModal();rhCslExportModal()">Referenzdaten als CSL-JSON exportieren</button><button disabled title="Teamserver noch nicht implementiert">Freigaben an andere Anwender – geplant</button></div><div class="toolbar">${button('Schließen','closeModal()')}</div>`)}

/* v0.14.3: Full Text Finder, extended metadata discovery. */
let rhFulltextSelected='',rhFulltextCache={};
function rhFulltextRef(){return refs.find(r=>r.id===rhFulltextSelected)}
// Library-first workflow: a checked row takes precedence over the highlighted row.
// Multiple selected references are intentionally not searched automatically in this iteration.
// v0.12.7: Non-archiving sequential discovery for checked library references.
// A batch is intentionally local UI state: all existing PDF handling remains opt-in.
let rhFulltextBatch=null;
let rhFulltextResultState={}; // per-reference discovery outcomes; retained across detail switches
function rhFulltextBatchStart(ids){
 const unique=[...new Set(ids)].filter(id=>refs.some(r=>r.id===id));
 if(!unique.length){notify('Bitte zunächst Referenzen markieren.');return}
 if(rhFulltextBatch&&rhFulltextBatch.running){notify('Es läuft bereits eine Stapelsuche. Bitte diese zunächst abbrechen oder beenden.');return}
 rhFulltextBatch={ids:unique,rows:unique.map(id=>({id,state:'pending',count:0,message:''})),done:0,running:true,cancelled:false};
 for(const id of unique)rhFulltextResultState[id]={state:'pending',message:''};
 rhFulltextSelected='';nav('fulltext');rhFulltextBatchRender();
 void rhFulltextBatchRun(rhFulltextBatch);
}
function rhFulltextBatchCancel(){if(rhFulltextBatch&&rhFulltextBatch.running){rhFulltextBatch.cancelled=true;rhFulltextBatchRender()}}
function rhFulltextBatchRender(){
 const root=document.getElementById('rh-fulltext-batch');if(!root)return;
 const b=rhFulltextBatch;if(!b){root.hidden=true;root.innerHTML='';return}
 root.hidden=false;
 const complete=b.done,total=b.ids.length;
 const found=b.rows.filter(r=>r.state==='found').length;
 const missing=b.rows.filter(r=>r.state==='none'||r.state==='no-doi').length;
 const errors=b.rows.filter(r=>r.state==='error').length;
 const already=b.rows.filter(r=>r.state==='existing').length;
 root.innerHTML=`<h3>Stapelsuche · ${total} Referenzen</h3>
 <p class="small">${complete} von ${total} bearbeitet · ${found} mit PDF-Fundstelle · ${already} bereits mit PDF · ${missing} ohne Fundstelle/DOI · ${errors} Fehler</p>
 <progress class="rh-batch-progress" value="${complete}" max="${total}" aria-label="Recherchefortschritt"></progress>
 <div class="toolbar"><span class="small" role="status">${b.running?(b.cancelled?'Abbruch angefordert – laufende Anfrage wird abgeschlossen …':'Recherche läuft, Fundstellen werden gesammelt …'):b.cancelled?'Stapelrecherche abgebrochen. Bereits geladene Ergebnisse bleiben verfügbar.':'Stapelrecherche abgeschlossen.'}</span>${b.running?'<button class="btn" onclick="rhFulltextBatchCancel()" '+(b.cancelled?'disabled':'')+'>Suche abbrechen</button>':''}</div>
 <p class="small">Es werden keine PDFs automatisch heruntergeladen oder archiviert. Die Fundstellen bleiben beim Wechsel zwischen Referenzen erhalten. Blockierte Downloads können im Browser geöffnet und anschließend manuell hinzugefügt werden.</p>
 <div class="rh-batch-list">${b.rows.map(row=>{const ref=refs.find(r=>r.id===row.id);if(!ref)return '';
 const labels={pending:'Wartend',searching:'Wird gesucht',found:row.count+' PDF-Fundstelle(n)',none:'Keine PDF-Fundstelle',existing:'PDF bereits vorhanden', 'no-doi':'DOI fehlt',error:'Abruffehler'};
 const label=labels[row.state]||row.state;
 return `<div class="rh-batch-row" style="${rhFulltextSelected===ref.id?'border-left:3px solid #00aafa;padding-left:10px':''}"><div><strong>${esc(rhSequenceText(ref))} · ${esc(ref.title)}</strong><div class="small">${esc(ref.authors||'')} · ${esc(ref.year||'')} · ${esc(label)}${row.message?' · '+esc(row.message):''}</div></div><div>${row.state==='found'||row.state==='none'||row.state==='error'||row.state==='existing'?`<button class="btn" data-batch-id="${esc(ref.id)}" onclick="rhFulltextBatchOpen(this.dataset.batchId)">Einzelergebnis öffnen</button>`:''}</div></div>`}).join('')}</div>`;
}
function rhFulltextOpenStored(id){
 if(!refs.some(r=>r.id===id))return;
 rhFulltextSelected=id;
 rhFulltextRenderPicker();rhFulltextClearFallback();
 const field=document.getElementById('rh-fulltext-filter');if(field)field.value='';
 const results=document.getElementById('rh-fulltext-results');if(results)results.innerHTML='';
 const data=rhFulltextCache[id];
 const state=rhFulltextResultState[id];
 if(data){rhFulltextShow(data);rhFulltextStatus('Gespeichertes Rechercheergebnis geladen – kein erneuter Abruf erforderlich.');}
 else if(state?.state==='error')rhFulltextStatus('Recherchefehler für diese Referenz: '+state.message+' · Suche bei Bedarf erneut starten.');
 else if(state?.state==='existing')rhFulltextStatus('Dieser Referenz ist bereits eine PDF zugeordnet. Eine weitere Suche ist optional.');
 else if(state?.state==='no-doi')rhFulltextStatus('Dieser Referenz fehlt eine DOI.');
 else if(state?.state==='searching'||state?.state==='pending')rhFulltextStatus('Die Stapelrecherche für diese Referenz ist noch nicht abgeschlossen.');
 else rhFulltextStatus('Für diese Referenz liegen noch keine Rechercheergebnisse vor.');
 rhFulltextBatchRender();
}
function rhFulltextBatchOpen(id){
 rhFulltextOpenStored(id);
 document.getElementById('rh-fulltext-current')?.scrollIntoView({block:'nearest'});
}
async function rhFulltextBatchRun(batch){
 for(const row of batch.rows){
  if(batch.cancelled)break;
  const ref=refs.find(r=>r.id===row.id);
  if(!ref){row.state='error';row.message='Referenz fehlt';}
  else if(ref.pdf){row.state='existing';}
  else if(!ref.doi){row.state='no-doi';}
  else{
   row.state='searching';rhFulltextResultState[row.id]={state:'searching',message:''};rhFulltextBatchRender();
   try{
    const response=await fetch('/api/fulltext/discover?doi='+encodeURIComponent(ref.doi),{cache:'no-store'});
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'HTTP '+response.status);
    rhFulltextCache[ref.id]=data;
    row.count=(data.candidates||[]).filter(c=>c.kind==='pdf').length;
    row.state=row.count?'found':'none';
    row.message=row.count?'':(data.warnings||[]).join(' ').slice(0,180);
   }catch(e){row.state='error';row.message=String(e.message||e).slice(0,180)}
  }
  rhFulltextResultState[row.id]={state:row.state,message:row.message||''};
  batch.done++;rhFulltextBatchRender();
 }
 batch.running=false;rhFulltextBatchRender();
}
function rhFulltextFromLibrary(){
 const ids=[...checked].filter(id=>refs.some(r=>r.id===id));
 if(ids.length>1){rhFulltextBatchStart(ids);return}
 const id=ids.length===1?ids[0]:selected;
 if(!id||!refs.some(r=>r.id===id)){notify('Bitte in der Bibliothek eine Referenz auswählen.');return}
 rhFulltextSelected=id;nav('fulltext');
 // The library action starts discovery immediately after the finder is rendered.
 // Manual navigation to the finder deliberately retains its separate search button.
 void rhFulltextSearch();
}
function rhFulltextRenderPicker(){
 const current=document.getElementById('rh-fulltext-current');if(!current)return;
 const r=rhFulltextRef();
 current.innerHTML=r?'<strong>'+esc(rhSequenceText(r))+' · '+esc(r.title)+'</strong><span class="small">'+esc(r.authors||'')+' · '+esc(r.year||'')+(r.doi?' · DOI: '+esc(r.doi):' · DOI fehlt')+'</span>':'<span class="small">Noch keine Publikation ausgewählt.</span>';
 rhFulltextFilter();
}
function rhFulltextFilter(){
 const node=document.getElementById('rh-fulltext-filter'),list=document.getElementById('rh-fulltext-matches');if(!node||!list)return;
 const q=node.value.trim().toLocaleLowerCase();
 if(!q){list.innerHTML='<p class="small">Wähle eine Referenz in der Bibliothek und klicke auf „Volltext suchen“. Alternativ kannst du hier eine Laufnummer, einen Titel, Autor oder eine DOI eingeben.</p>';return}
 const found=rhSortedBySequence(refs).filter(r=>/^\d+$/.test(q)?rhSequenceText(r).includes(q):rhFoldSearch([r.title,r.authors,r.doi].join(' ')).includes(rhFoldSearch(q)));
 list.innerHTML=found.slice(0,25).map(r=>'<button type="button" class="rh-ft-match" data-ft-ref="'+esc(r.id)+'"><strong>'+esc(rhSequenceText(r))+' · '+esc(r.title)+'</strong><span class="small">'+esc(r.authors||'')+' · '+esc(r.year||'')+(r.doi?' · DOI vorhanden':' · DOI fehlt')+'</span></button>').join('')+(found.length>25?'<p class="small">'+(found.length-25)+' weitere Treffer – Suche bitte präzisieren.</p>':'')+(!found.length?'<p class="small">Keine passende Referenz gefunden.</p>':'');
 list.querySelectorAll('[data-ft-ref]').forEach(button=>button.addEventListener('click',()=>rhFulltextOpenStored(button.dataset.ftRef)));
}
function rhFulltextStatus(text){const n=document.getElementById('rh-fulltext-status');if(n)n.textContent=text;}
function rhFulltextRenderSaved(){const r=rhFulltextRef();if(!r)return;const data=rhFulltextCache[r.id];if(data)rhFulltextShow(data)}
function rhFulltextShow(data){const n=document.getElementById('rh-fulltext-results');if(!n)return;
 const entries=data.candidates||[];
 n.innerHTML=`<h3>${entries.length} mögliche Fundstellen</h3><p class="small">PDF-Links sind zunächst nur Fundstellen, keine geprüften Downloads. Zugriff und Lizenz bitte auf der Zielseite kontrollieren.</p>${(data.warnings||[]).map(w=>`<p class="small" style="color:#9d612a">${esc(w)}</p>`).join('')}${entries.length?entries.map(c=>`<div class="field" style="padding:12px 0;border-bottom:1px solid #e3eaf0"><strong>${esc(c.kind==='pdf'?'Möglicher PDF-Link':'Publikationsseite')} · ${esc(c.source)}</strong><div class="small">Version: ${esc(c.version||'unbekannt')}${c.license?' · Lizenz: '+esc(c.license):''}</div><div style="overflow-wrap:anywhere;margin-top:7px"><a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.url)}</a></div>${c.kind==='pdf'&&c.download_token?`<div class="toolbar" style="margin-top:8px"><button class="btn" data-ft-preview="${esc(c.download_token)}" onclick="rhFulltextPreview(this.dataset.ftPreview,this)">PDF-Vorschau</button><button class="btn primary" data-ft-download="${esc(c.download_token)}" onclick="rhFulltextDownload(this.dataset.ftDownload,this)">PDF direkt übernehmen</button><button class="btn" data-ft-browser="${esc(c.url)}" onclick="rhFulltextOpenPdfBrowser(this.dataset.ftBrowser)">Im Browser öffnen ↗</button><button class="btn" onclick="rhFulltextAttachDownloaded()">Heruntergeladene PDF hinzufügen</button></div>`:''}</div>`).join(''):'<p class="small">Keine zusätzliche Fundstelle in den abgefragten Metadatendiensten nachgewiesen. Dies schließt andere legale Zugangswege nicht aus.</p>'}`;
}
async function rhFulltextSearch(){const r=rhFulltextRef();if(!r){rhFulltextStatus('Bitte zuerst eine Referenz auswählen.');return}if(!r.doi){rhFulltextStatus('Diese Referenz besitzt keine DOI. Suche nach PMID oder Titel folgt in einem späteren Release.');return}
 rhFulltextClearFallback();rhFulltextStatus('OpenAlex, Crossref und Verlagsmetadaten werden nach Volltextfundstellen durchsucht …');const output=document.getElementById('rh-fulltext-results');if(output)output.innerHTML='';
 try{const response=await fetch('/api/fulltext/discover?doi='+encodeURIComponent(r.doi),{cache:'no-store'});const data=await response.json();if(!response.ok)throw Error(data.error||'HTTP '+response.status);
 rhFulltextCache[r.id]=data;rhFulltextResultState[r.id]={state:(data.candidates||[]).some(c=>c.kind==='pdf')?'found':'none',message:''};rhFulltextStatus('Fundstellensuche abgeschlossen für DOI '+data.doi+'.');if(rhFulltextSelected===r.id)rhFulltextShow(data);
 }catch(e){rhFulltextResultState[r.id]={state:'error',message:String(e.message||e)};rhFulltextStatus('Volltextsuche fehlgeschlagen: '+e.message)}
}

// v0.14.3: Explicit manual fallback for publisher downloads blocked by HTTP 403 / HTML.
// Keep the selected reference in the Full Text Finder and reuse the existing PDF upload API.
function rhFulltextOpenPdfBrowser(url){
 let parsed;try{parsed=new URL(url)}catch(e){rhFulltextStatus('Ungültige PDF-Adresse.');return}
 if(parsed.protocol!=='https:' && parsed.protocol!=='http:'){rhFulltextStatus('PDF-Adresse muss HTTP(S) verwenden.');return}
 window.open(parsed.href,'_blank','noopener,noreferrer');
 rhFulltextStatus('PDF im Browser geöffnet. Falls verfügbar, dort speichern und anschließend „Heruntergeladene PDF hinzufügen“ wählen.');
}
function rhFulltextAttachDownloaded(){
 const r=rhFulltextRef();if(!r){rhFulltextStatus('Bitte zuerst eine Referenz auswählen.');return}
 const refId=r.id;
 const picker=document.createElement('input');picker.type='file';picker.accept='.pdf,application/pdf';picker.multiple=false;
 picker.onchange=async()=>{
  const file=picker.files&&picker.files[0];if(!file)return;
  if(rhFulltextRef()?.id!==refId){rhFulltextStatus('Referenz gewechselt. Datei bitte erneut auswählen.');return}
  rhFulltextStatus('Heruntergeladene PDF wird der ausgewählten Referenz zugeordnet …');
  try{
   const result=await rhUploadPdf(r,file); // existing archive and naming rules
   rhFulltextClearFallback();rhFulltextStatus('PDF archiviert: '+result.filename+'. Bitte die bibliografische Identität der manuell gewählten Datei selbst prüfen.');
   notify('PDF erfolgreich der Referenz zugeordnet.');
  }catch(e){rhFulltextStatus('PDF-Import fehlgeschlagen: '+e.message);notify('PDF-Import fehlgeschlagen: '+e.message)}
 };
 picker.click();
}
function rhFulltextManualFallback(message){
 const node=document.getElementById('rh-fulltext-fallback');if(!node)return;
 node.hidden=false;
 const status=node.querySelector('.rh-ft-fallback-error');if(status)status.textContent=message;
}
function rhFulltextClearFallback(){const n=document.getElementById('rh-fulltext-fallback');if(n)n.hidden=true}
function rhFulltextResearchGate(){
 const r=rhFulltextRef();if(!r){rhFulltextStatus('Bitte zuerst eine Referenz auswählen.');return}
 // User's regular browser session; RefHub never accesses ResearchGate cookies or account.
 const q=r.doi||r.title;
 window.open('https://www.researchgate.net/search/publication?q='+encodeURIComponent(q),'_blank','noopener,noreferrer');
 rhFulltextStatus('ResearchGate-Suche im Browser geöffnet. Heruntergeladene PDFs kannst du über „Referenz öffnen / PDF anhängen“ hinzufügen.');
}
let rhFulltextPreviewContext=null;
function rhFulltextClosePreview(){
 const box=document.getElementById('rh-pdf-preview-root');if(box)box.remove();
 rhFulltextPreviewContext=null;
}
async function rhFulltextPreview(token,button){
 const r=rhFulltextRef();if(!r)return;
 const original=button.textContent;button.disabled=true;button.textContent='PDF wird geprüft …';
 rhFulltextStatus('PDF wird für die Vorschau abgerufen und geprüft. Noch keine Archivierung.');
 try{
  const resp=await fetch('/api/fulltext/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ref_id:r.id,token})});
  const data=await resp.json();if(!resp.ok)throw Error(data.error||'HTTP '+resp.status);
  if(rhFulltextSelected!==r.id){rhFulltextStatus('Referenz gewechselt. Die angeforderte Vorschau gehört zur vorherigen Referenz.');return}
  rhFulltextClosePreview();
  rhFulltextPreviewContext={refId:r.id,token,previewId:data.preview_id};
  const root=document.createElement('div');root.id='rh-pdf-preview-root';root.className='rh-pdf-preview-bg';root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','PDF-Vorschau');
  root.innerHTML=`<div class="rh-pdf-preview-panel"><div class="rh-pdf-preview-top"><span class="rh-pdf-title">PDF prüfen · ${esc(r.title)}</span><button type="button" class="btn" id="rh-pdf-close-top">Schließen ✕</button></div><div class="rh-identity ${['match','review','warning','unverified'].includes(data.identity?.status)?data.identity.status:'unverified'}"><strong>${esc(data.identity?.headline||'Automatische Prüfung nicht verfügbar')}</strong><ul>${[...(data.identity?.details||[]),...(data.identity?.warnings||[])].map(x=>`<li>${esc(x)}</li>`).join('')}</ul><span class="small">Automatische Hinweise aus den ersten ${Number(data.identity?.extracted_pages||0)} PDF-Seiten. Keine Garantie der Dokumentidentität; bitte PDF visuell prüfen.</span></div><iframe class="rh-pdf-preview-frame" title="PDF-Dokument zur Prüfung" src="/api/fulltext/preview?id=${encodeURIComponent(data.preview_id)}"></iframe><div class="rh-pdf-preview-foot"><span class="small" style="margin-right:auto">Vorschau ist noch nicht archiviert · ${(data.size/1048576).toFixed(1)} MB</span><button type="button" class="btn" id="rh-pdf-close-bottom">Nicht übernehmen</button><button type="button" class="btn primary" id="rh-pdf-confirm">Diese PDF übernehmen</button></div></div>`;
  document.body.appendChild(root);
  root.querySelector('#rh-pdf-close-top').onclick=rhFulltextClosePreview;
  root.querySelector('#rh-pdf-close-bottom').onclick=rhFulltextClosePreview;
  root.querySelector('#rh-pdf-confirm').onclick=()=>rhFulltextConfirmPreview(root.querySelector('#rh-pdf-confirm'));
  root.addEventListener('click',e=>{if(e.target===root)rhFulltextClosePreview()});
  root.querySelector('#rh-pdf-close-top').focus();
  rhFulltextStatus('PDF-Vorschau mit bibliografischer Plausibilitätsprüfung geöffnet. Noch keine Archivierung.');
 }catch(e){rhFulltextStatus('PDF-Vorschau fehlgeschlagen: '+e.message);rhFulltextManualFallback(e.message);notify('PDF-Vorschau fehlgeschlagen: '+e.message)}
 finally{button.disabled=false;button.textContent=original}
}
async function rhFulltextConfirmPreview(button){
 const c=rhFulltextPreviewContext;
 if(!c||rhFulltextRef()?.id!==c.refId){rhFulltextStatus('Referenzauswahl hat sich geändert. Bitte Vorschau erneut öffnen.');return}
 button.disabled=true;button.textContent='PDF wird zugeordnet …';
 try{
  const resp=await fetch('/api/fulltext/download',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ref_id:c.refId,token:c.token,preview_id:c.previewId})});
  const data=await resp.json();if(!resp.ok)throw Error(data.error||'HTTP '+resp.status);
  const r=rhFulltextRef();if(r){r.pdf=true;persist()}
  rhFulltextClosePreview();
  rhFulltextStatus(data.already_present?'PDF bereits vorhanden.':'PDF archiviert: '+data.filename);
  notify(data.already_present?'Diese PDF war bereits zugeordnet.':'PDF erfolgreich der Referenz zugeordnet.');
 }catch(e){rhFulltextStatus('PDF-Übernahme fehlgeschlagen: '+e.message);rhFulltextManualFallback(e.message);notify('PDF-Übernahme fehlgeschlagen: '+e.message);button.disabled=false;button.textContent='Diese PDF übernehmen'}
}
async function rhFulltextDownload(token,button){
 const r=rhFulltextRef();if(!r)return;
 const original=button.textContent;button.disabled=true;button.textContent='PDF wird geprüft und gespeichert …';
 rhFulltextStatus('PDF wird heruntergeladen und überprüft …');
 try{
  const resp=await fetch('/api/fulltext/download',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ref_id:r.id,token})});
  const result=await resp.json();if(!resp.ok)throw Error(result.error||'HTTP '+resp.status);
  r.pdf=true;persist();rhFulltextStatus(result.already_present?'Diese PDF ist der Referenz bereits zugeordnet.':'PDF gespeichert: '+result.filename);
  notify(result.already_present?'PDF bereits vorhanden.':'PDF erfolgreich der Referenz zugeordnet.');
 }catch(e){rhFulltextStatus('PDF-Übernahme fehlgeschlagen: '+e.message);rhFulltextManualFallback(e.message);notify('PDF-Übernahme fehlgeschlagen: '+e.message)}
 finally{button.disabled=false;button.textContent=original}
}

function rhFulltextOpenReference(){const r=rhFulltextRef();if(!r){rhFulltextStatus('Bitte zuerst eine Referenz auswählen.');return}selected=r.id;query='';nav('library');rhFocusLibraryEntry(r.id)}

/* v0.16.6 — CSL-JSON interchange (standard mapping plus opt-in RefHub extension).
   An interchange file is NOT a bibliography and never modifies the existing Export Studio. */
const RH_CSL_KIND={
 'Journal Article':'article-journal','Book':'book','Book Section':'chapter',
 'Thesis':'thesis','Web Page':'webpage','Report':'report','Conference Paper':'paper-conference',
 'Preprint':'article','Dataset':'dataset','Standard':'standard','Patent':'patent','Generic':'document'
};
const RH_CSL_TO_KIND=Object.fromEntries(Object.entries(RH_CSL_KIND).map(([k,v])=>[v,k]));
function rhCslNames(r){
 if(Array.isArray(r.authorsStructured)&&r.authorsStructured.length){
  return r.authorsStructured.map(x=>{
   const a={};if(x.family)a.family=x.family;if(x.given)a.given=x.given;
   if(x.prefix)a['non-dropping-particle']=x.prefix;
   if(x.suffix)a.suffix=x.suffix;
   if(x.orcid)a.ORCID=x.orcid;
   return a;
  }).filter(x=>x.family||x.given);
 }
 return String(r.authors||'').split(';').map(x=>x.trim()).filter(Boolean).map(x=>{
  const at=x.indexOf(',');return at>=0?{family:x.slice(0,at).trim(),given:x.slice(at+1).trim()}:{literal:x};
 });
}
function rhCslDate(value){
 const m=/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(value||'').trim());
 if(!m)return undefined;return {'date-parts':[[Number(m[1]),...(m[2]?[Number(m[2])]:[]),...(m[3]?[Number(m[3])]:[])]]};
}
function rhCslDateText(value){const a=value?.['date-parts']?.[0];if(!Array.isArray(a)||!Number.isInteger(a[0]))return '';
 return [String(a[0]),...a.slice(1,3).map(x=>String(x).padStart(2,'0'))].join('-');}
function rhCslExportOne(r){
 if(!r||!r.title)throw Error('Referenz ohne Titel kann nicht exportiert werden');
 const out={type:RH_CSL_KIND[r.type]||'document',title:String(r.title)};
 const take={journal:'container-title',volume:'volume',issue:'issue',pages:'page',articleNumber:'article-number',doi:'DOI',pmid:'PMID',pmcid:'PMCID',isbn:'ISBN',issn:'ISSN',publisher:'publisher',url:'URL',abstract:'abstract',language:'language',edition:'edition',bookTitle:'collection-title',patentNumber:'number',patentCountry:'jurisdiction'};
 for(const [key,field] of Object.entries(take))if(r[key]!==undefined&&r[key]!==null&&String(r[key]).trim()!=='')out[field]=String(r[key]);
 if(r.authors||(r.authorsStructured||[]).length)out.author=rhCslNames(r);
 if(r.editors){out.editor=String(r.editors).split(';').map(x=>x.trim()).filter(Boolean).map(x=>{const p=x.indexOf(',');return p>=0?{family:x.slice(0,p).trim(),given:x.slice(p+1).trim()}:{literal:x}})}
 if(r.publicationDate||r.year){const date=rhCslDate(r.publicationDate)||rhCslDate(r.year);if(date)out.issued=date}
 if(r.keywords)out.keyword=String(r.keywords);
 // RefHub extension is explicit; other CSL tools may ignore it.
 // Never export local identifiers, permissions, attachment paths, or binary PDFs.
 const forbidden=new Set(['id','sequence','group','shared','pdf','attachments','pdfFiles','pdfPath','pdfPaths','filePath','filePaths']);
 const extra={};for(const [k,v] of Object.entries(r))if(!forbidden.has(k)&&!k.toLowerCase().includes('token')&&!k.toLowerCase().includes('password'))extra[k]=v;
 out._refhub={schema:1,record:extra};
 return out;
}
function rhCslParsePerson(x){
 if(!x||typeof x!=='object')return null;
 const family=String(x.family||'').trim(),given=String(x.given||'').trim(),lit=String(x.literal||'').trim();
 const prefix=String(x['non-dropping-particle']||x['dropping-particle']||'').trim();
 const suffix=String(x.suffix||'').trim(),orcid=String(x.ORCID||'').trim();
 if(!family&&!given&&!lit)return null;
 return {family:family||lit,given,prefix,suffix,orcid};
}
function rhCslImportOne(c){
 if(!c||typeof c!=='object'||Array.isArray(c)||!String(c.title||'').trim())throw Error('CSL-JSON: Jeder Eintrag benötigt einen Titel');
 const old=c._refhub;
 if(old!==undefined&&(!old||old.schema!==1||!old.record||typeof old.record!=='object'||Array.isArray(old.record)))throw Error('Unbekannte RefHub-Erweiterung');
 const data={...(old?.record||{})};
 for(const key of ['id','sequence','group','shared','pdf','attachments','pdfFiles','pdfPath','pdfPaths','filePath','filePaths'])delete data[key];
 const mapping={'container-title':'journal',volume:'volume',issue:'issue',page:'pages','article-number':'articleNumber',DOI:'doi',PMID:'pmid',PMCID:'pmcid',ISBN:'isbn',ISSN:'issn',publisher:'publisher',URL:'url',abstract:'abstract',language:'language',edition:'edition','collection-title':'bookTitle',number:'patentNumber',jurisdiction:'patentCountry',keyword:'keywords'};
 const res={...data,type:RH_CSL_TO_KIND[c.type]||data.type||'Generic',title:String(c.title)};
 for(const [field,key] of Object.entries(mapping))if(c[field]!==undefined&&c[field]!==null)res[key]=String(c[field]);
 const date=rhCslDateText(c.issued);if(date){res.publicationDate=date;res.year=date.slice(0,4)}
 if(Array.isArray(c.author)){
  const authors=c.author.map(rhCslParsePerson).filter(Boolean);
  res.authorsStructured=authors;
  res.authors=authors.map(p=>p.given?`${p.family}, ${p.given}`:p.family).join('; ');
 }
 if(Array.isArray(c.editor))res.editors=c.editor.map(x=>x.literal||[x.family,x.given].filter(Boolean).join(', ')).join('; ');
 // RefHub-extension values take precedence for exact roundtrips; CSL fields
 // make third-party files independently useful.
 if(old){for(const [key,value] of Object.entries(data))res[key]=value;}
 return rhNormalizeRecord(res);
}
function rhCslParse(src){
 if(String(src||'').length>5_000_000)throw Error('Maximal 5 MB pro Import');
 const obj=JSON.parse(src);const arr=Array.isArray(obj)?obj:[obj];
 if(!arr.length||arr.length>1500)throw Error('CSL-JSON benötigt 1 bis 1500 Referenzen');
 return arr.map(rhCslImportOne);
}
function rhCslExportFile(all=false){
 const items=all?refs:refs.filter(r=>checked.has(r.id));
 if(!items.length){notify('Bitte Referenzen markieren oder alle Referenzen wählen.');return}
 const content=JSON.stringify(items.map(rhCslExportOne),null,2);
 if(content.length>5_000_000){notify('Export ist zu groß (maximal 5 MB). Bitte weniger Referenzen wählen.');return}
 const blob=new Blob([content],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob);
 const link=document.createElement('a');link.href=url;link.download='DIERS_RefHub_CSL_JSON_'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 notify(items.length+' Referenzen als CSL-JSON exportiert (ohne PDF-Anhänge).');
}
function rhCslExportModal(){modal(`<h2>Strukturierter Referenzexport (CSL-JSON)</h2><p class="sub">Maschinenlesbarer Referenzaustausch, keine Publikationsliste. Zusatzfelder für RefHub bleiben in einer optionalen _refhub-Erweiterung erhalten. PDF-Dateien und Gruppenrechte werden nicht übertragen. Persönliche Notizen und Zusatzfelder sind in der Datei enthalten; bitte vertraulich behandeln.</p><div class="toolbar">${button('Markierte Referenzen ('+checked.size+')','rhCslExportFile(false)',true)}${button('Alle Referenzen ('+refs.length+')','rhCslExportFile(true)')}${button('Abbrechen','closeModal()')}</div>`)}
function rhCslImportModal(){rhExchangePending=[];modal(`<h2>CSL-JSON importieren</h2><p class="sub">CSL-JSON-Dateien anderer Referenzmanager und RefHub-Exporte prüfen. Dubletten werden nicht automatisch zusammengeführt. Lokale Anhänge und Rechte sind kein Bestandteil des Austauschs. Die Datei kann persönliche Notizen enthalten.</p><div class="field"><label>CSL-JSON (.json)</label><input type="file" id="rh-csl-file" class="input" accept=".json,application/json"></div><div class="field"><label>Oder JSON einfügen</label><textarea id="rh-csl-text" class="input" rows="5"></textarea></div><div class="toolbar">${button('Import prüfen','rhCslPreview()',true)}${button('Abbrechen','closeModal()')}</div><div id="rh-csl-preview"></div>`)}
async function rhCslPreview(){const box=document.getElementById('rh-csl-preview');try{
 const file=document.getElementById('rh-csl-file').files[0];if(file&&file.size>5_000_000)throw Error('Maximal 5 MB pro Import');
 const raw=file?await file.text():document.getElementById('rh-csl-text').value;
 rhExchangePending=rhCslParse(raw);
 const counts={new:0,duplicate:0,review:0};for(const r of rhExchangePending)counts[rhScholarIdentity(r).status]++;
 box.innerHTML=`<p class="small">${rhExchangePending.length} Referenzen · ${counts.new} neu · ${counts.duplicate} Dubletten · ${counts.review} zur Prüfung.</p><div style="max-height:300px;overflow:auto"><table><thead><tr><th>Titel</th><th>Typ</th><th>Status</th></tr></thead><tbody>${rhExchangePending.slice(0,200).map(r=>`<tr><td>${esc(r.title)}</td><td>${esc(r.type)}</td><td>${rhScholarDisplayStatus(r)}${rhDuplicateComparison(r,rhScholarIdentity(r))}</td></tr>`).join('')}</tbody></table></div><div class="toolbar">${button('Neue Referenzen importieren','rhCslCommit()',true)}</div>`;
 }catch(ex){rhExchangePending=[];box.textContent='CSL-JSON-Import fehlgeschlagen: '+ex.message}}
function rhCslCommit(){if(!rhDbReady||rhDbError){notify('IndexedDB nicht bereit');return}
 const newly=[];let dup=0,review=0;
 for(const item of rhExchangePending){const match=rhScholarIdentity(item,[...refs,...newly]);if(match.status==='duplicate'){dup++;continue}if(match.status==='review'){review++;continue}
  const copy={...item,id:rhId(),sequence:rhNextSequence(),group:[],shared:false,pdf:false};newly.push(rhNormalizeRecord(copy));}
 if(newly.length){refs.push(...newly);selected=newly.at(-1).id;checked.clear();query='';persist()}
 rhExchangePending=[];closeModal();if(newly.length)nav('library');notify(`${newly.length} importiert · ${dup} Dubletten · ${review} zurückgestellt`);
}