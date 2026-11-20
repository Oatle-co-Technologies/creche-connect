import assert from 'node:assert/strict';
const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:14325';
async function call(route,data,cookie){const response=await fetch(origin+'/api/'+route,{method:data?'POST':'GET',headers:{...(data?{'Content-Type':'application/json',Origin:origin}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});const result=await response.json();assert.ok(response.ok,route+': '+response.status+' '+JSON.stringify(result));return {data:result,cookie:response.headers.get('set-cookie')?.split(';')[0]};}
assert.equal((await call('centres?area=Pretoria')).data.centres.length,3);
assert.ok((await call('centres/little-oaks')).data.centre.marketing.pricing);
const staff=(await call('login',{email:'staff@littleoaks.test',password:'LittleOaks-local-2026'})).cookie;
const parent=(await call('login',{email:'parent@littleoaks.test',password:'LittleOaks-local-2026'})).cookie;
const workspace=(await call('workspace',null,staff)).data;assert.ok(workspace.reportTemplates.term.length);assert.ok(workspace.entries.some(e=>e.kind==='event'));
assert.equal((await call('workspace',null,parent)).data.reportTemplates,null);
await call('notifications',null,parent);
const profile=(await call('centre-profile',null,staff)).data.centre;assert.ok(profile.design);
if(profile.hero_url)assert.ok((await fetch(origin+profile.hero_url)).ok);
assert.ok((await fetch(origin+'/manifest.webmanifest')).headers.get('content-type').startsWith('application/manifest+json'));
assert.ok((await fetch(origin+'/app-icon-192.png')).ok);
await call('logout',{},staff);await call('logout',{},parent);
console.log('Hosted database smoke checks passed: discovery, profile, sign-in, parent privacy, report fields, calendar, notifications and assets.');
