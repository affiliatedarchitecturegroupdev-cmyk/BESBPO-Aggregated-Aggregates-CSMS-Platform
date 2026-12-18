/* ---------- Project Completeness Engine: garage template ---------- */
var TP={
 slab:['Ready-mix concrete 25 MPa','Ready-mix','SANS 1083 · 19 mm stone','m³',1850,1],
 mesh:['Reinforcing mesh Ref 193, 2.4 x 6 m','Reinforcing steel','SANS 1024 · 14.4 m² sheet','sheet',960,1],
 dpm:['Damp-proof membrane 250 micron, 3 x 30 m','Membranes','SANS 952 · under slab','roll',780,0],
 y12:['Reinforcing steel Y12 x 6 m (footings)','Reinforcing steel','SANS 920','bar',185,1],
 brick:['Clay stock brick','Clay stock bricks','SANS 227 · 222 x 106 x 73 mm','brick',3.86,1],
 mcem:['Cement 50 kg 42.5N (mortar)','Cement','SANS 50197-1 · CEM II','bag',105,1],
 msand:['Building sand (mortar)','Aggregates','Washed plaster sand','m³',420,1],
 bforce:['Brickforce 150 mm x 20 m roll','Masonry reinforcing','Galvanised','roll',165,0],
 lintel:['Concrete lintel 1.2 m','Lintels','Prestressed','unit',210,1],
 dlintel:['Steel lintel for door opening 2.7 m','Lintels','Galvanised angle','unit',690,1],
 truss:['Prefabricated roof truss, 6.6 m span','Roof trusses','SANS 1783 · engineer-designed','unit',1650,1],
 purlin:['Roof purlin pine 38 x 76 x 6 m','Structural timber','SANS 1783 · S5','length',215,1],
 ibr:['IBR roof sheet 0.5 mm x 6 m','IBR roofing','Z275 · 686 mm cover','sheet',588,1],
 screw:['Roof screws 65 mm box of 100','Fasteners','Class 3 coated','box',189,0],
 ridge:['Ridge cap 0.5 mm x 2 m','Roofing accessories','Z275','unit',165,0],
 sarking:['Reflective sarking roll 1.2 x 40 m','Roof insulation','Foil, class 1 reflective','roll',1280,0],
 gutter:['Rainwater gutter 5.5 m','Gutters','PVC, 100 mm','length',255,0],
 dpipe:['Downpipe with brackets 2.5 m','Gutters','PVC, 75 mm','unit',210,0],
 fascia:['Fascia and barge board 6 m','Roof finishes','Treated pine','length',345,1],
 win:['Aluminium window 1200 x 1200','Aluminium windows','Powder coated','unit',2450,1],
 ped:['Steel pedestrian door set 900 x 2100','Steel doors','Frame, lock and hinges','set',2890,1],
 d_g2:['Steel tip-up garage door 2.4 x 2.1 m','Garage doors','Good · galvanised, painted','door',5900,1],
 d_b2:['Insulated sectional garage door 2.4 x 2.1 m','Garage doors','Better · 40 mm insulated panels','door',9800,1],
 d_t2:['Sectional door with vision panels 2.4 x 2.1 m','Garage doors','Best · insulated, vision panels, powder coat','door',13500,1],
 d_g1:['Steel sectional garage door 4.8 x 2.1 m','Garage doors','Good · single large door','door',13900,1],
 d_b1:['Insulated sectional garage door 4.8 x 2.1 m','Garage doors','Better · 40 mm insulated panels','door',17900,1],
 d_t1:['Sectional door with vision panels 4.8 x 2.1 m','Garage doors','Best · insulated, vision panels, powder coat','door',23500,1],
 m_g:['Garage door motor 600N with 2 remotes','Door motors','Good','unit',2990,0],
 m_b:['Garage door motor 800N with battery backup','Door motors','Better · works during load shedding','unit',4590,0],
 m_t:['Garage door motor 1000N, battery backup, Wi-Fi','Door motors','Best · app control and backup','unit',6490,0],
 db:['Distribution board 4-way with earth leakage','Electrical','SANS 10142-1','unit',1450,0],
 cab25:['Twin and earth cable 2.5 mm x 50 m','Electrical cable','Sockets circuit','roll',1190,0],
 cab15:['Twin and earth cable 1.5 mm x 50 m','Electrical cable','Lighting circuit','roll',790,0],
 sock:['Double switched socket outlet','Electrical','16 A','unit',89,0],
 led:['LED batten light 1.2 m','Lighting','Cool white','unit',175,0],
 sw:['Light switch, 1 lever','Electrical','Surface mount','unit',45,0],
 ev:['EV charger wallbox 7 kW, installed circuit','Electrical','Optional upgrade','unit',9800,0],
 cboard:['Gypsum ceiling board 1.2 x 3.0 m','Ceilings','6.4 mm','sheet',190,0],
 cbat:['Ceiling batten 38 x 38 x 6 m','Structural timber','Treated pine','length',129,1],
 cins:['Ceiling insulation roll 135 mm','Ceiling insulation','R3.2','roll',1450,0],
 pcem:['Cement 50 kg 42.5N (plaster)','Cement','SANS 50197-1 · CEM II','bag',105,1],
 psand:['Plaster sand','Aggregates','Washed plaster sand','m³',420,1],
 paint:['Exterior PVA paint 20 L','Paint','Weather-resistant','tin',1190,0],
 epoxy:['Epoxy floor coating kit 20 m²','Floor coatings','Two-pack, anti-slip','kit',1850,0],
 shelf:['Steel shelving unit 1800 x 900, 5 tier','Storage','Garage grade','unit',1290,0],
 tool:['Tool wall panel kit','Storage','Hooks and rails','kit',690,0],
 bench:['Workbench with drawers','Storage','Steel top','unit',3990,1],
 rack:['Heavy-duty racking unit 2000 x 900','Storage','300 kg per shelf','unit',2150,1],
 benchp:['Steel workbench cabinet 1800 mm','Storage','Lockable drawers','unit',6990,1],
 lockc:['Lockable wall cabinet','Storage','Steel','unit',4450,0],
 ohead:['Overhead storage rack 1.2 x 2.4 m','Storage','200 kg ceiling mounted','unit',1890,0],
 bars:['Burglar bars for window','Security','Powder coated steel','unit',590,0],
 hasp:['Deadlock and hasp set','Security','For pedestrian door','set',420,0],
 alarm:['Wireless alarm kit, 4 sensors','Security','App alerts','kit',3490,0],
 flood:['Motion floodlight, LED','Security','Wall mount','unit',560,0],
 cctv:['CCTV 4 camera kit with recorder','Security','1080p, night vision','kit',6990,0],
 safe:['Bolt-down safe 60 L','Security','Fire rated','unit',4200,1]
};
Object.keys(TP).forEach(function(k){var d=TP[k];P['g_'+k]={n:d[0],cls:d[1],spec:d[2],u:d[3],p:d[4],step:1,heavy:d[5]}});
COMPS.tpl={label:'Garage template',primary:'g_slab',deps:[]};
var ZONES=['Foundation','Walls','Roof','Doors and windows','Electrical','Finishes','Storage','Security'];
var PACKS={
 storage:{label:'Storage pack',opts:{none:[],good:[['shelf',2]],better:[['shelf',3],['tool',2],['bench',1]],best:[['rack',3],['tool',4],['benchp',1],['lockc',1],['ohead',2]]}},
 security:{label:'Security pack',opts:{none:[],good:[['bars',2],['hasp',1]],better:[['bars',2],['hasp',1],['alarm',1],['flood',1]],best:[['bars',2],['hasp',1],['alarm',1],['flood',2],['cctv',1],['safe',1]]}}
};
var PK_NAME={good:'Good',better:'Better',best:'Best',none:'None'};
var PK_NOTE={storage:{none:'No storage',good:'2 shelving units',better:'Shelving, tool wall, workbench',best:'Racking, tool wall, cabinet, overhead racks'},security:{none:'No security extras',good:'Window bars and door lock',better:'Adds alarm and floodlight',best:'Adds CCTV, second floodlight and safe'}};
function defaultTpl(){return {len:6,wid:6,wall:'double',door:'two',doorPk:'better',storage:'good',security:'good',inc:{},qo:{}}}
function tplDrv(t){var L=Math.max(3,t.len),W=Math.max(3,t.wid),a=L*W,per=2*(L+W),nd=t.door==='two'?2:1;var open=10.08+2*1.44+1.89;var wallA=Math.max(10,per*2.4-open);return {L:L,W:W,a:a,per:per,nd:nd,wallA:wallA}}
function tplLines(t){var d=tplDrv(t),L=[],c=Math.ceil;
 function add(k,z,tier,pid,q,why){if(q>0)L.push({k:k,z:z,t:tier,pid:'g_'+pid,q:q,why:why})}
 var bpm=t.wall==='double'?100:50;
 add('slab','Foundation','E','slab',c(d.a*0.1+d.per*0.12+0.3),'Slab 100 mm plus strip footings: '+d.a+' m² floor, '+d.per+' m perimeter');
 add('mesh','Foundation','E','mesh',c(d.a*1.1/14.4),'Floor area with laps');
 add('dpm','Foundation','E','dpm',c(d.a*1.2/90),'Under the whole slab, stops damp rising');
 add('y12','Foundation','E','y12',c(d.per*2*1.1/6),'Two bars through the footings');
 add('brick','Walls','E','brick',c(d.wallA*bpm*1.05),'Net wall '+Math.round(d.wallA)+' m² after openings, '+(t.wall==='double'?'double':'single')+' skin');
 add('mcem','Walls','E','mcem',c(d.wallA*bpm*1.05/160),'About 1 bag per 160 bricks');
 add('msand','Walls','E','msand',c(d.wallA*bpm*1.05/1000),'About 1 m³ per 1 000 bricks');
 add('bforce','Walls','E','bforce',c(d.per*8/20),'Reinforcing in the brickwork courses');
 add('lintel','Walls','E','lintel',4,'Over the two windows');
 add('dlintel','Walls','E','dlintel',d.nd,'Over each garage door opening');
 add('truss','Roof','E','truss',c(d.L/1)+1,'One truss each metre along the length');
 add('purlin','Roof','E','purlin',c(8*(d.L+0.6)/6),'Four rows each side');
 var ra=(d.L+0.6)*(d.W+0.6)*1.2;
 add('ibr','Roof','E','ibr',c(ra*1.05/4.116),'Roof area about '+Math.round(ra)+' m² with overhang');
 add('screw','Roof','E','screw',c(ra*6/100),'About 6 screws per m²');
 add('ridge','Roof','E','ridge',c((d.L+0.6)/1.8),'Closes the ridge');
 add('fascia','Roof','R','fascia',c((d.L+0.6)*2/6+(d.W+0.6)*2/6),'Edges of the roof');
 add('sarking','Roof','R','sarking',c(ra*1.1/48),'Stops condensation dripping from the sheets');
 add('gutter','Roof','R','gutter',c(2*(d.L+0.6)/5.5),'Moves water away from the foundation');
 add('dpipe','Roof','R','dpipe',2,'One at each end');
 add('win','Doors and windows','E','win',2,'Light and ventilation');
 add('ped','Doors and windows','E','ped',1,'Walk-in access without opening the big door');
 var dk=t.doorPk==='good'?'g':t.doorPk==='best'?'t':'b';
 add('door','Doors and windows','E','d_'+dk+(t.door==='two'?'2':'1'),d.nd,(t.door==='two'?'Two single doors':'One large door')+', '+PK_NAME[t.doorPk]+' pick');
 add('motor','Doors and windows','R','m_'+dk,d.nd,'One motor for each door, '+PK_NAME[t.doorPk]+' pick');
 add('db','Electrical','E','db',1,'Compulsory for any power. Needs a CoC');
 add('cab25','Electrical','E','cab25',c(d.per*2.5/50),'Socket circuit');
 add('cab15','Electrical','R','cab15',c(d.a*1.2/36),'Lighting circuit');
 add('sock','Electrical','R','sock',c(d.a/9),'One double socket per 9 m²');
 add('led','Electrical','R','led',c(d.a/9),'One light per 9 m²');
 add('sw','Electrical','R','sw',2,'At the door and at the back');
 add('ev','Electrical','O','ev',1,'Future-proofs for an electric vehicle');
 add('cboard','Finishes','R','cboard',c(d.a*1.1/3.6),'Ceiling boards');
 add('cbat','Finishes','R','cbat',c(d.a/0.6/6),'Battens at 600 mm');
 add('cins','Finishes','O','cins',c(d.a*1.05/18),'Keeps the garage cooler in summer');
 add('pcem','Finishes','R','pcem',c(d.wallA*2*0.35),'Plaster inside and out, 15 mm');
 add('psand','Finishes','R','psand',c(d.wallA*2*0.03*1.1),'Plaster sand');
 add('paint','Finishes','R','paint',c(d.wallA*2/60),'Two coats on plastered walls');
 add('epoxy','Finishes','O','epoxy',c(d.a/20),'Sealed, easy-clean floor');
 ['storage','security'].forEach(function(g){var arr=PACKS[g].opts[t[g]];arr.forEach(function(x){add(g+':'+x[0],g==='storage'?'Storage':'Security',t[g]==='good'||t[g]==='none'?'R':t[g]==='better'?'R':'O',x[0],x[1],PK_NAME[t[g]]+' '+g+' pick')})});
 L.forEach(function(x){var g=x.k.split(':')[0];x.g=g;var on=t.inc[g];x.on=(on===undefined)?(x.t!=='O'):on;var qo=t.qo[x.pid];x.base=x.q;if(qo!==undefined)x.q=qo});
 return L}
function syncTpl(l){var o={key:'tpl',q:{},manual:{}};tplLines(l.tpl).forEach(function(x){if(x.on)o.q[x.pid]=(o.q[x.pid]||0)+x.q});l.comps=[o];return l}
function tplCost(t,mode){var u=JSON.parse(JSON.stringify(t));u.inc={};u.qo={};if(mode==='ess'){u.storage='none';u.security='none';var ls=tplLines(u);ls.forEach(function(x){u.inc[x.g]=(x.t==='E')})}
 else if(mode==='full'){u.doorPk='best';u.storage='best';u.security='best';tplLines(u).forEach(function(x){u.inc[x.g]=true})}
 var l={comps:[],labour:true};l.tpl=u;syncTpl(l);var e=engine([l]);return {e:e,m:instalment(e.total,S.set.term)}}
function tplScore(ls){var eT=0,eI=0,rT=0,rI=0;ls.forEach(function(x){if(x.t==='E'){eT++;if(x.on)eI++}else if(x.t==='R'){rT++;if(x.on)rI++}});return {pct:Math.round((eT?eI/eT*70:70)+(rT?rI/rT*30:30)),eT:eT,eI:eI,rT:rT,rI:rI}}
function drawTpl(){var l=S.draft,t=l.tpl,c=S.draftCard;syncTpl(l);var ls=tplLines(t),d=tplDrv(t),e=engine([l]),m=instalment(e.total,S.set.term),sc=tplScore(ls);
 var h=$('sheetCard'),y=h.scrollTop;
 function opt(a,k,v,txt,on,sub){return '<button class="opt'+(on?' on':'')+'" data-t="'+a+'" data-k="'+k+'" data-v="'+v+'" aria-pressed="'+(!!on)+'">'+txt+(sub?'<small>'+sub+'</small>':'')+'</button>'}
 var miss=ls.filter(function(x){return !x.on&&x.t!=='O'});
 var s='<button class="close" data-a="closecard">Close</button><div class="ph" style="height:120px;border-radius:8px">[Image: '+esc(l.title)+']</div><div><span class="tag">FULL SUITE · TEMPLATE v1</span><h1 style="font-size:28px;line-height:32px;margin-top:6px">Garage, '+d.L+' m by '+d.W+' m</h1><div class="small">Built from a project template: '+ls.length+' lines in '+ZONES.length+' zones. Draft, validated by management until a quantity surveyor is appointed.</div></div>';
 s+='<div class="box"><b>1. Size and build</b><div class="row" style="flex-wrap:wrap"><label class="f" style="flex:1;min-width:120px">Length (m)<input class="inp" type="number" min="3" max="12" step="0.5" value="'+t.len+'" data-tc="len"></label><label class="f" style="flex:1;min-width:120px">Width (m)<input class="inp" type="number" min="3" max="12" step="0.5" value="'+t.wid+'" data-tc="wid"></label></div><div class="small">Floor '+d.a+' m². Quantities follow the size.</div><div class="small"><b>Walls</b></div><div class="optrow">'+opt('set','wall','double','Double skin','double'===t.wall,'220 mm, stronger')+opt('set','wall','single','Single skin','single'===t.wall,'110 mm, cheaper')+'</div><div class="small"><b>Garage door</b></div><div class="optrow">'+opt('set','door','two','Two single doors','two'===t.door,'2 x 2.4 m')+opt('set','door','one','One large door','one'===t.door,'1 x 4.8 m')+'</div></div>';
 s+='<div class="box"><b>2. Good, Better, Best picks</b><div class="small">Door and motor</div><div class="optrow">'+['good','better','best'].map(function(k){return opt('set','doorPk',k,PK_NAME[k],t.doorPk===k)}).join('')+'</div>';
 ['storage','security'].forEach(function(g){s+='<div class="small">'+PACKS[g].label+': '+PK_NOTE[g][t[g]]+'</div><div class="optrow">'+['none','good','better','best'].map(function(k){return opt('set',g,k,PK_NAME[k],t[g]===k)}).join('')+'</div>'});
 s+='</div>';
 s+='<div class="box"><div class="row sp"><b>3. Completeness</b><span class="money">'+sc.pct+'%</span></div><div class="cbar"><i style="width:'+sc.pct+'%"></i></div><div class="small">Essential '+sc.eI+' of '+sc.eT+' · Recommended '+sc.rI+' of '+sc.rT+'</div>'+(miss.length?'<div class="tip"><b>Did you forget?</b> '+miss.map(function(x){return esc(P[x.pid].n)}).slice(0,6).join(', ')+(miss.length>6?' and '+(miss.length-6)+' more':'')+'. Tick them below to add.</div>':'<div class="tip">Every Essential and Recommended item is in your list.</div>')+'</div>';
 var tierName={E:'Essential',R:'Recommended',O:'Optional'};var seen={};
 ZONES.forEach(function(z){var zl=ls.filter(function(x){return x.z===z});if(!zl.length)return;var zt=0;zl.forEach(function(x){if(x.on)zt+=x.q*unitPrice(x.pid)});
  s+='<div class="box"><div class="row sp"><b>'+z+'</b><span class="small">'+money(zt)+'</span></div>';
  zl.forEach(function(x){var last=x.g+x.pid;s+='<div class="it'+(x.on?'':' off')+'"><label class="row" style="gap:8px;flex:1 1 200px;min-width:0"><input type="checkbox" data-tg="'+esc(x.g)+'" '+(x.on?'checked':'')+' style="width:22px;height:22px;flex:none"><span class="nm"><b>'+esc(P[x.pid].n)+'</b> <span class="chip tier'+x.t+'">'+tierName[x.t]+'</span><span class="mono small" style="display:block">'+esc(P[x.pid].spec)+'</span><span class="small" style="display:block">'+esc(x.why)+'</span></span></label><div class="qty"><input type="number" min="0" value="'+x.q+'" data-tq="'+x.pid+'" aria-label="Quantity"></div><b class="money" style="min-width:84px;text-align:right">'+money(x.on?x.q*unitPrice(x.pid):0)+'</b></div>'});
  s+='</div>'});
 s+='<div class="box"><b>Quoted separately, not in this total</b><div class="small">Municipal plan approval (building over 10 m² needs approved plans) · Engineer certification of trusses and slab · Electrical Certificate of Compliance · Builder contingency of about 10%. Management or the appointed quantity surveyor confirms these once you apply.</div></div>';
 var sE=tplCost(t,'ess'),sR=tplCost(t,'cur'),sF=tplCost(t,'full');
 function row(n,x){var ok=x.e.total<=400000;return '<tr><td>'+n+'</td><td class="mono">'+moneyR(x.e.total)+'</td><td class="mono">'+moneyR(x.m)+'</td><td><b style="color:'+(ok?'var(--ok)':'var(--bad)')+'">'+(ok?'Fits':'Over')+'</b></td></tr>'}
 s+='<div class="box"><b>Does it fit the R400 000 limit?</b><table class="sc"><tr><th>Scenario</th><th>Financed</th><th>/ month</th><th>Limit</th></tr>'+row('Essential only',sE)+row('Your selection',tplCost(t,'sel'))+row('Everything, Best picks',sF)+'</table><div class="small">Includes 35% labour, facilitation surcharge, consultation and processing fees. Monthly figure is at '+S.set.term+' months and the demo rate.</div></div>';
 s+='<div class="box"><div class="ln"><span>Materials</span><b>'+money(e.M)+'</b></div><div class="ln"><span>Labour estimate (35%, compulsory)</span><b>'+money(e.L)+'</b></div><div class="ln"><span>Financed incl. fees</span><b class="money">'+moneyR(e.total)+'</b></div><div class="ln"><span class="small">Indicative at '+S.set.term+' months</span><b>'+moneyR(m)+' / month</b></div>'+(e.total>400000?'<div class="warn"><b>Above the R400 000 limit.</b> Choose Good picks, single skin walls, or untick optional items.</div>':'')+'<div class="small">Your quote price is locked for 30 days once you apply.</div></div>';
 s+='<div class="row" style="flex-wrap:wrap"><button class="btn-cta" style="flex:1" data-a="savecard">'+(S.editing?'Update PAC':'Add to PAC')+'</button><button class="btn-ghost" data-a="share" data-v="s-garage">Share and earn SVR</button></div>';
 h.innerHTML=s;h.scrollTop=y}
function tplCostFix(){}
document.addEventListener('click',function(ev){var b=ev.target.closest('[data-t]');if(!b||!S.draft||!S.draft.tpl)return;var t=S.draft.tpl,k=b.getAttribute('data-k'),v=b.getAttribute('data-v');t[k]=v;if(k==='door'||k==='wall')t.qo={};drawTpl()});
document.addEventListener('change',function(ev){var x=ev.target;if(!S.draft||!S.draft.tpl||!x.getAttribute)return;var t=S.draft.tpl;
 if(x.getAttribute('data-tc')){t[x.getAttribute('data-tc')]=Math.min(12,Math.max(3,+x.value||6));t.qo={};drawTpl();return}
 if(x.getAttribute('data-tg')){t.inc[x.getAttribute('data-tg')]=x.checked;drawTpl();return}
 if(x.getAttribute('data-tq')){t.qo[x.getAttribute('data-tq')]=Math.max(0,Math.round(+x.value||0));drawTpl()}});
