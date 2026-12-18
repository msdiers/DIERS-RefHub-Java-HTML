"""Clinical evaluations: manually sourced assessments, completely separate from citation metadata."""
import json, re, sqlite3, uuid
from datetime import datetime, timezone

class ValidationError(ValueError):
    pass

def _now(): return datetime.now(timezone.utc).isoformat(timespec='seconds')
def _id(): return str(uuid.uuid4())
def _text(v, name, maximum=200):
    if not isinstance(v,str) or not v.strip() or len(v)>maximum:raise ValidationError('Invalid '+name)
    return v.strip()

def _fields(fields):
    if not isinstance(fields,list) or not 1<=len(fields)<=30:raise ValidationError('Schema needs 1–30 fields')
    seen=set(); result=[]
    for field in fields:
        if not isinstance(field,dict):raise ValidationError('Invalid field')
        key=_text(field.get('key'),'field key',64)
        if not re.fullmatch(r'[A-Za-z][A-Za-z0-9_]*',key) or key in seen:raise ValidationError('Invalid or duplicate field key')
        seen.add(key)
        kind=field.get('type')
        if kind not in ('text','choice','number','date','boolean'):raise ValidationError('Invalid field type')
        options=field.get('options',[])
        if kind=='choice':
            if not isinstance(options,list) or not 1<=len(options)<=40 or any(not isinstance(x,str) or not x.strip() or len(x)>150 for x in options) or len(set(options))!=len(options):
                raise ValidationError('Invalid choices')
        else:options=[]
        result.append({'key':key,'label':_text(field.get('label'),'field label',120),'type':kind,'options':options,'required':field.get('required') is True})
    return result

# Built-in fields are user-entered assertions; no inference from bibliography.
CLINICAL_FIELDS=[
 ('study_design','Study design','text'),('evidence_level','Evidence level / classification','text'),
 ('product_relation','Product relation','text'),('method_quality','Methodological quality','text'),
 ('clinical_relevance','Clinical relevance','text'),('inclusion','Inclusion decision','choice'),
 ('rationale','Reason / rationale','text'),('status','Assessment status','choice')]
DEFAULT_FIELDS=[{'key':k,'label':label,'type':kind,'options':(['Include','Exclude','Unclear'] if k=='inclusion' else ['Draft','In review','Verified'] if k=='status' else []),'required':k in ('inclusion','rationale','status')} for k,label,kind in CLINICAL_FIELDS]

def list_schemas(connect):
    with connect() as db:
        rows=db.execute('SELECT id,name,definition,created_at,updated_at,archived_at FROM evaluation_schemas ORDER BY name,id').fetchall()
    return [{'id':r[0],'name':r[1],'fields':json.loads(r[2]),'created_at':r[3],'updated_at':r[4],'archived':bool(r[5])} for r in rows]

def save_schema(connect,data):
    if not isinstance(data,dict):raise ValidationError('Invalid schema')
    name=_text(data.get('name'),'schema name',120)
    fields=_fields(data.get('fields'))
    identifier=data.get('id') or _id()
    if not isinstance(identifier,str) or len(identifier)>80:raise ValidationError('Invalid id')
    now=_now()
    with connect() as db:
        existing=db.execute('SELECT created_at,archived_at FROM evaluation_schemas WHERE id=?',(identifier,)).fetchone()
        if existing and existing[1]:raise ValidationError('Archived schemas cannot be modified')
        # Do not silently rewrite applied schemas: historical assessments depend on their definition.
        if existing and db.execute('SELECT 1 FROM clinical_evaluations WHERE schema_id=? LIMIT 1',(identifier,)).fetchone():
            raise ValidationError('This schema is already in use. Create a new schema version instead.')
        created=existing[0] if existing else now
        db.execute('INSERT INTO evaluation_schemas (id,name,definition,created_at,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,definition=excluded.definition,updated_at=excluded.updated_at', (identifier,name,json.dumps(fields,ensure_ascii=False),created,now))
    return {'id':identifier,'name':name,'fields':fields,'created_at':created,'updated_at':now}

def delete_schema(connect,identifier):
    _text(identifier,'schema id',80)
    with connect() as db:
        existing=db.execute('SELECT archived_at FROM evaluation_schemas WHERE id=?',(identifier,)).fetchone()
        if not existing:raise ValidationError('Schema not found')
        used=db.execute('SELECT 1 FROM clinical_evaluations WHERE schema_id=? LIMIT 1',(identifier,)).fetchone()
        if used:
            if existing[0]:return {'id':identifier,'action':'already_archived'}
            db.execute('UPDATE evaluation_schemas SET archived_at=?,updated_at=? WHERE id=?',(_now(),_now(),identifier))
            return {'id':identifier,'action':'archived'}
        db.execute('DELETE FROM evaluation_schemas WHERE id=?',(identifier,))
        return {'id':identifier,'action':'deleted'}

def reactivate_schema(connect,identifier):
    """Re-activate an archived appraisal schema without changing its definition or reviews."""
    _text(identifier,'schema id',80)
    with connect() as db:
        row=db.execute('SELECT archived_at FROM evaluation_schemas WHERE id=?',(identifier,)).fetchone()
        if not row:raise ValidationError('Schema not found')
        if not row[0]:return {'id':identifier,'action':'already_active'}
        db.execute('UPDATE evaluation_schemas SET archived_at=NULL,updated_at=? WHERE id=?',(_now(),identifier))
    return {'id':identifier,'action':'reactivated'}

def _check_value(field,value):
    typ=field['type']; key=field['key']
    if value is None or value=='':
        if field['required']:raise ValidationError('Required field: '+key)
        return None
    if typ=='boolean':
        if type(value) is not bool:raise ValidationError('Expected boolean: '+key)
    elif typ=='number':
        if type(value) not in (int,float) or not -1e15 < value < 1e15:raise ValidationError('Expected finite number: '+key)
    elif typ=='date':
        if not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}',value):raise ValidationError('Expected ISO date: '+key)
        from datetime import date
        try:date.fromisoformat(value)
        except ValueError:raise ValidationError('Invalid date: '+key)
    elif typ=='choice':
        if not isinstance(value,str) or value not in field['options']:raise ValidationError('Invalid choice: '+key)
    elif typ=='text':
        if not isinstance(value,str) or len(value)>12000:raise ValidationError('Invalid text: '+key)
    return value

def list_projects(connect):
    with connect() as db:
        rows=db.execute('SELECT id,name,description,created_at FROM clinical_projects ORDER BY name,id').fetchall()
    return [{'id':r[0],'name':r[1],'description':r[2],'created_at':r[3]} for r in rows]

def save_project(connect,data):
    if not isinstance(data,dict):raise ValidationError('Invalid project')
    name=_text(data.get('name'),'project name',120)
    description=data.get('description','')
    if not isinstance(description,str) or len(description)>3000:raise ValidationError('Invalid project description')
    identifier=_id(); created=_now()
    with connect() as db:
        db.execute('INSERT INTO clinical_projects(id,name,description,created_at) VALUES (?,?,?,?)',(identifier,name,description.strip(),created))
    return {'id':identifier,'name':name,'description':description.strip(),'created_at':created}

def list_consensus(connect,project_id=''):
    if project_id:_text(project_id,'project id',80)
    with connect() as db:
        if project_id:
            rows=db.execute('SELECT id,project_id,ref_id,schema_id,decision,rationale,resolved_by,assessment_ids,created_at,updated_at FROM clinical_consensus WHERE project_id=? ORDER BY updated_at DESC',(project_id,)).fetchall()
        else:
            rows=db.execute('SELECT id,project_id,ref_id,schema_id,decision,rationale,resolved_by,assessment_ids,created_at,updated_at FROM clinical_consensus ORDER BY updated_at DESC').fetchall()
    return [{'id':r[0],'project_id':r[1],'ref_id':r[2],'schema_id':r[3],'decision':r[4],'rationale':r[5],'resolved_by':r[6],'assessment_ids':json.loads(r[7]),'created_at':r[8],'updated_at':r[9]} for r in rows]

def list_consensus_history(connect,consensus_id=''):
    if consensus_id:_text(consensus_id,'consensus id',80)
    with connect() as db:
        if consensus_id:
            rows=db.execute('SELECT id,consensus_id,snapshot_json,changed_at FROM clinical_consensus_history WHERE consensus_id=? ORDER BY changed_at DESC,id',(consensus_id,)).fetchall()
        else:
            rows=db.execute('SELECT id,consensus_id,snapshot_json,changed_at FROM clinical_consensus_history ORDER BY changed_at DESC,id').fetchall()
    return [{'id':r[0],'consensus_id':r[1],'snapshot':json.loads(r[2]),'changed_at':r[3]} for r in rows]

def save_consensus(connect,data):
    if not isinstance(data,dict):raise ValidationError('Invalid consensus')
    project_id=data.get('project_id') or ''
    if project_id:_text(project_id,'project id',80)
    ref_id=_text(data.get('ref_id'),'reference id',100)
    schema_id=_text(data.get('schema_id'),'schema id',80)
    decision=_text(data.get('decision'),'decision',120)
    if decision not in ('Include','Exclude','Unclear'):raise ValidationError('Invalid consensus decision')
    rationale=_text(data.get('rationale'),'rationale',12000)
    resolved_by=_text(data.get('resolved_by'),'reviewer',120)
    now=_now();identifier=_id()
    with connect() as db:
        if project_id and not db.execute('SELECT 1 FROM clinical_projects WHERE id=?',(project_id,)).fetchone():raise ValidationError('Project not found')
        rows=db.execute('SELECT id,evaluator FROM clinical_evaluations WHERE ref_id=? AND schema_id=? AND project_id=? ORDER BY created_at,id',(ref_id,schema_id,project_id)).fetchall()
        if len(set(r[1] for r in rows))<2:raise ValidationError('At least two independent reviewers required')
        ids=[r[0] for r in rows]
        old=db.execute('SELECT id,created_at,decision,rationale,resolved_by,assessment_ids FROM clinical_consensus WHERE project_id=? AND ref_id=? AND schema_id=?',(project_id,ref_id,schema_id)).fetchone()
        if old:
            identifier=old[0];created=old[1]
            snapshot={'decision':old[2],'rationale':old[3],'resolved_by':old[4],'assessment_ids':json.loads(old[5])}
            db.execute('INSERT INTO clinical_consensus_history(id,consensus_id,snapshot_json,changed_at) VALUES(?,?,?,?)',(_id(),identifier,json.dumps(snapshot,ensure_ascii=False),now))
            db.execute('UPDATE clinical_consensus SET decision=?,rationale=?,resolved_by=?,assessment_ids=?,updated_at=? WHERE id=?',(decision,rationale,resolved_by,json.dumps(ids),now,identifier))
        else:
            created=now
            db.execute('INSERT INTO clinical_consensus(id,project_id,ref_id,schema_id,decision,rationale,resolved_by,assessment_ids,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)',(identifier,project_id,ref_id,schema_id,decision,rationale,resolved_by,json.dumps(ids),created,now))
    return {'id':identifier,'project_id':project_id,'ref_id':ref_id,'schema_id':schema_id,'decision':decision,'rationale':rationale,'resolved_by':resolved_by,'assessment_ids':ids,'created_at':created,'updated_at':now}

def list_evaluations(connect,ref_id=''):
    if not isinstance(ref_id,str) or len(ref_id)>100:raise ValidationError('Invalid reference id')
    with connect() as db:
        if ref_id:rows=db.execute('SELECT id,ref_id,schema_id,evaluator,values_json,created_at,updated_at,project_id FROM clinical_evaluations WHERE ref_id=? ORDER BY created_at DESC,id',(ref_id,)).fetchall()
        else:rows=db.execute('SELECT id,ref_id,schema_id,evaluator,values_json,created_at,updated_at,project_id FROM clinical_evaluations ORDER BY created_at DESC,id').fetchall()
    return [{'id':r[0],'ref_id':r[1],'schema_id':r[2],'evaluator':r[3],'values':json.loads(r[4]),'created_at':r[5],'updated_at':r[6],'source':'manual','project_id':r[7]} for r in rows]

def save_evaluation(connect,data):
    if not isinstance(data,dict):raise ValidationError('Invalid assessment')
    ref_id=_text(data.get('ref_id'),'reference id',100)
    schema_id=_text(data.get('schema_id'),'schema id',80)
    evaluator=_text(data.get('evaluator'),'evaluator',120)
    project_id=data.get('project_id') or ''
    if project_id:_text(project_id,'project id',80)
    raw=data.get('values')
    if not isinstance(raw,dict):raise ValidationError('Invalid values')
    now=_now(); identifier=data.get('id') or _id()
    if not isinstance(identifier,str) or len(identifier)>80:raise ValidationError('Invalid id')
    with connect() as db:
        if not db.execute('SELECT 1 FROM references_library WHERE id=?',(ref_id,)).fetchone():raise ValidationError('Reference not found')
        if project_id and not db.execute('SELECT 1 FROM clinical_projects WHERE id=?',(project_id,)).fetchone():raise ValidationError('Project not found')
        schema=db.execute('SELECT definition,archived_at FROM evaluation_schemas WHERE id=?',(schema_id,)).fetchone()
        if not schema:raise ValidationError('Schema not found')
        if schema[1] and not data.get('id'):raise ValidationError('Archived schemas cannot be used for new assessments')
        fields=json.loads(schema[0]); allow={f['key'] for f in fields}
        if set(raw)-allow:raise ValidationError('Unknown schema fields')
        values={f['key']:_check_value(f,raw.get(f['key'])) for f in fields}
        old=db.execute('SELECT ref_id,schema_id,evaluator,created_at,project_id FROM clinical_evaluations WHERE id=?',(identifier,)).fetchone()
        if old and (old[0],old[1],old[2])!=(ref_id,schema_id,evaluator):raise ValidationError('Assessment identity cannot be reassigned')
        if old and old[4]!=project_id:raise ValidationError('Assessment project cannot be reassigned')
        created=old[3] if old else now
        db.execute('INSERT INTO clinical_evaluations(id,ref_id,schema_id,evaluator,values_json,created_at,updated_at,project_id) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET values_json=excluded.values_json,updated_at=excluded.updated_at',(identifier,ref_id,schema_id,evaluator,json.dumps(values,ensure_ascii=False),created,now,project_id))
    return {'id':identifier,'ref_id':ref_id,'schema_id':schema_id,'evaluator':evaluator,'values':values,'created_at':created,'updated_at':now,'source':'manual','project_id':project_id}


def delete_evaluation(connect, identifier):
    """Remove a single assessment atomically, recording its entire pre-delete state.

    Audit log is local, append-only via the application API, and does not imply
    user authentication or tamper resistance.
    """
    _text(identifier, 'assessment id', 80)
    with connect() as db:
        row=db.execute('SELECT id,ref_id,schema_id,evaluator,values_json,created_at,updated_at,project_id FROM clinical_evaluations WHERE id=?',(identifier,)).fetchone()
        if not row:
            raise ValidationError('Assessment not found')
        snapshot={'id':row[0],'ref_id':row[1],'schema_id':row[2],'evaluator':row[3], 'values':json.loads(row[4]),'created_at':row[5],'updated_at':row[6],'project_id':row[7]}
        db.execute('INSERT INTO clinical_audit (id,assessment_id,action,snapshot_json,changed_at) VALUES (?,?,?,?,?)',(_id(),identifier,'delete',json.dumps(snapshot,ensure_ascii=False),_now()))
        db.execute('DELETE FROM clinical_evaluations WHERE id=?',(identifier,))
    return {'id':identifier,'action':'deleted','audit_recorded':True}

def list_audit(connect, assessment_id=''):
    if assessment_id:
        _text(assessment_id,'assessment id',80)
    with connect() as db:
        rows=db.execute('SELECT id,assessment_id,action,snapshot_json,changed_at FROM clinical_audit '+('WHERE assessment_id=? ' if assessment_id else '')+'ORDER BY changed_at DESC,id', (assessment_id,) if assessment_id else ()).fetchall()
    return [{'id':r[0],'assessment_id':r[1],'action':r[2],'snapshot':json.loads(r[3]),'changed_at':r[4]} for r in rows]
