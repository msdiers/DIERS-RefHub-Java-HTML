const fs=require('fs'),assert=require('assert'),vm=require('vm'),path=require('path');
const html=fs.readFileSync(path.resolve(__dirname,'../DIERS_RefHub_v0_16_6.html'),'utf8');
const js=html.split('<script>')[2].split('</script>')[0];const section=js.slice(js.indexOf('/* v0.16.6 — localized clinical appraisal'));
let files=[];const fakeEl=()=>({value:'',innerHTML:'',textContent:'',appendChild(){},remove(){},click(){}});
const ctx={rhUiPrefs:{language:'en'},window:{},rhEvalSchemas:[],rhEvalAssessments:[],refs:[],rhEvalFilter:{schema:'',status:'',inclusion:'',search:''},
 esc:x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),
 document:{getElementById:fakeEl,createElement:()=>({click(){files.push(this.download)},remove(){}}),body:{appendChild(){}}},
 Blob:function(data){this.parts=data},URL:{createObjectURL:()=> 'blob:foo',revokeObjectURL(){}},setTimeout:()=>{},console,notify(){} };
vm.createContext(ctx);vm.runInContext(section,ctx);
vm.runInContext(`rhEvalSchemas=[{id:'s',name:'Custom',fields:[{key:'score',label:'Score',type:'number'},{key:'notes',label:'Notes',type:'text'}]}];rhEvalAssessments=[{id:'one',schema_id:'s',ref_id:'r1',evaluator:'Alice',values:{score:4,notes:'<script>alert(1)</script>'},updated_at:'2026'},{id:'two',schema_id:'s',ref_id:'r2',evaluator:'Bob',values:{score:2,notes:'Other'},updated_at:'2026'}];refs=[{id:'r1',title:'Title <unsafe>'},{id:'r2',title:'Another'}]`,ctx);
const get=()=>vm.runInContext('rhEvalFiltered().map(a=>a.id)',ctx).join(',');
assert.strictEqual(get(),'one,two');
vm.runInContext("rhEvalFilter={schema:'',status:'',inclusion:'',search:'',field:'s:score',op:'gt',value:'3'}",ctx);assert.strictEqual(get(),'one');
vm.runInContext("rhEvalFilter={schema:'',status:'',inclusion:'',search:'',field:'s:score',op:'lt',value:'3'}",ctx);assert.strictEqual(get(),'two');
vm.runInContext("rhEvalFilter={schema:'',status:'',inclusion:'',search:'',field:'s:notes',op:'contains',value:'OTHER'}",ctx);assert.strictEqual(get(),'two');
vm.runInContext("rhEvalFilter={schema:'',status:'',inclusion:'',search:'',field:'s:notes',op:'eq',value:'other'}",ctx);assert.strictEqual(get(),'two');
vm.runInContext("rhEvalFilter={schema:'',status:'',inclusion:'',search:'',field:'s:notes',op:'contains',value:'<script>'}",ctx);assert.strictEqual(get(),'one');
let captured='';ctx.Blob=function(data){captured=data.join('')};vm.runInContext('rhEvalReport()',ctx);
assert(files.includes('RefHub_Clinical_Report.html'));assert(captured.includes('Title &lt;unsafe&gt;'));assert(!captured.includes('<script>alert(1)</script>'));assert(captured.includes('&lt;script&gt;'));
assert(!captured.includes('Another'),'report must include only selected/filtered items');
assert(html.includes('rhEvalDeleteAssessment')&&html.includes('rhEvalAuditExport'));
console.log('Clinical filter, isolated report and escaped HTML checks passed');
