import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here=path.dirname(fileURLToPath(import.meta.url));
const port=Number(process.env.PORT||4310), host='127.0.0.1';
mkdirSync(path.join(here,'data'),{recursive:true});
const db=new DatabaseSync(process.env.DB_PATH||path.join(here,'data/app.sqlite'));
db.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE, password TEXT NOT NULL,role TEXT NOT NULL, name TEXT NOT NULL,centre INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER REFERENCES users(id),expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS children(id INTEGER PRIMARY KEY,name TEXT NOT NULL, class TEXT NOT NULL,centre INTEGER NOT NULL,parent INTEGER REFERENCES users(id));
CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY,centre INTEGER NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,child INTEGER REFERENCES children(id),author INTEGER REFERENCES users(id),published INTEGER NOT NULL DEFAULT 0,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS enquiries(id INTEGER PRIMARY KEY,centre INTEGER NOT NULL,name TEXT NOT NULL,email TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
const hash=p=>{const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(p,salt,64).toString('hex');};
const verify=(p,h)=>{const [salt,key]=h.split(':');return timingSafeEqual(scryptSync(p,salt,64),Buffer.from(key,'hex'));};
if(!db.prepare('SELECT id FROM users LIMIT 1').get()) {
 db.prepare('INSERT INTO users VALUES(1,?,?,?,?,1)').run('staff@littleoaks.test',hash('LittleOaks-local-2026'),'staff','Naledi');
 db.prepare('INSERT INTO users VALUES(2,?,?,?,?,1)').run('parent@littleoaks.test',hash('LittleOaks-local-2026'),'parent','Thandi');
 db.prepare('INSERT INTO children VALUES(1,?,?,1,2)').run('Mila','Sunflower class');
 db.prepare('INSERT INTO entries(centre,kind,title,body,author,published) VALUES(1,?,?,?,?,1)').run('announcement','A little garden adventure','Please pack a sun hat for our outdoor play.',1);
 db.prepare('INSERT INTO entries(centre,kind,title,body,author,published) VALUES(1,?,?,?,?,1)').run('event','Family picnic',JSON.stringify({date:'2026-11-27',time:'10:00',location:'Our garden',description:'Bring a picnic blanket and something to share.'}),1);
}
const digest=t=>createHash('sha256').update(t).digest('hex');
const attempts=new Map();
function limited(key,max=12){const now=Date.now(),a=attempts.get(key);if(!a||now-a.start>600000){attempts.set(key,{start:now,count:1});return false;}return ++a.count>max;}
const q=(sql,...args)=>db.prepare(sql).all(...args);
const clean=(v,max=8000)=>typeof v==='string'?v.trim().slice(0,max):'';
function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
async function body(req){let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>20000)throw Error('Request too large');}return JSON.parse(raw||'{}');}
const server=http.createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
 try {
 const url=new URL(req.url,`http://${host}:${port}`),route=url.pathname;
 const mutating=!['GET','HEAD'].includes(req.method);
 if(mutating&&req.headers.origin!==`http://${host}:${port}`&&req.headers.origin!==`http://localhost:${port}`)return send(res,403,{error:'Please use the local application to submit this request.'});
 const token=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('session='))?.slice(8);
 const user=token?db.prepare('SELECT u.id,u.name,u.role,u.centre FROM sessions s JOIN users u ON u.id=s.user_id WHERE token=? AND expires>?').get(digest(token),Date.now()):null;
 if(route==='/api/session'&&req.method==='GET')return send(res,200,{user:user||null});
 if(route==='/api/login'&&req.method==='POST'){
 if(limited('login:'+req.socket.remoteAddress))return send(res,429,{error:'Too many attempts. Try again in ten minutes.'});
 const b=await body(req),u=db.prepare('SELECT * FROM users WHERE email=?').get(clean(b.email,254).toLowerCase());
 if(!u||!verify(clean(b.password,200),u.password))return send(res,401,{error:'Email or password is incorrect.'});
 const t=randomBytes(32).toString('hex');db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(t),u.id,Date.now()+86400000);
 res.setHeader('Set-Cookie',`session=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400`);return send(res,200,{ok:true});}
 if(route==='/api/logout'&&req.method==='POST'){if(token)db.prepare('DELETE FROM sessions WHERE token=?').run(digest(token));res.setHeader('Set-Cookie','session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');return send(res,200,{ok:true});}
 if(route==='/api/enquiries'&&req.method==='POST'){
 if(limited('enquiry:'+req.socket.remoteAddress,10))return send(res,429,{error:'Please try again later.'});
 const b=await body(req),name=clean(b.name,100),email=clean(b.email,254),text=clean(b.body);
 if(!name||!/^\S+@\S+\.\S+$/.test(email)||!text)return send(res,400,{error:'Enter your name, email and enquiry.'});
 db.prepare('INSERT INTO enquiries(centre,name,email,body) VALUES(1,?,?,?)').run(name,email,text);return send(res,201,{ok:true});}
 if(route.startsWith('/api/')){
 if(!user)return send(res,401,{error:'Please sign in.'});
 if(route==='/api/workspace'&&req.method==='GET'){
 const children=user.role==='staff'?q('SELECT * FROM children WHERE centre=?',user.centre):q('SELECT * FROM children WHERE centre=? AND parent=?',user.centre,user.id);
 const entries=user.role==='staff'?q('SELECT * FROM entries WHERE centre=? ORDER BY id DESC',user.centre):q(`SELECT * FROM entries WHERE centre=? AND ((kind IN ('announcement','event') AND published=1) OR (kind='message' AND child IN (SELECT id FROM children WHERE parent=?)) OR (kind IN ('weekly','term') AND published=1 AND child IN (SELECT id FROM children WHERE parent=?))) ORDER BY id DESC`,user.centre,user.id,user.id);
 return send(res,200,{user,children,entries,enquiries:user.role==='staff'?q('SELECT * FROM enquiries WHERE centre=? ORDER BY id DESC',user.centre):[]});}
 if(route==='/api/entries'&&req.method==='POST'){
 const b=await body(req),kind=clean(b.kind,30),title=clean(b.title,150),text=clean(b.body),child=Number(b.child)||null;
 if(!['announcement','event','message','weekly','term'].includes(kind)||!title||!text)return send(res,400,{error:'Complete the required fields.'});
 if(user.role!=='staff'&&kind!=='message')return send(res,403,{error:'Only staff can create this item.'});
 if(child&&!db.prepare('SELECT id FROM children WHERE id=? AND centre=?'+(user.role==='parent'?' AND parent=?':'')).get(...(user.role==='parent'?[child,user.centre,user.id]:[child,user.centre])))return send(res,403,{error:'Child access denied.'});
 if(['weekly','term','message'].includes(kind)&&!child)return send(res,400,{error:'Choose a child.'});
 if(kind==='event'){try{const e=JSON.parse(text);if(!/^\d{4}-\d{2}-\d{2}$/.test(e.date)||!/^\d{2}:\d{2}$/.test(e.time))throw Error();}catch{return send(res,400,{error:'Enter an event date and time.'});}}
 const published=kind==='message'?1:b.published===true?1:0;
 const result=db.prepare('INSERT INTO entries(centre,kind,title,body,child,author,published) VALUES(?,?,?,?,?,?,?)').run(user.centre,kind,title,text,child,user.id,published);
 return send(res,201,{id:Number(result.lastInsertRowid)});}
 if(/^\/api\/entries\/\d+\/publish$/.test(route)&&req.method==='POST'){
 if(user.role!=='staff')return send(res,403,{error:'Only staff can publish.'});
 const result=db.prepare("UPDATE entries SET published=1 WHERE id=? AND centre=? AND kind IN ('weekly','term','announcement','event')").run(Number(route.split('/')[3]),user.centre);return send(res,result.changes?200:404,{ok:!!result.changes});}
 return send(res,404,{error:'Not found.'});}
 if(req.method!=='GET')return send(res,405,{error:'Method not allowed.'});
 const files={'/':'index.html','/app.js':'app.js','/styles.css':'styles.css'};
 if(!files[route])return send(res,404,{error:'Not found.'});
 res.setHeader('Content-Type',route.endsWith('.js')?'text/javascript':route.endsWith('.css')?'text/css':'text/html');res.setHeader('Cache-Control','no-cache');res.end(readFileSync(path.join(here,'public',files[route])));
 }catch(e){console.error(e.message);send(res,400,{error:'The request could not be processed.'});}
});
server.listen(port,host,()=>console.log(`Crèche Connect local development: http://${host}:${port}`));
