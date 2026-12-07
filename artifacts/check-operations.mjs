import fs from 'node:fs/promises';
const version=await(await fetch('http://localhost:9333/json/version')).json();
async function connect(url){const ws=new WebSocket(url);await new Promise(r=>ws.addEventListener('open',r,{once:true}));let id=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){const [r,j]=pending.get(m.id);pending.delete(m.id);m.error?j(m.error):r(m.result)}};return {ws,call:(method,params={})=>new Promise((r,j)=>{pending.set(++id,[r,j]);ws.send(JSON.stringify({id,method,params}))})}}
const browser=await connect(version.webSocketDebuggerUrl);
const {browserContextId}=await browser.call('Target.createBrowserContext');
let page;
try{
 const {targetId}=await browser.call('Target.createTarget',{url:'about:blank',browserContextId});
 const tabs=await(await fetch('http://localhost:9333/json/list')).json();page=await connect(tabs.find(t=>t.id===targetId).webSocketDebuggerUrl);
 const ev=async expression=>{const r=await page.call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
 const pause=()=>new Promise(r=>setTimeout(r,200));
 const wait=async expression=>{for(let i=0;i<60;i++){if(await ev(expression))return;await pause()}throw Error('Timed out: '+expression)};
 await page.call('Emulation.setDeviceMetricsOverride',{width:1440,height:1050,deviceScaleFactor:1,mobile:false});
 await page.call('Page.navigate',{url:'http://localhost:5173'});await wait("!!document.querySelector('.auth-screen')");
 await ev("document.querySelector('form').requestSubmit()");await wait("!!document.querySelector('.topbar')");
 for(const route of ['daily-passes','pass-sales','staff-attendance','staff-reports','class-attendance','announcements','classes','notifications','members','subscriptions','payments','reports']){
  await ev(`location.hash='/${route}'`);await pause();const text=await ev('document.body.innerText');if(text.includes('Unexpected Application')||!await ev("!!document.querySelector('.panel')"))throw Error('Route failed '+route);console.log('Page:',route);
 }
 await ev("location.hash='/daily-passes'");await pause();await ev("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Add pass')).click()");await pause();
 await ev("(()=>{const f=document.querySelector('.record-form');for(const [k,v] of Object.entries({name:'Day visitor',tier:'Standard',price:'7000',facilities:'Gym floor',status:'Active'}))f.elements[k].value=v;f.requestSubmit()})()");await pause();
 await ev("location.hash='/pass-sales'");await pause();await ev("(()=>{const f=document.querySelector('.record-form');f.elements.daily_pass_id.selectedIndex=1;f.elements.guest_name.value='Test Visitor';f.requestSubmit()})()");await pause();
 if(!await ev("document.body.innerText.includes('Test Visitor')"))throw Error('Pass sale failed');
 await ev("document.querySelector('a[href*=receipt]').click()");await pause();if(!await ev("document.body.innerText.includes('7,000')"))throw Error('Receipt price failed');
 await ev("location.hash='/announcements'");await pause();await ev("(()=>{const f=document.querySelector('.record-form');f.elements.title.value='Test announcement';f.elements.message.value='New opening hours';f.requestSubmit()})()");await pause();
 await ev("location.hash='/notifications'");await pause();if(!await ev("document.body.innerText.includes('Test announcement')"))throw Error('Announcement missing');
 await ev("location.hash='/staff-reports'");await pause();await ev("(()=>{const f=document.querySelector('.record-form');f.elements.title.value='Timetable test';f.elements.content.value='Review schedule';f.elements.report_type.value='ClassTimetable';f.elements.related_class_id.selectedIndex=1;f.requestSubmit()})()");await pause();
 await ev("Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Approve').click()");await pause();if(!await ev("document.body.innerText.includes('Approved')"))throw Error('Report approval failed');
 await fs.mkdir('artifacts/operations',{recursive:true});
 const shot=await page.call('Page.captureScreenshot',{format:'png'});await fs.writeFile('artifacts/operations/staff-reports.png',Buffer.from(shot.data,'base64'));
 await page.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await pause();
 if(await ev('document.documentElement.scrollWidth>innerWidth'))throw Error('Mobile document overflow');
 console.log('Pass sale, receipt, announcement, approval and mobile layout passed.');
}finally{await browser.call('Target.disposeBrowserContext',{browserContextId});page?.ws.close();browser.ws.close()}
