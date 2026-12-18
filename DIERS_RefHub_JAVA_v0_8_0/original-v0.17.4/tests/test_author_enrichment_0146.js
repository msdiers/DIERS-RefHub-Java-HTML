const assert=require('assert');const fs=require('fs');const path=require('path');const vm=require('vm');
const html=fs.readFileSync(path.join(__dirname,'..','DIERS_RefHub_v0_16_6.html'),'utf8');
function fn(name){const start=html.indexOf('function '+name+'(');assert(start>=0,name+' missing');let depth=0,begin=html.indexOf('{',start),end=-1;for(let i=begin;i<html.length;i++){if(html[i]==='{')depth++;else if(html[i]==='}'&&!--depth){end=i+1;break}}return html.slice(start,end)}
const code=['rhValidOrcid','rhMetaAuthorLabel','rhMetaAuthorKey','rhMetaAuthorEligible'].map(fn).join('\n');
const ctx={};vm.createContext(ctx);vm.runInContext(code,ctx);
const people=[{family:'Müller',given:'Thomas',prefix:'',suffix:'',orcid:'0000-0002-1825-0097'}];
assert(ctx.rhMetaAuthorEligible({authors:'Müller, Thomas',authorsStructured:[]},{authorsStructured:people}));
assert(!ctx.rhMetaAuthorEligible({authors:'Schmidt, Anna',authorsStructured:[]},{authorsStructured:people}));
assert(!ctx.rhMetaAuthorEligible({authors:'Müller, Thomas',authorsStructured:people},{authorsStructured:people}));
assert(!ctx.rhMetaAuthorEligible({authors:'Müller, Thomas',authorsStructured:[]},{authorsStructured:[{...people[0],orcid:'0000-0002-1825-0098'}]}));
assert(html.includes('data-meta-authors'));assert(html.includes('includeAuthors&&!rhMetaAuthorEligible'));console.log('author enrichment safety tests passed');
