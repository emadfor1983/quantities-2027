"use strict";
/* Standalone mode: products are AES-GCM encrypted, session data stays in this browser. */
window.TK=(()=>{
  const KEY='tk27.local',b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  let state;try{state=JSON.parse(localStorage.getItem(KEY))}catch{}
  state={decisions:{},supply:{},log:{},meta:{},...state};
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(state))}catch{throw{code:'local_full'}}};
  const doc=k=>{const[a,b]=k.split('/');return{set:async v=>{state[a][b]=v;save()},delete:async()=>{delete state[a][b];save()}}};
  const file=(name,data,type)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)};
  async function open(pw){const e=await(await fetch('data.enc.json')).json();
    const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);
    const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:b64(e.salt),iterations:e.iterations},k,{name:'AES-GCM',length:256},false,['decrypt']);
    const z=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(e.iv)},key,b64(e.data));
    return JSON.parse(new TextDecoder().decode(z))}
  const load=()=>new Promise(done=>{const d=document.getElementById('lock'),f=d.querySelector('form'),m=d.querySelector('#lockm'),b=f.querySelector('button');d.addEventListener('cancel',e=>e.preventDefault());d.showModal();
    f.addEventListener('submit',async e=>{e.preventDefault();if(b.disabled)return;b.disabled=true;m.textContent='جارٍ الفتح…';
      try{const p=await open(document.getElementById('pw').value.trim());document.getElementById('pw').value='';d.close();done(p)}
      catch(x){m.textContent=x?.name==='OperationError'?'كلمة السر غير صحيحة.':'تعذر تحميل البيانات. تحقق من الاتصال وحاول مرة أخرى.'}
      b.disabled=false})});
  return{load,doc,get state(){return structuredClone(state)},
    dl:{save:async({data,filename:n})=>file(/^[\w.-]+$/.test(n)?n:'decisions-2027.xlsx',data,'application/octet-stream')},
    backup:()=>file('decisions-backup-2027.json',JSON.stringify({kind:'tk27',at:new Date().toISOString(),state}),'application/json'),
    read:async f=>{const j=JSON.parse(await f.text());if(j.kind!=='tk27'||!['decisions','supply','log','meta'].every(k=>j.state?.[k]&&typeof j.state[k]==='object'))throw 0;return j},
    restore:s=>{state=s;save()}}
})();
