const fs=require('fs'),path=require('path'),assert=require('assert'),vm=require('vm');
const html=fs.readFileSync(path.join(__dirname,'..','DIERS_RefHub_v0_16_6.html'),'utf8');
const start=html.indexOf('const RH_CSL_KIND=');const end=html.indexOf('function rhCslExportFile(all=false)');
assert(start>0&&end>start);
const norm=html.slice(html.indexOf('function rhNormalizeDoi(raw)'),html.indexOf('refs=refs.map(rhNormalizeRecord);'));
const ctx={console};vm.createContext(ctx);vm.runInContext(norm+'\n'+html.slice(start,end),ctx);
const records=[
 {type:'Journal Article',id:'ref-original1',sequence:105,title:'A synthetic experiment',authors:'van Example, Eva; Smith, Jack',authorsStructured:[{family:'Example',given:'Eva',prefix:'van',suffix:'',orcid:'0000-0002-1825-0097'},{family:'Smith',given:'Jack',prefix:'',suffix:'Jr.',orcid:''}],year:'2026',publicationDate:'2026-11-27',journal:'Synthetic Journal',volume:'5',issue:'2',pages:'12-19',doi:'10.5555/example.2026',pmid:'11111',pmcid:'PMC999',issn:'1111-2222',language:'en',abstract:'Fictional abstract',keywords:'gait; spine',notes:'private note',tags:['synthetic'],readStatus:'read',customFields:{Studiendesign:'RCT'},customFieldTypes:{Studiendesign:{type:'select',options:['RCT','Kohorte']}},group:['Private'],shared:true,pdf:true},
 {type:'Book Section',id:'ref-original2',sequence:106,title:'A synthetic chapter',authors:'Reviewer, Alice',year:'2022',bookTitle:'Synthetic Handbook',editors:'Editor, Elise',publisher:'Imaginary Publishers',pages:'21-30',isbn:'9781234567897',group:[],pdf:false},
 {type:'Patent',id:'ref-original3',sequence:107,title:'A synthetic patent',authors:'Inventor, Erin',year:'2021',patentNumber:'TEST-123',patentCountry:'DE',patentFilingDate:'2020-02-03',patentGrantDate:'2021-08-04',patentAssignee:'Example Ltd',group:[],pdf:false}
];
const parsed=ctx.rhCslParse(JSON.stringify(records.map(x=>ctx.rhCslExportOne(x))));
assert.equal(parsed.length,3);
for(let i=0;i<records.length;i++){
 for(const [k,v] of Object.entries(records[i])){
  if(['id','sequence','group','pdf','shared'].includes(k))continue;
  assert.deepStrictEqual(JSON.parse(JSON.stringify(parsed[i][k])),v,`${i}: ${k} changed in roundtrip`);
 }
 for(const k of ['id','sequence'])assert.notEqual(parsed[i][k],records[i][k],`Should not carry ${k}`);
 assert.equal(parsed[i].group.length,0);assert.equal(parsed[i].pdf,false);assert.equal(parsed[i].shared,false);
}
const out=ctx.rhCslExportOne(records[0]);assert.equal(out.type,'article-journal');assert.equal(out['container-title'],'Synthetic Journal');assert.equal(out.author[0]['non-dropping-particle'],'van');assert.equal(out.author[0].ORCID,'0000-0002-1825-0097');assert.equal(out.issued['date-parts'][0].join('-'),'2026-11-27');
const external=ctx.rhCslParse(JSON.stringify([{id:'another-system-id',type:'article-journal',title:'Imported external record',author:[{family:'Svensson',given:'Anders'}],DOI:'10.9999/demo',issued:{'date-parts':[[2024,7,2]]},'container-title':'External Journal'}]));
assert.equal(external[0].authors,'Svensson, Anders');assert.equal(external[0].authorsStructured[0].family,'Svensson');assert.equal(external[0].year,'2024');assert.equal(external[0].journal,'External Journal');assert.equal(external[0].doi,'10.9999/demo');
assert.throws(()=>ctx.rhCslParse('[]'),/1500/);
assert.throws(()=>ctx.rhCslParse(JSON.stringify([{type:'article-journal'}])),/Titel/);
assert.throws(()=>ctx.rhCslParse('x'.repeat(5000001)),/5 MB/);
assert.throws(()=>ctx.rhCslParse(JSON.stringify([{title:'T',_refhub:{schema:999,record:{}}}])),/Unbekannte/);
assert(html.includes('rhCslExportModal()')&&html.includes('rhCslImportModal()'));
console.log('CSL-JSON roundtrips (3 types, ORCID, custom metadata), external CSL-JSON, privacy exclusions, validation OK');
