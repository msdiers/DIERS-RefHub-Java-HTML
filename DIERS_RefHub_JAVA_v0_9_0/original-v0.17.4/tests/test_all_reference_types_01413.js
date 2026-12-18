const fs=require('fs'),path=require('path'),assert=require('assert'),vm=require('vm');
const html=fs.readFileSync(path.join(__dirname,'..','DIERS_RefHub_v0_16_6.html'),'utf8');
const norm=html.slice(html.indexOf('function rhNormalizeDoi(raw)'),html.indexOf('refs=refs.map(rhNormalizeRecord);'));
const start=html.indexOf('const RH_CSL_KIND='),end=html.indexOf('function rhCslExportFile(all=false)');
const defs=html.slice(html.indexOf('const RH_FIELDS='),html.indexOf('function rhId('));
const ctx={console};vm.createContext(ctx);vm.runInContext(defs+norm+'\n'+html.slice(start,end),ctx);vm.runInContext('this.types=RH_TYPES;this.fields=RH_TYPES_FIELDS;this.kinds=RH_CSL_KIND;',ctx);
assert.equal(ctx.types?.length,12);
const variants={
'Journal Article':{journal:'Journal of Synthetic Data',volume:'9',issue:'2',pages:'50-62',articleNumber:'e123',issn:'1234-5678',pmid:'222',pmcid:'PMC222'},
'Book':{publisher:'Test Press',edition:'2',isbn:'9781234567897'},
'Book Section':{bookTitle:'Synthetic Book',editors:'Editor, Alice',pages:'2-10',publisher:'Test Press',isbn:'9781234567897'},
'Thesis':{institution:'Test University',thesisType:'Doctoral thesis',repository:'Synthetic Repo'},
'Web Page':{website:'Fake website',accessDate:'2026-10-28'},
'Report':{institution:'Test Lab',reportNumber:'TR-2026-9',series:'Test Series'},
'Conference Paper':{conferenceName:'Fictional Meeting',conferenceLocation:'Berlin',conferenceDate:'2026-03-05',bookTitle:'Proceedings',pages:'10-12'},
'Preprint':{repository:'Preprint server',publisher:'Fictional Archive'},
'Dataset':{datasetVersion:'v2',repository:'Synthetic Repo'},
'Standard':{standardNumber:'TEST-ISO-100',standardBody:'Fictional Standards Agency'},
'Patent':{patentNumber:'DE-TEST-1',patentCountry:'DE',patentAssignee:'Fictional Corp',patentFilingDate:'2020-01-02',patentGrantDate:'2023-02-04'},
'Generic':{publisher:'Publisher',shortTitle:'Synthetic'}
};
let count=0;
for(const type of ctx.types){
 assert(ctx.fields[type],`No editor fields for ${type}`);
 const original={id:`ref-test-${++count}`,sequence:100+count,type,title:`Synthetic ${type}`,authors:'Beispiel, Eva',authorsStructured:[{family:'Beispiel',given:'Eva',prefix:'van',suffix:'Jr.',orcid:'0000-0002-1825-0097'}],year:'2026',publicationDate:'2026-07-14',doi:`10.5555/test${count}`,url:'https://example.invalid/reference',abstract:'Fictional test data',keywords:'test; synthetic',language:'de',notes:'private test',tags:['synthetic'],readStatus:'reading',customFields:{design:'RCT'},customFieldTypes:{design:{type:'selection',options:['RCT']}},group:['Testgruppe'],pdf:true,shared:false,...variants[type]};
 const exported=ctx.rhCslExportOne(original);
 assert.equal(exported.type,ctx.kinds[type]);
 const imported=ctx.rhCslParse(JSON.stringify([exported]))[0];
 for(const [key,value] of Object.entries(original)){
  if(['id','sequence','group','pdf','shared'].includes(key)) continue;
  assert.deepStrictEqual(JSON.parse(JSON.stringify(imported[key])),value,`${type}: lost ${key}`);
 }
 assert.equal(imported.group.length,0); assert.equal(imported.pdf,false); assert.equal(imported.shared,false);
}
console.log(`All ${count} type-specific CSL-JSON extended roundtrips passed`);
// External CSL without a RefHub extension: only supported standardized bibliographic fields are guaranteed.
for(const type of ctx.types){
 const core={type:ctx.kinds[type],title:`External ${type}`,author:[{family:'Example',given:'Alice','non-dropping-particle':'van',ORCID:'0000-0002-1825-0097'}],issued:{'date-parts':[[2026,1,2]]},DOI:'10.5555/external',URL:'https://example.invalid/ref'};
 const rec=ctx.rhCslParse(JSON.stringify(core))[0];
 assert.equal(rec.type,type);assert.equal(rec.title,core.title);assert.equal(rec.year,'2026');
 assert.equal(rec.authorsStructured[0].prefix,'van');assert.equal(rec.authorsStructured[0].orcid,'0000-0002-1825-0097');
}
// External extension-free files cannot carry the custom patent fields unless the field mapping supports them.
const patent=ctx.rhCslParse(JSON.stringify({type:'patent',title:'Synthetic patent',number:'TEST-101',jurisdiction:'DE'}))[0];
assert.equal(patent.patentNumber,'TEST-101');assert.equal(patent.patentCountry,'DE');
console.log('All 12 external CSL core-type imports and patent standard fields passed');
