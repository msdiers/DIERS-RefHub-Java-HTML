const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'..','DIERS_RefHub_v0_16_6.html'),'utf8').split('<script>')[1].split('</script>')[0];
const beg=src.indexOf('function rhBibClean('),end=src.indexOf('/* DIERS RefHub v0.2: structured reference editor');
const chunk=src.slice(beg,end);
const ctx={rhNormalizeDoi:x=>String(x||'').replace(/^https?:\/\/doi.org\//i,''),
 rhScholarPending:[],refs:[],rhScholarEnrichBusy:false,rhScholarIdentity:()=>({status:'new'}),
 rhEnrichLookup:async()=>({status:'none',candidates:[]}),
 fetch:async(url)=>({ok:true,json:async()=>({candidates:[{doi:'10.2026/valid',title:'Study',authors:'Doe, Jane',year:'2026',journal:'Medical Journal',volume:'12',issue:'2',articleNumber:'e123',source:'Crossref'}]})}),
 URLSearchParams,Error,Set,console};
vm.createContext(ctx);
// The source declares global let variables used by functions. Extract only helper and enrichment scopes.
let start=chunk.indexOf('function rhScholarChooseCandidate('),stop=chunk.indexOf('/* BibTeX may omit DOI;',start);
let a=chunk.slice(start,stop);
start=chunk.indexOf('async function rhScholarEnrichPending(');stop=chunk.indexOf('let rhEnrichReviewCache=',start);
let b=chunk.slice(start,stop);
let bib=chunk.slice(chunk.indexOf('function rhBibClean('),chunk.indexOf('/* v0.12.6: BibTeX import'));
if(!bib.includes('function rhBibEntries('))throw Error('BibTeX parser not found');
vm.runInContext(bib+'\n'+a+'\n'+b,ctx);
let ent=ctx.rhBibEntries('@article{k,title={Study},author={Doe, Jane},year={2026},doi={10.2026/valid},eid={e123}}')[0];
assert.equal(ent.articleNumber,'e123');
assert.equal(ctx.rhBibApaStatus(ent).state,'incomplete');
let added=ctx.rhBibFillMissing(ent,{journal:'Medical Journal',volume:'12',issue:'2',authors:'Another Author',doi:'10.2026/valid',source:'Crossref'});
assert.equal(ent.authors,'Doe, Jane');assert(added.includes('journal'));
assert.equal(ctx.rhBibApaStatus(ent).state,'core');
let noDoi=ctx.rhBibEntries('@article{m,title={Study},author={Doe, Jane},year={2026}}')[0];
ctx.rhScholarPending=[noDoi];ctx.rhEnrichLookup=async()=>({status:'automatic',candidate:{doi:'10.2026/valid',title:'Study',authors:'Doe, Jane',year:'2026',journal:'Medical Journal',volume:'12',issue:'2',pages:'15-19',source:'OpenAlex'}});
let known=ctx.rhBibEntries('@article{q,title={Study},author={Doe, Jane},year={2026},doi={10.2026/valid}}')[0];
ctx.rhScholarPending.push(known);
(async()=>{
 await ctx.rhScholarEnrichPending({set innerHTML(v){},set textContent(v){}});
 assert.equal(noDoi.doi,'10.2026/valid');assert.equal(noDoi.journal,'Medical Journal');
 assert.equal(known.doi,'10.2026/valid');assert.equal(known.journal,'Medical Journal');
 assert.equal(known.volume,'12');assert.equal(known.pages,'');assert.equal(known.articleNumber,'e123');
 console.log('BibTeX APA core + DOI/direct metadata enrichment: 12 assertions passed');
})().catch(e=>{console.error(e);process.exitCode=1});
