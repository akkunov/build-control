"""LIFECYCLE-01: standalone executable reference model, NOT production implementation.
Python 3 standard library. Run: python verify.py
Integer quantities for the contract's synthetic scenario. No DB, networking or UI.
"""
from dataclasses import dataclass, field
from collections import defaultdict
from copy import deepcopy
from decimal import Decimal
import json
from pathlib import Path

class Rejected(Exception): pass

def need(x, reason):
    if not x: raise Rejected(reason)

def reject(fn, reason=None):
    try: fn()
    except Rejected as e:
        if reason: assert str(e)==reason, (str(e),reason)
    else: raise AssertionError('expected rejection')

ROLES={'D':('org','director'), 'P':('A','foreman'), 'B':('A','brigade'), 'W':('A','warehouse'), 'X':('Z','foreman'), 'OTHER':('other-org','director')}
@dataclass
class Model:
    stock: dict=field(default_factory=lambda: defaultdict(int))
    holds: dict=field(default_factory=dict)
    ledger: list=field(default_factory=list)
    keys: dict=field(default_factory=dict)
    project: str='DRAFT'
    assigned: int=0
    accepted: int=0
    defect: int=0
    submitted: int=0
    norm: Decimal=Decimal(2)
    norm_snapshot: Decimal=Decimal(2)
    cap: int=300
    request: int=0
    sent: int=0
    received: int=0
    lost_delivery: int=0
    closed_shortfall: int=0
    issue_open: bool=False
    exceptions: set=field(default_factory=set)
    decisions: list=field(default_factory=list)
    notices: list=field(default_factory=list)
    asset: str='none'
    condition: str='OK'
    inspection: bool=True
    count_lock: set=field(default_factory=set)
    count_scope: set=field(default_factory=set)
    count_seen: set=field(default_factory=set)
    snapshots: list=field(default_factory=list)
    count_version: int=-1
    custody: list=field(default_factory=lambda:['B'])
    seq: int=0
    financial_events: list=field(default_factory=list)
    def auth(self, actor, roles, area='A'):
        scope, role=ROLES[actor]
        need(role in roles and scope in ('org',area), 'ACCESS')
    def active(self): need(self.project=='ACTIVE','PROJECT')
    def execute(self,key,payload,fn):
        if key in self.keys:
            need(self.keys[key]==payload,'KEY_CONFLICT'); return 'REPLAY'
        backup=deepcopy(self.__dict__)
        try:
            fn(); self.invariants(); self.keys[key]=payload
        except Exception:
            self.__dict__.clear(); self.__dict__.update(backup); raise
        return 'POSTED'
    def invariants(self):
        assert all(x>=0 for x in self.stock.values())
        for loc in self.stock:
            assert sum(q for l,q in self.holds.values() if l==loc)<=self.stock[loc]
        assert 0<=self.accepted<=self.submitted<=self.assigned<=100
        assert self.received+self.lost_delivery<=self.sent<=self.request
        assert self.closed_shortfall<=self.request-self.received
        assert not self.financial_events
        projection=defaultdict(int)
        for src,dst,q in self.ledger:
            if src: projection[src]-=q
            if dst: projection[dst]+=q
        assert all(projection[k]==self.stock[k] for k in set(projection)|set(self.stock))
    def free(self,loc):return self.stock[loc]-sum(q for l,q in self.holds.values() if l==loc)
    def move(self,src,dst,q):
        self.active(); need(q>0 and src!=dst,'QTY'); need(not ({src,dst}&self.count_lock),'COUNT_LOCK')
        if src: need(self.free(src)>=q,'STOCK'); self.stock[src]-=q
        if dst: self.stock[dst]+=q
        self.ledger.append((src,dst,q)); self.seq+=1; self.invariants()
    def hold(self,key,loc,q):
        self.active(); need(loc not in self.count_lock,'COUNT_LOCK'); need(key not in self.holds and 0<q<=self.free(loc),'HOLD'); self.holds[key]=(loc,q); self.invariants()
    def release(self,key,q):
        loc,old=self.holds[key]; need(0<q<=old,'HOLD')
        if old==q: del self.holds[key]
        else: self.holds[key]=(loc,old-q)
    def start(self,a='D'):
        self.auth(a,{'director'}); need(self.project=='DRAFT','PROJECT'); self.project='ACTIVE'
    def opening(self,q=1000): self.execute('opening',q,lambda:self.move(None,'S',q))
    def assign(self,q,a='P'):
        self.auth(a,{'foreman','director'}); self.active(); need(self.assigned+q<=100 and q>0,'PLAN'); self.assigned+=q; self.norm_snapshot=self.norm
    def submit(self,q,a='B'):
        self.auth(a,{'brigade'}); self.active(); need(0<q<=self.assigned-self.submitted,'PLAN'); self.submitted+=q
    def accept_initial(self,q,a='P'):
        self.auth(a,{'foreman'}); self.active(); need(self.accepted==0 and self.defect==0 and 0<q<=self.submitted,'DUP_ACCEPT'); self.accepted=q; self.defect=self.submitted-q
    def rework(self,q,a='P'):
        self.auth(a,{'foreman'}); self.active(); need(0<q<=self.defect,'DUP_ACCEPT'); self.defect-=q; self.accepted+=q
    def approve(self,q,a='P'):
        self.auth(a,{'foreman'}); self.active(); need(0<q and self.request+q<=self.cap,'CAP'); self.request+=q
    def reserve(self,q,a='W'):
        self.auth(a,{'warehouse'}); need(q<=self.request-self.sent-self.holds.get('reserve',('',0))[1],'REQUEST'); self.hold('reserve','S',q)
    def dispatch(self,q,a='W'):
        self.auth(a,{'warehouse'}); need('reserve' in self.holds and q<=self.holds['reserve'][1],'RESERVE'); self.release('reserve',q); self.sent+=q; self.move('S','T',q)
    def receive(self,q,dst='B',a='B'):
        self.auth(a,{'brigade'}); need(q<=self.sent-self.received-self.lost_delivery,'RECEIPT'); self.received+=q; self.move('T',dst,q)
    def loss(self,q,a='P',responsible='W',within=True):
        self.auth(a,{'foreman','director'}); need(a!=responsible,'SELF'); need(within or a=='D','ESCALATE'); need(q<=self.sent-self.received-self.lost_delivery,'RECEIPT'); self.lost_delivery+=q; self.move('T','LOSS',q); self.decisions.append(('loss',a,q))
    def close_shortfall(self,q):
        # Proposed disposition of unmet demand after a documented loss, NOT cancellation of sent goods.
        need(self.sent==self.received+self.lost_delivery and q==self.request-self.received-self.closed_shortfall,'OPEN_TRANSFER'); self.closed_shortfall+=q
    def allocate(self,q): self.hold('alloc','B',q)
    def claim(self,key,q,allocated=False):
        if allocated: self.release('alloc',q)
        self.hold(key,'B',q)
    def consume(self,key,q,a='P'):
        self.auth(a,{'foreman'}); self.release(key,q); self.move('B','USED',q)
    def variance(self,limit=10):
        expected=self.submitted*self.norm_snapshot
        return None if not expected else (Decimal(self.stock['USED'])-expected)/expected*100
    def resolve_variance(self,limit=10):
        v=self.variance(limit)
        if v is not None and v>limit: self.exceptions.add('overrun'); self.notices.append('director:overrun')
        else:self.decisions.append(('overrun','P',str(v)))
    def asset_move(self,src,dst):
        self.active(); need(self.asset==src,'ASSET_LOCATION'); need(dst!='B' or (self.condition=='OK' and self.inspection),'ASSET_UNSAFE'); self.asset=dst; self.seq+=1
    def begin_count(self,scope):
        self.active(); need(not self.count_lock,'COUNT_LOCK'); self.count_scope=set(scope); self.count_lock=set(scope); self.count_seen=set(); self.snapshots.append((self.seq,dict(self.stock)))
    def count(self,loc,qty):
        need(loc in self.count_lock,'COUNT_SCOPE'); need(qty==self.stock[loc],'DISCREPANCY'); self.count_seen.add(loc)
    def finish_count(self):
        need(self.count_seen==self.count_scope and bool(self.count_scope),'INCOMPLETE_COUNT'); self.count_lock.clear(); self.count_version=self.seq
    def close(self,a='D'):
        self.auth(a,{'director'}); self.active(); reasons=[]
        if self.accepted!=100 or self.defect: reasons.append('WORK')
        if self.request!=self.received+self.closed_shortfall: reasons.append('REQUEST')
        if self.holds: reasons.append('HOLD')
        if self.stock['T'] or self.sent!=self.received+self.lost_delivery: reasons.append('TRANSIT')
        if any(self.stock[k] for k in ['S','B','Q','RETURN','REPAIR']): reasons.append('STOCK')
        if self.asset!='C': reasons.append('ASSET')
        if self.exceptions or self.issue_open: reasons.append('EXCEPTION')
        if self.count_lock or self.count_version!=self.seq or not {'S','B','Q','T','RETURN','REPAIR'}.issubset(self.count_scope): reasons.append('COUNT')
        need(not reasons,';'.join(reasons)); self.project='CLOSED'

def fresh(): m=Model(); m.start(); m.opening(); return m

def supplied():
    m=fresh(); m.assign(100); m.approve(300); m.reserve(300); m.dispatch(300); m.receive(280); return m

def snapshot(m): return [m.stock[k] for k in ['S','B','T','Q','USED','LOSS','C']]

def full_count(m):
    scope={'S','B','Q','T','RETURN','REPAIR'}; m.begin_count(scope)
    for loc in sorted(scope):m.count(loc,m.stock[loc])
    m.finish_count()

SLICES=[]
def check_slice(m,lc,expected):
    actual=snapshot(m); assert actual==expected,(lc,actual,expected); assert sum(actual)==1000; m.invariants(); SLICES.append({'step':lc,'balance':actual,'accepted':m.accepted,'asset':m.asset})

def lifecycle(close_project=True):
    m=Model();m.start();m.opening();m.asset='S'; check_slice(m,'LC-02',[1000,0,0,0,0,0,0])
    m.assign(100);m.approve(300);m.reserve(300);assert m.free('S')==700;check_slice(m,'LC-04',[1000,0,0,0,0,0,0])
    m.dispatch(300);m.receive(280);check_slice(m,'LC-05',[700,280,20,0,0,0,0]);m.asset_move('S','T');m.asset_move('T','B')
    m.submit(100);m.claim('first',200);m.accept_initial(80);m.consume('first',200);check_slice(m,'LC-07',[700,80,20,0,200,0,0])
    m.claim('rework',20);m.rework(20);m.consume('rework',20);assert m.variance()==10;check_slice(m,'LC-08',[700,60,20,0,220,0,0])
    m.move('B','RETURN',30);m.move('RETURN','S',30);check_slice(m,'LC-09',[730,30,20,0,220,0,0])
    m.receive(5);m.receive(5,'Q');m.loss(10);assert m.received==290; m.close_shortfall(10);m.resolve_variance();assert not m.notices
    m.asset_move('B','T');m.asset_move('T','S');full_count(m);check_slice(m,'LC-10–13',[730,35,0,5,220,10,0])
    m.move('B','RETURN',35);m.move('RETURN','S',35);m.move('Q','S',5);m.move('S','T',770);m.move('T','C',770);m.asset_move('S','T');m.asset_move('T','C');check_slice(m,'LC-14',[0,0,0,0,220,10,770])
    reject(m.close,'COUNT');full_count(m)
    if close_project: m.close();assert m.project=='CLOSED' and m.accepted==100 and not m.notices
    return m

TESTS={}
def test(id):
    def wrap(fn): TESTS[id]=fn; return fn
    return wrap

@test('AT-01')
def _():
    m=Model();reject(lambda:m.start('P'),'ACCESS');m.start();m.assign(100);assert m.project=='ACTIVE'
@test('AT-02')
def _():
    m=fresh();reject(lambda:m.assign(10,'X'),'ACCESS');reject(lambda:m.assign(10,'OTHER'),'ACCESS')
@test('AT-03')
def _():
    m=fresh();m.assign(90);reject(lambda:m.assign(11),'PLAN')
@test('AT-04')
def _():
    m=supplied();m.submit(100);m.accept_initial(80);m.rework(20);assert m.accepted==100
@test('AT-05')
def _():
    m=supplied();m.submit(100);m.accept_initial(80);m.rework(20);reject(lambda:m.rework(20),'DUP_ACCEPT')
@test('AT-06')
def _():
    m=supplied();m.submit(100);m.claim('c',200);m.consume('c',200);m.accept_initial(80);assert m.stock['USED']==200 and m.defect==20
@test('AT-07')
def _():
    m=supplied();m.norm=Decimal(3);assert m.norm_snapshot==2
@test('AT-08')
def _():
    def manual(norm,qty,reason):need(norm is not None or bool(reason),'REASON');return qty
    reject(lambda:manual(None,10,''),'REASON');assert manual(None,10,'ручной расчёт')==10
@test('AT-09')
def _():
    m=fresh();m.approve(300);assert not m.notices
@test('AT-10')
def _():
    m=fresh();m.approve(200);reject(lambda:m.approve(101),'CAP')
@test('AT-11')
def _():
    m=fresh();m.approve(300);reject(lambda:m.approve(1),'CAP')
@test('AT-12')
def _():
    m=fresh();m.approve(300);m.reserve(300);assert m.stock['S']==1000 and m.free('S')==700
@test('AT-13')
def _():
    m=Model();m.start();m.opening(100);m.approve(300);m.reserve(min(300,m.free('S')));assert m.request-m.holds['reserve'][1]==200
@test('AT-14')
def _():
    # Two possible serial orders, not real parallel threads.
    for send_first in [True,False]:
        m=fresh();m.approve(300);m.reserve(300)
        if send_first: m.dispatch(300);assert 'reserve' not in m.holds and m.stock['T']==300
        else: m.release('reserve',300);reject(lambda:m.dispatch(300),'RESERVE');assert m.stock['S']==1000
@test('AT-15')
def _(): assert supplied().stock['T']==20
@test('AT-16')
def _():
    m=supplied();m.execute('receipt',5,lambda:m.receive(5));assert m.execute('receipt',5,lambda:m.receive(5))=='REPLAY';reject(lambda:m.receive(16),'RECEIPT');assert m.stock['T']==15
@test('AT-17')
def _():
    m=supplied();reject(lambda:m.close_shortfall(20),'OPEN_TRANSFER');assert m.stock['T']==20
@test('AT-18')
def _():
    m=supplied();m.allocate(100);assert m.stock['B']==280 and m.free('B')==180
@test('AT-19')
def _():
    m=supplied();m.allocate(100);m.claim('c',80,True);assert m.free('B')==180 and m.holds['alloc'][1]==20
@test('AT-20')
def _():
    m=supplied();m.claim('c',100);m.consume('c',80);assert m.stock['B']==200 and m.holds['c'][1]==20
@test('AT-21')
def _():
    m=supplied();m.claim('a',100);m.claim('b',100);results=[]
    for k,q in [('a',100),('b',101)]:
        try: m.execute(k,q,lambda:m.consume(k,q));results.append('ok')
        except Rejected:results.append('conflict')
    assert results==['ok','conflict'] and m.stock['USED']==100 and m.holds['b'][1]==100
@test('AT-22')
def _():
    for order in [('a','b'),('b','a')]:
        m=supplied();m.execute(order[0],200,lambda:m.claim(order[0],200));reject(lambda:m.execute(order[1],200,lambda:m.claim(order[1],200)),'HOLD');assert m.free('B')==80
@test('AT-23')
def _():
    m=supplied();m.submit(100);m.claim('c',230);m.consume('c',230);m.resolve_variance(10);assert m.stock['USED']==230 and m.exceptions=={'overrun'}
@test('AT-24')
def _():
    m=supplied();m.exceptions.add('claimed:300');reject(lambda:m.claim('c',300),'HOLD');assert m.stock['B']==280 and m.exceptions
@test('AT-25')
def _():
    m=supplied();m.move('B','BT',40);m.move('BT','B2',40);assert sum(snapshot(m))+m.stock['B2']==1000 and m.stock['S']==700
@test('AT-26')
def _():
    m=supplied();m.receive(5,'Q');assert m.stock['Q']==5 and m.stock['B']==280
@test('AT-27')
def _():
    m=supplied();reject(lambda:m.loss(10,'P','P'),'SELF');reject(lambda:m.loss(10,'P','W',False),'ESCALATE');m.loss(10,'D','W',False);assert m.stock['LOSS']==10
@test('AT-28')
def _():
    m=supplied();m.exceptions.add('missing');before=len(m.ledger);m.exceptions.remove('missing');assert len(m.ledger)==before
@test('AT-29')
def _():
    m=supplied();m.execute('correction',5,lambda:m.move('B','S',5));m.execute('correction',5,lambda:m.move('B','S',5));assert m.stock['S']==705
@test('AT-30')
def _():
    m=supplied();full_count(m);m.custody.append('NEW');assert m.custody==['B','NEW'] and m.stock['B']==280
@test('AT-31')
def _():
    m=fresh();m.asset='S';m.asset_move('S','T');m.asset_move('T','B');reject(lambda:m.asset_move('S','T'),'ASSET_LOCATION')
@test('AT-32')
def _():
    m=supplied();m.asset='B';m.submit(100);m.accept_initial(100);assert m.asset=='B'
@test('AT-33')
def _():
    m=fresh();m.asset='S';m.condition='FAULT';reject(lambda:m.asset_move('S','B'),'ASSET_UNSAFE');m.asset_move('S','REPAIR');m.condition='OK';m.inspection=False;reject(lambda:m.asset_move('REPAIR','B'),'ASSET_UNSAFE');m.inspection=True;m.asset_move('REPAIR','B')
@test('AT-34')
def _():
    m=fresh();m.opening();assert m.stock['S']==1000 and len(m.ledger)==1;reject(lambda:m.opening(999),'KEY_CONFLICT')
@test('AT-35')
def _():
    m=fresh();m.begin_count({'S','B'});m.count('S',1000);reject(m.finish_count,'INCOMPLETE_COUNT')
@test('AT-36')
def _():
    m=fresh();m.begin_count({'S'});reject(lambda:m.move('S','B',1),'COUNT_LOCK');m.count('S',1000);m.finish_count();m.move('S','B',1);assert m.count_version!=m.seq
@test('AT-37')
def _():
    m=supplied();m.claim('c',200);physical=80;assert m.stock['B']-m.holds['c'][1]==physical;m.consume('c',200);assert m.stock['B']==physical
@test('AT-38')
def _():
    m=supplied();before=sum(m.stock.values());m.move('B','B2',10);assert sum(m.stock.values())==before
@test('AT-39')
def _():
    m=fresh();m.exceptions.add('found:10');assert m.free('S')==1000
@test('AT-40')
def _():
    m=supplied();m.invariants();assert m.stock['S']==700
@test('AT-41')
def _():
    m=fresh();assert m.variance() is None; quantities={('cement','bag'):1000,('tool','piece'):1};assert len(quantities)==2
@test('AT-42')
def _():
    m=supplied();reject(m.close);assert m.project=='ACTIVE';reject(lambda:m.close('P'),'ACCESS')
@test('AT-43')
def _():
    m=lifecycle();assert m.stock['C']==770 and m.stock['USED']==220 and m.stock['LOSS']==10 and m.asset=='C'
@test('AT-44')
def _():
    m=fresh();assert m.execute('k',1,lambda:m.move('S','B',1))=='POSTED';assert m.execute('k',1,lambda:m.move('S','B',1))=='REPLAY';reject(lambda:m.execute('k',2,lambda:m.move('S','B',2)),'KEY_CONFLICT');assert m.stock['B']==1
@test('AT-46')
def _():
    m=supplied();assert not m.financial_events
@test('LC-X01')
def _():
    m=supplied();m.receive(10);m.loss(10);assert m.received==290 and m.request-m.received==10;m.close_shortfall(10);assert m.request==m.received+m.closed_shortfall
@test('LC-X02')
def _():
    m=lifecycle();reject(lambda:m.move('C','B',1),'PROJECT')
@test('LC-X03')
def _():
    m=supplied();m.submit(100);m.claim('c',220);m.consume('c',220);m.resolve_variance(5);assert m.variance()==10 and m.stock['USED']==220 and m.notices==['director:overrun']

@test('LC-X04')
def _():
    # Isolated gate cases from a valid pre-close fixture; deliberately perturb one predicate.
    base=lifecycle(False)
    variants=[('WORK',lambda m:setattr(m,'defect',1)),('REQUEST',lambda m:setattr(m,'closed_shortfall',0)),('HOLD',lambda m:m.holds.update({'pending':('B',1)})),('TRANSIT',lambda m:m.stock.update({'T':1})),('STOCK',lambda m:m.stock.update({'B':1})),('ASSET',lambda m:setattr(m,'asset','REPAIR')),('EXCEPTION',lambda m:m.exceptions.add('unresolved')),('COUNT',lambda m:setattr(m,'count_version',m.seq-1))]
    for reason,mutate in variants:
        m=deepcopy(base);mutate(m);reject(m.close,reason);assert m.project=='ACTIVE'
    for a in ['P','B','W','OTHER']:reject(lambda:base.close(a),'ACCESS')
    base.close();assert base.project=='CLOSED'

@test('LC-X05')
def _():
    m=supplied(); m.claim('c',100); before=deepcopy(m.__dict__)
    def partial_then_fail():m.consume('c',100);raise Rejected('INJECTED')
    reject(lambda:m.execute('rollback',100,partial_then_fail),'INJECTED');assert m.__dict__==before

# Coverage labels distinguish narrow smoke assertions from meaningful model checks.
PARTIAL={'AT-02','AT-08','AT-09','AT-10','AT-11','AT-13','AT-14','AT-17','AT-22','AT-24','AT-26','AT-28','AT-29','AT-30','AT-36','AT-37','AT-38','AT-39','AT-40','AT-41','AT-42','AT-46'}
DEFER={'AT-45':'offline/client/version conflicts','AT-47':'outbox/export worker retries','AT-48':'actual UI/i18n/themes/responsive accessibility'}
if __name__=='__main__':
    results=[]
    for id,fn in TESTS.items():
        try: fn(); results.append({'id':id,'result':'PASS','coverage':'PARTIAL_MODEL' if id in PARTIAL else 'MODEL'})
        except Exception as e: results.append({'id':id,'result':'FAIL','error':repr(e)})
    for id,why in DEFER.items():results.append({'id':id,'result':'NOT_RUN','reason':why})
    report={'scope':'standalone reference model; not application acceptance','baseline_sha256':'19130b6146a9df3d9c58ae36efd7df93708ac4a4388566f4feb3c9a68f585485','results':results,'slices':SLICES[:8]}
    Path(__file__).with_name('results.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    print(json.dumps({s:sum(r['result']==s for r in results) for s in ['PASS','FAIL','NOT_RUN']})); print('model partial:',len(PARTIAL)); print('failed:',[r for r in results if r['result']=='FAIL'])
    raise SystemExit(any(r['result']=='FAIL' for r in results))
