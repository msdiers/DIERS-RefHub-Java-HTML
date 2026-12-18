"""Read-only project-scoped clinical appraisal reporting.

Counts are descriptive, not automatic evidence grading or clinical consensus.
"""
from collections import Counter, defaultdict
from datetime import datetime, timezone
import json
from refhub_clinical import ValidationError


def project_report(connect, project_id=None):
    """Return reproducible project/reference/schema rollups from current SQLite state.

    project_id=None => all projects. '' => only legacy unassigned assessments.
    Consensus records are linked by the full (project, reference, schema) key.
    """
    if project_id is not None and (not isinstance(project_id, str) or len(project_id) > 80):
        raise ValidationError('Invalid project id')
    with connect() as db:
        projects = {row[0]: {'id': row[0], 'name': row[1]} for row in
                    db.execute('SELECT id,name FROM clinical_projects')}
        if project_id not in (None, '') and project_id not in projects:
            raise ValidationError('Project not found')
        schemas = {row[0]: row[1] for row in db.execute('SELECT id,name FROM evaluation_schemas')}
        refs = {}
        for ref_id, title, raw in db.execute('SELECT id,title,data_json FROM references_library'):
            # Keep source bibliographic title, never infer evidence from metadata.
            refs[ref_id] = title or ref_id
        if project_id is None:
            assessment_rows = db.execute('SELECT id,project_id,ref_id,schema_id,evaluator,values_json,created_at,updated_at FROM clinical_evaluations').fetchall()
            consensus_rows = db.execute('SELECT project_id,ref_id,schema_id,decision,resolved_by,rationale,updated_at,assessment_ids FROM clinical_consensus').fetchall()
        else:
            assessment_rows = db.execute('SELECT id,project_id,ref_id,schema_id,evaluator,values_json,created_at,updated_at FROM clinical_evaluations WHERE project_id=?',(project_id,)).fetchall()
            consensus_rows = db.execute('SELECT project_id,ref_id,schema_id,decision,resolved_by,rationale,updated_at,assessment_ids FROM clinical_consensus WHERE project_id=?',(project_id,)).fetchall()
    by_key = defaultdict(list)
    for id_, pid, rid, sid, evaluator, values_json, created_at, updated_at in assessment_rows:
        by_key[(pid or '',rid,sid)].append({'id':id_,'evaluator':evaluator,
                                              'values':json.loads(values_json),'created_at':created_at,'updated_at':updated_at})
    consensus = {(pid or '',rid,sid):{'decision':decision,'resolved_by':resolved_by,'rationale':rationale,'updated_at':updated_at,'assessment_ids':json.loads(assessment_ids)}
                 for pid,rid,sid,decision,resolved_by,rationale,updated_at,assessment_ids in consensus_rows}
    groups = []
    decision_counts = Counter()
    for (pid,rid,sid),ratings in sorted(by_key.items(),key=lambda x:(projects.get(x[0][0],{}).get('name',''),refs.get(x[0][1],''),schemas.get(x[0][2],''),x[0])):
        ratings.sort(key=lambda r:(r['evaluator'].casefold(),r['id']))
        unique_reviewers = len({r['evaluator'].strip().casefold() for r in ratings})
        resolved = consensus.get((pid,rid,sid))
        if resolved:
            resolved['needs_review'] = set(resolved['assessment_ids']) != {r['id'] for r in ratings}
            decision_counts[resolved['decision']]+=1
        shared = set.intersection(*(set(r['values']) for r in ratings)) if ratings else set()
        # Discrepancies only among values actually completed by every reviewer.
        differing_fields = sorted(field for field in shared
            if all(r['values'].get(field) not in ('',None) for r in ratings)
            and len({json.dumps(r['values'][field],sort_keys=True,ensure_ascii=False) for r in ratings}) > 1)
        groups.append({'project_id':pid,'project_name':projects.get(pid,{}).get('name','Without project'),
                       'ref_id':rid,'reference_title':refs.get(rid,rid),
                       'schema_id':sid,'schema_name':schemas.get(sid,sid),
                       'assessment_count':len(ratings),'reviewer_count':unique_reviewers,
                       'comparison_ready':unique_reviewers>=2,
                       'differing_fields':differing_fields,'consensus':resolved,
                       'assessments':ratings})
    ready = sum(g['comparison_ready'] for g in groups)
    summary = {'projects':len({g['project_id'] for g in groups}),
               'references':len({(g['project_id'],g['ref_id']) for g in groups}),
               'assessment_groups':len(groups),'assessments':len(assessment_rows),
               'comparable_groups':ready,'groups_with_differences':sum(bool(g['differing_fields']) and g['comparison_ready'] for g in groups),
               'consensus_documented':sum(g['consensus'] is not None for g in groups),
               'consensus_needs_review':sum(bool(g['consensus'] and g['consensus']['needs_review']) for g in groups),
               'consensus_pending':sum(g['comparison_ready'] and not g['consensus'] for g in groups),
               'consensus_decisions':{key:decision_counts.get(key,0) for key in ('Include','Exclude','Unclear')}}
    return {'project_id':project_id,'generated_at':datetime.now(timezone.utc).isoformat(timespec='seconds'),
            'summary':summary,'groups':groups,
            'note':'Descriptive counts of manually entered assessments; not an automated clinical or evidence judgement.'}
