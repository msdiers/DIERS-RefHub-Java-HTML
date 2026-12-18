const assert=require('assert'),fs=require('fs'),path=require('path'),vm=require('vm');
const html=fs.readFileSync(path.join(__dirname,'..','DIERS_RefHub_v0_16_6.html'),'utf8');
assert(html.includes("${button('Weitere Importoptionen ▾','rhImportMenu()')}"),'library BibTeX accessible via import menu');
assert(html.includes('function rhScholarQuickModal()'),'quick modal exists');
assert(html.includes('function rhScholarChooseCandidate('),'BibTeX review action');
assert(html.includes('function rhEnrichSelectCurrent('),'reference review action');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const extract=(name,next)=>{const st=script.indexOf('function '+name+'(');const en=script.indexOf('\n'+next,st);assert(st>=0&&en>st,name);return script.slice(st,en)};
const defs=[extract('rhEnrichCandidateCard','function rhScholarRenderPreview('),extract('rhScholarChooseCandidate','/* BibTeX may omit DOI;'),extract('rhEnrichSelectCurrent','async function rhEnrichCurrent(')].join('\n');
const context={refs:[],rhScholarPending:[],rhEnrichReviewCache:null,confirm:()=>true,notify:()=>{},persist:()=>{},closeModal:()=>{},render:()=>{},rhScholarRenderPreview:()=>{},rhMergeEnriched:(r,c)=>{r.doi=c.doi;return true},rhSequenceText:r=>r.sequence,
 rhNormalizeDoi:x=>String(x||''),rhIdentityText:x=>String(x||'').toLowerCase(),rhFirstSurname:x=>String(x||'').split(',')[0].toLowerCase(),esc:x=>String(x||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')};
vm.createContext(context);vm.runInContext(defs,context);
const candidate={doi:'10.32098/mltj.03.2021.16',title:'A study',authors:'Arumugam, Ashokan',year:'2021',journal:'MLTJ',volume:'11',issue:'3',pages:'507-516',source:'Crossref',match:'strong'};
let card=context.rhEnrichCandidateCard(candidate,0,{title:'A study',year:'2021',issue:'3',authors:'Arumugam, Ashokan'},'rhEnrichSelectCurrent(');
assert(card.includes('https://doi.org/10.32098/mltj.03.2021.16'));
assert(card.includes('onclick="rhEnrichSelectCurrent(0)"'));
card=context.rhEnrichCandidateCard(candidate,0,{title:'A study',issue:'2'},'rhEnrichSelectCurrent(');
assert(card.includes('rh-meta-conflict')&&card.includes('Vorhanden: 2'),'issue mismatch clearly visible');
card=context.rhEnrichCandidateCard(candidate,1,{title:'A study'},'rhScholarChooseCandidate(2,');
assert(card.includes('onclick="rhScholarChooseCandidate(2,1)"'));
const record={id:'ref',sequence:24,title:'A study',year:'2021',authors:'Arumugam, Ashokan',doi:'',group:[]};
context.refs=[record];context.rhEnrichReviewCache={id:'ref',candidates:[candidate]};
context.rhEnrichSelectCurrent(0);assert.strictEqual(record.doi,candidate.doi,'explicit selection updates record');
context.rhScholarPending=[{title:'A study',year:'2021',doi:'',enrichCandidates:[candidate]}];context.rhScholarChooseCandidate(0,0);
assert.strictEqual(context.rhScholarPending[0].doi,candidate.doi,'explicit BibTeX selection updates item');
// Existing DOI in another reference must never be overwritten.
const newr={id:'another',sequence:99,title:'Other',doi:''};context.refs.push(newr);context.rhEnrichReviewCache={id:'another',candidates:[candidate]};context.rhEnrichSelectCurrent(0);assert.strictEqual(newr.doi,'','duplicate identifier blocked');
console.log('DOI review and BibTeX quick import: 10 targeted checks passed');
