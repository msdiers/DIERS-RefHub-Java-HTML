const fs=require('fs'),assert=require('assert'),vm=require('vm'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','DIERS_RefHub_v0_16_6.html'),'utf8');
const clinical=html.split('<script>')[2].split('</script>')[0].slice(html.split('<script>')[2].split('</script>')[0].indexOf('/* v0.16.6 — localized clinical appraisal'));
let dialogs=[];
const values={};
const doc={getElementById:id=>({value:values[id]||'',textContent:'',innerHTML:'',appendChild(){}}),querySelector:()=>({hidden:false,style:{}})};
const ctx={rhUiPrefs:{language:'en'},window:{},rhEvalSchemas:[],rhEvalAssessments:[],refs:[],rhEvalFilter:{schema:'',status:'',inclusion:'',search:''},
 esc:x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),
 document:doc,modal:x=>dialogs.push(x),notify(){},closeModal(){},fetch:async()=>({ok:true,json:async()=>({})}),confirm:()=>false,
 Blob:function(){},URL:{},setTimeout(){},console};
vm.createContext(ctx);
vm.runInContext(clinical,ctx);
vm.runInContext(`rhEvalSchemas=[{id:'s',name:'Medical review',archived:false,fields:[{key:'method_quality',label:'Methodological quality',type:'text'},{key:'score',label:'Numeric score',type:'number'}]},{id:'a',name:'Archived',archived:true,fields:[{key:'notes',label:'Notes',type:'text'}]}];rhEvalAssessments=[{id:'one',schema_id:'s',ref_id:'r1',values:{method_quality:'2',score:2}},{id:'two',schema_id:'s',ref_id:'r2',values:{method_quality:'0',score:0}},{id:'three',schema_id:'s',ref_id:'r3',values:{method_quality:'not assessed',score:4}}]`,ctx);
function matches(field,op,value){vm.runInContext(`rhEvalFilter={schema:'',status:'',inclusion:'',search:'',field:${JSON.stringify(field)},op:${JSON.stringify(op)},value:${JSON.stringify(value)}}`,ctx);return vm.runInContext('rhEvalFiltered().map(a=>a.id).join(",")',ctx);}
assert.equal(matches('s:method_quality','gt','1'),'one');
assert.equal(matches('s:method_quality','lt','1'),'two');
assert.equal(matches('s:method_quality','gt','1,5'),'one');
assert.equal(matches('s:method_quality','gt','1x'),'');
assert.equal(matches('s:score','gt','1'),'one,three');
vm.runInContext('rhEvalSchemaDialog()',ctx);
assert(dialogs.at(-1).includes('Remove schema'),'schema action must be available');
assert(dialogs.at(-1).includes('Show archived schemas'),'archived schemas must remain accessible');
assert(!dialogs.at(-1).includes('Archived</strong>'),'archived list should be collapsed by default');
vm.runInContext('rhEvalToggleArchived()',ctx);
assert(dialogs.at(-1).includes('Archived</strong>'),'archived schemas visible on request');
// Preference checks separately; hide UI only, never touch database records.
const js=html.split('<script>')[2].split('</script>')[0],begin=js.indexOf('/* Opt-in clinical module');const end=js.indexOf('function rhSetUiPreference',begin);
assert(begin>0 && end>begin);
const storage={};let visible={hidden:false,style:{}},checkbox={checked:false};let view='evaluation',renders=0;
const prefs={localStorage:{getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=v},document:{querySelector:()=>visible,getElementById:()=>checkbox},fetch:async p=>({ok:true,json:async()=>p.includes('schemas')?{schemas:[]}:{assessments:[]}}),render:()=>renders++,console};
vm.createContext(prefs);vm.runInContext('let view="evaluation";'+js.slice(begin,end),prefs);
(async()=>{await vm.runInContext('rhInitClinicalVisibility()',prefs);
assert.equal(visible.hidden,true,'new users should not see optional clinical module');
assert.equal(storage.refhub_clinical_enabled_v1,'false');
vm.runInContext('rhSetClinicalEnabled(true)',prefs);
assert.equal(visible.hidden,false);assert.equal(storage.refhub_clinical_enabled_v1,'true');
vm.runInContext('rhSetClinicalEnabled(false)',prefs);
assert.equal(visible.hidden,true);assert.equal(renders,1,'closing active module should return to library');
const upgraded={localStorage:{getItem:()=>null,setItem:(k,v)=>storage[k]=v},document:{querySelector:()=>visible,getElementById:()=>checkbox},fetch:async p=>({ok:true,json:async()=>p.includes('schemas')?{schemas:[{id:'legacy'}]}:{assessments:[]}}),render(){},console};
vm.createContext(upgraded);vm.runInContext('let view="library";'+js.slice(begin,end),upgraded);
await vm.runInContext('rhInitClinicalVisibility()',upgraded);
assert.equal(visible.hidden,false,'an existing user with schemas retains clinical nav');
console.log('v0.15.9: numeric text scores, archived schema visibility, opt-in and upgrade preservation OK');
})().catch(err=>{console.error(err);process.exit(1)});
