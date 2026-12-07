import fs from 'node:fs/promises';
const target=await(await fetch('http://localhost:9333/json/new?about:blank',{method:'PUT'})).json();
const ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}));let id=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){const [r,j]=pending.get(m.id);pending.delete(m.id);m.error?j(m.error):r(m.result)}};
const call=(method,params={})=>new Promise((r,j)=>{pending.set(++id,[r,j]);ws.send(JSON.stringify({id,method,params}))});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};const pause=()=>new Promise(r=>setTimeout(r,1500));
await call('Page.navigate',{url:'http://localhost:5173'});await pause();
await ev("sessionStorage.setItem('ironpulse-session',JSON.stringify({name:'Alex Morgan',role:'Admin',auth_id:1}));location.hash='/reports';location.reload()");
for(let i=0;i<20 && !await ev("!!document.querySelector('.report-filters')");i++)await pause();
await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:'C:\\Users\\wiayan\\Frontend\\artifacts\\export-check'});
await ev("document.querySelector('.heading-actions button').click()");await pause();await ev("document.querySelector('dialog .primary').click()");await pause();await pause();
console.log('Excel files:',await fs.readdir('artifacts/export-check'));
await ev("document.querySelector('.heading-actions button').click()");await pause();await ev("document.querySelector('dialog .secondary').click()");await pause();
const tabs=await(await fetch('http://localhost:9333/json/list')).json();console.log('PDF print tab:',tabs.some(t=>t.title==='financial-report'));
await call('Page.close');ws.close();


