"use strict";
/* Online mode: products are AES-GCM encrypted in the page, session data lives in the Supabase table "docs" (data = null means deleted). */
window.TK=(()=>{
  const URL_='https://avovxbwvnavatfvjggdz.supabase.co',KEY='sb_publishable_caTZ9KJBpeKeOGF9jex2jg_suWSNwtm',COLS=['decisions','supply','log','meta'],b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const ls={get(k){try{return JSON.parse(localStorage.getItem('tk27.'+k))}catch{return null}},set(k,v){try{localStorage.setItem('tk27.'+k,JSON.stringify(v));return true}catch{return false}}};
  const blank=()=>({decisions:{},supply:{},log:{},meta:{}}),fill=s=>({...blank(),...s});
  const file=(name,data,type)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)};
  let pw='',sb,cb,S=blank(),T={},since='',up=false,first=true,running=false,more=false,again=0,chan,joined=false,emitT;

  /* ---------- products ---------- */
  async function open(p){const e=await(await fetch('data.enc.json')).json();
    const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(p),'PBKDF2',false,['deriveKey']);
    const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:b64(e.salt),iterations:e.iterations},k,{name:'AES-GCM',length:256},false,['decrypt']);
    const z=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(e.iv)},key,b64(e.data));
    return JSON.parse(new TextDecoder().decode(z))}
  const load=()=>new Promise(done=>{const d=document.getElementById('lock'),f=d.querySelector('form'),m=d.querySelector('#lockm'),b=f.querySelector('button');d.addEventListener('cancel',e=>e.preventDefault());d.showModal();
    f.addEventListener('submit',async e=>{e.preventDefault();if(b.disabled)return;b.disabled=true;m.textContent='جارٍ الفتح…';
      try{const t=document.getElementById('pw').value.trim(),p=await open(t);pw=t;document.getElementById('pw').value='';d.close();done(p)}
      catch(x){m.textContent=x?.name==='OperationError'?'كلمة السر غير صحيحة.':'تعذر تحميل البيانات. تحقق من الاتصال وحاول مرة أخرى.'}
      b.disabled=false})});

  /* ---------- moving what this browser saved before the database existed ---------- */
  const FXT='تحميل الكميات المعتمدة',DEF={g:10,cap:5,wk:0,date:'2026-12-22',who:''};
  const canon=o=>JSON.stringify(o,(k,v)=>k==='at'||k==='by'?undefined:v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(x=>[x,v[x]])):v);
  /* db and mine -> writes for the database. Newest entry wins, but rows that were only loaded from the approved file never beat a hand-made decision. */
  function merge(db,mine,gone=new Set()){const puts={};let kept=0;
    const auto=s=>{const t=Object.values(s.log).filter(x=>x.t===FXT).map(x=>Date.parse(x.at));return d=>t.some(x=>Math.abs(x-Date.parse(d.at))<3000)},da=auto(db),ma=auto(mine);
    for(const c of COLS)for(const[i,m]of Object.entries(mine[c])){const d=db[c][i],k=c+'/'+i;
      if(!d){if(!gone.has(k))puts[k]=m;continue}
      if(c==='log'||canon(d)===canon(m))continue;
      if(k==='meta/session'){const o={...d};for(const f in m)if(f!=='caps'&&(d[f]==null||d[f]===DEF[f]))o[f]=m[f];o.caps={...m.caps,...d.caps};if(canon(o)!==canon(d))puts[k]=o;continue}
      if(!m.at||!d.at){const o={...d};for(const f in m)if(d[f]==null)o[f]=m[f];if(canon(o)!==canon(d))puts[k]=o;continue}
      const a=c==='decisions'&&ma(m),b=c==='decisions'&&da(d),win=a!==b?b:m.at>d.at,w=win?m:d,l=win?d:m;
      const o=l.tx&&!w.tx&&l.q===w.q&&w.st==='ok'?{...w,tx:l.tx}:w;
      if(o!==d)puts[k]=o;if(!win&&!a)kept++}
    return{puts,kept}}

  /* ---------- database ---------- */
  const net=e=>!e?.code||e.code==='offline'||e.status===0||e.status>=500||e.status===401||/^PGRST30/.test(e.code);
  const ok=r=>{if(r.error)throw{code:r.error.code,status:r.status,message:r.error.message};return r.data};
  function put(row){const k=row.col+'/'+row.id;if(T[k]&&T[k]>=row.updated_at)return false;T[k]=row.updated_at;if(row.data===null)delete S[row.col][row.id];else S[row.col][row.id]=row.data;return true}
  const emit=()=>{clearTimeout(emitT);emitT=setTimeout(()=>{ls.set('cache',S);if(up)cb.state(S)},60)};
  async function login(){let r;try{r=await fetch(URL_+'/functions/v1/open',{method:'POST',headers:{'content-type':'application/json',apikey:KEY},body:JSON.stringify({pw})})}catch{throw{code:'offline'}}
    if(!r.ok)throw{code:r.status===401?'password':'offline'};const{error}=await sb.auth.setSession(await r.json());if(error)throw{code:'offline'}}
  async function pull(){let from=since?new Date(Date.parse(since)-30000).toISOString():'',n=0;
    for(;;){let q=sb.from('docs').select('col,id,data,updated_at').order('updated_at').limit(1000);if(from)q=q.gte('updated_at',from);
      const l=ok(await q);for(const r of l){if(put(r))n++;if(r.updated_at>since)since=r.updated_at}
      const end=l.at(-1)?.updated_at;if(l.length<1000||end===from)return n;from=end}}
  function listen(){if(chan)sb.removeChannel(chan);joined=false;
    chan=sb.channel('docs').on('postgres_changes',{event:'*',schema:'public',table:'docs'},p=>{if(p.new?.col&&p.new.data!==undefined&&put(p.new))emit()})
      .on('system',{},p=>{if(p.extension==='postgres_changes'&&p.status==='ok')sync()})/* changes flow only from here on: read what came before */
      .subscribe(s=>{joined=s==='SUBSCRIBED';if(joined)sync()})}
  function lost(e){up=false;cb.down(e?.code==='password'?'كلمة السر لا تفتح قاعدة البيانات':'لا يوجد اتصال بقاعدة البيانات')}
  /* one attempt at a time: sign in if needed, read what changed, tell the page */
  async function sync(){if(running){more=true;return}running=true;more=false;
    try{if(!(await sb.auth.getSession()).data.session)await login();
      const n=await pull();again=0;
      if(!up){let move=null;const mine=first&&!ls.get('moved')?ls.get('local'):null;
        if(mine){let id=ls.get('device');if(!id){id=crypto.randomUUID();ls.set('device',id)}
          ok(await sb.from('device_backups').insert({device:id,state:fill(mine)}));
          move=merge(S,fill(mine),new Set(Object.keys(T).filter(k=>{const[a,b]=k.split('/');return!(b in S[a])})))}
        up=true;first=false;ls.set('cache',S);cb.state(S,move);if(!chan)listen()}
      else if(n)emit()}
    catch(e){console.warn('sync',e?.code||e);if(e?.status===401)await sb.auth.signOut({scope:'local'}).catch(()=>{});if(net(e)||e?.code==='password'||!up)lost(e);if(e?.code!=='password')setTimeout(sync,Math.min(1000*2**again++,20000))}
    finally{running=false;if(more&&up)sync()}}
  function start(h){cb=h;sb=supabase.createClient(URL_,KEY,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:false}});
    sync();setInterval(()=>{if(!document.hidden)sync()},15000);
    const wake=()=>{if(!document.hidden){if(up&&!joined)listen();sync()}};document.addEventListener('visibilitychange',wake);addEventListener('online',wake);addEventListener('offline',()=>lost())}
  /* rows: [[path,data|null]] */
  async function save(rows){let l;try{l=ok(await sb.from('docs').upsert(rows.map(([k,data])=>{const[col,id]=k.split('/');return{col,id,data}}),{onConflict:'col,id'}).select('col,id,data,updated_at'))}
    catch(e){if(net(e)){lost();setTimeout(sync,1500);throw{code:'offline'}}throw{code:'invalid_argument'}}
    l.forEach(put);ls.set('cache',S)}
  return{load,start,save,merge,moved:()=>ls.set('moved',new Date().toISOString()),cached:()=>fill(ls.get('cache')||ls.get('local')),
    dl:{save:async({data,filename:n})=>file(/^[\w.-]+$/.test(n)?n:'decisions-2027.xlsx',data,'application/octet-stream')},
    backup:state=>file('decisions-backup-2027.json',JSON.stringify({kind:'tk27',at:new Date().toISOString(),state}),'application/json'),
    read:async f=>{const j=JSON.parse(await f.text());if(j.kind!=='tk27'||!COLS.every(k=>j.state?.[k]&&typeof j.state[k]==='object'))throw 0;return j}}
})();
