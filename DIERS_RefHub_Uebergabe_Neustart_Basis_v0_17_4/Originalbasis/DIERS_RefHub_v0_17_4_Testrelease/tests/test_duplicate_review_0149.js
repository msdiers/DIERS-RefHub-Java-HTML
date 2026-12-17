const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync(__dirname+'/../DIERS_RefHub_v0_16_6.html','utf8');
const js=html.split('<script>')[1].split('</script>')[0];
const a=js.indexOf('function rhIdentityText('),b=js.indexOf('async function rhScholarPreview()',a);
const ctx={refs:[{sequence:12,title:'Evaluation of surface topography in clinical gait analysis',authors:'Meier, Anna',year:'2024',doi:'10.5555/a',pmid:'000123456',journal:'Clinical Medicine'}],rhNormalizeDoi:x=>String(x||'').replace(/^(https?:\/\/)?(dx\.)?doi.org\//i,'').replace(/^doi:/i,'').trim(),esc:x=>String(x).replace(/</g,'&lt;')};
vm.createContext(ctx);vm.runInContext(js.slice(a,b),ctx);
function id(x){return ctx.rhScholarIdentity(x)}
assert.equal(id({title:'Other study',pmid:'123456'}).status,'duplicate');
assert.equal(id({title:'Other study',doi:'https://doi.org/10.5555/a'}).status,'duplicate');
assert.equal(id({title:'Evaluation of surface topography in clinical gait analysis',authors:'Meier, Anna',year:'2024',doi:'10.5555/DIFFERENT'}).status,'review');
assert.equal(id({title:'Evaluation of surface topography in clinical gait analyses',authors:'Meier, Anna',year:'2024'}).status,'review');
assert.equal(id({title:'Completely unrelated reference',authors:'Meier, Anna',year:'2024'}).status,'new');
const item={title:'Evaluation of surface topography in clinical gait analyses',authors:'Meier, Anna',year:'2024'};
const comparison=ctx.rhDuplicateComparison(item,id(item));
assert(comparison.includes('Referenzen vergleichen') && comparison.includes('Clinical Medicine') && comparison.includes('keine Daten automatisch'));
const safe=ctx.rhDuplicateComparison({title:'<script>alert(1)</script>'},{status:'review',ref:{title:'<bad>'},reason:'x'});
assert(!safe.includes('<script>alert(1)</script>') && !safe.includes('<bad>'));
console.log('7 REF-05 duplicate review tests passed');
