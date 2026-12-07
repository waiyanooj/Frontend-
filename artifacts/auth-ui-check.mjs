import fs from 'node:fs/promises';
const target=await(await fetch('http://localhost:9333/json/new?about:blank',{method:'PUT'})).json();
const ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}));let id=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){const [r,j]=pending.get(m.id);pending.delete(m.id);m.error?j(m.error):r(m.result)}};
const call=(method,params={})=>new Promise((r,j)=>{pending.set(++id,[r,j]);ws.send(JSON.stringify({id,method,params}))});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};const pause=()=>new Promise(r=>setTimeout(r,1500));
await call('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await call('Page.navigate',{url:'http://localhost:5173'});await pause();
await ev("sessionStorage.removeItem('ironpulse-session');location.reload()");await pause();
await fs.mkdir('artifacts/auth-ui',{recursive:true});
const shot=async name=>{const s=await call('Page.captureScreenshot',{format:'png'});await fs.writeFile('artifacts/auth-ui/'+name+'.png',Buffer.from(s.data,'base64'))};
for(let i=0;i<20 && !await ev("!!document.querySelector('.auth-screen')");i++) await pause(); await shot('login-desktop');
for(const role of ['Admin','Receptionist','Trainer','Accountant']){
await ev(`document.querySelector('input[value="${role}"]').click();document.querySelector('form').requestSubmit()`);await pause();
if(await ev("JSON.parse(sessionStorage.getItem('ironpulse-session')).role")!==role)throw Error('Wrong role');
await ev("document.querySelector('.topbar .auth-logout-button').click()");await pause();
if(role==='Admin')await shot('logout-dialog');
await ev("document.querySelector('dialog .secondary').click()");await pause();if(await ev("!!document.querySelector('dialog')"))throw Error('Cancel failed');
await ev("document.querySelector('.topbar .auth-logout-button').click()");await pause();await ev("document.querySelector('dialog .primary').click()");await pause();
if(await ev("sessionStorage.getItem('ironpulse-session')!==null || !document.querySelector('.auth-signed-out')"))throw Error('Logout failed');console.log(role+': login, cancel and logout passed');
}
await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await pause();await shot('login-mobile');console.log('Mobile overflow:',await ev('document.documentElement.scrollWidth>innerWidth'));
await call('Page.close');ws.close();

