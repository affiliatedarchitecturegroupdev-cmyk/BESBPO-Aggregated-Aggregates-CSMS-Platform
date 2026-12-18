
/* ===== Wave 9: ecosystem footer, social icons, chat bubble, all terms 6-72, merchandising rails ===== */
S.set.term=36;
var ECO9=[['Aggregated Aggregates','Company website','aggregated.besbpo.co.za'],['Core storefront','Cash, EFT and card','aaggregates.store'],['Cash on Delivery','Cash on Delivery platform','cod.aggregated.besbpo.co.za'],['Direct Desk','Direct Desk','direct.aggregated.besbpo.co.za'],['Escrow','Escrow payment platform','escrow.aggregated.besbpo.co.za']];
/* Account links are set by the admin console in production; empty means not set yet. */
var SOC9=[['Facebook',''],['Instagram',''],['X',''],['LinkedIn',''],['TikTok',''],['YouTube',''],['WhatsApp','https://wa.me/27683676276'],['Behance','']];
function soc9svg(n){var a='width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
 var m={Facebook:'<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v7h4v-7h3l1-4h-4V8z"/>',
 Instagram:'<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".8" fill="currentColor"/>',
 X:'<path d="M4 4l16 16M20 4L4 20"/>',
 LinkedIn:'<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 10.5V16M8 7.8v.1M11.5 16v-5.5M11.5 13c0-1.6 1-2.6 2.4-2.6s2.1 1 2.1 2.6V16"/>',
 TikTok:'<path d="M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5M14 4c.3 2.3 1.8 3.8 4 4"/>',
 YouTube:'<rect x="3" y="6" width="18" height="12" rx="4"/><path d="M10.5 9.5v5l4.2-2.5z" fill="currentColor"/>',
 WhatsApp:'<path d="M4 20l1.2-4A8 8 0 1 1 8 18.8z"/><path d="M9 8.5c0 3.2 2.5 5.7 5.7 5.7l1.1-1.3-2-1-.8.7c-.8-.4-1.5-1.1-1.9-1.9l.7-.8-1-2z"/>',
 Behance:'<path d="M4 7h5a2.2 2.2 0 0 1 0 4.4H4zM4 11.4h5.5a2.3 2.3 0 0 1 0 4.6H4zM14 7h6M14 13.5h6c0-2-1.2-3-3-3s-3 1.2-3 3.2 1.2 3.3 3 3.3c1.2 0 2-.4 2.6-1.2"/>'};
 return '<svg '+a+'>'+(m[n]||'')+'</svg>'}
function foot9(){var f=$('footBtn');if(!f||$('eco9'))return;var bar=f.parentNode;
 var h='<section id="eco9" style="background:var(--basalt);color:#D9D4CB;padding:24px 20px 8px"><div style="max-width:1100px;margin:0 auto"><div class="mono small" style="letter-spacing:.08em;color:#B8B2A8">THE AGGREGATED AGGREGATES ECOSYSTEM</div><div class="eco9g">'+
 ECO9.map(function(x){return '<a class="eco9a" href="https://'+x[2]+'" target="_blank" rel="noopener"><b>'+esc(x[0])+'</b><span>'+esc(x[1])+'</span><span class="mono">'+esc(x[2])+' ↗</span></a>'}).join('')+'</div>'+
 '<div class="mono small" style="letter-spacing:.08em;color:#B8B2A8;margin-top:20px">FOLLOW US</div><div class="row" style="gap:10px;flex-wrap:wrap;margin:8px 0 16px">'+
 SOC9.map(function(s){return s[1]?'<a class="soc9" href="'+s[1]+'" target="_blank" rel="noopener" aria-label="'+s[0]+'" title="'+s[0]+'">'+soc9svg(s[0])+'</a>':'<button class="soc9" data-m9="soc" data-v="'+s[0]+'" aria-label="'+s[0]+'" title="'+s[0]+'">'+soc9svg(s[0])+'</button>'}).join('')+'</div></div></section>';
 bar.insertAdjacentHTML('beforebegin',h);
 var ft=$('footer');if(ft)ft.innerHTML=ft.innerHTML.replace(/Follow us:[^<]*<br>/,'')}
/* chat bubble */
(function(){var b=$('chatBtn');if(b){b.className='bub9';b.setAttribute('aria-label','Ask the assistant');b.title='Ask the assistant';b.innerHTML='<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1.3-4.2A8 8 0 1 1 8.2 18.8z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01" stroke-width="2.6"/></svg><i class="dot9" id="dot9"></i>'}
 var st=document.createElement('style');st.textContent=
 '.bub9{width:56px;height:56px;border-radius:50%;background:var(--seam);color:#F2EFE9;border:2px solid #F2EFE9;display:flex;align-items:center;justify-content:center;position:relative;cursor:pointer;padding:0;box-shadow:0 2px 8px rgba(28,27,26,.25)}.bub9 .dot9{position:absolute;top:2px;right:2px;width:12px;height:12px;border-radius:50%;background:var(--ok,#2E7D4F);border:2px solid #F2EFE9}.bub9.seen .dot9{display:none}'+
 '.chat{display:flex;flex-direction:column;align-items:flex-start}'+
 '.eco9g{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-top:10px}.eco9a{display:flex;flex-direction:column;gap:2px;border:1px solid #3a3835;border-radius:8px;padding:12px;color:#F2EFE9;text-decoration:none;min-height:44px}.eco9a:hover,.eco9a:focus-visible{border-color:#C08A34}.eco9a span{font-size:13px;color:#D9D4CB}.eco9a .mono{font-size:12px;color:#B8B2A8;word-break:break-all}'+
 '.soc9{width:44px;height:44px;border-radius:50%;border:1px solid #3a3835;background:transparent;color:#F2EFE9;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;text-decoration:none;padding:0}.soc9:hover,.soc9:focus-visible{border-color:#C08A34}'+
 '.rail9h{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin:20px 0 8px}.rail9h h3{font-size:20px;line-height:24px}.rail9{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x proximity;padding-bottom:8px;-webkit-overflow-scrolling:touch}.mc9{flex:0 0 214px;scroll-snap-align:start;background:#fff;border:1px solid var(--line);border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:6px;overflow:hidden}.mc9 .ti{font-weight:600;line-height:20px}'+
 '@media (max-width:760px){body{padding-bottom:150px}.chat{position:fixed!important;left:auto!important;right:14px!important;bottom:76px!important;align-items:flex-end}body:has(#fabPac:not(.empty)) .chat{bottom:132px!important}}';document.head.appendChild(st)})();
/* merchandising rails */
var B9=5000,R9=[];
function rec9(t,id){R9=R9.filter(function(x){return x[0]!==t||x[1]!==id});R9.unshift([t,id]);R9=R9.slice(0,8)}
var oc9=openCard;openCard=function(id){rec9('c',id);oc9(id)};
var ss9=specSheet;specSheet=function(pid){rec9('p',pid);ss9(pid)};
function mcCard9(c){var e=cardEstimate(c),m=instalment(e.total,S.set.term);return '<div class="mc9"><span class="tag">'+esc(c.kind||'Bundle')+'</span><div class="ti">'+esc(c.title)+'</div><div class="small">'+esc(c.blurb)+'</div><div class="money">about '+moneyR(m)+' <span class="small">/ month</span></div><button class="btn-ghost" style="min-height:40px" data-m9="card" data-v="'+c.id+'">View</button></div>'}
function mcProd9(pid){var p=P[pid],m=instalment(unitPrice(pid)*p.step*1.08,S.set.term);return '<div class="mc9">'+clsImg(p.cls)+'<div class="ti">'+esc(p.n)+'</div><div class="mono small">'+esc(p.spec.split(' · ')[0])+'</div><div class="money">'+money(unitPrice(pid))+' <span class="small">per '+p.u+'</span></div><button class="btn-ghost" style="min-height:40px" data-s8="open" data-v="'+pid+'">Specs and details</button></div>'}
function rail9(t,sub,items,more){return items.length?'<div class="rail9h"><h3>'+t+'</h3>'+(sub?'<span class="small">'+sub+'</span>':'')+'</div><div class="rail9">'+items.join('')+'</div>':''}
function m9(){var m=$('merch9');if(!m){m=document.createElement('div');m.id='merch9';$('feed').parentNode.insertBefore(m,$('feed'))}
 if(S.tab!=='all'||S.q){m.innerHTML='';return}
 var h='';
 h+=rail9('Shop by project','Start from a ready-made plan',TPLS.map(function(t){return '<div class="mc9"><div class="ti">'+esc(t.n)+'</div><div class="small">Quantities worked out for you, with what you usually forget.</div><button class="btn-ghost" style="min-height:40px" data-m9="tpl" data-v="'+t.id+'">Plan it</button></div>'}));
 var bud=[2500,5000,10000,20000],lim=CARDS.filter(function(c){return instalment(cardEstimate(c).total,S.set.term)<=B9});
 h+='<div class="rail9h"><h3>Projects by monthly budget</h3><span class="small">Estimates over '+S.set.term+' months</span></div><div class="row" style="flex-wrap:wrap;gap:8px;margin-bottom:8px">'+bud.map(function(b){return '<button class="tab'+(b===B9?' on':'')+'" style="min-height:40px" data-m9="bud" data-v="'+b+'">Under '+moneyR(b)+'</button>'}).join('')+'</div>'+
  (lim.length?'<div class="rail9">'+lim.slice(0,8).map(mcCard9).join('')+'</div>':'<div class="small">Nothing fits that monthly amount over '+S.set.term+' months. Try a longer term or a higher budget.</div>');
 h+=rail9('Best sellers','Most loved this month',CARDS.slice().sort(function(a,b){return b.hearts-a.hearts}).slice(0,6).map(mcCard9));
 var ks=Object.keys(P);h+=rail9('New arrivals','Added to the catalogue',ks.slice(-8).reverse().map(mcProd9));
 h+=rail9('Recently viewed','',R9.map(function(r){return r[0]==='c'?CARDS.filter(function(c){return c.id===r[1]})[0]:null}).filter(Boolean).map(mcCard9).concat(R9.filter(function(r){return r[0]==='p'}).map(function(r){return mcProd9(r[1])})));
 h+='<div class="rail9h"><h3>Other ways to shop with us</h3></div><div class="rail9">'+[['Cash on Delivery','Pay when your order arrives.','cod.aggregated.besbpo.co.za'],['Escrow payments','Funds held until you confirm.','escrow.aggregated.besbpo.co.za'],['Direct Desk','Speak to our team directly.','direct.aggregated.besbpo.co.za'],['Core storefront','Smaller purchases and other payment methods.','aaggregates.store']].map(function(x){return '<div class="mc9"><div class="ti">'+x[0]+'</div><div class="small">'+x[1]+'</div><a class="btn-ghost" style="min-height:40px;text-decoration:none;display:inline-flex;align-items:center" href="https://'+x[2]+'" target="_blank" rel="noopener">Visit ↗</a></div>'}).join('')+'</div>';
 m.innerHTML=h}
var rf9=renderFeed;renderFeed=function(){rf9();m9()};
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-m9]');if(!b)return;var a=b.dataset.m9,v=b.dataset.v;
 if(a==='bud'){B9=+v;m9()}else if(a==='card')openCard(v);else if(a==='tpl'){TS.id=v;xOpen('tpl')}
 else if(a==='soc')toast(v+' link not set yet. It is set in the admin console.')});
document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('#chatBtn')){var b=$('chatBtn');if(b)b.classList.add('seen')}});
/* all terms 6 to 72 months in the Nedbank offers step */
var nb9=nbHtml;nbHtml=function(k){var h=nb9(k);if(k.nb!=='offers')return h;var T=engine(S.pac).total,ts=[6,12,24,36,48,60,72],s='<div class="box"><b>Pick a term</b><div class="small" style="margin:4px 0 8px">Choose any term from 6 to 72 months. A shorter term costs less in total. A longer term lowers your monthly payment. Nedbank confirms which terms are open to you.</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'+ts.map(function(n){var m=instalment(T,n);return '<button class="'+(k.term===n?'btn-seam':'btn-ghost')+'" style="display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-height:64px;text-align:left" data-n6="term" data-v="'+n+'"><b>'+n+' months</b><span>'+moneyR(m)+' / month</span>'+(n===6?'<span class="small" style="color:inherit">Lowest total cost</span>':n===72?'<span class="small" style="color:inherit">Lowest monthly payment</span>':'')+'</button>'}).join('')+'</div><div class="small" style="margin-top:8px">'+k.term+' months: about '+moneyR(instalment(T,k.term)*k.term)+' repayable in total (estimate).</div></div>';
 var i=h.indexOf('<div class="box"><b>Pick a term</b>');if(i<0)return h;var j=h.indexOf('</div>',i)+6;return h.slice(0,i)+s+h.slice(j)};
foot9();renderFeed();
