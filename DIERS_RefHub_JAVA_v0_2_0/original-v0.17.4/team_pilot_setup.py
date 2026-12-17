"""Create a fresh, synthetic-only pilot DB; never modify an existing DB."""
import argparse
import os
import uuid
from pathlib import Path
from refhub_team import TeamStore

def main():
    p=argparse.ArgumentParser();p.add_argument('--db',type=Path,required=True);a=p.parse_args()
    a.db.parent.mkdir(parents=True,exist_ok=True)
    if a.db.name.lower()=='refhub_library.sqlite3':p.error('Private DB forbidden')
    fd=os.open(a.db,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600);os.close(fd)
    store=TeamStore(a.db)
    for label in ('Pilot A','Pilot B'):
        uid,token=store.create_user(label);cid=store.create_collection(uid,label+' – synthetic')
        store.put_ref(cid,uid,str(uuid.uuid4()),{'title':label+' synthetic reference'},0)
        print(label+' | UUID: '+uid+' | token (once): '+token,flush=True)
if __name__=='__main__':main()
