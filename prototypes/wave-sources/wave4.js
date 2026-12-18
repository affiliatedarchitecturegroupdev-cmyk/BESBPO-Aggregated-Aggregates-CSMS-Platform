/* ===== WAVE 4 ===== */
(function(){var N=[
['fbrick','Face brick','Face bricks','SANS 227 · 222 x 106 x 73 mm','brick',4.95,'bm',1],['ctile','Concrete roof tile','Concrete roof tiles','Standard profile','tile',38,'bm',1],
['idoor','Interior door, hollow core','Doors','813 x 2032 mm','door',780,'bm',1],['edoor','Exterior steel door and frame','Doors','Powder coated, lockable','door',2450,'bm',1],
['ridge','Ridge cap 6 m','Roof accessories','Z275 galvanised','length',165,'bm',1],['insul','Roof insulation roll 14 m²','Insulation','135 mm glass wool','roll',780,'bm',0],
['gutter','PVC gutter 4 m','Gutters','Half round','length',185,'bm',0],['fascia','Fascia board 3.6 m','Roof accessories','Treated pine','length',240,'bm',1],
['edging','Paver edging kerb 1 m','Paving accessories','Concrete kerb','piece',38,'bm',1],['geo','Geotextile 50 m² roll','Paving accessories','Bidim type','roll',620,'bm',0],
['gate','Steel gate 3 m','Gates','Powder coated','unit',4850,'bm',1],['toilet','Toilet suite','Sanitaryware','Close coupled','unit',1350,'decor',1],
['basin','Wash basin','Sanitaryware','Vitreous china','unit',620,'decor',1],['shower','Shower set','Sanitaryware','Mixer and rail','set',1450,'decor',0],
['vanity','Vanity unit','Sanitaryware','Single, with top','unit',2100,'decor',1],['tap','Mixer tap','Taps','Chrome','unit',590,'decor',0],
['cab','Kitchen cabinets per metre','Kitchen units','Melamine carcass','metre',3200,'decor',1],['ctop','Countertop per metre','Kitchen units','Postformed','metre',1800,'decor',1],
['sink','Sink and mixer','Kitchen units','Stainless steel','unit',1650,'decor',0],['hob','Gas hob','Hobs','4 burner','unit',2900,'app',0],['extr','Extractor','Extractors','Canopy 600 mm','unit',1800,'app',0],
['panel','Solar panel 550 W','Solar panels','Mono, tier 1','panel',2450,'energy',1],['inv','Hybrid inverter 5 kW','Inverters','Single phase','unit',18500,'energy',0],
['batt','LiFePO4 battery 5 kWh','Batteries','Rack mount','unit',24500,'energy',1],['ups','UPS 1 kVA','Backup power','Line interactive','unit',3200,'energy',0],
['gen','Petrol generator 3 kVA','Generators','Recoil start','unit',9800,'energy',1],['mount','Solar mounting kit','Solar accessories','Per 6 panels','kit',1200,'energy',0],
['scable','Solar cable 50 m','Solar accessories','6 mm DC','roll',1400,'energy',0],['dcb','DC isolator and breaker set','Solar accessories','Combiner','set',1650,'energy',0],
['fridge','Fridge freezer 400 L','Fridges','Frost free','unit',8900,'app',1],['wash','Washing machine 8 kg','Washing machines','Front load','unit',7900,'app',1],
['stove','Freestanding stove','Stoves','Gas and electric','unit',6800,'app',1],['micro','Microwave 28 L','Microwaves','Grill function','unit',1950,'app',0],
['ac','Air conditioner 12 000 BTU','Air conditioners','Inverter','unit',7400,'app',1],['dish','Dishwasher 12 place','Dishwashers','Freestanding','unit',8900,'app',1],
['tv','Television 55 inch','Televisions','4K smart','unit',8999,'elec',0],['laptop','Laptop 15 inch','Laptops','16 GB, 512 GB','unit',11999,'elec',0],
['router','Fibre or LTE router','Networking','Wi-Fi 6','unit',1499,'elec',0],['cctv','CCTV kit, 4 cameras','Security electronics','1080p, recorder','kit',5200,'elec',0],
['spk','Smart speaker','Smart home','Voice control','unit',1799,'elec',0],['phone','Smartphone','Phones','128 GB','unit',6999,'elec',0]];
N.forEach(function(r){P[r[0]]={n:r[1],cls:r[2],spec:r[3]+' · sample price',u:r[4],p:r[5],step:1,heavy:r[7],dept:r[6]}});
['paint','roller','tile','spacer','grout'].forEach(function(k){P[k].dept='decor'});})();
var CLSC={};function clsImg(c){var cols=['#2C4A5E','#6B6560','#1C1B1A','#3E5C6E','#5A534D'],h=0;for(var i=0;i<c.length;i++)h=(h*31+c.charCodeAt(i))%997;CLSC[c]=1;var col=cols[h%5],ini=c.split(' ').map(function(w){return w[0]}).join('').slice(0,3).toUpperCase();return '<div role="img" aria-label="Class image for '+esc(c)+'" style="height:84px;background:'+col+';color:#F2EFE9;display:flex;align-items:center;justify-content:center;font:600 28px Space Grotesk,sans-serif;letter-spacing:2px">'+ini+'</div>'}
function prodHtml(pid){var p=P[pid];return '<article class="fc">'+clsImg(p.cls)+'<div class="fb"><div class="small">Product class · '+esc(p.cls)+' · shared class image</div><div style="font-weight:600">'+esc(p.n)+'</div><div class="mono small">'+esc(p.spec)+' · per '+p.u+'</div><div class="row sp"><span class="money">'+money(unitPrice(pid))+'</span><button class="btn-ghost" style="min-height:40px" data-a="addp" data-v="'+pid+'">Add '+(p.step>1?p.step.toLocaleString('en-ZA'):'1')+'</button></div><button class="ic" style="align-self:flex-start" data-a="share" data-v="p-'+pid+'">Share</button></div></article>'}
function cl(a){return Math.ceil(a)}
var TPLS=[
{id:'roof',n:'Roof replacement',inp:[['n','IBR sheets',40]],L:function(d){return [['E','ibr',d.n],['E','timber',cl(d.n*1.25)],['E','screws',cl(d.n/6)],['E','ridge',cl(d.n/10)],['R','fascia',cl(d.n/5)],['R','gutter',cl(d.n/4)],['O','insul',cl(d.n*4.1/14)]]}},
{id:'paving',n:'Paving',inp:[['a','Area m²',40]],L:function(d){return [['E','paver',cl(d.a*1.05)],['E','bedsand',cl(d.a*.05)],['R','edging',cl(4*Math.sqrt(d.a))],['R','geo',cl(d.a/50)],['O','cement',cl(d.a/5)]]}},
{id:'wall',n:'Boundary wall and gate',inp:[['l','Length m',30]],L:function(d){var b=Math.round(d.l*1.8*110/100)*100;return [['E','brick',b],['E','cement',cl(b/160)],['E','sand',cl(b/1000)],['E','mix',cl(d.l*.1)],['E','rebar',cl(d.l*.5)],['R','gate',1],['O','paint',cl(d.l/10)]]}},
{id:'bath',n:'Bathroom',inp:[['a','Floor m²',5]],L:function(d){return [['E','tile',cl(d.a*1.1)],['E','adh',cl(d.a/4)],['E','grout',cl(d.a/10)],['E','toilet',1],['E','basin',1],['E','tap',1],['R','shower',1],['R','vanity',1],['R','paint',1],['O','roller',1]]}},
{id:'kit',n:'Kitchen',inp:[['l','Cabinet run m',4]],L:function(d){return [['E','cab',d.l],['E','ctop',d.l],['E','sink',1],['R','tile',12],['R','adh',3],['R','hob',1],['R','extr',1],['O','paint',1],['O','dish',1]]}},
{id:'solar',n:'Solar and backup power',inp:[['n','Panels',8]],L:function(d){return [['E','panel',d.n],['E','inv',1],['E','mount',cl(d.n/6)],['E','scable',1],['E','dcb',1],['R','batt',1],['O','ups',1],['O','gen',1]]}},
{id:'ext',n:'Room extension',inp:[['a','Area m²',20]],L:function(d){return [['E','mix',cl(d.a*.12)],['E','rebar',cl(d.a*.8)],['E','brick',Math.round(d.a*110/100)*100],['E','cement',cl(d.a*110/160)],['E','sand',cl(d.a*.55)],['E','ibr',cl(d.a/3.2)],['E','timber',cl(d.a/2.5)],['E','screws',cl(d.a/8)],['E','win',cl(d.a/10)],['E','edoor',1],['R','idoor',1],['R','paint',cl(d.a/20)],['O','insul',cl(d.a/14)]]}}];
var TS={id:'roof',d:{},off:{},lab:true};
function tCur(){return TPLS.filter(function(t){return t.id===TS.id})[0]}
function tDims(t){var d={};t.inp.forEach(function(i){d[i[0]]=(TS.d[t.id+i[0]]!==undefined?TS.d[t.id+i[0]]:i[2])});return d}
function tCalc(){var t=tCur(),L=t.L(tDims(t)),q={},ei=0,ri=0,ea=0,ra=0,tot=0;L.forEach(function(r,i){var on=r[0]==='E'||(r[0]==='R'?!TS.off[t.id+i]:!!TS.off[t.id+'o'+i]);if(r[0]==='E'){ea++;ei++}if(r[0]==='R'){ra++;if(on)ri++}if(on)q[r[1]]=(q[r[1]]||0)+r[2]});
 var ln={comps:[{key:'single',q:q}],labour:TS.lab},e=engine([ln]);return {t:t,L:L,q:q,e:e,score:Math.round((ei*2+ri)/(ea*2+ra)*100)}}
function xTpl(){var c=tCalc(),t=c.t,h='<div class="row" style="gap:6px;flex-wrap:wrap">'+TPLS.map(function(x){return '<button class="tab'+(x.id===TS.id?' on':'')+'" style="min-height:36px" data-x="tsel" data-v="'+x.id+'">'+x.n+'</button>'}).join('')+'</div><div class="small" style="margin-top:6px">Template. Quantities follow your size. Essential lines are fixed; Recommended are on by default; Optional are off.</div>';
 t.inp.forEach(function(i){h+='<label class="small">'+i[1]+'</label><input type="number" data-x="tdim" data-v="'+t.id+i[0]+'" value="'+tDims(t)[i[0]]+'" style="width:100%;min-height:44px;margin:4px 0">'});
 var TN={E:'Essential',R:'Recommended',O:'Optional'};
 c.L.forEach(function(r,i){var ess=r[0]==='E',k=r[0]==='R'?t.id+i:t.id+'o'+i,on=ess||(r[0]==='R'?!TS.off[k]:!!TS.off[k]);h+='<label class="row" style="gap:8px;margin:5px 0"><input type="checkbox" data-x="ttog" data-v="'+(r[0]==='R'?'R':'O')+'_'+i+'"'+(on?' checked':'')+(ess?' disabled':'')+'><span style="flex:1">'+esc(P[r[1]].n)+' <span class="small">x '+r[2]+' · '+TN[r[0]]+'</span></span><b>'+moneyR(r[2]*unitPrice(r[1]))+'</b></label>'});
 h+='<label class="row" style="gap:8px;margin:8px 0"><input type="checkbox" data-x="tlab"'+(TS.lab?' checked':'')+'> Include labour at 35%</label><div class="fc"><div class="fb"><div class="small">Completeness '+c.score+'%</div><div style="height:8px;background:#ccc"><div style="height:8px;width:'+c.score+'%;background:#2F6B4F"></div></div><div class="small" style="margin-top:6px">Materials '+moneyR(c.e.M)+(TS.lab?' · labour '+moneyR(c.e.L):'')+'</div><h3>Total to finance '+moneyR(c.e.total)+'</h3><div class="small">'+(c.e.total>400000?'Above the R400 000 limit. Switch off options or reduce size.':c.e.total<30000?'Under R30 000. Credit works best from about R30 000.':'Fits within R400 000, with '+moneyR(400000-c.e.total)+' of headroom.')+'</div></div></div><button class="hbtn" data-x="tadd">Add template to PAC</button>';return h}
function xCat(){var by={};Object.keys(P).forEach(function(k){if(k.indexOf('g_')===0)return;var c=P[k].cls;(by[c]=by[c]||[]).push(k)});
 function sc(k){var h=0;for(var i=0;i<k.length;i++)h=(h*17+k.charCodeAt(i))%89;return 40+h%60}
 var h='<p class="small">One headline product per class. Scores are sample numbers until the research task (14.7.4) feeds real demand and margin data. One shared image per class, look-alike only.</p>';
 Object.keys(by).sort().forEach(function(c){var l=by[c].sort(function(a,b){return sc(b)-sc(a)}),hk=l[0];h+='<div class="row" style="justify-content:space-between;gap:6px;border-bottom:1px solid #ddd;padding:6px 0"><span><b>'+esc(c)+'</b><br><span class="small">Headline: '+esc(P[hk].n)+' · '+l.length+' product'+(l.length>1?'s':'')+'</span></span><span class="small">score '+sc(hk)+'<br>class image: yes</span></div>'});
 return '<div class="fc"><div class="fb"><b>Previously missing headline products now added:</b> face bricks, concrete roof tiles, interior and exterior doors.</div></div>'+h}
XT.splice(3,0,['tpl','Templates'],['cat','Catalogue']);
var xOpen3=xOpen;xOpen=function(t){if(t==='tpl'||t==='cat'){X.tab=t;miscOpen('<h2 style="font-size:24px">Services and projects</h2>'+xTabs(t)+(t==='tpl'?xTpl():xCat()));return}xOpen3(t)};
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-x]');if(!b)return;var a=b.dataset.x,v=b.dataset.v;
 if(a==='tsel'){TS.id=v;xOpen('tpl')}
 else if(a==='ttog'&&b.type==='checkbox'){var k=v.split('_'),t=tCur(),key=k[0]==='R'?t.id+k[1]:t.id+'o'+k[1];if(k[0]==='R')TS.off[key]=!b.checked;else TS.off[key]=b.checked;xOpen('tpl')}
 else if(a==='tlab'&&b.type==='checkbox'){TS.lab=b.checked;xOpen('tpl')}
 else if(a==='tadd'){var c=tCalc();S.pac.push({id:S.seq++,cid:'t-'+c.t.id,title:c.t.n+' template',kind:'Full Suite',comps:[{key:'single',q:c.q}],labour:TS.lab,fixedLab:true,labOpt:false,single:true});renderHead();toast('Template added to PAC')}});
document.addEventListener('change',function(e){var b=e.target;if(b.dataset&&b.dataset.x==='tdim'){TS.d[b.dataset.v]=Math.max(1,+b.value||1);xOpen('tpl')}});
