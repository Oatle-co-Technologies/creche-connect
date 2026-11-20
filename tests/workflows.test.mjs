import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const folder=mkdtempSync(path.join(tmpdir(),'creche-test-')),file=path.join(folder,'test.sqlite'),port=14319,origin=`http://127.0.0.1:${port}`;
let server;
async function start(){server=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:String(port),DB_PATH:file},stdio:['ignore','pipe','pipe']});await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',c=>reject(Error('Server exited '+c)));});}
async function stop(){if(server?.exitCode===null){server.kill();await new Promise(r=>server.once('exit',r));}}
async function call(route,data,cookie,requestOrigin=origin){const r=await fetch(origin+'/api/'+route,{method:data?'POST':'GET',headers:{...(data?{'Content-Type':'application/json',Origin:requestOrigin}:{}),...(cookie?{Cookie:cookie}:{})},body:data?JSON.stringify(data):undefined});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};}
test('persisted workflows and private child access',async()=>{try{
await start();assert.equal((await call('workspace')).status,401);
const staff=(await call('login',{email:'staff@littleoaks.test',password:'LittleOaks-local-2026'})).cookie;
const parent=(await call('login',{email:'parent@littleoaks.test',password:'LittleOaks-local-2026'})).cookie;
assert.ok(staff&&parent);
assert.equal((await call('enquiries',{name:'Visitor',email:'visitor@example.test',body:'May we visit?'})).status,201);
assert.equal((await call('workspace',null,staff)).data.enquiries.length,1);
assert.deepEqual((await call('workspace',null,parent)).data.enquiries,[]);
const draft=await call('entries',{kind:'term',title:'Term 4 report',body:'Progressing well',child:1},staff);assert.equal(draft.status,201);
assert.ok(!(await call('workspace',null,parent)).data.entries.some(e=>e.id===draft.data.id));
assert.equal((await call(`entries/${draft.data.id}/publish`,{},parent)).status,403);
assert.equal((await call('entries',{kind:'announcement',title:'No',body:'No'},parent)).status,403);
assert.equal((await call(`entries/${draft.data.id}/publish`,{},staff)).status,200);
assert.ok((await call('workspace',null,parent)).data.entries.some(e=>e.id===draft.data.id));
const db=new DatabaseSync(file);db.exec("INSERT INTO users VALUES(3,'other@test.invalid','unused','parent','Other parent',1); INSERT INTO children VALUES(2,'Other child','Class',1,3); INSERT INTO entries(centre,kind,title,body,child,author,published) VALUES(1,'term','Other child report','PRIVATE',2,1,1); INSERT INTO entries(centre,kind,title,body,author,published) VALUES(2,'announcement','Other centre','PRIVATE',1,1)");db.close();
assert.ok(!(await call('workspace',null,parent)).data.entries.some(e=>e.body==='PRIVATE'));
assert.ok(!(await call('workspace',null,staff)).data.entries.some(e=>e.centre===2));
assert.equal((await call('entries',{kind:'message',title:'Hello',body:'Not my child',child:2},parent)).status,403);
assert.equal((await call('entries',{kind:'message',title:'Hello',body:'Thanks!',child:1},parent)).status,201);
assert.equal((await call('entries',{kind:'message',title:'Hello',body:'Thanks!',child:1},parent,'https://foreign.invalid')).status,403);
await stop();await start();assert.ok((await call('workspace',null,parent)).data.entries.some(e=>e.id===draft.data.id));
await call('logout',{},parent);assert.equal((await call('workspace',null,parent)).status,401);
}finally{await stop();rmSync(folder,{recursive:true,force:true});}});
