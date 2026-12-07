import fs from 'node:fs/promises';
const tabs = await (await fetch('http://localhost:9333/json/list')).json();
const ws = new WebSocket(tabs.find(t => t.type === 'page' && t.url === 'about:blank').webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (pending.has(m.id)) { const [resolve,reject] = pending.get(m.id); pending.delete(m.id); m.error ? reject(m.error) : resolve(m.result); } };
const call = (method, params = {}) => new Promise((resolve,reject) => { pending.set(++id,[resolve,reject]); ws.send(JSON.stringify({id,method,params})); });
const pause = () => new Promise(r => setTimeout(r, 650));
const evaluate = async expression => { const r = await call('Runtime.evaluate', {expression, returnByValue:true, awaitPromise:true}); if(r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
await call('Page.enable');
await call('Emulation.setDeviceMetricsOverride',{width:1440,height:1050,deviceScaleFactor:1,mobile:false});
await call('Page.navigate',{url:'http://localhost:5173'}); await pause();
const shot = async name => { await evaluate('document.fonts.ready'); await pause(); const r = await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false}); await fs.writeFile(new URL(`screenshots/${name}.png`,import.meta.url),Buffer.from(r.data,'base64')); console.log(name); };
await shot('01-login');
await evaluate("document.querySelector('form').requestSubmit()"); await pause();
await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:35,y:300}); await pause();
await shot('02-dashboard');
const routes = ['members','plans','subscriptions','payments','attendance','classes','categories','expenses','reports','payment-report','promotions','staff','trainers','equipment','users','notifications'];
for(const route of routes){
 await evaluate(`location.hash='/${route}'; window.scrollTo(0,0)`); await pause();
 await shot(route);
 if(['members','subscriptions','payments'].includes(route)){
  await evaluate("document.querySelector('.heading-actions .primary').click()"); await pause(); await shot(`${route}-form`);
  await evaluate("document.querySelector('dialog').close(); document.querySelector('dialog button[aria-label=\"Close\"]')?.click()");
  await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 }
}
ws.close();
