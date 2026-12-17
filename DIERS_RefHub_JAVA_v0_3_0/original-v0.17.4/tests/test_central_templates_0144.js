const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const h=fs.readFileSync(path.join(__dirname,'..','DIERS_RefHub_v0_16_6.html'),'utf8');
const src=h.split('<script>')[1].split('</script>')[0];new vm.Script(src);
const names=['rhNormalizeTemplates','rhTemplateFor','rhTemplateConflicts','rhFieldFilterDefinition','rhCustomDef','rhCustomRow'];
const defs=names.map(name=>{let start=src.indexOf('function '+name+'(');assert(start>=0,name);let brace=src.indexOf('{',start),depth=0;let end=brace;for(;end<src.length;end++){if(src[end]==='{')depth++;else if(src[end]==='}'&&!--depth){end++;break;}}return src.slice(start,end);});
// Extracting functions with template strings using balanced braces is unreliable; use two consistent contiguous code slices.
const a=src.slice(src.indexOf('function rhNormalizeTemplates('),src.indexOf('function rhBulkWorkflow('));
const b=src.slice(src.indexOf('const RH_CUSTOM_TYPES='),src.indexOf('function rhCustomAdd('));
const c={refs:[{customFields:{Studiendesign:'RCT',Versuch:'45'},customFieldTypes:{Studiendesign:{type:'select',options:['RCT','Kohorte']},Versuch:{type:'number'}}}],rhFieldTemplates:[],esc:x=>String(x),notify:()=>{},RH_READ_STATUS:{unread:'Ungelesen'}};
vm.createContext(c);vm.runInContext('const RH_CUSTOM_TYPES={text:"Text",date:"Datum",number:"Zahl",boolean:"Ja/Nein",select:"Auswahl"};'+a,c);
// Only typed helper declarations other than RH_CUSTOM_TYPES.
vm.runInContext(b.replace('const RH_CUSTOM_TYPES={text:\'Text\',date:\'Datum\',number:\'Zahl\',boolean:\'Ja/Nein\',select:\'Auswahl\'};',''),c);
c.rhFieldTemplates=c.rhNormalizeTemplates(['Notiz',{name:'Studiendesign',type:'select',options:['RCT','Kohorte']},{name:'Versuch',type:'number',options:[]}]);
assert.equal(c.rhFieldTemplates.length,3);assert.equal(c.rhTemplateFor('notiz').type,'text');assert.equal(c.rhFieldFilterDefinition('Studiendesign').type,'select');
assert.equal(c.rhTemplateConflicts('Studiendesign','select',['RCT','Kohorte']),0);
assert.equal(c.rhTemplateConflicts('Studiendesign','select',['Kohorte']),1);
assert.equal(c.rhTemplateConflicts('Versuch','date',[]),1);
assert(c.rhCustomRow('Studiendesign','RCT',{type:'select',options:['RCT','Kohorte']}).includes('disabled title="Feldtyp zentral verwaltet"'));
assert(c.rhCustomRow('Studiendesign','RCT','text').includes('Abweichung zur Feldvorlage'));
assert(c.rhCustomRow('Studiendesign','',{type:'text'}).includes('RCT'));
console.log('central templates migration, types, conflicts and UI OK');
