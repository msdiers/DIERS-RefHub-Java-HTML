const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const html=fs.readFileSync(path.resolve(__dirname,'../DIERS_RefHub_v0_16_6.html'),'utf8');
const script=html.split('<script>')[2].split('</script>')[0];
const clinical=script.slice(script.indexOf('/* v0.16.6 — localized clinical appraisal'));
let reportName='',reportBody='';
const ctx={console,window:{},rhUiPrefs:{language:'de'},rhEvalFilter:{project:'project-1'},rhEvalSchemas:[],rhEvalAssessments:[],rhEvalProjects:[],rhEvalConsensuses:[],refs:[],setTimeout(){},notify(){},modal(){},esc:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),document:{getElementById(){return null},body:{appendChild(){}},createElement(){return {click(){},remove(){}}}},Blob:function(){},URL:{createObjectURL(){return 'blob:x'},revokeObjectURL(){}}};
vm.createContext(ctx);vm.runInContext(clinical,ctx);
ctx.rhEvalDownload=(name,body)=>{reportName=name;reportBody=body};
// Five tabbed workspaces are mutually exclusive on switch; legacy toolbar is gone.
const markup=vm.runInContext('rhEvalMarkup()',ctx);
assert.equal((markup.match(/role="tab"/g)||[]).length,5);
assert(markup.includes('rhEvalSwitchTab(\'projects\')'));
assert(!markup.includes('onclick="rhEvalProjectReportCSV()"'));
const report={groups:[{project_id:'project-1',project_name:'DIERS formetric',ref_id:'r1',reference_title:'Sample',schema_id:'s1',schema_name:'Clinical',assessment_count:2,reviewer_count:2,comparison_ready:true,differing_fields:['method_quality'],consensus:null,assessments:[{id:'a',evaluator:'s',created_at:'2026-12-01',updated_at:'2026-12-03',values:{method_quality:'3',inclusion:'Include',rationale:'note'}},{id:'b',evaluator:'t',created_at:'2026-12-01',updated_at:'2026-12-03',values:{method_quality:'1',inclusion:'Unclear',rationale:'=WEBSERVICE(\"bad\")',custom:'present'}}]}]};
ctx.reportFixture=report;
vm.runInContext('rhEvalCurrentReport=reportFixture;rhEvalProjectReportDetailsCSV()',ctx);
assert.equal(reportName,'RefHub_Clinical_Project_Details.csv');
const rows=reportBody.replace(/^\uFEFF/,'').split('\r\n');
assert.equal(rows.length,3,'header + two independent assessments');
assert(rows[0].includes('field_method_quality')&&rows[0].includes('field_custom'));
assert(rows[1].includes('"s"')&&rows[1].includes('"3"'));
assert(rows[2].includes('"t"')&&rows[2].includes('"1"'));
assert(rows[2].includes("'=WEBSERVICE"),'spreadsheet formula protection');
// Zero assessments export a useful header rather than silently generating empty content.
ctx.reportFixture={groups:[]};vm.runInContext('rhEvalCurrentReport=reportFixture;rhEvalProjectReportDetailsCSV()',ctx);assert(reportBody.includes('assessment_id'));
console.log('Clinical v0.15.9: five workspaces, detailed rows, schema union, formula safety, empty export OK');
