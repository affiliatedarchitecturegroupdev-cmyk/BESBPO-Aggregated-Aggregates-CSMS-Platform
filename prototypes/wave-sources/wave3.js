/* ===== WAVE 3 ===== */
var X={tab:'turnkey',slide:0,qval:150000,qsel:{design:1,appr:1,cont:1,lab:1},qsent:false,qfile:null,view:'admin',
 proj:{name:'Garage, Durban',ref:'A-1042',phase:2,
  phases:[['Design','Plans drawn and approved',[['Site measure and brief',1],['Draft drawings',1],['Council approval submitted',1]]],
   ['Finance','Nedbank application and funding',[['Application submitted',1],['Offer accepted',1],['Funds received by Aggregated Aggregates',1]]],
   ['Materials','Order, confirm stock, deliver',[['Supplier stock confirmed',1],['Supplier paid within 24h',0],['Delivered to site',0]]],
   ['Build','Appointed builder on site',[['Builder appointed',0],['Foundations and walls',0],['Roof and finishes',0]]],
   ['Handover','Inspection and sign-off',[['Final inspection',0],['Snag list cleared',0],['Handover pack issued',0]]]],
  budget:[['Materials',120000],['Labour (35%)',42000],['Design and project management',12000],['Approvals',3000],['Contingency',9000]],
  updates:[['Mon','Foundations marked out and inspected.'],['Wed','Cement and bricks confirmed by supplier.']],
  pays:[['Supplier: bricks and cement',38450,'Paid by EFT, ref A-1042-S1'],['Council fees',3000,'Paid on your behalf']],
  docs:['Approved plans.pdf','Signed building contract (JBCC).pdf','Nedbank offer summary.pdf','Supplier agreement summary.pdf'],
  msgs:[['Site manager','Bricks are on site. Walls start Monday.']]},
 jobs:[{id:1,t:'Replace geyser',town:'Umhlanga',b:6500,open:1,acc:null,bids:[['Bellwether SWE Plumbers',6200,'2 days'],['Coastal Plumbing Co',5900,'3 days'],['Quick Flow',6900,'1 day']]}],
 jobseq:2,instView:0,
 plans:[['Pool care','Weekly clean and chemicals','R650 / month'],['Drain care','Annual jetting and camera check','R1 400 / year'],['Roof inspection','Yearly check and gutter clear','R950 / year'],['Painting refresh','External wash and touch-up','R2 200 / quarter'],['Lawn and garden','Garlaws, monthly or quarterly','R480 / month'],['Electrical and solar check','Test, thermal scan, report','R1 100 / year']],
 psub:{}};
var XT=[['turnkey','Turnkey'],['quote','Quote'],['proj','Project'],['mkt','Small works'],['plans','Plans']];
function xTabs(c){return '<div class="row" style="gap:6px;flex-wrap:wrap;margin:8px 0">'+XT.map(function(t){return '<button class="tab'+(t[0]===c?' on':'')+'" style="min-height:36px" data-x="open" data-v="'+t[0]+'">'+t[1]+'</button>'}).join('')+'</div>'}
function xOpen(t){X.tab=t;var h;
 if(t==='turnkey')h=xTurn();else if(t==='quote')h=xQuote();else if(t==='proj')h=xProj();else if(t==='mkt')h=xMkt();else h=xPlans();
 miscOpen('<h2 style="font-size:24px">Services and projects</h2>'+xTabs(t)+h)}
var SLD=[['Why a managed project','One team designs, funds, supplies and builds. You deal with one party instead of five.','Prototype copy. Real customer stories to be added once available.'],
 ['What can go wrong alone','Typical risks: deposits paid before work, unclear scope, missing materials, no one accountable.','Illustrative scenarios only. These are not statistics.'],
 ['Five stages','Design, Finance, Materials, Build, Handover. You see each stage and its tasks in your project portal.','Each stage has a sign-off.'],
 ['Locked-in services','Your loan funds land with Aggregated Aggregates. Only Aggregated Aggregates pays suppliers and appointed contractors.','You never hand a contractor a deposit.'],
 ['Proper contracts','Building work runs on a recognised contract form (JBCC, GCC, NEC or FIDIC as fits the size).','Your lawyer can review before you sign.'],
 ['Case studies','Placeholder: before and after, cost, time taken. To be filled with real projects and permission.','Research task 27.4 feeds this slide.'],
 ['Next step','Build a quote, or start a project from a template in the feed.','Open the Quote tab.']];
function xTurn(){var s=SLD[X.slide];return '<div class="fc"><div class="fb"><span class="tag">'+(X.slide+1)+' of '+SLD.length+'</span><h3 style="font-size:22px">'+esc(s[0])+'</h3><p>'+esc(s[1])+'</p><div class="small">'+esc(s[2])+'</div></div></div><div class="row" style="gap:8px;margin-top:8px"><button class="hbtn" data-x="slide" data-v="-1">Back</button><button class="hbtn" data-x="slide" data-v="1">Next</button></div>'}
function xQuote(){var v=X.qval,rows=[['design','Design and project management',.05,.22],['appr','Approvals and council',.01,.05],['cont','Contingency',.05,.15],['lab','Labour at 35% of materials',.35,.35]],lo=0,hi=0,h='<p class="small">Enter your materials estimate. Ranges are prototype rules from the blueprint.</p><label class="small">Materials estimate (R)</label><input id="qv" type="number" value="'+v+'" data-x="qval" style="width:100%;min-height:44px;margin:4px 0 8px">';
 rows.forEach(function(r){var on=X.qsel[r[0]],a=v*r[2],b=v*r[3];if(on){lo+=a;hi+=b}h+='<label class="row" style="gap:8px;margin:6px 0"><input type="checkbox" data-x="qsel" data-v="'+r[0]+'"'+(on?' checked':'')+'><span style="flex:1">'+r[1]+'</span><b>'+(r[2]===r[3]?moneyR(a):moneyR(a)+' to '+moneyR(b))+'</b></label>'});
 h+='<div class="fc"><div class="fb"><div class="small">Services total</div><h3>'+moneyR(lo)+' to '+moneyR(hi)+'</h3><div class="small">With materials: '+moneyR(v+lo)+' to '+moneyR(v+hi)+'. Credit limit R400 000.</div></div></div>';
 h+='<div class="row" style="gap:8px;margin:8px 0"><button class="hbtn" data-x="qsend">Send to sales team</button></div>'+(X.qsent?'<div class="small">Sent. A sales agent will call within one working day (prototype).</div>':'');
 h+='<h3 style="margin-top:14px">Upload a quotation</h3><p class="small">Upload a supplier or builder quotation (PDF). The prototype simulates reading it.</p><input type="file" id="qf" data-x="qfile" accept=".pdf,image/*">';
 if(X.qfile)h+='<div class="fc"><div class="fb"><div class="small">Read from '+esc(X.qfile)+' (simulated)</div><div>IBR roof sheet x 30<br>Roof purlin x 12<br>Roof screws x 3</div><button class="hbtn" data-x="qadd">Add lines to PAC</button></div></div>';return h}
function xBar(){var p=X.proj;return '<div class="small">'+esc(p.name)+' ('+p.ref+')</div><div class="row" style="gap:4px;margin:6px 0">'+p.phases.map(function(f,i){return '<div style="flex:1;height:8px;background:'+(i<p.phase?'#2F6B4F':i===p.phase?'#C08A34':'#ccc')+'"></div>'}).join('')+'</div>'}
function xProj(){var p=X.proj,h='<div class="row" style="gap:6px"><button class="tab'+(X.view==='admin'?' on':'')+'" data-x="view" data-v="admin">Admin view</button><button class="tab'+(X.view==='client'?' on':'')+'" data-x="view" data-v="client">Client view (read only)</button></div><p class="small">Both views read the same project data. Change something in Admin, then switch.</p>'+xBar(),ad=X.view==='admin';
 p.phases.forEach(function(f,i){h+='<div class="fc"><div class="fb"><b>'+(i+1)+'. '+f[0]+'</b>'+(i===p.phase?' <span class="tag">NOW</span>':'')+'<div class="small">'+f[1]+'</div>';
  f[2].forEach(function(t,j){h+='<label class="row" style="gap:8px;margin:4px 0"><input type="checkbox" data-x="task" data-v="'+i+'_'+j+'"'+(t[1]?' checked':'')+(ad?'':' disabled')+'>'+esc(t[0])+'</label>'});h+='</div></div>'});
 if(ad)h+='<div class="row" style="gap:8px;flex-wrap:wrap"><button class="hbtn" data-x="adv">Advance phase</button><button class="hbtn" data-x="post">Post site update</button><button class="hbtn" data-x="pay">Record supplier payment</button></div><p class="small">Supplier payments need a second approver (two-person rule).</p>';
 h+='<h3 style="margin-top:12px">Budget before work</h3>';var t=0;p.budget.forEach(function(b){t+=b[1];h+='<div class="row" style="justify-content:space-between"><span>'+b[0]+'</span><b>'+moneyR(b[1])+'</b></div>'});h+='<div class="row" style="justify-content:space-between;border-top:1px solid #999;margin-top:4px"><b>Total</b><b>'+moneyR(t)+'</b></div>';
 h+='<h3 style="margin-top:12px">Paid on your behalf</h3>';p.pays.forEach(function(y){h+='<div class="small"><b>'+moneyR(y[1])+'</b> '+esc(y[0])+'. '+esc(y[2])+'</div>'});
 h+='<h3 style="margin-top:12px">Site updates</h3>';p.updates.forEach(function(u){h+='<div class="small"><b>'+u[0]+'</b> '+esc(u[1])+'</div>'});
 h+='<h3 style="margin-top:12px">Documents</h3>';p.docs.forEach(function(d){h+='<div class="small">'+esc(d)+'</div>'});
 h+='<h3 style="margin-top:12px">Messages</h3>';p.msgs.forEach(function(m){h+='<div class="small"><b>'+esc(m[0])+':</b> '+esc(m[1])+'</div>'});
 h+='<div class="row" style="gap:8px;margin-top:6px"><input id="msgi" placeholder="Write a message" style="flex:1;min-height:44px"><button class="hbtn" data-x="msg">Send</button></div>';return h}
function xMkt(){var h='<div class="row" style="gap:6px"><button class="tab'+(!X.instView?' on':'')+'" data-x="inst" data-v="0">Client</button><button class="tab'+(X.instView?' on':'')+'" data-x="inst" data-v="1">Installer</button></div>';
 if(!X.instView){h+='<h3 style="margin-top:10px">Post a job</h3><select id="jt" style="width:100%;min-height:44px"><option>Replace geyser</option><option>Fix leaking roof</option><option>Paint two rooms</option><option>Install gate motor</option><option>Tile a bathroom floor</option></select><input id="jb" type="number" value="5000" style="width:100%;min-height:44px;margin:6px 0"><button class="hbtn" data-x="jpost">Post job (budget in R)</button>';
  X.jobs.forEach(function(j){h+='<div class="fc"><div class="fb"><b>'+esc(j.t)+'</b> <span class="tag">'+(j.open?'OPEN':'AWARDED')+'</span><div class="small">'+esc(j.town)+'. Budget '+moneyR(j.b)+'</div>';
   j.bids.forEach(function(b,i){h+='<div class="row" style="justify-content:space-between;gap:6px;margin:4px 0"><span>'+esc(b[0])+'<br><span class="small">'+moneyR(b[1])+', '+b[2]+'</span></span>'+(j.open?'<button class="hbtn" data-x="acc" data-v="'+j.id+'_'+i+'">Accept</button>':(j.acc===i?'<b>Chosen</b>':''))+'</div>'});
   if(!j.open)h+='<div class="small">Payment runs through Aggregated Aggregates. The installer is paid after your sign-off.</div>';h+='</div></div>'})}
 else{h+='<p class="small">Installer view. Place a bid on open jobs.</p>';X.jobs.filter(function(j){return j.open}).forEach(function(j){h+='<div class="fc"><div class="fb"><b>'+esc(j.t)+'</b><div class="small">'+esc(j.town)+'. Budget '+moneyR(j.b)+'</div><div class="row" style="gap:6px"><input id="bp'+j.id+'" type="number" placeholder="Your price" style="flex:1;min-height:44px"><button class="hbtn" data-x="bid" data-v="'+j.id+'">Place bid</button></div></div></div>'})}
 return h}
function xPlans(){var h='<p class="small">Sample prices only. Final prices are set with each service partner.</p>';
 X.plans.forEach(function(p,i){var s=X.psub[i];h+='<div class="fc"><div class="fb"><b>'+esc(p[0])+'</b> '+(s?'<span class="tag">'+s.toUpperCase()+'</span>':'')+'<div class="small">'+esc(p[1])+'</div><div>'+esc(p[2])+'</div><div class="row" style="gap:6px;margin-top:6px">'+(!s?'<button class="hbtn" data-x="sub" data-v="'+i+'_active">Subscribe</button>':'<button class="hbtn" data-x="sub" data-v="'+i+'_'+(s==='active'?'paused':'active')+'">'+(s==='active'?'Pause':'Resume')+'</button><button class="hbtn" data-x="sub" data-v="'+i+'_">Cancel</button>')+'</div></div></div>'});return h}
document.addEventListener('click',function(e){var q=e.target.closest&&e.target.closest('[data-a="quote"]');if(q){e.stopImmediatePropagation();e.preventDefault();X.tab='quote';xOpen('quote')}},true);
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-x]');if(!b||b.tagName==='INPUT'&&b.type!=='checkbox')return;var a=b.dataset.x,v=b.dataset.v,p=X.proj;
 if(b.type==='checkbox'&&a==='task'){var k=v.split('_');p.phases[+k[0]][2][+k[1]][1]=b.checked?1:0;return}
 if(b.type==='checkbox'&&a==='qsel'){X.qsel[v]=b.checked?1:0;xOpen('quote');return}
 e.preventDefault();
 if(a==='open'){xOpen(v);return}
 if(a==='slide'){X.slide=Math.max(0,Math.min(SLD.length-1,X.slide+ +v));xOpen('turnkey');return}
 if(a==='qsend'){X.qsent=true;xOpen('quote');toast('Quote request sent (prototype)');return}
 if(a==='qadd'){S.pac.push(prodLine('ibr',30),prodLine('timber',12),prodLine('screws',3));renderHead();toast('3 lines added to PAC');return}
 if(a==='view'){X.view=v;xOpen('proj');return}
 if(a==='adv'){if(p.phase<4)p.phase++;p.msgs.push(['Aggregated Aggregates','Your project moved to '+p.phases[p.phase][0]+'.']);xOpen('proj');toast('Phase advanced. Client notified.');return}
 if(a==='post'){p.updates.unshift(['Today','Walls at 1.2 m. Lintels delivered.']);xOpen('proj');return}
 if(a==='pay'){p.pays.unshift(['Supplier: roof sheets',24800,'Prepared by finance, approved by manager']);xOpen('proj');toast('Payment recorded with second approval');return}
 if(a==='msg'){var m=$('msgi');if(m&&m.value){p.msgs.push([X.view==='admin'?'Site manager':'You',m.value]);xOpen('proj')}return}
 if(a==='inst'){X.instView=+v;xOpen('mkt');return}
 if(a==='jpost'){var t=$('jt').value,bu=+$('jb').value||5000;X.jobs.unshift({id:X.jobseq++,t:t,town:S.town,b:bu,open:1,acc:null,bids:[['Verified installer A',Math.round(bu*.95),'3 days'],['Verified installer B',Math.round(bu*1.05),'2 days']]});xOpen('mkt');return}
 if(a==='acc'){var k2=v.split('_'),j=X.jobs.filter(function(z){return z.id==+k2[0]})[0];j.open=0;j.acc=+k2[1];xOpen('mkt');toast('Bid accepted');return}
 if(a==='bid'){var inp=$('bp'+v),j2=X.jobs.filter(function(z){return z.id==+v})[0];if(inp&&+inp.value){j2.bids.push(['You (installer)',+inp.value,'4 days']);toast('Bid placed. Client sees it now.');xOpen('mkt')}return}
 if(a==='sub'){var k3=v.split('_');if(k3[1])X.psub[k3[0]]=k3[1];else delete X.psub[k3[0]];xOpen('plans');return}
});
document.addEventListener('change',function(e){var b=e.target;if(!b.dataset)return;if(b.dataset.x==='qval'){X.qval=Math.max(0,+b.value||0);xOpen('quote')}if(b.dataset.x==='qfile'&&b.files&&b.files[0]){X.qfile=b.files[0].name;xOpen('quote')}});
