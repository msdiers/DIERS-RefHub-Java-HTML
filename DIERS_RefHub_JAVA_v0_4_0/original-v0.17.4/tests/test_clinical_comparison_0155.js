const fs=require('fs'),assert=require('assert'),vm=require('vm'),path=require('path');
const html=fs.readFileSync(path.resolve(__dirname,'../DIERS_RefHub_v0_16_6.html'),'utf8');
const script=html.split('<script>')[2].split('</script>')[0];const section=script.slice(script.indexOf('/* v0.16.6 — localized clinical appraisal'));
let file='';let contents='';let modalHtml='';
const el=()=>({value:'',innerHTML:'',textContent:'',appendChild(){},remove(){},click(){}});
const ctx={rhUiPrefs:{language:'en'},window:{},rhEvalSchemas:[],rhEvalAssessments:[],refs:[],rhEvalFilter:{schema:'',status:'',inclusion:'',search:'',field:'',op:'contains',value:''},
 esc:x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),
 document:{getElementById:el,createElement:()=>({click(){file=this.download},remove(){}}),body:{appendChild(){}}},
 Blob:function(data){contents=data.join('')},URL:{createObjectURL:()=> 'blob:foo',revokeObjectURL(){}},setTimeout:()=>{},console,notify(){},modal:s=>{modalHtml=s},confirm:()=>true};
vm.createContext(ctx);vm.runInContext(section,ctx);
vm.runInContext(`rhEvalSchemas=[{id:'s',name:'Custom',archived:true,fields:[{key:'score',label:'Score',type:'number'},{key:'decision',label:'Decision',type:'choice'}]}];rhEvalAssessments=[{id:'one',schema_id:'s',ref_id:'r1',evaluator:'Alice',values:{score:2,decision:'Include'}},{id:'two',schema_id:'s',ref_id:'r1',evaluator:'Bob',values:{score:3,decision:'Include'}},{id:'three',schema_id:'s',ref_id:'r2',evaluator:'Cara',values:{score:4,decision:'Exclude'}}];refs=[{id:'r1',title:'Title <unsafe>'},{id:'r2',title:'Solo'}]`,ctx);
assert.strictEqual(vm.runInContext('rhEvalComparisonGroups().length',ctx),1);
assert.strictEqual(vm.runInContext('rhEvalComparisonRows().find(x=>x.field.key==="score").status',ctx),'Different');
assert.strictEqual(vm.runInContext('rhEvalComparisonRows().find(x=>x.field.key==="decision").status',ctx),'Same');
vm.runInContext('rhEvalCompare()',ctx);
assert(modalHtml.includes('Alice')&&modalHtml.includes('Bob')&&!modalHtml.includes('Cara'));
assert(modalHtml.includes('Title &lt;unsafe&gt;')&&!modalHtml.includes('Title <unsafe>'));
vm.runInContext('rhEvalComparisonCSV()',ctx);assert.strictEqual(file,'RefHub_Clinical_Comparison.csv');assert(contents.includes('Different')&&contents.includes('Same')&&!contents.includes('Solo'));
vm.runInContext("rhEvalFilter.schema='s';rhEvalFilter.field='s:score';rhEvalFilter.op='gt';rhEvalFilter.value='2'",ctx);
assert.strictEqual(vm.runInContext('rhEvalComparisonRows().length',ctx),0,'only one reviewer matches, no comparison possible');
assert(html.includes('rhEvalReactivateSchema')&&html.includes('Reactivate schema'));
console.log('Schema reactivation UI, independent reviewer comparison, escaping, filters and CSV passed');
