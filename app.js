"use strict";
{
const $=i=>document.getElementById(i), esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const nf=n=>Math.round(n||0).toLocaleString('en-US'), ltr=t=>'\u2066'+t+'\u2069', pc=(x,d=0)=>isFinite(x)?ltr((x>0?'+':x<0?'−':'')+Math.abs(x*100).toFixed(d)+'%'):'—', p0=(x,d=1)=>(x*100).toFixed(d)+'%';
const num=v=>{const t=String(v).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d.]/g,'');return t===''?null:Math.round(+t)};
const id=c=>c.replace(/[^A-Za-z0-9]+/g,'_');
const LS={get(k,d){try{return JSON.parse(localStorage.getItem('tk27.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('tk27.'+k,JSON.stringify(v))}catch{}}};
const DEP=[['S','المبيعات'],['M','التسويق'],['F','المالية']];
const MON=['ك2','شباط','آذار','نيسان','أيار','حزيران','تموز','آب','أيلول','ت1','ت2','ك1'];
const REASON=['قرار الجلسة','اتفاق الأقسام','معلومة سوقية جديدة','طلبية أو مناقصة مؤكدة','طاقة إنتاج أو مواد','مخزون القناة','تغيير البونص أو النماذج','موعد إطلاق أو إيقاف','قرار إدارة'];
const CLS={talk:'يحتاج نقاش',ok:'متوافق',launch:'إطلاق',w3:'موجة 3',none:'بلا كمية'};
const BO={keep:'إبقاء',cut:'خفض',trial:'تجربة'};

let P=[],byId={},ready=false,ro=false,db=null,dl=null,live=false,bad='';
let srv={decisions:{},supply:{},log:{},meta:{}}, Q=LS.get('pend',{}), old=new Set(Object.keys(Q)), drafts=LS.get('drafts',{});
let ui={tab:'decide',sel:null,f:'open',g:'',lv:'g',s:'gap',q:'',form:'',...LS.get('ui',{})}, undo=null;

/* ---------- data access: server snapshot overlaid with writes that are not confirmed yet ---------- */
const col=c=>{const o={...srv[c]};for(const k in Q){const[a,b]=k.split('/');if(a===c){if(Q[k]===null)delete o[b];else o[b]=Q[k]}}return o};
let C={};let xstale=()=>{};const refresh=()=>{for(const c in srv)C[c]=col(c);xstale()};refresh();
const dec=p=>C.decisions[p.id]||{}, sess=()=>({g:10,cap:5,wk:0,date:'2026-12-22',who:'',caps:{},...C.meta.session});
const st=p=>dec(p).st||'open', curQ=p=>dec(p).st?dec(p).q:p.q, curS=p=>dec(p).st?dec(p).s:p.sm;
const frozen=()=>!!sess().frozen, locked=()=>ro||frozen();

let busy=false,wait=300;
function put(path,data){Q[path]=data;old.delete(path);LS.set('pend',Q);refresh();flush();status()}
async function flush(){
  if(busy||!live)return;busy=true;
  while(live&&Object.keys(Q).length){const l=Object.entries(Q).slice(0,200);
    try{await TK.save(l);for(const[k,v]of l)if(Q[k]===v)delete Q[k];LS.set('pend',Q);bad=''}
    catch(e){if(e.code!=='offline')bad='قاعدة البيانات رفضت الحفظ: أعد تحميل الصفحة';break}
    status()}
  busy=false;refresh();status()}
function status(){const n=Object.keys(Q).length,e=$('save');e.className=n&&(bad||!live)?'warn':'';
  e.textContent=ro?'عرض فقط':bad?bad+(n?` (${n} غير مرفوعة)`:''):!live?(n?`${n} محفوظة على هذا الجهاز فقط`:'جارٍ الاتصال بقاعدة البيانات'):n?`يحفظ… ${n}`:frozen()?'الخطة مجمّدة':'محفوظ أونلاين'}
const who=()=>LS.get('role','سلسلة التوريد');
let seq=0;
function log(t,p,extra){put('log/'+Date.now().toString(36)+(seq++).toString(36)+Math.random().toString(36).slice(2,5),{t,c:p?.c||'',n:p?.n||'',at:new Date().toISOString(),by:who(),...extra})}

/* ---------- planning rules ---------- */
const shareable=p=>p.w==null&&p.a6>0&&p.mk>0&&p.mg>0&&p.conf!=='منخفضة';
const share=(p,q)=>q/p.a6*p.mg/(p.mk*(1+sess().g/100));
const ceil=p=>shareable(p)?p.a6*Math.min(p.sh+sess().cap/100,1)*p.mk*(1+sess().g/100)/p.mg:null;
const deps=p=>DEP.map(([k])=>p[k]).filter(x=>x>0);
const gap=p=>{const v=[...deps(p),p.q].filter(x=>x>0);return v.length?Math.max(...v)-Math.min(...v):0};
function cls(p){if(p.w===3)return'w3';if(p.w!=null)return'launch';if(!p.q)return'none';
  return DEP.every(([k])=>p[k]&&Math.abs(p[k]/p.q-1)<=.15)&&!['cut','trial'].includes(p.bo?.k)?'ok':'talk'}
const smax=p=>p.w!=null?1:p.dom==='OTC'?.1:.3;
function alerts(p,q,s){const a=[],r=(t,x=1)=>a.push([x,t]),c=ceil(p),v=deps(p);
  if(c&&q>c*1.005)r(`فوق سقف السوق: الكمية تفترض حصة ${p0(share(p,q))} مقابل ${p0(p.sh)} اليوم. السقف ${nf(c)}.`);
  if(p.w==null&&p.a6&&q/p.a6-1>.3)r(`نمو ${pc(q/p.a6-1)} عن 2026، أعلى من حد 30%.`);
  if(p.ch>1.2&&q>Math.max(p.a6,p.b)*1.005)r(`المبيع الداخلي ${p.ch.toFixed(1)} ضعف سحب السوق: النمو هنا قد يتراكم كمخزون عند القناة.`);
  if(p.w==null&&q<Math.min(p.a6,p.b)*.98)r(`أقل من المبيع المثبت (${nf(Math.min(p.a6,p.b))}): خطر نقص بالسوق.`);
  if(s>0&&q>0&&s/q>smax(p))r(`النماذج ${p0(s/q,0)} من كمية المبيع، والحد الاسترشادي ${p0(smax(p),0)}.`,s/q>.5?1:0);
  if(v.length>1&&Math.max(...v)/Math.min(...v)>1.3)r(`الأقسام مختلفة: من ${nf(Math.min(...v))} إلى ${nf(Math.max(...v))}.`,0);
  if(p.a6&&p.p6/p.a6>1.2)r(`خطة 2026 زادت عن الفعلي ${pc(p.p6/p.a6-1)}.`,0);
  if(p.conf==='منخفضة')r('مطابقة السوق منخفضة الثقة: لا تُبنَ الكمية على الحصة وحدها.',0);
  for(const n of p.nt)if(!n.startsWith('خطة 2026'))r(n+'.',0);
  return a.sort((x,y)=>y[0]-x[0])}
function totals(){let q=0,a=0,pr=0,ok=0,df=0,s=0;for(const p of P){q+=curQ(p);a+=p.a6;pr+=p.q;s+=curS(p);const t=st(p);if(t==='ok')ok++;if(t==='defer')df++}return{q,a,pr,ok,df,s,open:P.length-ok-df}}

/* ---------- top strip and list ---------- */
function top(){const t=totals(),n=P.length,d=t.q-t.pr;
  $('tq').textContent=nf(t.q);$('tg').textContent=`${pc(t.q/t.a-1,1)} عن 2026`+(d?`، ${ltr((d>0?'+':'−')+nf(Math.abs(d)))} عن المقترح`:'، مطابقة للمقترح');
  $('pt').innerHTML=`<i style="width:${t.ok/n*100}%;background:var(--ink)"></i><i style="width:${t.df/n*100}%;background:var(--red)"></i>`;
  $('pk').innerHTML=`<span><b>${t.ok}</b> معتمد</span><span class="red"><b>${t.df}</b> مؤجل</span><span><b>${t.open}</b> بانتظار القرار</span><span class="x mute">${P.filter(p=>dec(p).tx).length} محوّل للإنتاج</span><span>التصدير المعتمد <b>${nf(sumOf(P,p=>xp(p).q))}</b></span>`}
const FIL={open:p=>st(p)==='open',talk:p=>st(p)==='open'&&p.k==='talk',ok:p=>st(p)==='open'&&p.k==='ok',launch:p=>st(p)==='open'&&p.k==='launch',w3:p=>st(p)==='open'&&p.k==='w3',none:p=>st(p)==='open'&&p.k==='none',done:p=>st(p)==='ok',defer:p=>st(p)==='defer',all:()=>true};
const FN={open:'المتبقي',...CLS,done:'معتمد',defer:'مؤجل',all:'الكل'};
function rows(){const t=ui.q.trim().toLowerCase();let r=P.filter(p=>t?(p.n+' '+p.c+' '+p.mol).toLowerCase().includes(t):p.g===ui.g&&FIL[ui.f](p));
  return r.sort(ui.s==='q'?(a,b)=>curQ(b)-curQ(a):ui.s==='n'?(a,b)=>a.n.localeCompare(b.n):(a,b)=>gap(b)-gap(a))}
let shown=[],GR=[];
const inG=g=>P.filter(p=>p.g===g), sumOf=(l,f)=>l.reduce((a,p)=>a+f(p),0);
const gid=g=>{let h=5381;for(const c of g)h=(h*33^c.codePointAt(0))>>>0;return'g_'+h.toString(36)}, gdoc=g=>C.meta[gid(g)]||{};
function glist(){$('gh').innerHTML='<b>اختر الزمرة للنقاش</b>';$('chips').hidden=true;$('sort').hidden=true;$('bulk').hidden=true;
  $('list').innerHTML=GR.map(g=>{const l=inG(g),o=l.filter(p=>st(p)==='open').length,q=sumOf(l,curQ),a=sumOf(l,p=>p.a6);return`<button data-g="${esc(g)}"><span class="dot ${o?'':'ok'}">${o?'':'✓'}</span><span class="n ar">${esc(g)}</span><span class="q">${nf(q)}</span><span></span><small>${o?`محسوم ${l.length-o} من ${l.length}`:`اكتملت، ${l.length} مستحضراً`}</small><small>${pc(a?q/a-1:NaN)}</small></button>`}).join('')}
function list(){shown=rows();if(!ui.g&&!ui.q.trim())return glist();
  $('gh').innerHTML=ui.g?`<button id="allg">→ كل الزمر</button><button id="gopen" title="عرض الزمرة كمجموعة"><b>${esc(ui.g)}</b></button>`:'<b>نتائج البحث بكل الزمر</b>';$('chips').hidden=!!ui.q.trim();$('sort').hidden=false;const G=inG(ui.g);
  $('chips').innerHTML=Object.keys(FN).filter(k=>k===ui.f||k==='open'||k==='all'||G.some(FIL[k])).map(k=>`<button data-f="${k}" aria-pressed="${!ui.q&&ui.f===k}">${FN[k]} (${G.filter(FIL[k]).length})</button>`).join('');
  $('list').innerHTML=shown.map(p=>{const s=st(p),r=alerts(p,curQ(p),curS(p)).filter(a=>a[0]).length;
    return`<button data-id="${p.id}" aria-current="${ui.lv==='p'&&p.id===ui.sel}"><span class="dot ${s}">${s==='ok'?'✓':''}</span><span class="n">${esc(p.n)}</span><span class="q">${nf(curQ(p))}</span><span></span><small>${ui.q.trim()?esc(p.g):p.k==='talk'||st(p)!=='open'?esc(p.f):`${esc(p.f)}، ${CLS[p.k]}`}</small><small class="${r?'red':''}">${r?(r===1?'تنبيه':r===2?'تنبيهان':r+' تنبيهات'):pc(p.a6?curQ(p)/p.a6-1:NaN)}</small></button>`}).join('')||`<p style="padding:20px" class="mute">${ui.q?'لا نتائج لهذا البحث.':'لا يوجد مستحضر بهذا التصنيف في الزمرة.'}</p>`;
  const b=$('bulk'),m={ok:`اعتماد ${shown.length} متوافقاً كما هو`,none:`تثبيت ${shown.length} بلا كمية`,w3:`تأجيل ${shown.length} لمراجعة آذار`}[ui.f];
  b.hidden=!m||!shown.length||ui.q||locked();b.textContent=m||''}

/* ---------- decision panel ---------- */
const base=p=>({q:p.q,s:p.sm,b:p.bo?p.bo.k:'keep',why:'',note:'',dep:{},depn:{},owner:'',due:p.w===3?'2027-03-31':'2026-12-30'});
const pick=d=>{const o={};for(const k of['q','s','b','bt','bq','why','note','dep','depn','owner','due'])if(d[k]!==undefined)o[k]=d[k];return structuredClone(o)};
const work=p=>{const d={...base(p),...pick(dec(p)),...(drafts[p.id]||{})};if(d.bt===undefined)d.bt=d.b==='cut'&&p.bo?p.bo.to:p.of||'';if(d.bq===undefined)d.bq=null;return d};
const offer=t=>{const m=String(t||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s/g,'').match(/^(\d+(?:\.\d+)?)\+(\d+(?:\.\d+)?)$/);return m&&+m[1]>0?[+m[1],+m[2]]:null};
const bon=(d,q)=>{const o=offer(d.bt),c=o&&o[1]?Math.min(d.bq??q,q):0;return{t:o&&o[1]?d.bt:'',c,f:o?Math.round(c*o[1]/(o[0]+o[1])):0}};
const curB=p=>{const d=dec(p).st?{...work(p),...pick(dec(p))}:base0(p);if(d.bt===undefined)d.bt=d.b==='cut'&&p.bo?p.bo.to:p.of||'';return bon(d,curQ(p))}, base0=p=>({b:p.bo?p.bo.k:'keep'});
function bline(p){const d=work(p),q=d.q||0,b=bon(d,q),e=$('bl');if(!e)return;const over=d.bq!=null&&d.bq>q;e.className='sm'+(over?' red':'');e.textContent=!b.t?'لا يوجد بونص على هذا المستحضر.':`${over?'الكمية المشمولة أكبر من الكمية النهائية، فاحتُسبت كلها. ':''}${b.t} على ${nf(b.c)} وحدة${q?` (${p0(b.c/q,0)} من الكمية)`:''}: منها ${nf(b.f)} مجانية، والباقي ${nf(q-b.c)} بلا بونص.`;
  $('panel').querySelectorAll('[data-bt]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.bt===(b.t||'')))}
function edit(p,ch){drafts[p.id]={...(drafts[p.id]||{}),...ch};LS.set('drafts',drafts)}
const sel=()=>byId[ui.sel];
const BM={ok:n=>`اعتماد ${n} متوافقاً كما هو`,none:n=>`تثبيت ${n} بلا كمية`,w3:n=>`تأجيل ${n} لمراجعة آذار`};
const SRC=[['فعلي 2026',p=>p.a6],['المبيعات',p=>p.S||0],['التسويق',p=>p.M||0],['المالية',p=>p.F||0],['المقترح',p=>p.q],['القرار الحالي',curQ]];
function gapline(g){const t=gdoc(g).target;if(!t)return'';const d=sumOf(inG(g),curQ)-t;return Math.abs(d)<1?'مطابق للرقم المتفق عليه للزمرة':`${d>0?'فوق':'تحت'} الرقم المتفق عليه للزمرة بـ ${nf(Math.abs(d))}`}
/* multi-select inside a group: by ingredient, by brand, or row by row */
const ing=p=>[...new Set(p.mol.replace(/\(.*?\)/g,'').replace(/±/g,'+').split('+').map(x=>x.replace(/\s[\d./\s]+$/,'').trim()).map(x=>x==='HCT'?'HYDROCHLOROTHIAZIDE':x).filter(Boolean))];
const brand=p=>p.n.replace(/[\s(]*\(?\d.*$/,'').replace(/\(.*$/,'').trim();
const picked=()=>(ui.pick||[]).map(i=>byId[i]).filter(p=>p&&p.g===ui.g);
const fams=(l,f)=>{const m={};for(const p of l)for(const k of[f(p)].flat())(m[k]??=[]).push(p);return Object.entries(m).filter(x=>x[1].length>1&&x[1].length<l.length).sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]))};
const cap1=t=>t.charAt(0)+t.slice(1).toLowerCase();
function pickbar(l){const S=new Set(ui.pick||[]),row=(t,k,f,show)=>{const F=fams(l,f);return F.length?`<div class="fam"><span>${t}</span><div class="seg">${F.map(([n,x])=>`<button data-fam="${k}:${esc(n)}" aria-pressed="${x.every(p=>S.has(p.id))}"><span class="en">${esc(show(n))}</span> (${x.length})</button>`).join('')}</div></div>`:''};
  return`<div class="stk" id="pb" style="margin-top:8px">${row('المادة','i',ing,cap1)}${row('الاسم','b',brand,x=>x)}</div>`}
const pickbtn=()=>{const n=picked().length;return n?`<button id="board" class="main">عرض المحدد (${n}) بلوحة واحدة</button><button id="nopick">إلغاء التحديد</button>`:'<span class="mute">اختر مادة أو اسماً أو علّم المستحضرات، ثم اعرضها بلوحة واحدة.</span>'};
function repick(ids){ui.pick=ids;LS.set('ui',ui);const l=inG(ui.g),S=new Set(ids);$('pb').outerHTML=pickbar(l);$('pbtn').innerHTML=pickbtn();$('panel').querySelectorAll('[data-pk]').forEach(c=>c.checked=S.has(c.dataset.pk))}
function board(){const l=picked().sort((a,b)=>a.n.localeCompare(b.n,'en',{numeric:true}));if(!l.length){ui.lv='g';return gpanel()}
  const lk=p=>locked()||dec(p).tx?'disabled':'',o=l.filter(p=>st(p)==='open').length;
  $('panel').innerHTML=`<div class="hd"><div><button id="gopen2">→ ${esc(ui.g)}</button><h2 class="ar" style="margin-top:8px">لوحة المحدد (${l.length})</h2><p class="mute sm">عدّل الكمية أو البونص مباشرة، ثم اعتمد الكل. ${o?`${o} بانتظار القرار.`:'كلها محسومة.'}${gapline(ui.g)?' '+gapline(ui.g)+'.':''}</p></div></div>
  <div class="scroll" style="margin-top:14px"><table class="bd"><thead><tr><th>المستحضر</th>${SRC.slice(0,5).map(x=>`<th class="num">${x[0]}</th>`).join('')}<th>الكمية النهائية</th><th class="num">عن 2026</th><th>البونص</th><th>على كمية</th><th>الحالة</th></tr></thead><tbody>${l.map(p=>{const d=work(p);return`<tr data-r="${p.id}"><td><button class="lnk en" data-id="${p.id}">${esc(p.n)}</button></td>${SRC.slice(0,5).map(([n,f])=>`<td class="num">${f(p)?nf(f(p)):'—'}</td>`).join('')}<td><input class="bq1" data-bk="q" inputmode="numeric" value="${nf(d.q)}" aria-label="الكمية النهائية ${esc(p.n)}" ${lk(p)}></td><td class="num en" data-gr></td><td><input data-bk="bt" class="w1" value="${esc(d.bt)}" placeholder="بلا" aria-label="البونص ${esc(p.n)}" ${lk(p)}></td><td><input data-bk="bq" inputmode="numeric" value="${d.bq!=null?nf(d.bq):''}" placeholder="الكل" aria-label="الكمية المشمولة ${esc(p.n)}" ${lk(p)}></td><td>${dec(p).tx?'محوّل':st(p)==='ok'?'معتمد':st(p)==='defer'?'<span class="red">مؤجل</span>':`<span class="mute">${CLS[p.k]}</span>`}</td></tr>`}).join('')}</tbody><tfoot><tr><td>المجموع</td>${SRC.slice(0,5).map(x=>`<td class="num">${nf(sumOf(l,x[1]))}</td>`).join('')}<td class="num" id="bdq" style="text-align:center"></td><td class="num en" id="bdg"></td><td colspan="3" id="bdf" class="sm"></td></tr></tfoot></table></div>
  <div class="act">${locked()?'<span class="mute">الخطة مجمّدة.</span>':`<button id="bok" class="main">اعتماد الـ${l.length} معاً</button>`}</div>`;bsum()}
function bsum(){const l=picked(),q=sumOf(l,p=>work(p).q||0),a=sumOf(l,p=>p.a6);for(const p of l){const c=$('panel').querySelector(`[data-r="${p.id}"] [data-gr]`);if(c)c.textContent=pc(p.a6?(work(p).q||0)/p.a6-1:NaN,1)}
  if(!$('bdq'))return;$('bdq').textContent=nf(q);$('bdg').textContent=pc(a?q/a-1:NaN,1);$('bdf').textContent=`${nf(sumOf(l,p=>{const d=work(p);return bon(d,d.q||0).f}))} مجانية ضمن الكمية`}
function boardOk(){const l=picked().filter(p=>!dec(p).tx);if(!l.length)return;undo=l.map(p=>{const d=work(p),from=curQ(p),w=d.q!==p.q&&!d.why?{why:REASON[0]}:{},u=commit(p,'ok',{q:d.q||0,...w});if(from!==(d.q||0))log('اعتماد',p,{from,to:d.q||0,why:w.why||d.why});return u});
  log('اعتماد جماعي',null,{note:`${l.length} مستحضراً مختارة، ${ui.g}`,to:sumOf(l,curQ)});paint();toast(`اعتُمد ${l.length} مستحضراً: ${nf(sumOf(l,curQ))} وحدة`,true)}
function gpanel(){const el=$('panel'),g=ui.g;
  if(!g){el.innerHTML=`<h2>النقاش حسب الزمرة</h2><p class="mute" style="margin-top:4px">اختر زمرة لتناقشها كمجموعة، ثم انتقل لمستحضراتها واحداً واحداً.</p><table class="stack pick" style="margin-top:14px"><thead><tr><th>الزمرة</th>${SRC.map(x=>`<th class="num">${x[0]}</th>`).join('')}<th class="num">محسوم</th></tr></thead><tbody>${GR.map(g=>{const l=inG(g);return`<tr data-g="${esc(g)}"><td><button class="lnk" data-g="${esc(g)}">${esc(g)}</button></td>${SRC.map((x,i)=>`<td class="num">${i===5?'<b>':''}${nf(sumOf(l,x[1]))}${i===5?'</b>':''}</td>`).join('')}<td class="num">${l.filter(p=>st(p)!=='open').length} من ${l.length}</td></tr>`}).join('')}</tbody></table><h3 style="margin-top:28px">التوريد النهائي 2027: المحلي والتصدير</h3>${split(P)}${splitG()}`;return}
  const l=inG(g),d=gdoc(g),o=l.filter(p=>st(p)==='open'),B=SRC.map(([n,f])=>[n,sumOf(l,f)]),mx=Math.max(...B.map(b=>b[1]),d.target||0,1),a=B[0][1],q=B[5][1],dis=locked()?'disabled':'',i=GR.indexOf(g),nx=[...GR.slice(i+1),...GR.slice(0,i)].find(x=>inG(x).some(p=>st(p)==='open'));
  const bk=['ok','none','w3'].map(k=>[k,o.filter(p=>p.k===k).length]).filter(x=>x[1]);
  el.innerHTML=`<div class="hd"><div><button id="back">→ الزمر</button><h2 class="ar">${esc(g)}</h2><p class="mute sm">${l.length} مستحضراً، ${o.length?`بقي ${o.length} بانتظار القرار`:'اكتملت القرارات'}</p></div></div>
  <div class="duo"><div class="bars">${B.map(([n,v],i)=>`<span>${n}</span><div class="t ${i===5?'me':i>0&&i<4?'d':''}"><i style="width:${v/mx*100}%"></i></div><b style="text-align:center">${nf(v)}</b>`).join('')}</div>
  <div class="slab"><label for="gt"><b>المتفق عليه للزمرة (وحدة)</b></label><input id="gt" inputmode="numeric" value="${d.target?nf(d.target):''}" placeholder="${nf(q)}" ${dis} style="margin-top:6px"><p class="sm" style="margin-top:8px">${gapline(g)||'اختياري. أدخله بعد نقاش المجموعة، ويظهر الفرق عنه أثناء القرارات الإفرادية.'}</p><p class="sm" style="margin-top:6px">القرار الحالي ${pc(a?q/a-1:NaN,1)} عن 2026.</p><p class="sm">البونص: ${nf(sumOf(l,p=>curB(p).f))} مجانية على ${nf(sumOf(l,p=>curB(p).c))} مشمولة.</p></div></div>
  <h3 style="margin-top:20px">التوريد النهائي للزمرة: المحلي والتصدير</h3>${split(l)}
  <label class="f" style="margin-top:16px">ملاحظات نقاش الزمرة<textarea id="gnote" rows="2" ${dis}>${esc(d.note||'')}</textarea></label>
  <div class="row" style="margin-top:16px">${o.length?`<button id="gstart" class="main">الانتقال للإفرادي (${o.length})</button>`:nx?`<button class="main" data-g="${esc(nx)}">الزمرة التالية: ${esc(nx)}</button>`:''}${locked()?'':bk.map(([k,n])=>`<button data-gb="${k}">${BM[k](n)}</button>`).join('')}${o.length&&nx?`<button data-g="${esc(nx)}">الزمرة التالية</button>`:''}</div>
  <div style="margin-top:22px"><h3>مستحضرات الزمرة</h3>${pickbar(l)}<div class="row" id="pbtn">${pickbtn()}</div><table class="stack pick" style="margin-top:10px"><thead><tr><th>المستحضر</th>${SRC.map(x=>`<th class="num">${x[0]}</th>`).join('')}<th>الحالة</th></tr></thead><tbody>${[...l].sort((x,y)=>curQ(y)-curQ(x)).map(p=>`<tr data-id="${p.id}"><td><label class="ck"><input type="checkbox" data-pk="${p.id}" ${(ui.pick||[]).includes(p.id)?'checked':''} aria-label="تحديد ${esc(p.n)}"></label><button class="lnk en" data-id="${p.id}">${esc(p.n)}</button></td>${SRC.map(([n,f],i)=>`<td class="num">${i===5?'<b>':''}${f(p)?nf(f(p)):'—'}${i===5?'</b>':''}</td>`).join('')}<td>${st(p)==='open'?`<span class="mute">${CLS[p.k]}</span>`:st(p)==='ok'?'معتمد':'<span class="red">مؤجل</span>'}</td></tr>`).join('')}</tbody></table></div><div style="margin-top:26px"><h3>المحلي والتصدير لكل مستحضر</h3>${splitT(l.filter(p=>tot(p)).sort((x,y)=>tot(y)-tot(x)).map(p=>[p.n,[p],1]),'المستحضر')}</div>`;lab(el)}
const lab=el=>el.querySelectorAll('.stack').forEach(t=>{const h=[...t.tHead.rows[0].cells].map(c=>c.textContent);for(const w of t.querySelectorAll('tbody tr,tfoot tr'))[...w.cells].forEach((c,i)=>c.dataset.l=h[i]||'')});
function panel(){if(ui.lv==='b'&&!picked().length)ui.lv='g';$('decide').classList.toggle('wide',ui.lv==='b');if(ui.lv==='b')return board();if(ui.lv==='g'){gpanel();return lab($('panel'))}const p=sel(),el=$('panel');if(!p){el.innerHTML='<div class="empty">اختر مستحضراً من القائمة لبدء القرار.</div>';return}
  const d=work(p),s=st(p),lk=locked()||!!dec(p).tx,c=ceil(p),dis=lk?'disabled':'';
  const src=[['a5','فعلي 2025',0],['a6','فعلي 2026',0],['b','أساس إحصائي',0],['S','المبيعات',1],['M','التسويق',1],['F','المالية',1],['pv','الخطة السابقة',0],['q','المقترح للنقاش',0]].filter(x=>p[x[0]]>0);
  const mx=Math.max(...src.map(x=>p[x[0]]),d.q||0,Math.min(c||0,Math.max(...src.map(x=>p[x[0]]),1)*1.4),1)*1.04;
  el.innerHTML=`<div class="hd"><div><button id="back">→ القائمة</button>${picked().includes(p)?'<button id="board">→ اللوحة</button>':''}<h2>${esc(p.n)}</h2>${gapline(p.g)?`<p class="sm"><b>${gapline(p.g)}</b></p>`:''}<p class="mute sm">${esc(p.g)}، ${esc(p.f)}${p.w!=null?`، إطلاق موجة ${p.w}${p.ld?' ('+p.ld+')':''}`:''}، <span class="en">${esc(p.c)}</span></p></div><nav aria-label="تنقل"><button id="prev" aria-label="السابق">→</button><button id="next" aria-label="التالي">←</button></nav></div>
  ${s!=='open'?`<p style="margin-top:8px"><b>${s==='ok'?'معتمد':'مؤجل'}</b> <span class="mute">${esc(dec(p).by)}، ${when(dec(p).at)}${s==='defer'?'، المسؤول '+esc(dec(p).owner)+'، حتى '+esc(dec(p).due):''}${dec(p).tx?'، محوّل للإنتاج':''}</span></p>`:''}
  <div class="duo"><div class="bars">${src.map(([k,l,x])=>`<span>${l}</span><div class="t ${x?'d':''}"><i style="width:${p[k]/mx*100}%"></i>${c&&c<mx?`<u style="inset-inline-start:${c/mx*100}%"></u>`:''}</div><button data-use="${p[k]}" ${dis} title="استخدم هذا الرقم">${nf(p[k])}</button>`).join('')}
  <b>قرارك</b><div class="t me"><i id="mebar" data-mx="${mx}"></i>${c&&c<mx?`<u style="inset-inline-start:${c/mx*100}%"></u>`:''}</div><b class="v" id="meval" style="text-align:center"></b></div><div class="slab"><label for="qty"><b>الكمية النهائية (وحدة)</b></label><input id="qty" inputmode="numeric" value="${nf(d.q)}" ${dis} style="margin-top:6px"><div class="step">${[-10,-5,5,10].map(x=>`<button data-st="${x}" ${dis} class="en">${x>0?'+':'−'}${Math.abs(x)}%</button>`).join('')}</div><div class="live" id="lv"></div></div></div>
  <p class="mute sm" style="margin-top:6px">${c&&c<mx?'الخط المتقطع سقف السوق. ':''}اضغط أي رقم لاعتماده كقرار. أساس المقترح: ${esc(p.why||'—')}.</p>
  <h3 style="margin-top:16px">التوريد النهائي: المحلي والتصدير</h3>${split([p])}${xp(p).l.length?`<p class="sm mute" style="margin-top:4px">أسواق التصدير: ${xp(p).l.map(v=>`${esc(v.mk)} ${xfin(v)!=null?nf(xfin(v)):'بلا رقم'}${v.st==='ok'?'':' (قيد النقاش)'}`).join('، ')}</p>`:''}
  <div class="cols"><div class="stk">  <label class="f">النماذج الطبية (وحدة)<input id="smp" inputmode="numeric" value="${nf(d.s)}" ${dis} class="en"></label>
  <div class="stk" style="gap:8px"><h3>البونص</h3>${p.bo?`<p class="sm mute">بونصنا بالسوق ${p0(p.bo.us,0)} مقابل ${p0(p.bo.ldr,0)} للقائد. ${p.bo.k==='keep'?'المقترح: إبقاء '+p.bo.now:p.bo.k==='cut'?'المقترح: خفض إلى '+p.bo.to:`المقترح: تجربة ${p.bo.to} على 30%`}.</p>`:''}
  <div class="seg">${[...new Set([p.of,p.bo&&p.bo.to,''].filter(x=>x!=null&&(x||x==='')))].map(x=>`<button data-bt="${esc(x)}" ${dis}>${x?`<span class="en">${esc(x)}</span>`:'بلا بونص'}</button>`).join('')}</div>
  <div class="bq"><label class="f">العرض<input id="bt" class="en" value="${esc(d.bt)}" placeholder="10+1" ${dis}></label><label class="f">الكمية المشمولة (وحدة)<input id="bq" class="en" inputmode="numeric" value="${d.bq!=null?nf(d.bq):''}" placeholder="كل الكمية" ${dis}></label></div>
  <div class="seg">${[[.2,'20%'],[.5,'50%'],[1,'كل الكمية']].map(([k,l])=>`<button data-bp="${k}" ${dis}>${l}</button>`).join('')}</div><p id="bl" class="sm"></p></div></div>
  <div class="stk"><div><h3>ما يجب الانتباه له</h3><ul class="al" id="al"></ul></div>
  <div class="f"><span>السوق</span><p>${esc(p.mol)}، ${esc(p.seg)}. ${p.mk?`حجم الشريحة ${nf(p.mk)}`:'لا يوجد حجم شريحة'}${p.w==null&&p.mk?`، حصتنا ${p0(p.sh)}`:''}${p.ld1&&p.ls?`، القائد <span class="en">${esc(p.ld1)}</span> ${p0(p.ls,0)}`:''}.</p></div></div>
  <div class="stk"><h3>موقف الأقسام</h3>${DEP.map(([k,l])=>`<div class="dep"><span>${l}</span><button data-dep="${k}:ok" aria-pressed="${d.dep[k]==='ok'}" ${dis}>موافق</button><button class="no" data-dep="${k}:no" aria-pressed="${d.dep[k]==='no'}" ${dis}>معترض</button><input id="dn${k}" data-dn="${k}" placeholder="سبب اعتراض ${l} (اختياري)" value="${esc(d.depn[k]||'')}" ${d.dep[k]==='no'?'':'hidden'} ${dis}></div>`).join('')}</div>
  <div class="stk"><label class="f">سبب القرار <select id="why" ${dis}><option value="">كما في المقترح</option>${REASON.map(r=>`<option ${d.why===r?'selected':''}>${r}</option>`).join('')}</select></label><label class="f">ملاحظة أو شرط<textarea id="note" rows="2" ${dis}>${esc(d.note)}</textarea></label></div></div>
  <div class="act" ${ro?'hidden':''}><div id="deferbox" hidden><label class="f">المسؤول<input id="owner" value="${esc(d.owner)}" placeholder="الاسم أو القسم"></label><label class="f">حتى تاريخ<input id="due" type="date" value="${esc(d.due)}"></label><button id="dodefer" class="main">تثبيت التأجيل</button></div>
  ${frozen()?'<span class="mute">الخطة مجمّدة. فك التجميد من صفحة الملخص.</span>':dec(p).tx?'<span>محوّل للإنتاج. أعد فتحه لتعديله.</span><button id="reopen">إعادة فتح</button>':`<button id="ok" class="main">${s==='ok'?'حفظ التعديل والتالي':'اعتماد والتالي'}</button><button id="defer">تأجيل</button>${s!=='open'?'<button id="reopen">إعادة فتح</button>':''}`}</div>`;
  seg(p)}
function seg(p){const d=work(p),q=d.q||0,b=$('mebar');b.style.width=Math.min(100,q/b.dataset.mx*100)+'%';$('meval').textContent=nf(q);
  $('panel').querySelectorAll('#lv').forEach(e=>e.innerHTML=`<span>عن 2026<b class="en">${p.a6?pc(q/p.a6-1,1):'—'}</b></span><span>عن المقترح<b class="en">${p.q?pc(q/p.q-1,1):'—'}</b></span><span title="الحصة السوقية الضمنية عند هذه الكمية">الحصة<b class="en">${shareable(p)?p0(share(p,q)):'—'}</b></span>`);
  bline(p);const a=alerts(p,q,d.s||0);$('al').innerHTML=a.map(([r,t])=>`<li class="${r?'r':''}">${esc(t)}</li>`).join('')||'<li>لا تنبيهات على هذا الرقم.</li>'}
const when=t=>t?new Date(t).toLocaleString('ar-SY-u-nu-latn',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'}):'';

/* ---------- actions ---------- */
function commit(p,s,over={}){const prev=C.decisions[p.id]||null,d={...work(p),...over},doc={c:p.c,...d,st:s,by:who(),at:new Date().toISOString()};
  put('decisions/'+p.id,doc);delete drafts[p.id];LS.set('drafts',drafts);return[p.id,prev]}
function decide(s){const p=sel();let d=work(p);const wasOpen=st(p)==='open';
  if(d.q==null)return toast('أدخل الكمية النهائية أولاً.');
  if(s==='ok'&&d.q!==p.q&&!d.why){edit(p,{why:REASON[0]});d=work(p)}
  if(s==='defer'&&(!d.owner.trim()||!d.due)){$('owner').focus();return toast('التأجيل يحتاج مسؤولاً وتاريخاً.')}
  const i=shown.indexOf(p),nx=shown[i+1]||shown[i-1],from=curQ(p),was=st(p),u=commit(p,s);
  log(s==='ok'?(was==='ok'?'تعديل معتمد':'اعتماد'):'تأجيل',p,{from,to:d.q,s:d.s,why:d.why,note:d.note,...(s==='defer'?{owner:d.owner,due:d.due}:{})});
  undo=[u];const full=wasOpen&&!inG(p.g).some(x=>st(x)==='open');if(full){ui.g=p.g;ui.lv='g';ui.q=$('search').value=''}else if(nx&&nx!==p)ui.sel=nx.id;paint();$('panel').scrollTop=0;toast(`${s==='ok'?'اعتُمد':'أُجّل'} ${p.n}: ${nf(d.q)}${full?'. اكتملت الزمرة':''}`,true)}
function doUndo(){const n=undo.length;for(const[i,prev]of undo)put('decisions/'+i,prev);log('تراجع',n===1?byId[undo[0][0]]:null,{note:n>1?n+' قرار':''});if(n===1){ui.sel=undo[0][0];ui.g=byId[ui.sel].g;ui.lv='p'}if(n>1&&sess().fx)setS({fx:''});undo=null;paint();toast('تم التراجع.')}
let tt;function toast(m,u){const e=$('toast');e.innerHTML=`<span>${esc(m)}</span>${u?'<button id="undo">تراجع</button>':''}`;e.hidden=false;clearTimeout(tt);tt=setTimeout(()=>e.hidden=true,u?9000:4500)}
function ask(t,ok,f){$('dlgt').textContent=t;$('dlgy').textContent=ok;$('dlg').showModal();$('dlgy').onclick=()=>{$('dlg').close();f()};$('dlgn').onclick=()=>$('dlg').close()}
function bulk(k){const f=k||ui.f,l=k?inG(ui.g).filter(p=>st(p)==='open'&&p.k===k):[...shown],sum=l.reduce((a,p)=>a+p.q,0),t={ok:`سيُعتمد ${l.length} مستحضراً بالكمية المقترحة نفسها (المجموع ${nf(sum)} وحدة). مقترحات الأقسام الثلاثة ضمن 15% منها.`,none:`سيُثبّت ${l.length} مستحضراً بكمية صفر لعام 2027.`,w3:`سيؤجَّل ${l.length} مستحضراً من الموجة 3 إلى مراجعة آذار 2027، والمسؤول سلسلة التوريد.`}[f];
  ask(t,BM[f](l.length),()=>{undo=l.map(p=>commit(p,f==='w3'?'defer':'ok',{q:p.q,s:p.sm,...(f==='w3'?{owner:'سلسلة التوريد',due:'2027-03-31'}:{})}));log(f==='w3'?'تأجيل جماعي':'اعتماد جماعي',null,{note:`${l.length} مستحضراً، تصنيف ${CLS[f]}، ${l[0].g}`,to:sum});paint();toast(`تم حفظ ${l.length} قراراً.`,true)})}

/* ---------- summary ---------- */
function summary(){const t=totals(),gs=[...new Set(P.map(p=>p.g))].map(g=>{const l=P.filter(p=>p.g===g),z=f=>l.reduce((a,p)=>a+f(p),0);return{g,a:z(p=>p.a6),p:z(p=>p.q),q:z(curQ),d:l.filter(p=>st(p)!=='open').length,n:l.length}}).sort((a,b)=>b.q-a.q);
  const z=k=>P.reduce((a,p)=>a+p[k],0),B=[['فعلي 2026',z('a6')],['المبيعات',z('S')],['التسويق',z('M')],['المالية',z('F')],['الخطة السابقة',z('pv')],['المقترح للنقاش',z('q')],['القرار الحالي',t.q]],mx=Math.max(...B.map(b=>b[1]));
  const df=P.filter(p=>st(p)==='defer'),ob=P.flatMap(p=>DEP.filter(([k])=>dec(p).dep?.[k]==='no').map(([k,l])=>[p,l,dec(p).depn?.[k]]));
  $('summary').innerHTML=`<div class="row"><h2 style="flex:1 1 300px">${t.open?`بقي ${t.open} قراراً قبل تجميد الخطة`:frozen()?'الخطة مجمّدة':'كل المستحضرات محسومة: الخطة جاهزة للتجميد'}</h2><button id="copy">نسخ محضر الجلسة</button><button id="xls" class="xls">تنزيل Excel</button>${ro?'':frozen()?'<button id="thaw">فك التجميد</button>':`<button id="freeze" class="main" ${t.open?'disabled':''}>تجميد الخطة</button>`}</div>
  <div class="bars" style="margin:0">${B.map(([l,v],i)=>`<span>${l}</span><div class="t ${i===6?'me':i>0&&i<4?'d':''}"><i style="width:${v/mx*100}%"></i></div><b style="text-align:center">${nf(v)}</b>`).join('')}</div>
  <div><h3>التوريد النهائي 2027: المحلي والتصدير</h3>${split(P)}${splitG()}</div>
  <div><h3>المحلي FTRS حسب الزمرة الدوائية</h3><table class="stack"><thead><tr><th>الزمرة</th><th class="num">فعلي 2026</th><th class="num">المقترح</th><th class="num">القرار الحالي</th><th class="num">النمو</th><th class="num">محسوم</th></tr></thead><tbody>${gs.map(g=>`<tr><td>${esc(g.g)}</td><td class="num">${nf(g.a)}</td><td class="num">${nf(g.p)}</td><td class="num"><b>${nf(g.q)}</b></td><td class="num en">${pc(g.a?g.q/g.a-1:NaN,1)}</td><td class="num">${g.d} من ${g.n}</td></tr>`).join('')}</tbody><tfoot><tr><td>الإجمالي</td><td class="num">${nf(t.a)}</td><td class="num">${nf(t.pr)}</td><td class="num">${nf(t.q)}</td><td class="num en">${pc(t.q/t.a-1,1)}</td><td class="num">${P.length-t.open} من ${P.length}</td></tr></tfoot></table><p class="mute sm" style="margin-top:8px">غير المحسوم محسوب بالكمية المقترحة. النماذج الطبية ${nf(t.s)} وحدة، خارج هذا المجموع. البونص: ${nf(sumOf(P,p=>curB(p).f))} وحدة مجانية على ${nf(sumOf(P,p=>curB(p).c))} وحدة مشمولة، ضمن المجموع.</p></div>
  <div><h3>المؤجل ومن المسؤول عنه</h3>${df.length?`<table class="stack"><thead><tr><th>المستحضر</th><th>المسؤول</th><th>حتى</th><th class="num">الكمية المؤقتة</th><th>ملاحظة</th></tr></thead><tbody>${df.map(p=>`<tr><td class="en">${esc(p.n)}</td><td>${esc(dec(p).owner)}</td><td>${esc(dec(p).due)}</td><td class="num">${nf(dec(p).q)}</td><td>${esc(dec(p).note)}</td></tr>`).join('')}</tbody></table>`:'<p class="mute">لا يوجد قرارات مؤجلة.</p>'}</div>
  <div><h3>اعتراضات الأقسام</h3>${ob.length?`<ul class="al">${ob.map(([p,l,n])=>`<li class="r">${l} على <span class="en">${esc(p.n)}</span>${n?': '+esc(n):''}</li>`).join('')}</ul>`:'<p class="mute">لا اعتراضات مسجلة.</p>'}</div>`;xb()}
function minutes(){const t=totals(),s=sess(),c=P.filter(p=>st(p)==='ok'&&dec(p).q!==p.q),df=P.filter(p=>st(p)==='defer');
  return[`محضر جلسة تثبيت كميات 2027، ${s.date}`,s.who?`الحضور: ${s.who}`:'',`الكمية الحالية: ${nf(t.q)} وحدة (${pc(t.q/t.a-1,1)} عن 2026). النماذج: ${nf(t.s)}.`,`معتمد ${t.ok}، مؤجل ${t.df}، بانتظار القرار ${t.open}.`,'',...GR.filter(g=>gdoc(g).target||gdoc(g).note).map(g=>`- ${g}: ${gdoc(g).target?`متفق عليه ${nf(gdoc(g).target)}، الحالي ${nf(sumOf(inG(g),curQ))}. `:''}${gdoc(g).note||''}`),c.length?'تعديلات على المقترح:':'لا تعديلات على الكميات المقترحة.',...c.map(p=>`- ${p.n}: ${nf(p.q)} إلى ${nf(dec(p).q)} (${dec(p).why})${dec(p).note?'، '+dec(p).note:''}`),...(x=>x.length?['','تعديلات البونص:',...x.map(p=>{const b=curB(p);return`- ${p.n}: ${b.t?`${b.t} على ${nf(b.c)} وحدة`:'بلا بونص'} (كان ${p.of||'بلا بونص'})`})]:[])(P.filter(p=>{const b=curB(p);return st(p)==='ok'&&(b.t!==(p.of||'')||(b.t&&b.c<curQ(p)))})),df.length?'\nمؤجل:':'',...df.map(p=>`- ${p.n}: ${dec(p).owner}، حتى ${dec(p).due}${dec(p).note?'، '+dec(p).note:''}`)].filter((x,i)=>x||i===4).join('\n')}

/* ---------- FATRS: factory to agent supply that feeds the fixed FTRS (agent to pharmacist) ---------- */
const RAMP=.2353, lmon=p=>{const v=C.supply[p.id]?.lm;if(v!=null)return v;const[y,m]=(p.ld||'2027-09-01').split('-');return(y-2027)*12+(m-1)};
function shares(p){if(p.w==null)return p.pf||p.mo.map(()=>1/12);const l=lmon(p),r=Array.from({length:12},(_,i)=>i<l?0:1+RAMP*(i-l)),t=r.reduce((a,b)=>a+b,0);return r.map(x=>x/t)}
const cvs=c=>[0,1,2].map(k=>Math.min(1,Math.max(0,c-k))), up10=x=>Math.ceil(Math.round(x*1e4)/1e5)*10;
function fat(p){const s=sess(),v=C.supply[p.id]||{},on=st(p)==='ok',q=on?curQ(p)+(+s.fr?curB(p).f:0):0,cv=v.cv??s.fc??1,w=cvs(cv),h=shares(p),S=h.map(x=>x*q),X=[...S,...(p.w==null?S.slice(0,3):[S[11],S[11],S[11]])];
  const est=p.w==null?Math.round(p.a6*(w[0]*h[0]+w[1]*h[1]+w[2]*h[2])):0,open=v.ag??est,m=[],cl=[];let c=open;
  for(let i=0;i<12;i++){const T=w[0]*X[i+1]+w[1]*X[i+2]+w[2]*X[i+3],x=q?up10(Math.max(0,S[i]+T-c)):0;c=q?c+x-S[i]:c;m.push(x);cl.push(c)}
  return{q,cv,S,est,open,real:v.ag!=null,m,cl,end:cl[11],tot:m.reduce((a,b)=>a+b,0)}}
const q4=m=>[0,3,6,9].map(i=>m[i]+m[i+1]+m[i+2]);
function fsig(p,f){const a=[],q=curQ(p);if(!q&&p.a6>0)a.push('توقف: صرّف رصيد الوكيل، لا توريد');if(q){if(p.w==null&&p.a6&&q/p.a6>1.3)a.push(`نمو ${pc(q/p.a6-1)}: حرّر ر2 بعد مبيع ر1`);if(p.ch>1.2&&!f.real)a.push('رصيد الوكيل قد يكون مرتفعاً: أدخله قبل الشحن');if(p.w!=null)a.push('إطلاق: أول شحنة قبل شهر الإطلاق');if(f.real&&f.m[0]===0)a.push('الرصيد يغطي ك2: لا شحن')}return a}
const fset=()=>P.filter(p=>st(p)==='ok'&&(curQ(p)>0||p.a6>0));
const frow=(p,f,dis)=>`<td><span class="en">${esc(p.n)}</span><br><span class="mute sm">${esc(p.g)}</span></td><td class="num">${nf(f.q)}</td><td><input data-fa="ag" inputmode="numeric" value="${f.real?nf(f.open):''}" placeholder="${nf(f.est)}" aria-label="رصيد الوكيل ${esc(p.n)}" ${dis}></td><td><input class="w1" data-fa="cv" inputmode="decimal" value="${C.supply[p.id]?.cv??''}" placeholder="${sess().fc??1}" aria-label="أشهر التغطية ${esc(p.n)}" ${dis}></td><td>${p.w!=null?`<select data-fa="lm" aria-label="شهر الإطلاق ${esc(p.n)}" ${dis}>${lmon(p)<0?`<option value="${lmon(p)}" selected>2026</option>`:''}${MON.map((m,i)=>`<option value="${i}" ${lmon(p)===i?'selected':''}>${m}</option>`).join('')}</select>`:'—'}</td><td class="num"><b>${nf(f.tot)}</b></td>${f.m.map((x,i)=>`<td class="num ${i<3?'firm':''}">${x?nf(x):'—'}</td>`).join('')}<td class="num">${nf(f.end)}</td><td class="sm" style="min-width:210px">${fsig(p,f).map(esc).join('؛ ')||'—'}</td>`;
function fsum(){const l=fset().map(p=>[p,fat(p)]),t=k=>l.reduce((a,x)=>a+x[1][k],0),mm=k=>MON.map((_,i)=>l.reduce((a,x)=>a+x[1][k][i],0)),M=mm('m'),S=mm('S');return{l,q:t('q'),tot:t('tot'),end:t('end'),open:t('open'),M,S,real:l.filter(x=>x[1].real).length,smp:l.reduce((a,x)=>a+curS(x[0]),0)}}
function ftop(z){const mx=Math.max(...z.M,...z.S,1)*1.12,Q=q4(z.M),c=(l,v,n='')=>`<div><span class="mute sm">${l}</span><b>${v}</b><span class="sm">${n}</span></div>`;
  $('fkpi').innerHTML=c('FTRS: من الوكيل للصيدلي',nf(z.q),'الكمية المثبتة'+(+sess().fr?' + المجانية':''))+c('FATRS: من المعمل للوكيل',nf(z.tot),`${ltr((z.tot<z.q?'−':'+')+nf(Math.abs(z.tot-z.q)))} عن FTRS`)+c('الربع الأول',nf(Q[0]),`ر2 ${nf(Q[1])}، ر3 ${nf(Q[2])}، ر4 ${nf(Q[3])}`)+c('رصيد الوكلاء المُدخل',`${z.real} من ${z.l.length}`,z.real<z.l.length?'الباقي تقديري':'مكتمل');
  $('fload').innerHTML=`<div id="load">${z.M.map((x,i)=>`<div title="FTRS ${nf(z.S[i])}">${(x/1e6).toFixed(2)}م<i style="height:${x/mx*100}%"></i></div>`).join('')}</div><div id="months">${MON.map((x,i)=>`<span>${x}<br>${(z.S[i]/1e6).toFixed(2)}</span>`).join('')}</div><p class="sm mute" style="margin-top:8px">الأعمدة توريد المعمل للوكيل بالمليون وحدة، والرقم تحت الشهر مبيع الوكيل للصيدلي في الشهر نفسه.</p>`}
function fatrs(){const z=fsum(),el=$('fatrs'),s=sess(),dis=ro?'disabled':'';if(!z.l.length){el.innerHTML='<div class="empty"><h2>لا توجد كميات مثبتة بعد</h2><p style="margin:8px 0 14px">يُحسب توريد الوكلاء من الكميات المعتمدة في صفحة القرارات.</p><button data-t="decide" class="main">الذهاب إلى القرارات</button></div>';return}
  const gs=GR.filter(g=>z.l.some(x=>x[0].g===g));if(!gs.includes(ui.fg))ui.fg='';
  el.innerHTML=`<div class="row"><h2 style="flex:1 1 300px">التوريد المحلي: من المعمل للوكيل 2027 (FATRS)</h2><button class="xls">تنزيل Excel</button></div>
  <div class="duo2" id="fkpi"></div>
  <p>توريد الشهر = مبيع الشهر للصيدلي + الرصيد المطلوب عند الوكيل آخر الشهر − رصيده أول الشهر. الرصيد غير المُدخل يُقدَّر بتغطية مماثلة على وتيرة مبيع 2026. النماذج (${nf(z.smp)}) والمؤجل خارج هذا الجدول.</p>
  <div class="cols" style="margin-top:0"><label class="f">تغطية رصيد الوكيل (أشهر، من 0 إلى 3)<input id="ffc" inputmode="decimal" class="en" value="${s.fc??1}" ${dis}></label><label class="f">الوحدات المجانية (البونص)<select id="ffr" ${dis}><option value="0">ضمن الكمية المثبتة</option><option value="1" ${+s.fr?'selected':''}>فوق الكمية المثبتة</option></select></label></div>
  <div id="fload"></div>
  <details><summary style="cursor:pointer;min-height:44px;padding-top:8px"><b>لصق أرصدة الوكلاء من Excel</b></summary><p class="sm" style="margin:6px 0">انسخ عمودين متجاورين: رمز المستحضر ثم مجموع رصيد الوكلاء، والصقهما هنا.</p><textarea id="fpaste" rows="5" placeholder="Tab-13 R&#9;85000" ${dis}></textarea><button id="fimp" style="margin-top:8px" ${dis}>إدخال الأرصدة</button></details>
  <div><div class="row"><label class="f" style="width:260px">الزمرة<select id="ffg"><option value="">كل الزمر</option>${gs.map(g=>`<option ${g===ui.fg?'selected':''}>${esc(g)}</option>`).join('')}</select></label><label class="f" style="width:260px">بحث<input id="ffq" type="search" value="${esc(ui.fq||'')}" placeholder="اسم المستحضر أو الرمز"></label></div><p class="sm mute" style="margin-top:8px">الربع الأول المظلل خطة ثابتة، والربع الثاني يُراجع شهرياً، والنصف الثاني توقع.</p></div>
  <div class="scroll" id="fbox"></div>`;ftop(z);ftable(z);xb()}
function ftable(z){const t=(ui.fq||'').trim().toLowerCase(),l=z.l.filter(([p])=>(!ui.fg||p.g===ui.fg)&&(!t||(p.n+' '+p.c).toLowerCase().includes(t))).sort((a,b)=>b[1].tot-a[1].tot),sm=f=>l.reduce((a,x)=>a+f(x[1]),0),dis=ro?'disabled':'';
  $('fbox').innerHTML=l.length?`<table class="ft"><thead><tr><th>المستحضر</th><th class="num">FTRS</th><th>رصيد الوكيل</th><th>تغطية</th><th>الإطلاق</th><th class="num">FATRS</th>${MON.map(m=>`<th class="num">${m}</th>`).join('')}<th class="num">رصيد آخر 2027</th><th>إشارة</th></tr></thead><tbody>${l.map(([p,f])=>`<tr data-f="${p.id}">${frow(p,f,dis)}</tr>`).join('')}</tbody><tfoot><tr id="ffoot"></tr></tfoot></table>`:'<p class="empty">لا نتائج لهذا البحث.</p>';ffoot(l)}
function ffoot(l){const e=$('ffoot');if(!e)return;const sm=f=>l.reduce((a,x)=>a+f(x[1]),0);e.innerHTML=`<td>المجموع (${l.length})</td><td class="num">${nf(sm(f=>f.q))}</td><td class="num">${nf(sm(f=>f.open))}</td><td></td><td></td><td class="num">${nf(sm(f=>f.tot))}</td>${MON.map((_,i)=>`<td class="num">${nf(sm(f=>f.m[i]))}</td>`).join('')}<td class="num">${nf(sm(f=>f.end))}</td><td></td>`}
function fredo(tr){const p=byId[tr.dataset.f];tr.innerHTML=frow(p,fat(p),ro?'disabled':'');const z=fsum();ftop(z);const v=new Set([...document.querySelectorAll('#fbox tr[data-f]')].map(x=>x.dataset.f));ffoot(z.l.filter(x=>v.has(x[0].id)))}
const dnum=t=>{const s=String(t).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٫/g,'.').trim();return s===''?null:/^\d+(\.\d+)?$/.test(s)?+s:NaN};
function fimport(){const key=c=>c.replace(/[^A-Za-z0-9]+/g,'').toLowerCase(),K={};for(const p of P)K[key(p.c)]=p;let n=0;const no=[];
  for(const line of $('fpaste').value.split(/\r?\n/)){if(!line.trim())continue;const x=line.split('\t'),p=K[key(x[0])],raw=(x[1]||'').replace(/[,٬\s]/g,''),v=dnum(raw);if(!p||v==null||isNaN(v)){no.push(line.trim().slice(0,30));continue}put('supply/'+p.id,{...C.supply[p.id],ag:Math.round(v)});n++}
  if(n)log('إدخال أرصدة الوكلاء',null,{note:n+' مستحضراً'});paint();toast(`أُدخل ${n} رصيداً.`+(no.length?` لم يُقرأ ${no.length}: ${no.slice(0,3).join('، ')}`:''))}

/* ---------- export: FATRS only, one line per product and market, agreed with the export manager. Lines live in supply/x_* ---------- */
const xid=(p,mk)=>{let h=5381;for(const c of mk)h=(h*33^c.codePointAt(0))>>>0;return'x_'+p.id+'_'+h.toString(36)};
const xlines=()=>Object.entries(C.supply).filter(([,v])=>v.x).map(([i,v])=>({...v,i,p:byId[v.pid]})).filter(v=>v.p);
const xtrend=v=>v.a26>0?up10(v.a26*(1+(v.a25>0?Math.max(-.3,Math.min(.3,v.a26/v.a25-1))/2:0))):null;
const xfin=v=>v.q??v.mg??null;
/* quarters: typed ones stay, blank ones share the remainder; a full set that does not add up is flagged and scaled */
function xq4(v,q){const r=v.r||[],n=[0,1,2,3].filter(i=>r[i]==null),s=[0,1,2,3].reduce((a,i)=>a+(r[i]||0),0),bad=q!=null&&(s>q||(!n.length&&s!==q));
  if(bad)return{bad,s,z:s?[0,1,2,3].map(i=>(r[i]||0)*q/s):[0,0,0,0]};return{bad,s,z:[0,1,2,3].map(i=>r[i]??((q||0)-s)/n.length)}}
let XM=null;xstale=()=>{XM=null};function xmap(){if(!XM){XM={};for(const v of xlines()){const e=XM[v.pid]??={q:0,m:Array(12).fill(0),pend:0,l:[]};e.l.push(v);if(v.st==='ok'){e.q+=v.q||0;xq4(v,v.q||0).z.forEach((x,i)=>{for(let k=0;k<3;k++)e.m[i*3+k]+=x/3})}else e.pend+=xfin(v)??xtrend(v)??0}}return XM}
const X0={q:0,m:Array(12).fill(0),pend:0,l:[]}, xp=p=>xmap()[p.id]||X0;
const loc=p=>st(p)==='ok'?curQ(p):0, tot=p=>fat(p).tot+xp(p).q;
function split(l){const f=sumOf(l,p=>fat(p).tot),x=sumOf(l,p=>xp(p).q),w=sumOf(l,p=>xp(p).pend),c=(a,b,n='')=>`<div><span class="mute sm">${a}</span><b>${b}</b><span class="sm">${n}</span></div>`;
  return`<div class="duo2" style="margin-top:12px">${c('المحلي FATRS',nf(f),`من FTRS معتمد ${nf(sumOf(l,loc))}`)}${c('التصدير FATRS',nf(x),w?`و${nf(w)} قيد النقاش`:x?'معتمد':'لا يوجد تصدير معتمد')}${c('إجمالي التوريد',nf(f+x),'محلي + تصدير')}</div>`}
function splitT(R,h){const T=R.reduce((a,[,l])=>[a[0]+sumOf(l,loc),a[1]+sumOf(l,p=>fat(p).tot),a[2]+sumOf(l,p=>xp(p).q)],[0,0,0]);
  return`<table class="stack" style="margin-top:10px"><thead><tr><th>${h}</th><th class="num">المحلي FTRS</th><th class="num">المحلي FATRS</th><th class="num">التصدير FATRS</th><th class="num">إجمالي التوريد</th></tr></thead><tbody>${R.map(([n,l,en])=>{const f=sumOf(l,p=>fat(p).tot),x=sumOf(l,p=>xp(p).q);return`<tr><td><span class="${en?'en':''}">${esc(n)}</span></td><td class="num">${nf(sumOf(l,loc))}</td><td class="num">${nf(f)}</td><td class="num">${x?nf(x):'—'}</td><td class="num"><b>${nf(f+x)}</b></td></tr>`}).join('')}</tbody><tfoot><tr><td>الإجمالي</td><td class="num">${nf(T[0])}</td><td class="num">${nf(T[1])}</td><td class="num">${nf(T[2])}</td><td class="num">${nf(T[1]+T[2])}</td></tr></tfoot></table>`}
const splitG=()=>splitT(GR.map(g=>[g,inG(g)]),'الزمرة'), xses=()=>C.meta.xsession||{};
function xtop(){const l=xlines(),s=f=>l.reduce((a,v)=>a+(f(v)||0),0),ok=l.filter(v=>v.st==='ok'),m=Array(12).fill(0);for(const e of Object.values(xmap()))e.m.forEach((x,i)=>m[i]+=x);const Q=q4(m),c=(a,b,n='')=>`<div><span class="mute sm">${a}</span><b>${b}</b><span class="sm">${n}</span></div>`,a6=s(v=>v.a26),bo=v=>v.a25>0&&v.a26!=null,a5=s(v=>bo(v)?v.a25:0),b6=s(v=>bo(v)?v.a26:0);
  $('xkpi').innerHTML=c('تصدير 2026',nf(a6),a5?`${pc(b6/a5-1)} عن 2025 للسطور التي لها السنتان`:'')+c('توقع الاتجاه 2027',nf(s(xtrend)),'حساب المنصة')+c('رقم مدير التصدير',nf(s(v=>v.mg)),`${l.filter(v=>v.mg!=null).length} من ${l.length} سطراً`)+c('FATRS التصدير المعتمد',nf(s(v=>v.st==='ok'?v.q:0)),`${ok.length} من ${l.length} سطراً`);
  $('xqs').innerHTML=ok.length?`المعتمد حسب الأرباع: ر1 ${nf(Q[0])}، ر2 ${nf(Q[1])}، ر3 ${nf(Q[2])}، ر4 ${nf(Q[3])}.`:'';const b=$('xall'),r=xready();if(b){b.hidden=ro||!r.length;b.textContent=`اعتماد كل الجاهز (${r.length})`}}
function xrow(v){const q=xfin(v),z=xq4(v,q),ok=v.st==='ok',d=ro||ok?'disabled':'',i=(k,x,ph='',c='')=>`<input data-x="${k}" class="${c}" inputmode="numeric" value="${x!=null?nf(x):''}" placeholder="${ph}" aria-label="${({a25:'تصدير 2025',a26:'تصدير 2026',mg:'رقم مدير التصدير',q:'النهائي'})[k]||'الربع '+(+k[1]+1)} ${esc(v.p.n)}" ${d}>`;
  return`<td><span class="en">${esc(v.p.n)}</span><br><span class="mute sm">${esc(v.mk)}</span></td><td>${i('a25',v.a25)}</td><td>${i('a26',v.a26)}</td><td class="num" data-xt>${xtrend(v)!=null?nf(xtrend(v)):'—'}</td><td>${i('mg',v.mg)}</td><td>${i('q',v.q,v.mg!=null?nf(v.mg):'')}</td>${[0,1,2,3].map(k=>`<td>${i('r'+k,v.r?.[k],q!=null&&!z.bad?nf(z.z[k]):'','w1')}</td>`).join('')}<td><input data-x="note" class="xn" value="${esc(v.note||'')}" aria-label="ملاحظة ${esc(v.p.n)}" ${d}></td><td class="xa"><span class="red sm" data-xw ${z.bad?'':'hidden'}>مجموع الأرباع ${nf(z.s)} لا يساوي النهائي</span>${ro?(ok?'معتمد':'قيد النقاش'):ok?'<b>معتمد</b> <button data-xb="open">إعادة فتح</button>':`<button data-xb="ok" class="main" ${q==null||z.bad?'disabled':''}>اعتماد</button> <button data-xb="del">حذف</button>`}</td>`}
function xport(){const l=xlines(),el=$('export'),dis=ro?'disabled':'',s=xses(),ms=[...new Set(l.map(v=>v.mk))].sort();if(!ms.includes(ui.xm))ui.xm='';
  el.innerHTML=`<div class="row"><h2 style="flex:1 1 300px">توريد التصدير 2027 (FATRS)</h2><button id="xtpl" class="xls">تنزيل نموذج مدير التصدير</button>${ro?'':'<button id="xup">رفع النموذج المعبأ</button><input type="file" id="xfile" accept=".xlsx,.xls" hidden>'}<button id="xmin">نسخ محضر التصدير</button></div>
  <div class="duo2" id="xkpi"></div>
  <div class="stk"><p>التصدير يُثبّت مباشرة كـFATRS، بلا FTRS ولا رصيد وكيل. لكل مستحضر وسوق: توقع الاتجاه، ثم رقم مدير التصدير، ثم الرقم النهائي بعد النقاش. المعتمد فقط يدخل في إجمالي التوريد والإنتاج.</p><p class="sm mute">توقع الاتجاه = تصدير 2026 مع نصف نسبة نموه عن 2025، وبحد أقصى 15% صعوداً أو نزولاً. مع سنة 2026 وحدها يبقى على مستواها.</p><p id="xqs"></p></div>
  <div class="cols" style="margin-top:0"><label class="f">تاريخ جلسة التصدير<input type="date" id="xd" data-xs="date" value="${esc(s.date||'')}" ${dis}></label><label class="f">مدير التصدير والحضور<input id="xw" data-xs="who" value="${esc(s.who||'')}" ${dis}></label><label class="f">ملاحظات النقاش<textarea id="xno" data-xs="note" rows="2" ${dis}>${esc(s.note||'')}</textarea></label></div>
  ${ro?'':`<div><h3>إضافة مستحضر للتصدير</h3><div class="row" style="align-items:end;margin-top:8px"><label class="f" style="flex:2 1 240px">المستحضر<input id="xpn" list="xpl" class="en" placeholder="اكتب الاسم واختر من القائمة"></label><datalist id="xpl">${P.map(p=>`<option value="${esc(p.n)}">${esc(p.c)}</option>`).join('')}</datalist><label class="f" style="flex:1 1 160px">السوق<input id="xmk" list="xml" placeholder="اسم الدولة"></label><datalist id="xml">${ms.map(m=>`<option value="${esc(m)}">`).join('')}</datalist><label class="f" style="flex:1 1 140px">رقم مدير التصدير<input id="xmg" inputmode="numeric" class="en"></label><button id="xadd" class="main">إضافة</button></div></div>`}
  <div>${l.length?`<div class="row" style="align-items:end"><label class="f" style="width:220px">السوق<select id="xfm"><option value="">كل الأسواق</option>${ms.map(m=>`<option ${m===ui.xm?'selected':''}>${esc(m)}</option>`).join('')}</select></label><label class="f" style="width:240px">بحث<input id="xfq" type="search" value="${esc(ui.xq||'')}" placeholder="اسم المستحضر أو الرمز"></label><button id="xall" class="main" hidden></button></div><div class="scroll" id="xbox" style="margin-top:12px"></div>`:`<div class="empty"><h3>لا يوجد تصدير مُدخل بعد</h3><p style="margin-top:6px">نزّل النموذج وأرسله لمدير التصدير، ثم ارفعه هنا بعد تعبئته. أو أضف المستحضرات واحداً واحداً من الأعلى.</p></div>`}</div>`;xtop();xtable();xb()}
function xtable(){if(!$('xbox'))return;const t=(ui.xq||'').trim().toLowerCase(),l=xlines().filter(v=>(!ui.xm||v.mk===ui.xm)&&(!t||(v.p.n+' '+v.p.c).toLowerCase().includes(t))).sort((a,b)=>a.p.n.localeCompare(b.p.n,'en',{numeric:true})||a.mk.localeCompare(b.mk));
  $('xbox').innerHTML=l.length?`<table class="ft"><thead><tr><th>المستحضر والسوق</th><th>تصدير 2025</th><th>تصدير 2026</th><th class="num">توقع الاتجاه</th><th>مدير التصدير</th><th>النهائي 2027</th><th>ر1</th><th>ر2</th><th>ر3</th><th>ر4</th><th>ملاحظة</th><th>الحالة</th></tr></thead><tbody>${l.map(v=>`<tr data-xl="${v.i}">${xrow(v)}</tr>`).join('')}</tbody></table>`:'<p class="empty">لا نتائج.</p>'}
/* in-place refresh after typing, so a click on the row's button or the next field is not lost */
function xsync(tr){const v=xlines().find(x=>x.i===tr.dataset.xl),q=xfin(v),z=xq4(v,q),e=k=>tr.querySelector(`[data-x="${k}"]`);tr.querySelector('[data-xt]').textContent=xtrend(v)!=null?nf(xtrend(v)):'—';e('q').placeholder=v.mg!=null?nf(v.mg):'';for(const k of[0,1,2,3])e('r'+k).placeholder=q!=null&&!z.bad?nf(z.z[k]):'';
  const w=tr.querySelector('[data-xw]');w.hidden=!z.bad;w.textContent=`مجموع الأرباع ${nf(z.s)} لا يساوي النهائي`;const b=tr.querySelector('[data-xb=ok]');if(b)b.disabled=q==null||z.bad;xtop()}
const xready=()=>xlines().filter(v=>v.st!=='ok'&&xfin(v)!=null&&!xq4(v,xfin(v)).bad);
const xput=(i,ch)=>{const{i:_,p:__,...v}={...C.supply[i],...ch};put('supply/'+i,{...v,at:new Date().toISOString()})};
function xok(l){for(const v of l){xput(v.i,{q:xfin(v),st:'ok'});log('اعتماد تصدير',v.p,{to:xfin(v),note:v.mk+(v.note?'، '+v.note:'')})}paint();toast(`اعتُمد ${l.length} من التصدير: ${nf(l.reduce((a,v)=>a+xfin(v),0))} وحدة.`)}
const xdef=(p,mk)=>({x:1,pid:p.id,c:p.c,mk});
function xadd(){const t=$('xpn').value.trim().toLowerCase(),p=P.find(p=>p.n.trim().toLowerCase()===t||p.c.toLowerCase()===t),mk=$('xmk').value.trim();if(!p){toast('اختر المستحضر من القائمة.');return $('xpn').focus()}if(!mk){toast('اكتب اسم السوق.');return $('xmk').focus()}
  const i=xid(p,mk);if(C.supply[i])return toast('هذا المستحضر مضاف لهذا السوق.');const mg=num($('xmg').value);xput(i,{...xdef(p,mk),...(mg!=null?{mg}:{})});log('إضافة تصدير',p,{to:mg??undefined,note:mk});ui.xm='';ui.xq='';paint();$('xmk').value=mk;$('xpn').focus()}
const XH=['الرمز','المستحضر','الزمرة','الشكل','السوق','تصدير 2025','تصدير 2026','رقم مدير التصدير 2027','الربع 1','الربع 2','الربع 3','الربع 4','ملاحظة'];
async function xtpl(){try{await lib();const l=xlines(),R=[];for(const p of P){const a=l.filter(v=>v.p===p);for(const v of a.length?a:[{}])R.push([p.c,p.n,p.g,p.f,v.mk||'',v.a25??'',v.a26??'',v.mg??'',...[0,1,2,3].map(k=>v.r?.[k]??''),v.note||''])}
  const w=XLSX.utils.book_new(),h=XLSX.utils.aoa_to_sheet([XH,...R]);h['!cols']=XH.map((x,i)=>({wch:i===1?34:i===2?24:15}));h['!autofilter']={ref:`A1:M${R.length+1}`};XLSX.utils.book_append_sheet(w,h,'التصدير');
  const g=XLSX.utils.aoa_to_sheet([['طريقة التعبئة'],['عبّئ فقط المستحضرات التي تُصدَّر، واترك الباقي فارغاً.'],['السوق: اسم الدولة. إذا كان المستحضر يُصدَّر لأكثر من سوق، انسخ السطر وغيّر السوق.'],['تصدير 2025 و2026: الكميات الفعلية بالعلبة.'],['رقم مدير التصدير 2027: الكمية المطلوب توريدها من المعمل خلال السنة.'],['الأرباع اختيارية. إذا بقيت فارغة، تُوزّع الكمية بالتساوي.'],['لا تغيّر عمود الرمز ولا أسماء الأعمدة.'],[],['مثال'],['السوق: العراق، تصدير 2025: 10,000، تصدير 2026: 12,000، رقم 2027: 14,000']]);g['!cols']=[{wch:95}];XLSX.utils.book_append_sheet(w,g,'التعليمات');w.Workbook={Views:[{RTL:true}]};
  await dl.save({filename:'export-fatrs-2027.xlsx',data:XLSX.write(w,{type:'array',bookType:'xlsx'})});toast('تم تجهيز النموذج.')}catch(e){if(e?.code!=='declined')toast('تعذر تنزيل النموذج. جرّب مرة أخرى.')}}
async function xread(f){let R;try{await lib();const w=XLSX.read(await f.arrayBuffer(),{type:'array'});R=XLSX.utils.sheet_to_json(w.Sheets['التصدير']||w.Sheets[w.SheetNames[0]],{defval:''})}catch{return toast('تعذر قراءة الملف. استخدم نموذج المنصة بصيغة Excel.')}
  if(!R.length||!('الرمز'in R[0])||!('رقم مدير التصدير 2027'in R[0]))return toast('أعمدة الملف لا تطابق نموذج المنصة.');
  const key=c=>String(c).replace(/[^A-Za-z0-9]+/g,'').toLowerCase(),K={},no=[],W={};for(const p of P)K[key(p.c)]=p;let dup=0;
  for(const r of R){const g=k=>{const t=r[k];return t===''||t==null?null:typeof t==='number'?Math.max(0,Math.round(t)):num(t)},v={a25:g('تصدير 2025'),a26:g('تصدير 2026'),mg:g('رقم مدير التصدير 2027'),r:[1,2,3,4].map(i=>g('الربع '+i))};
    if(v.r.every(x=>x==null))v.r=null;else if(v.mg==null&&v.r.every(x=>x!=null))v.mg=v.r.reduce((a,b)=>a+b,0);if(v.a25==null&&v.a26==null&&v.mg==null&&!v.r)continue;
    const p=K[key(r['الرمز'])];if(!p||!r['الرمز']){no.push(String(r['المستحضر']||r['الرمز']||'سطر بلا رمز').slice(0,30));continue}const mk=String(r['السوق']||'').trim()||'غير محدد',i=xid(p,mk);if(W[i])dup++;v.note=String(r['ملاحظة']||'').trim();W[i]={...xdef(p,mk),...v}}
  const n=Object.keys(W).length;if(!n)return toast(no.length?`لم يُطابق أي رمز: ${no.slice(0,3).join('، ')}`:'لا توجد كميات معبأة في الملف.');const re=Object.keys(W).filter(i=>C.supply[i]?.st==='ok').length;
  ask(`الملف فيه ${n} سطراً، بمجموع ${nf(Object.values(W).reduce((a,v)=>a+(v.mg||0),0))} وحدة لعام 2027.${re?` منها ${re} معتمدة سابقاً، وسيُعاد فتحها للنقاش.`:''}${dup?` تنبيه: ${dup} سطراً مكرراً لنفس المستحضر والسوق، ويُعتمد آخر سطر.`:''}${no.length?` لن تُدخل ${no.length} غير موجودة في قائمة المنصة: ${no.slice(0,5).join('، ')}.`:''}`,'إدخال',()=>{for(const i in W)xput(i,{...W[i],q:null,st:''});log('إدخال نموذج التصدير',null,{note:n+' سطراً'});paint();toast(`أُدخل ${n} سطراً.`)})}
function xminutes(){const s=xses(),l=xlines().sort((a,b)=>a.mk.localeCompare(b.mk)),ok=l.filter(v=>v.st==='ok'),o=l.filter(v=>v.st!=='ok'),sm=(a,f)=>nf(a.reduce((x,v)=>x+(f(v)||0),0));
  return[`محضر جلسة التصدير 2027 (FATRS)${s.date?'، '+s.date:''}`,s.who?`الحضور: ${s.who}`:'',`المعتمد: ${sm(ok,v=>v.q)} وحدة على ${ok.length} سطراً. قيد النقاش: ${o.length}.`,s.note?`ملاحظات: ${s.note}`:'',ok.length?'المعتمد:':'',...ok.map(v=>`- ${v.mk}، ${v.p.n}: ${nf(v.q)}${v.mg!=null&&v.mg!==v.q?` (طلب مدير التصدير ${nf(v.mg)})`:''}${v.note?'، '+v.note:''}`),o.length?'قيد النقاش:':'',...o.map(v=>`- ${v.mk}، ${v.p.n}: ${xfin(v)!=null?nf(xfin(v)):'بلا رقم'}`)].filter(Boolean).join('\n')}

/* ---------- production handoff ---------- */
const req=p=>{const v=C.supply[p.id]||{},on=st(p)==='ok',d=dec(p),fq=fat(p).tot,xq=xp(p).q,cl=Math.round((on?d.q||0:0)/52*(+sess().wk||0)),need=Math.max(0,fq+xq+(on?d.s||0:0)+cl-(v.stock||0)),n=v.batch&&need?Math.ceil(need/v.batch):null;return{fq,xq,cl,need,n,make:n?n*v.batch:need,...v}};
function months(p,x){const f=fat(p),e=xp(p),t=f.tot+e.q,h=t?f.m.map((m,i)=>(m+e.m[i])/t):shares(p);return h.map(m=>x*m)}
const qr=(p,x)=>{const m=months(p,x);return[0,3,6,9].map(i=>m[i]+m[i+1]+m[i+2])};
const prod=p=>(st(p)==='ok'&&(dec(p).q||dec(p).s))||xp(p).q>0;
function production(){const ok=P.filter(prod),el=$('production');
  if(!ok.length){el.innerHTML='<div class="empty"><h2>لا يوجد شيء جاهز للإنتاج بعد</h2><p style="margin:8px 0 14px">كل مستحضر تعتمده محلياً أو للتصدير يظهر هنا مع احتياج الإنتاج وعدد الطبخات والتوزيع الربعي.</p><button data-t="decide" class="main">الذهاب إلى القرارات</button></div>';return}
  const fs=[...new Set(ok.map(p=>p.f))].sort();if(!fs.includes(ui.form))ui.form=fs[0];
  const wait=ok.filter(p=>st(p)==='ok'&&!dec(p).tx),noS=ok.filter(p=>C.supply[p.id]?.stock==null).length,dis=ro?'disabled':'';
  el.innerHTML=`<div class="row"><h2 style="flex:1 1 300px">${wait.length?`${wait.length} مستحضراً معتمداً بانتظار التحويل للإنتاج`:'كل المعتمد محوّل للإنتاج'}</h2><button class="xls">تنزيل أمر الإنتاج Excel</button>${ro?'':`<button id="txall" class="main" ${wait.length?'':'disabled'}>تحويل كل المعتمد</button>`}</div>
  <p>احتياج الإنتاج = FATRS المحلي + FATRS التصدير المعتمد + النماذج + مخزون المعمل آخر السنة − مخزون المعمل الحالي، مقرّباً لعدد طبخات كامل عند إدخال حجم الطبخة.${noS?` <b class="red">${noS} مستحضراً بلا مخزون حالي</b>، ومحسوب مخزونه صفراً.`:''}</p>
  <div><div class="row"><h3 style="flex:1 1 240px">الحمل الشهري حسب الشكل</h3><label class="f" style="width:180px">الشكل<select id="lf">${fs.map(f=>`<option ${f===ui.form?'selected':''}>${esc(f)}</option>`).join('')}</select></label><label class="f" style="width:180px">الطاقة الشهرية (وحدة)<input id="cap" inputmode="numeric" class="en" value="${sess().caps[ui.form]?nf(sess().caps[ui.form]):''}" placeholder="غير مدخلة" ${dis}></label></div><div id="loadbox" style="margin-top:14px"></div></div>
  <div class="scroll"><table><thead><tr><th>المستحضر</th><th class="num">FTRS</th><th class="num">FATRS محلي</th><th class="num">FATRS تصدير</th><th class="num">النماذج</th><th>مخزون المعمل</th><th>حجم الطبخة</th><th class="num">الاحتياج</th><th class="num">طبخات</th><th class="num">ر1</th><th class="num">ر2</th><th class="num">ر3</th><th class="num">ر4</th><th>الحالة</th></tr></thead><tbody id="ptb">${ok.sort((a,b)=>a.f.localeCompare(b.f)||tot(b)-tot(a)).map(p=>`<tr data-p="${p.id}">${prow(p,dis)}</tr>`).join('')}</tbody></table></div>`;load();xb()}
function prow(p,dis){const r=req(p),d=dec(p);return`<td><span class="en">${esc(p.n)}</span><br><span class="mute sm">${esc(p.f)}</span></td><td class="num">${nf(loc(p))}</td><td class="num">${nf(r.fq)}</td><td class="num">${r.xq?nf(r.xq):'—'}</td><td class="num">${nf(st(p)==='ok'?d.s:0)}</td><td><input id="st${p.id}" data-sup="stock" inputmode="numeric" value="${r.stock!=null?nf(r.stock):''}" aria-label="المخزون الحالي" ${dis}></td><td><input id="ba${p.id}" data-sup="batch" inputmode="numeric" value="${r.batch?nf(r.batch):''}" aria-label="حجم الطبخة" ${dis}></td>${pcalc(p)}<td>${d.tx?'<b>محوّل</b>':st(p)!=='ok'?'<span class="red sm">المحلي غير محسوم</span>':`<button data-tx="${p.id}" ${dis}>تحويل</button>`}</td>`}
const pcalc=p=>{const r=req(p);return`<td class="num c"><b>${nf(r.make)}</b></td><td class="num c">${r.n??'—'}</td>${qr(p,r.make).map(x=>`<td class="num c">${nf(x)}</td>`).join('')}`};
function load(){const m=Array(12).fill(0),cap=sess().caps[ui.form]||0;for(const p of P)if(prod(p)&&p.f===ui.form)months(p,req(p).make).forEach((x,i)=>m[i]+=x);
  const mx=Math.max(...m,cap,1)*1.12,ov=m.map((x,i)=>cap&&x>cap?MON[i]:'').filter(Boolean);
  $('loadbox').innerHTML=`<div id="load">${m.map(x=>`<div>${x>=1e6?(x/1e6).toFixed(1)+'م':x>=1e3?Math.round(x/1e3)+'ك':nf(x)}<i class="${cap&&x>cap?'over':''}" style="height:${x/mx*100}%"></i></div>`).join('')}${cap?`<hr style="bottom:${cap/mx*100}%">`:''}</div><div id="months">${MON.map(x=>`<span>${x}</span>`).join('')}</div><p class="sm ${ov.length?'red':'mute'}" style="margin-top:8px">${ov.length?`الحمل فوق الطاقة في: ${ov.join('، ')}. قدّم جزءاً من الإنتاج لأشهر أخف.`:cap?'الحمل ضمن الطاقة كل الأشهر.':'أدخل الطاقة الشهرية ليظهر أي شهر فوق الطاقة.'} التوزيع حسب FATRS المحلي والتصدير.</p>`}
function transfer(l){const at=new Date().toISOString();undo=l.map(p=>{const prev=dec(p);put('decisions/'+p.id,{...prev,tx:at});return[p.id,prev]});log(l.length>1?'تحويل جماعي للإنتاج':'تحويل للإنتاج',l.length>1?null:l[0],{to:l.reduce((a,p)=>a+req(p).make,0),note:l.length>1?l.length+' مستحضراً':''});paint();toast(`حُوّل ${l.length} للإنتاج.`,true)}

/* ---------- log and settings ---------- */
function logv(){const s=sess(),l=Object.values(C.log).sort((a,b)=>a.at<b.at?1:-1),dis=locked()?'disabled':'';
  $('log').innerHTML=`<div><h2>إعدادات الجلسة</h2><div class="cols"><label class="f">تاريخ الجلسة<input type="date" id="sdate" data-set="date" value="${esc(s.date)}" ${dis}></label><label class="f">الحضور<input id="swho" data-set="who" value="${esc(s.who)}" ${dis}></label><label class="f">مُدخل القرارات على هذا الجهاز<select id="role">${['سلسلة التوريد','الإدارة','المبيعات','التسويق','المالية'].map(r=>`<option ${r===who()?'selected':''}>${r}</option>`).join('')}</select></label><label class="f">نمو السوق المفترض 2027 (%)<input id="sg" data-set="g" inputmode="decimal" value="${esc(s.g)}" ${dis}></label><label class="f">أقصى كسب حصة (نقاط)<input id="scap" data-set="cap" inputmode="decimal" value="${esc(s.cap)}" ${dis}></label><label class="f">مخزون آخر السنة (أسابيع تغطية)<input id="swk" data-set="wk" inputmode="decimal" value="${esc(s.wk)}" ${dis}></label></div><p class="mute sm" style="margin-top:10px">نمو السوق وأقصى كسب حصة يغيّران سقف السوق والتنبيهات فوراً. لا يغيّران الكميات المقترحة.</p></div>
  <div><h2>نسخة احتياطية</h2><p style="margin:8px 0 12px">كل تعديل يُحفظ مباشرة في قاعدة البيانات ويظهر على كل الأجهزة. نزّل نسخة إذا أردت الاحتفاظ بصورة عن وضع اليوم.</p><div class="row"><button id="bkp">تنزيل نسخة</button><button id="rst">استرجاع نسخة</button><input type="file" id="rstf" accept=".json" hidden></div></div>
  <div><h2>سجل القرارات</h2>${l.length?`<table class="stack" style="margin-top:10px"><thead><tr><th>الوقت</th><th>الإجراء</th><th>المستحضر</th><th class="num">من</th><th class="num">إلى</th><th>السبب والملاحظة</th><th>المُدخل</th></tr></thead><tbody>${l.slice(0,400).map(x=>`<tr><td>${when(x.at)}</td><td>${esc(x.t)}</td><td class="en">${esc(x.n||'—')}</td><td class="num">${x.from!=null?nf(x.from):'—'}</td><td class="num">${x.to!=null?nf(x.to):'—'}</td><td>${esc([x.why,x.note,x.owner&&'المسؤول '+x.owner].filter(Boolean).join('، ')||'—')}</td><td>${esc(x.by)}</td></tr>`).join('')}</tbody></table>`:'<p class="empty" style="margin-top:10px">لا قرارات بعد. كل اعتماد أو تعديل أو تأجيل يُسجّل هنا مع وقته وسببه.</p>'}</div>`}
const setS=ch=>put('meta/session',{...sess(),...ch});

/* ---------- Excel ---------- */
function xb(){document.querySelectorAll('.xls').forEach(b=>b.hidden=!dl)}
const lib=()=>window.XLSX?Promise.resolve():new Promise((r,j)=>{const s=document.createElement('script');s.src='xlsx.js';s.onload=r;s.onerror=j;document.head.append(s)});
const SN={ok:'معتمد',defer:'مؤجل',open:'بانتظار القرار'};
function sheets(){const D=P.map(p=>{const d=dec(p);return{'الرمز':p.c,'المستحضر':p.n,'الزمرة':p.g,'الشكل':p.f,'فعلي 2026':p.a6,'المبيعات':p.S,'التسويق':p.M,'المالية':p.F,'المقترح':p.q,'الكمية النهائية':curQ(p),'النماذج':curS(p),'البونص':curB(p).t,'الكمية المشمولة بالبونص':curB(p).c,'وحدات مجانية':curB(p).f,'الحالة':SN[st(p)],'السبب':d.why||'','ملاحظة':d.note||'','اعتراضات':DEP.filter(([k])=>d.dep?.[k]==='no').map(([k,l])=>l+': '+(d.depn?.[k]||'')).join(' | '),'المسؤول':st(p)==='defer'?d.owner:'','حتى':st(p)==='defer'?d.due:''}});
  const R=P.filter(p=>dec(p).tx).map(p=>{const r=req(p),q=qr(p,r.make).map(Math.round);return{'الرمز':p.c,'المستحضر':p.n,'الشكل':p.f,'الكمية النهائية':dec(p).q,'FATRS المحلي':r.fq,'FATRS التصدير':r.xq,'النماذج':dec(p).s,'المخزون الحالي':r.stock??'','مخزون آخر السنة':r.cl,'حجم الطبخة':r.batch??'','عدد الطبخات':r.n??'','احتياج الإنتاج':r.make,'الربع 1':q[0],'الربع 2':q[1],'الربع 3':q[2],'الربع 4':q[3],'تاريخ التحويل':when(dec(p).tx)}});
  const G=Object.values(C.log).sort((a,b)=>a.at<b.at?1:-1).map(x=>({'الوقت':when(x.at),'الإجراء':x.t,'المستحضر':x.n,'من':x.from??'','إلى':x.to??'','السبب':x.why||'','ملاحظة':x.note||'','المُدخل':x.by}));
  const Z=GR.map(g=>{const l=inG(g),o={'الزمرة':g};for(const[n,f]of SRC)o[n]=sumOf(l,f);return{...o,'المتفق عليه':gdoc(g).target||'','محسوم':l.filter(p=>st(p)!=='open').length,'العدد':l.length,'ملاحظات':gdoc(g).note||''}});
  const F=fset().map(p=>{const f=fat(p),Q=q4(f.m);return{'الرمز':p.c,'المستحضر':p.n,'الزمرة':p.g,'الشكل':p.f,'FTRS':f.q,'رصيد الوكيل أول 2027':Math.round(f.open),'مصدر الرصيد':f.real?'مُدخل':'تقديري','أشهر التغطية':f.cv,'FATRS':f.tot,...Object.fromEntries(MON.map((m,i)=>[m,f.m[i]])),'الربع 1':Q[0],'الربع 2':Q[1],'الربع 3':Q[2],'الربع 4':Q[3],'رصيد الوكيل آخر 2027':Math.round(f.end),'إشارة':fsig(p,f).join('؛ ').replace(/[\u2066-\u2069]/g,'')}});
  const E=xlines().map(v=>{const q=xfin(v),z=xq4(v,q).z;return{'الرمز':v.p.c,'المستحضر':v.p.n,'الزمرة':v.p.g,'الشكل':v.p.f,'السوق':v.mk,'تصدير 2025':v.a25??'','تصدير 2026':v.a26??'','توقع الاتجاه 2027':xtrend(v)??'','رقم مدير التصدير':v.mg??'','FATRS التصدير النهائي':v.st==='ok'?v.q:'','الربع 1':Math.round(z[0]),'الربع 2':Math.round(z[1]),'الربع 3':Math.round(z[2]),'الربع 4':Math.round(z[3]),'الحالة':v.st==='ok'?'معتمد':'قيد النقاش','ملاحظة':v.note||''}});
  const T=P.map(p=>({p,f:fat(p).tot,x:xp(p).q})).filter(o=>o.f||o.x).map(({p,f,x})=>({'الرمز':p.c,'المستحضر':p.n,'الزمرة':p.g,'الشكل':p.f,'المحلي FTRS':loc(p),'المحلي FATRS':f,'التصدير FATRS':x,'إجمالي التوريد':f+x}));
  return{'القرارات النهائية':D,'الزمر':Z,'FATRS المحلي':F.length?F:[{'ملاحظة':'لا توجد كميات مثبتة بعد'}],'FATRS التصدير':E.length?E:[{'ملاحظة':'لا يوجد تصدير مُدخل بعد'}],'إجمالي التوريد':T.length?T:[{'ملاحظة':'لا توجد كميات مثبتة بعد'}],'أمر الإنتاج':R.length?R:[{'ملاحظة':'لم يُحوّل أي مستحضر بعد'}],'السجل':G.length?G:[{'ملاحظة':'لا قرارات بعد'}]}}
async function excel(){try{await lib();const w=XLSX.utils.book_new(),s=sheets();for(const k in s){const h=XLSX.utils.json_to_sheet(s[k]);h['!cols']=Object.keys(s[k][0]).map(c=>({wch:c==='المستحضر'?34:14}));XLSX.utils.book_append_sheet(w,h,k)}w.Workbook={Views:[{RTL:true}]};
  await dl.save({filename:'قرارات-كميات-2027.xlsx',data:XLSX.write(w,{type:'array',bookType:'xlsx'})});toast('تم تجهيز الملف.')}catch(e){if(e?.code!=='declined')toast('تعذر تنزيل الملف. جرّب مرة أخرى، أو استخدم نسخ المحضر.')}}

/* ---------- fixed quantities of the 23/12 session (p.fx) ---------- */
const FXN='23/12/2026', fxoff=()=>P.filter(p=>{const x=p.fx;if(!x)return false;const b=curB(p);return st(p)!==x.st||curQ(p)!==x.q||curS(p)!==x.s||b.t!==x.bt||(x.bt&&b.c!==Math.min(x.bq??x.q,x.q))});
function fxload(){const l=fxoff(),at=new Date().toISOString();undo=l.map(p=>{const prev=C.decisions[p.id]||null,{st:s,...x}=p.fx;put('decisions/'+p.id,{c:p.c,...base(p),...x,st:s,by:who(),at,...(prev?.tx&&prev.q===x.q?{tx:prev.tx}:{})});delete drafts[p.id];return[p.id,prev]});LS.set('drafts',drafts);setS({fx:FXN});log('تحميل الكميات المعتمدة',null,{note:`${l.length} مستحضراً من ملف جلسة ${FXN}`});paint();return l.length}
const fxauto=()=>{if(!ro&&!frozen()&&!Object.keys(C.decisions).length&&P.some(p=>p.fx)){fxload();undo=null}};
function fxbar(){const e=$('fxbar'),l=live&&sess().fx!==FXN?fxoff():[];e.hidden=!l.length;if(!l.length)return;const t=P.reduce((a,p)=>a+(p.fx?.q||0),0);
  e.innerHTML=`<span><b>الكميات هنا غير مطابقة لملف جلسة ${FXN}.</b> المعروض ${nf(totals().q)}، والملف ${nf(t)}. الفرق في ${l.length} مستحضراً.</span>${locked()?'':'<button id="fxgo" class="main">تحميل كميات الملف</button><button id="fxno">إبقاء المعروض</button>'}`}

/* ---------- paint and events ---------- */
const V={summary,fatrs,export:xport,production,log:logv};
function paint(){if(!ready)return;LS.set('ui',ui);const v=$('list').scrollTop;top();fxbar();list();$('list').scrollTop=v;if(ui.tab==='decide')panel();else{V[ui.tab]();lab($(ui.tab))}status()}
function go(t){if(!['decide','summary','fatrs','export','production','log'].includes(t))t='decide';ui.tab=t;for(const b of $('tabs').children)b.toggleAttribute('aria-current',false),b.dataset.t===t&&b.setAttribute('aria-current','page');for(const s of['decide','summary','fatrs','export','production','log'])$(s).hidden=s!==t;$('main').scrollTop=0;paint()}
const typing=()=>{const e=document.activeElement;return e&&/INPUT|TEXTAREA|SELECT/.test(e.tagName)&&e.id!=='search'&&!(Date.now()-touch>15000&&!raw)};let touch=0,raw=false;for(const x of['input','focusin','change'])document.addEventListener(x,()=>{touch=Date.now();raw=x==='input'},true);setInterval(()=>settle(),5000);
let dirty=false;const remote=()=>{refresh();if(!ready)return;if(typing()||down||$('dlg').open){dirty=true;top();status();return}paint()};
let down=false;document.addEventListener('pointerdown',()=>down=true,true);for(const x of['pointerup','pointercancel'])document.addEventListener(x,()=>setTimeout(()=>{down=false;settle()},60),true);
const settle=()=>{if(dirty&&!down&&!typing()&&!$('dlg').open){dirty=false;paint()}};document.addEventListener('focusout',()=>setTimeout(settle,200));
document.addEventListener('click',e=>{if(e.target.closest('.ck'))return;const b=e.target.closest('button,tr[data-g],tr[data-id]');if(!b)return;const D=b.dataset,p=sel();
  if(D.fam){const k=D.fam[0],n=D.fam.slice(2),x=inG(ui.g).filter(p=>k==='i'?ing(p).includes(n):brand(p)===n).map(p=>p.id),S=new Set(picked().map(p=>p.id)),all=x.every(i=>S.has(i));for(const i of x)all?S.delete(i):S.add(i);return repick([...S])}
  if(D.g){if(D.g!==ui.g)ui.pick=[];ui.g=D.g;ui.lv='g';ui.f='open';ui.q=$('search').value='';$('decide').classList.add('open');paint();$('panel').scrollTop=0;$('list').scrollTop=0;return}
  if(D.gb)return bulk(D.gb);
  if(D.t){location.hash=D.t;return go(D.t)}
  if(D.f){ui.f=D.f;ui.q=$('search').value='';list();$('list').scrollTop=0;LS.set('ui',ui);return}
  if(D.id){ui.sel=D.id;ui.lv='p';if(!shown.includes(byId[D.id])){ui.f='all';list()}$('decide').classList.add('open');list2();panel();$('panel').scrollTop=0;return}
  if(D.use){edit(p,{q:+D.use});$('qty').value=nf(+D.use);return seg(p)}
  if(D.st){const q=Math.round((work(p).q||0)*(1+D.st/100)/100)*100;edit(p,{q});$('qty').value=nf(q);return seg(p)}
  if(D.bt!==undefined){edit(p,{bt:D.bt});$('bt').value=D.bt;return bline(p)}
  if(D.bp){const v=+D.bp===1?null:Math.round((work(p).q||0)*D.bp/100)*100;edit(p,{bq:v});$('bq').value=v==null?'':nf(v);return bline(p)}
  if(D.dep){const[k,v]=D.dep.split(':'),dep={...work(p).dep};dep[k]=dep[k]===v?'':v;edit(p,{dep});b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',dep[k]===x.dataset.dep.split(':')[1]));$('dn'+k).hidden=dep[k]!=='no';if(dep[k]==='no')$('dn'+k).focus();return}
  if(D.xb){const i=b.closest('tr').dataset.xl,v=xlines().find(x=>x.i===i);if(D.xb==='ok')return xok([v]);if(D.xb==='open'){xput(i,{st:''});log('إعادة فتح تصدير',v.p,{from:v.q,note:v.mk});return paint()}return ask(`حذف ${v.p.n} من سوق ${v.mk}؟`,'حذف',()=>{put('supply/'+i,null);log('حذف تصدير',v.p,{from:xfin(v)??undefined,note:v.mk});paint()})}
  if(D.tx)return transfer([byId[D.tx]]);
  if(b.id==='xtpl')return xtpl();if(b.classList.contains('xls'))return excel();
  const step=n=>{const i=shown.indexOf(p),x=shown[i+n]||(i<0&&shown[0]);if(x){ui.sel=x.id;ui.lv='p';list2();panel();$('panel').scrollTop=0}};
  ({ok:()=>decide('ok'),defer:()=>{$('deferbox').hidden=!$('deferbox').hidden;$('owner').focus()},dodefer:()=>decide('defer'),next:()=>step(1),prev:()=>step(-1),back:()=>$('decide').classList.remove('open'),undo:doUndo,bulk:()=>bulk(),
    board:()=>{ui.lv='b';paint();$('panel').scrollTop=0},gopen2:()=>{ui.lv='g';$('decide').classList.add('open');paint()},nopick:()=>repick([]),bok:boardOk,
    allg:()=>{ui.g='';ui.lv='g';ui.q=$('search').value='';paint();$('panel').scrollTop=0},gopen:()=>{ui.lv='g';$('decide').classList.add('open');paint();$('panel').scrollTop=0},
    gstart:()=>{ui.f='open';ui.q=$('search').value='';list();if(shown[0]){ui.sel=shown[0].id;ui.lv='p';paint();$('panel').scrollTop=0}},
    reopen:()=>{const prev=dec(p);edit(p,pick(prev));put('decisions/'+p.id,null);log('إعادة فتح',p,{from:prev.q});undo=[[p.id,prev]];paint();toast(prev.tx?'أُعيد فتحه وسُحب من أمر الإنتاج.':'أُعيد فتح القرار.',true)},
    txall:()=>{const l=P.filter(x=>prod(x)&&st(x)==='ok'&&!dec(x).tx);ask(`سيُحوّل ${l.length} مستحضراً للإنتاج، ويُقفل تعديل كمياتها إلا بإعادة فتح مسجّلة.`,'تحويل للإنتاج',()=>transfer(l))},
    freeze:()=>ask(`تجميد الخطة على ${nf(totals().q)} وحدة. لن يُقبل أي تعديل إلا بعد فك التجميد.`,'تجميد الخطة',()=>{setS({frozen:new Date().toISOString()});log('تجميد الخطة',null,{to:totals().q});paint()}),
    thaw:()=>ask('فك التجميد يسمح بتعديل القرارات من جديد، ويُسجّل بالسجل.','فك التجميد',()=>{setS({frozen:''});log('فك التجميد',null,{});paint()}),
    xadd,xup:()=>$('xfile').click(),xall:()=>{const l=xready();ask(`سيُعتمد ${l.length} سطراً بمجموع ${nf(l.reduce((a,v)=>a+xfin(v),0))} وحدة، بالرقم النهائي، أو برقم مدير التصدير حيث لم يُكتب رقم نهائي.`,'اعتماد',()=>xok(l))},xmin:()=>navigator.clipboard.writeText(xminutes()).then(()=>toast('نُسخ محضر التصدير.'),()=>toast('المتصفح منع النسخ.')),
    fimp:fimport,fxgo:()=>ask('ستحل كميات الملف محل القرارات المختلفة هنا. يمكنك التراجع بعدها مباشرة.','تحميل',()=>{const n=fxload();toast(`حُمّلت كميات ${n} مستحضراً.`,true)}),fxno:()=>{setS({fx:FXN});paint()},
    bkp:()=>TK.backup(C),rst:()=>$('rstf').click(),
    copy:()=>navigator.clipboard.writeText(minutes()).then(()=>toast('نُسخ المحضر.'),()=>toast('المتصفح منع النسخ.'))})[b.id]?.()});
const list2=()=>{LS.set('ui',ui);$('list').querySelectorAll('button').forEach(b=>b.setAttribute('aria-current',ui.lv==='p'&&b.dataset.id===ui.sel));$('list').querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'})};
document.addEventListener('input',e=>{const t=e.target,p=sel();
  if(t.id==='xfq'){ui.xq=t.value;return xtable()}
  if(t.id==='ffq'){ui.fq=t.value;return ftable(fsum())}
  if(t.dataset.bk){const x=byId[t.closest('tr').dataset.r],k=t.dataset.bk;if(k==='bt'){if(!t.value.trim()||offer(t.value))edit(x,{bt:t.value.trim()})}else edit(x,{[k]:k==='q'?num(t.value)||0:num(t.value)});return bsum()}
  if(t.id==='search'){ui.q=t.value;return list()}
  if(t.id==='qty'){edit(p,{q:num(t.value)});return seg(p)}
  if(t.id==='bq'){edit(p,{bq:num(t.value)});return bline(p)}
  if(t.id==='bt'){if(!t.value.trim()||offer(t.value))edit(p,{bt:t.value.trim()});return bline(p)}
  if(t.id==='smp'){edit(p,{s:num(t.value)||0});return seg(p)}
  if(['note','why','owner','due'].includes(t.id))return edit(p,{[t.id]:t.value});
  if(t.dataset.dn)return edit(p,{depn:{...work(p).depn,[t.dataset.dn]:t.value}})});
document.addEventListener('change',e=>{const t=e.target;
  if(t.id==='rstf'){const f=t.files[0];t.value='';if(f)TK.read(f).then(j=>ask(`النسخة فيها ${Object.keys(j.state.decisions).length} قراراً. ستحل محل القرارات الحالية عند كل المستخدمين.`,'استرجاع',()=>{for(const c of['decisions','supply','meta'])for(const i in C[c])if(!(i in j.state[c]))Q[c+'/'+i]=null;for(const c in C)for(const i in j.state[c])if(JSON.stringify(C[c][i])!==JSON.stringify(j.state[c][i]))Q[c+'/'+i]=j.state[c][i];drafts={};LS.set('pend',Q);LS.set('drafts',drafts);refresh();flush();paint();toast('استُرجعت النسخة.')}),()=>toast('الملف ليس نسخة احتياطية صالحة.'));return}if(t.dataset.pk){const S=new Set(picked().map(p=>p.id));t.checked?S.add(t.dataset.pk):S.delete(t.dataset.pk);return repick([...S])}
  if(t.dataset.bk){const x=byId[t.closest('tr').dataset.r],d=work(x),k=t.dataset.bk;if(k==='bt'){if(t.value.trim()&&!offer(t.value))toast('اكتب العرض بصيغة 10+1.');const o=offer(d.bt);t.value=o?o.join('+'):'';edit(x,{bt:t.value})}else t.value=d[k]==null?'':nf(d[k]);return bsum()}
  if(t.id==='bt'){if(t.value.trim()&&!offer(t.value))toast('اكتب العرض بصيغة 10+1.');const o=offer(work(sel()).bt);t.value=o?o.join('+'):'';edit(sel(),{bt:t.value});return bline(sel())}
  if(t.id==='qty'||t.id==='smp'||t.id==='bq'){const v=num(t.value);t.value=v==null?'':nf(v)}
  if(t.id==='gt'||t.id==='gnote'){const g=ui.g,o=gdoc(g),v=t.id==='gt'?{target:num(t.value)||null}:{note:t.value.trim()};put('meta/'+gid(g),{g,note:'',target:null,...o,...v,by:who(),at:new Date().toISOString()});log(t.id==='gt'?'رقم متفق عليه للزمرة':'ملاحظة زمرة',null,{note:g+(v.note?': '+v.note:''),to:v.target??null});if(t.id==='gt')t.value=v.target?nf(v.target):'';dirty=true}
  if(t.id==='xfile'){const f=t.files[0];t.value='';if(f)xread(f);return}
  if(t.id==='xfm'){ui.xm=t.value;LS.set('ui',ui);return xtable()}
  if(t.dataset.xs){put('meta/xsession',{...xses(),[t.dataset.xs]:t.value.trim(),at:new Date().toISOString()});return}
  if(t.dataset.x){const tr=t.closest('tr'),i=tr.dataset.xl,k=t.dataset.x,o=C.supply[i];if(k==='note')xput(i,{note:t.value.trim()});else if(k[0]==='r'){const r=[0,1,2,3].map(j=>o.r?.[j]??null);r[+k[1]]=num(t.value);xput(i,{r:r.some(x=>x!=null)?r:null})}else xput(i,{[k]:num(t.value)});
    if(k!=='note'){const x=num(t.value);t.value=x==null?'':nf(x)}return xsync(tr)}
  if(t.id==='ffg'){ui.fg=t.value;LS.set('ui',ui);return ftable(fsum())}
  if(t.id==='ffr'){setS({fr:+t.value});log('تغيير إعداد',null,{note:'الوحدات المجانية: '+(+t.value?'فوق الكمية':'ضمن الكمية')});return fatrs()}
  if(t.id==='ffc'){const v=dnum(t.value);if(v==null||!(v>=0&&v<=3)){t.value=sess().fc??1;return toast('أدخل رقماً بين 0 و3.')}setS({fc:v});log('تغيير إعداد',null,{note:'تغطية رصيد الوكيل بالأشهر: '+v});return fatrs()}
  if(t.dataset.fa){const tr=t.closest('tr'),x=byId[tr.dataset.f],k=t.dataset.fa,v=k==='lm'?+t.value:k==='ag'?num(t.value):dnum(t.value),o={...C.supply[x.id]};if(k==='cv'&&v!=null&&!(v>=0&&v<=3)){toast('أدخل رقماً بين 0 و3.');return fredo(tr)}if(v==null)delete o[k];else o[k]=v;put('supply/'+x.id,o);return fredo(tr)}
  if(t.id==='sort'){ui.s=t.value;list();LS.set('ui',ui)}
  if(t.id==='role')LS.set('role',t.value);
  if(t.id==='lf'){ui.form=t.value;$('cap').value=sess().caps[ui.form]?nf(sess().caps[ui.form]):'';load();LS.set('ui',ui)}
  if(t.id==='cap'){const v=num(t.value);setS({caps:{...sess().caps,[ui.form]:v||0}});t.value=v?nf(v):'';load()}
  if(t.dataset.sup){const tr=t.closest('tr'),p=byId[tr.dataset.p],v=num(t.value);put('supply/'+p.id,{...C.supply[p.id],[t.dataset.sup]:v});t.value=v==null?'':nf(v);
    tr.querySelectorAll('.c').forEach(x=>x.remove());tr.lastElementChild.insertAdjacentHTML('beforebegin',pcalc(p));load()}
  if(t.dataset.set){const k=t.dataset.set;let v=t.value;if(['g','cap','wk'].includes(k)){v=parseFloat(v);if(!(v>=0&&v<=100)){t.value=sess()[k];return toast('أدخل رقماً بين 0 و100.')}}log('تغيير إعداد',null,{note:({g:'نمو السوق',cap:'أقصى كسب حصة',wk:'أسابيع تغطية',date:'تاريخ الجلسة',who:'الحضور'})[k]+': '+v});setS({[k]:v});top()}});
document.addEventListener('keydown',e=>{if(ui.tab!=='decide'||$('dlg').open)return;if(e.ctrlKey&&e.key==='Enter'){e.preventDefault();$('ok')?.click()}else if(e.altKey&&e.key==='ArrowDown'){e.preventDefault();$('next')?.click()}else if(e.altKey&&e.key==='ArrowUp'){e.preventDefault();$('prev')?.click()}});
addEventListener('hashchange',()=>go(location.hash.slice(1)));
addEventListener('claude:export',e=>{try{e.detail.setRows('#list',sheets()['القرارات النهائية'])}catch{}});

/* ---------- start ---------- */
async function connect(){dl=TK.dl;xb();srv=TK.cached();db=TK;refresh();paint();
  TK.start({down:m=>{live=false;bad=m;status()},state:(s,move)=>{srv=s;
    if(!live){for(const k of Object.keys(Q)){const[c,i]=k.split('/'),x=s[c][i];if(x?.at&&(!Q[k]||Q[k].at<x.at))delete Q[k]}old.clear();
      if(move){Object.assign(Q,move.puts);const n=Object.keys(move.puts).filter(k=>k.startsWith('decisions/')).length;if(n||move.kept)toast(`انتقلت قرارات هذا الجهاز إلى قاعدة البيانات (${n})`+(move.kept?`، و${move.kept} بقيت بقيمتها الأحدث في القاعدة.`:'.'))}
      LS.set('pend',Q);if(move)TK.moved();live=true;bad='';refresh();fxauto();flush()}
    remote()}});return}
async function artifactConnect(){const c=window.claude;if(!c?.use){status();return}
  c.use('downloads').then(d=>{dl=d;xb()}).catch(()=>{});
  c.use('user').then(async u=>{if(u&&(await u.can('data.write'))===false){ro=true;paint()}}).catch(()=>{});
  db=await c.use('db').catch(()=>null);if(!db){bad='قاعدة البيانات غير متاحة هنا';status();return}
  const err=e=>{live=false;bad='انقطع الاتصال بقاعدة البيانات: أعد تحميل الصفحة';status()};
  const sub=(n,q)=>q.onSnapshot(s=>{const o={};s.docs.forEach(d=>o[d.id]=d.data());srv[n]=o;
    if(!s.metadata.fromCache){for(const k of[...old])if(k.startsWith(n+'/')){const x=o[k.split('/')[1]];if(x?.at&&(!Q[k]||Q[k].at<x.at)){delete Q[k];LS.set('pend',Q)}old.delete(k)}
      if(n==='decisions'&&!live){live=true;bad='';flush()}}
    remote()},err);
  sub('decisions',db.collection('decisions'));sub('supply',db.collection('supply'));sub('meta',db.collection('meta'));sub('log',db.collection('log').orderBy('at','desc').limit(1000));
  setTimeout(()=>{if(!live&&!bad){bad='قاعدة البيانات لا تستجيب بعد';status()}},10000)}
TK.load().then(d=>{P=d;for(const p of P){p.id=id(p.c);byId[p.id]=p}for(const p of P)p.k=cls(p);
  GR=[...new Set(P.map(p=>p.g))].sort((a,b)=>(a==='غير مصنف')-(b==='غير مصنف')||sumOf(inG(b),p=>p.q)-sumOf(inG(a),p=>p.q));if(!GR.includes(ui.g)){ui.g='';ui.lv='g'}$('sort').value=ui.s;ui.q='';if(!FIL[ui.f])ui.f='open';
  ready=true;if(!byId[ui.sel]){ui.sel=P[0].id;ui.lv='g'}go(location.hash.slice(1)||'decide');connect()
}).catch(e=>{console.error(e);$('panel').innerHTML='<div class="empty">تعذر تحميل بيانات المستحضرات. أعد تحميل الصفحة.</div>'});
}
