import json
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import run_synthetic_browser as m
root=m.ROOT
prep=json.loads((root/'Preparation.json').read_text())
for case, pins in prep['cases'].items():
    base=root/case
    assert m.digest(base/'docker-ops-config.json')==pins['docker_config']
    config=json.loads((base/'docker-ops-config.json').read_text())
    assert config['roles']['runner']['argv']==['-I','-S','-B','/packet/fixture/synthetic_browser_runner.py']
    assert config['roles']['database']['host_config_projection']['NetworkMode']=='none'
    assert config['roles']['runner']['host_config_projection']['PortBindings']=={}
    m.verify_tree(base/'payload',base/'payload/SHA256SUMS.txt',pins['manifest'],self_in_tree=True)
    assert not (base/'evidence').exists()
m.verify_tree(root/'static',root/'Browser-Calendar-Only-Manifest.sha256',prep['static_manifest'])
for case, actions in m.CASES.items():
    status=503 if case=='S5' else 200
    marker=m.MARKERS.get(case)
    refresh=None if case=='S1' else dict(refresh_count=1,http_status=status,marker=marker,peer_exchanges=(1 if case in ('S5','S6') else 3),peer_joined=True)
    receipt=dict(complete=True,scenario=case,refresh=refresh,actions=[list(a) for a in actions])
    m.validate_receipt(receipt,case)
    receipt['actions'].append(['refresh',200])
    try: m.validate_receipt(receipt,case)
    except RuntimeError: pass
    else: raise AssertionError('unplanned action accepted')
ids={'runner':'r','database':'d'}
class Fakes:
    def __init__(self,*,bad=False):
        self.calls=[];self.stopped=False;self.bad=bad
    def check_identity(self,i,r,**kw):
        self.calls.append(('inspect',i))
        return {'status':('running' if i=='d' and not self.stopped else 'exited'),'exit_code':(125 if self.bad and i=='r' else 0)}
    def remove_exact(self,i,**kw):self.calls.append(('remove',i));return i
    def verify_absent(self,i,**kw):self.calls.append(('absent',i));return True
    def sigint_exact(self,i,**kw):self.calls.append(('sigint',i));self.stopped=True;return i
    def wait_exact(self,i,**kw):self.calls.append(('wait',i));return 0
ops=Fakes()
m.cleanup_exact(ops,ids,0,lambda *a:None)
assert ops.calls==[('inspect','r'),('remove','r'),('absent','r'),('inspect','d'),('sigint','d'),('wait','d'),('inspect','d'),('remove','d'),('absent','d')]
ops=Fakes(bad=True)
try:m.cleanup_exact(ops,ids,0,lambda *a:None)
except RuntimeError:pass
else:raise AssertionError('failure cleanup permitted')
assert ops.calls==[('inspect','r')]
print('PASS six payloads, static bundle, exact browser receipts, unplanned-action refusal, exact cleanup sequence and no failure cleanup')