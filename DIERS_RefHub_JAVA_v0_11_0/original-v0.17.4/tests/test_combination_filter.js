const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync(require('path').join(__dirname,'..','DIERS_RefHub_v0_16_6.html'),'utf8');
const smart=html.match(/function rhMatchesSmart\(r,def\)\{[\s\S]*?\n\}\nasync function rhLoadSmart/);
const combo=html.match(/function rhMatchesCombination\(r,definition\)\{[\s\S]*?\n\}\nasync function rhLoadCombos/);
assert(smart&&combo);
const ctx={smartGroups:[{id:'s1',definition:{logic:'AND',rules:[{field:'year',op:'after',value:'2020',negate:false}]}}]};vm.createContext(ctx);
vm.runInContext(smart[0].replace(/\nasync function rhLoadSmart$/,''),ctx);
vm.runInContext(combo[0].replace(/\nasync function rhLoadCombos$/,''),ctx);
const a={id:'a',year:2024,group:['G1']},b={id:'b',year:2018,group:['G1']},c={id:'c',year:2024,group:[]};
const sources=[{type:'manual',id:'G1'},{type:'smart',id:'s1'}];let checks=0;
function test(row,operation,expected){assert.equal(ctx.rhMatchesCombination(row,{sources,operation}),expected);checks++}
test(a,'UNION',true);test(b,'UNION',true);test(c,'UNION',true);
test(a,'INTERSECTION',true);test(b,'INTERSECTION',false);test(c,'INTERSECTION',false);
test(a,'DIFFERENCE',false);test(b,'DIFFERENCE',true);test(c,'DIFFERENCE',false);
assert.equal(ctx.rhMatchesCombination(a,{sources:[],operation:'UNION'}),false);checks++;
assert.equal(ctx.rhMatchesCombination(a,{sources,operation:'invalid'}),false);checks++;
console.log(`${checks}/${checks} Combination Group JS assertions passed`);
