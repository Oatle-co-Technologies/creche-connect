import {appointmentSchema,listAppointments,bookAppointment} from './appointments.mjs';
import {attendanceSchema,attendanceWorkspace,issueArrivalCode,markArrival,scanArrival} from './attendance.mjs';
import {clientAddress} from './request-context.mjs';
import {preparePickups,pickupWorkspace,createPickup,changePickup,approveCollector,revokeCollector,issuePickupCode,inspectPickupCode} from './pickups.mjs';
import {waitUntil} from '@vercel/functions';
import {postgresDatabase} from './database.mjs';
import {prepareNotifications,notificationSettings,enqueueEntry,validSubscription,deliverNotifications} from './notifications.mjs';
import http from 'node:http';
import {prepareActivities,normaliseActivity} from './activities.mjs';
import {prepareReportTemplates,getReportFields,validateReportFields,createReportSnapshot} from './report-templates.mjs';
import {prepareDesign,validateDesign,decodeImage,defaultDesign} from './website-design.mjs';
import {prepareMarketing,validatePricing,validateMenu,publicReviews} from './marketing.mjs';
import { searchGooglePlaces } from './google-places.mjs';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { prepareCentres, publicColumns, publicCentre } from './centres.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here=path.dirname(fileURLToPath(import.meta.url));
const port=Number(process.env.PORT||4310), host='127.0.0.1';
const remote=!!process.env.DATABASE_URL;
const demoEnabled=process.env.DEMO_MODE==='true'||(!remote&&process.env.DEMO_MODE!=='false');
const isDemoUser=user=>!!user&&user.centre===1&&((user.id===1&&user.role==='staff')||(user.id===2&&user.role==='parent'));
if(!remote)mkdirSync(path.join(here,'data'),{recursive:true});
const db=remote?postgresDatabase(process.env.DATABASE_URL_POOLED||process.env.DATABASE_URL):new DatabaseSync(process.env.DB_PATH||path.join(here,'data/app.sqlite'));
if(!remote){
db.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE, password TEXT NOT NULL,role TEXT NOT NULL, name TEXT NOT NULL,centre INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER REFERENCES users(id),expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS children(id INTEGER PRIMARY KEY,name TEXT NOT NULL, class TEXT NOT NULL,centre INTEGER NOT NULL,parent INTEGER REFERENCES users(id));
CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY,centre INTEGER NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,child INTEGER REFERENCES children(id),author INTEGER REFERENCES users(id),published INTEGER NOT NULL DEFAULT 0,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS enquiries(id INTEGER PRIMARY KEY,centre INTEGER NOT NULL,name TEXT NOT NULL,email TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
prepareCentres(db);
prepareMarketing(db);
prepareDesign(db);
prepareReportTemplates(db);
prepareActivities(db);
prepareNotifications(db);
preparePickups(db);db.exec(attendanceSchema());db.exec(appointmentSchema());
db.exec(`CREATE TABLE IF NOT EXISTS school_calendars(id INTEGER PRIMARY KEY,centre INTEGER NOT NULL,year INTEGER NOT NULL,title TEXT NOT NULL,filename TEXT NOT NULL,published INTEGER NOT NULL DEFAULT 0,UNIQUE(centre,year));`);
if(!db.prepare('PRAGMA table_info(centres)').all().some(c=>c.name==='google_place_id'))db.exec("ALTER TABLE centres ADD COLUMN google_place_id TEXT NOT NULL DEFAULT ''");
db.exec('CREATE TABLE IF NOT EXISTS google_usage(day TEXT PRIMARY KEY,requests INTEGER NOT NULL)');
}
const placesKey=process.env.GOOGLE_MAPS_API_KEY||'';
const configuredLimit=Number(process.env.GOOGLE_PLACES_DAILY_LIMIT||100);
const placesDailyLimit=Number.isInteger(configuredLimit)&&configuredLimit>0?configuredLimit:100;
const uploadDir=path.join(path.dirname(process.env.DB_PATH||path.join(here,'data/app.sqlite')),'uploads');
if(!remote)mkdirSync(uploadDir,{recursive:true});
async function writeUpload(filename,bytes){if(remote)await db.pool.query('INSERT INTO uploaded_files(filename,data) VALUES($1,$2)',[filename,bytes]);else writeFileSync(path.join(uploadDir,filename),bytes);}
async function readUpload(filename){if(remote)return (await db.pool.query('SELECT data FROM uploaded_files WHERE filename=$1',[filename])).rows[0]?.data;const file=path.join(uploadDir,filename);return existsSync(file)?readFileSync(file):null;}
const hash=p=>{const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(p,salt,64).toString('hex');};
const verify=(p,h)=>{const [salt,key]=h.split(':');return timingSafeEqual(scryptSync(p,salt,64),Buffer.from(key,'hex'));};
if(!remote&&!db.prepare('SELECT id FROM users LIMIT 1').get()) {
 db.prepare('INSERT INTO users VALUES(1,?,?,?,?,1)').run('staff@littleoaks.test',hash('LittleOaks-local-2026'),'staff','Naledi');
 db.prepare('INSERT INTO users VALUES(2,?,?,?,?,1)').run('parent@littleoaks.test',hash('LittleOaks-local-2026'),'parent','Thandi');
 db.prepare('INSERT INTO children VALUES(1,?,?,1,2)').run('Mila','Sunflower class');
 db.prepare('INSERT INTO entries(centre,kind,title,body,author,published) VALUES(1,?,?,?,?,1)').run('announcement','A little garden adventure','Please pack a sun hat for our outdoor play.',1);
 db.prepare('INSERT INTO entries(centre,kind,title,body,author,published) VALUES(1,?,?,?,?,1)').run('event','Family picnic',JSON.stringify({date:'2026-11-27',time:'10:00',location:'Our garden',description:'Bring a picnic blanket and something to share.'}),1);
}
const digest=t=>createHash('sha256').update(t).digest('hex');
const attempts=new Map();
function limited(key,max=12){const now=Date.now(),a=attempts.get(key);if(!a||now-a.start>600000){attempts.set(key,{start:now,count:1});return false;}return ++a.count>max;}
const q=async (sql,...args)=>(await db.prepare(sql).all(...args));
const clean=(v,max=8000)=>typeof v==='string'?v.trim().slice(0,max):'';
function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
async function body(req,max=20000){let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>max)throw Error('Request too large');}return JSON.parse(raw||'{}');}
const applicationOrigin=process.env.APP_PUBLIC_URL||(process.env.VERCEL_PROJECT_PRODUCTION_URL?'https://'+process.env.VERCEL_PROJECT_PRODUCTION_URL:`http://${host}:${port}`);
const routeForNotifications=url=>/^\/api\/(entries|notifications|pickups|pickup-scan)/.test(url||'');
export const handler=async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
 try {
 const url=new URL(req.url,`http://${host}:${port}`),route=url.pathname;
 const mutating=!['GET','HEAD'].includes(req.method);
 if(mutating&&req.headers.origin!==applicationOrigin&&(!remote&&req.headers.origin!==`http://localhost:${port}`||remote))return send(res,403,{error:'Please use the local application to submit this request.'});
 if(route==='/api/notification-worker'&&req.method==='GET'){
 if(!process.env.CRON_SECRET||req.headers.authorization!=='Bearer '+process.env.CRON_SECRET)return send(res,401,{error:'Unauthorized.'});
 await deliverNotifications(db);return send(res,200,{ok:true});}
 const token=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('session='))?.slice(8);
 const user=token?(await db.prepare('SELECT u.id,u.name,u.role,u.centre FROM sessions s JOIN users u ON u.id=s.user_id WHERE token=? AND expires>?').get(digest(token),Date.now())):null;
 if(route==='/api/centres'&&req.method==='GET') {
 const area=clean(url.searchParams.get('area'),100);
 // Treat user input literally; % and _ are not wildcard search operators.
 const term='%'+area.replace(/[\\%_]/g,c=>'\\'+c)+'%';
 const list=(await db.prepare(`SELECT ${publicColumns} FROM centres WHERE registered=1 AND published=1 AND (area LIKE ? ESCAPE '\\' OR city LIKE ? ESCAPE '\\') ORDER BY name`).all(term,term));
 return send(res,200,{centres:list.map(publicCentre)});
 }
 if(route==='/api/google-search'&&req.method==='POST') {
 const b=await body(req),area=clean(b.area,101);
 if(area.length<2||area.length>100)return send(res,400,{error:'Enter an area or city with 2–100 characters.'});
 if(!placesKey)return send(res,200,{status:'not_configured',places:[]});
 if(limited('google:'+clientAddress(req),15))return send(res,429,{status:'busy',places:[]});
 const day=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Johannesburg'});
 const used=(await db.prepare('SELECT requests FROM google_usage WHERE day=?').get(day))?.requests||0;
 if(used>=placesDailyLimit)return send(res,200,{status:'daily_limit',places:[]});
 (await db.prepare('INSERT INTO google_usage VALUES(?,1) ON CONFLICT(day) DO UPDATE SET requests=google_usage.requests+1').run(day));
 const linkedIds=new Set((await db.prepare("SELECT google_place_id FROM centres WHERE registered=1 AND published=1 AND google_place_id!=''").all()).map(c=>c.google_place_id));
 return send(res,200,await searchGooglePlaces(area,{key:placesKey,linkedIds}));
 }
 if(route==='/api/areas'&&req.method==='GET')return send(res,200,{areas:(await db.prepare('SELECT DISTINCT area,city FROM centres WHERE registered=1 AND published=1 ORDER BY area').all())});
 if(/^\/api\/centres\/[a-z0-9-]+$/.test(route)&&req.method==='GET') {
 const centre=(await db.prepare(`SELECT ${publicColumns} FROM centres WHERE slug=? AND registered=1 AND published=1`).get(route.split('/')[3]));
 return send(res,centre?200:404,centre?{centre:publicCentre(centre),reviews:(await publicReviews(db,centre.id)),myReview:user?.role==='parent'?(await db.prepare('SELECT display_name,rating,body,status FROM reviews WHERE centre=? AND author=? AND sample=0').get(centre.id,user.id))||null:null}:{error:'This crèche page is not available.'});
 }
 if(route==='/api/session'&&req.method==='GET')return send(res,200,{user:user||null,demoEnabled:demoEnabled&&(!user||isDemoUser(user))});
 if(route==='/api/demo-login'&&req.method==='POST'){
 if(!demoEnabled)return send(res,404,{error:'Demo switching is not enabled.'});
 if(user&&!isDemoUser(user))return send(res,403,{error:'Sign out of your personal account before opening a demo.'});
 if(limited('demo-login:'+clientAddress(req),60))return send(res,429,{error:'Please wait before switching again.'});
 const b=await body(req);if(!['parent','staff'].includes(b.role))return send(res,400,{error:'Choose the parent or school-staff demo.'});
 const id=b.role==='staff'?1:2,email=b.role==='staff'?'staff@littleoaks.test':'parent@littleoaks.test';
 const account=await db.prepare('SELECT u.id FROM users u JOIN centres c ON c.id=u.centre WHERE u.id=? AND u.email=? AND u.role=? AND u.centre=1 AND c.slug=?').get(id,email,b.role,'little-oaks');
 if(!account)return send(res,404,{error:'The fictional demo account is unavailable.'});
 const t=randomBytes(32).toString('hex');await db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(t),id,Date.now()+86400000);
 if(token)await db.prepare('DELETE FROM sessions WHERE token=?').run(digest(token));
 res.setHeader('Set-Cookie',`session=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${remote?'; Secure':''}`);return send(res,200,{ok:true});}
 if(route==='/api/login'&&req.method==='POST'){
 if(limited('login:'+clientAddress(req)))return send(res,429,{error:'Too many attempts. Try again in ten minutes.'});
 const b=await body(req),u=(await db.prepare('SELECT * FROM users WHERE email=?').get(clean(b.email,254).toLowerCase()));
 if(!u||!verify(clean(b.password,200),u.password))return send(res,401,{error:'Email or password is incorrect.'});
 const t=randomBytes(32).toString('hex');(await db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(t),u.id,Date.now()+86400000));
 res.setHeader('Set-Cookie',`session=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${remote?'; Secure':''}`);return send(res,200,{ok:true});}
 if(route==='/api/logout'&&req.method==='POST'){if(token)(await db.prepare('DELETE FROM sessions WHERE token=?').run(digest(token)));res.setHeader('Set-Cookie','session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');return send(res,200,{ok:true});}
 if(route==='/api/enquiries'&&req.method==='POST'){
 if(limited('enquiry:'+clientAddress(req),10))return send(res,429,{error:'Please try again later.'});
 const b=await body(req),name=clean(b.name,100),email=clean(b.email,254),text=clean(b.body);
 if(!name||!/^\S+@\S+\.\S+$/.test(email)||!text)return send(res,400,{error:'Enter your name, email and enquiry.'});
 const centreId=Number(b.centre);
 if(!(await db.prepare('SELECT id FROM centres WHERE id=? AND registered=1 AND published=1').get(centreId)))return send(res,404,{error:'Choose an available crèche before sending an enquiry.'});
 (await db.prepare('INSERT INTO enquiries(centre,name,email,body) VALUES(?,?,?,?)').run(centreId,name,email,text));return send(res,201,{ok:true});}
 if(route.startsWith('/api/')){
 if(!user)return send(res,401,{error:'Please sign in.'});
 if(route==='/api/staff-appointments'&&req.method==='GET')return send(res,200,{appointments:await listAppointments(db,user)});
 if(route==='/api/staff-appointments'&&req.method==='POST'){
 if(limited('staff-booking:'+user.id,5))return send(res,429,{error:'Please wait before making another booking.'});
 return send(res,200,await bookAppointment(db,user,await body(req)));}
 if(route==='/api/attendance'&&req.method==='GET')return send(res,200,await attendanceWorkspace(db,user));
 if(['/api/arrival-code','/api/attendance-arrival','/api/attendance-scan'].includes(route)&&req.method==='POST'){
 if(limited('attendance:'+user.id,30))return send(res,429,{error:'Please wait before trying another arrival code.'});
 const data=await body(req),result=route==='/api/arrival-code'?await issueArrivalCode(db,user,data):route==='/api/attendance-arrival'?await markArrival(db,user,data):await scanArrival(db,user,data);return send(res,200,result);}
 if(route==='/api/pickups'&&req.method==='GET')return send(res,200,await pickupWorkspace(db,user));
 if(route==='/api/pickups'&&req.method==='POST'){
 if(limited('pickup:'+user.id,20))return send(res,429,{error:'Please wait before sending another pickup alert.'});
 const result=await createPickup(db,user,await body(req));if(result.entry)await enqueueEntry(db,result.entry);return send(res,result.duplicate?200:201,result);}
 if(/^\/api\/pickups\/\d+\/(acknowledge|cancel|code)$/.test(route)&&req.method==='POST'){
 const id=Number(route.split('/')[3]),action=route.split('/')[4];if(action==='code'){if(limited('pickup-code:'+user.id,20))return send(res,429,{error:'Please wait before requesting another code.'});return send(res,200,await issuePickupCode(db,user,id));}
 const result=await changePickup(db,user,id,action);if(result.entry)await enqueueEntry(db,result.entry);return send(res,200,result);}
 if(route==='/api/pickup-collectors'&&req.method==='POST')return send(res,200,await approveCollector(db,user,await body(req)));
 if(/^\/api\/pickup-collectors\/\d+\/revoke$/.test(route)&&req.method==='POST')return send(res,200,await revokeCollector(db,user,Number(route.split('/')[3])));
 if(route==='/api/pickup-scan'&&req.method==='POST'){
 if(limited('pickup-scan:'+user.id,30))return send(res,429,{error:'Too many code checks. Contact the school office or wait ten minutes.'});
 const result=await inspectPickupCode(db,user,await body(req));if(result.entry)await enqueueEntry(db,result.entry);return send(res,200,result);}
 if(route==='/api/notifications'&&req.method==='GET')return send(res,200,(await notificationSettings(db,user)));
 if(route==='/api/notifications'&&req.method==='POST'){
 const b=await body(req);if(typeof b.email!=='boolean'||typeof b.push!=='boolean')return send(res,400,{error:'Choose your notification preferences.'});
 (await db.prepare('INSERT INTO notification_preferences VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,push=excluded.push').run(user.id,b.email?1:0,b.push?1:0));
 return send(res,200,(await notificationSettings(db,user)));}
 if(route==='/api/push-subscription'&&req.method==='POST'){
 const b=await body(req);if(b.remove){(await db.prepare('DELETE FROM push_subscriptions WHERE endpoint=? AND user_id=?').run(String(b.endpoint),user.id));return send(res,200,{ok:true});}
 if(!(await notificationSettings(db,user)).pushReady)return send(res,409,{error:'Phone notifications need the live website and push configuration first.'});
 if(!validSubscription(b.subscription))return send(res,400,{error:'Invalid notification subscription.'});
 const owner=(await db.prepare('SELECT user_id FROM push_subscriptions WHERE endpoint=?').get(b.subscription.endpoint));if(owner&&owner.user_id!==user.id)return send(res,409,{error:'Disconnect notifications from the previous account first.'});
 (await db.prepare('INSERT INTO push_subscriptions VALUES(?,?,?) ON CONFLICT(endpoint) DO UPDATE SET subscription=excluded.subscription').run(b.subscription.endpoint,user.id,JSON.stringify(b.subscription)));return send(res,200,{ok:true});}
 if(route==='/api/centre-profile'&&req.method==='GET') {
 if(user.role!=='staff')return send(res,403,{error:'Only staff can manage the public page.'});
 const centre=(await db.prepare(`SELECT ${publicColumns},published,google_place_id FROM centres WHERE id=? AND registered=1`).get(user.centre));
 return send(res,centre?200:404,centre?{centre:publicCentre(centre)}:{error:'Centre not found.'});
 }
 if(route==='/api/centre-profile'&&req.method==='POST') {
 if(user.role!=='staff')return send(res,403,{error:'Only staff can manage the public page.'});
 const b=await body(req,50000),fields=['name','area','city','headline','introduction','about','ages','hours','address','email','phone'];
 const values=fields.map(f=>clean(b[f],f==='about'?4000:f==='introduction'?500:200));
 if(values.slice(0,10).some(v=>!v)||!/^\S+@\S+\.\S+$/.test(b.email)||!/^#[0-9a-f]{6}$/i.test(b.theme))return send(res,400,{error:'Complete the required details and choose a theme colour.'});
 const features=Array.isArray(b.features)?b.features.map(v=>clean(v,80)).filter(Boolean).slice(0,8):[];
 if(!features.length)return send(res,400,{error:'Add at least one learning highlight.'});
 let websiteDesign;
 if(b.website_design!==undefined){try{websiteDesign=validateDesign(b.website_design);}catch(error){return send(res,400,{error:error.message});}}
 let marketing;
 if(b.marketing!==undefined){
  if(!b.marketing||!Array.isArray(b.marketing.routine)||!Array.isArray(b.marketing.faqs)||b.marketing.routine.length>6||b.marketing.faqs.length>8)return send(res,400,{error:'Use up to six daily rhythm items and eight questions.'});
  const routine=b.marketing.routine.map(item=>({title:clean(item?.title,100),description:clean(item?.description,1000)}));
  const faqs=b.marketing.faqs.map(item=>({question:clean(item?.question,200),answer:clean(item?.answer,1500)}));
  if(routine.some(item=>!item.title||!item.description)||faqs.some(item=>!item.question||!item.answer))return send(res,400,{error:'Each daily rhythm item and question needs both parts.'});
  const old=(await db.prepare('SELECT content FROM centre_marketing WHERE centre_id=?').get(user.centre));
  const previous=old?JSON.parse(old.content):{};
  let pricing,menu;
  try{pricing=b.marketing.pricing===undefined?previous.pricing||{plans:[],note:''}:validatePricing(b.marketing.pricing);menu=b.marketing.menu===undefined?previous.menu||{days:[],note:''}:validateMenu(b.marketing.menu);}catch(error){return send(res,400,{error:error.message});}
  marketing=JSON.stringify({routine,faqs,pricing,menu});
 }
 const result=(await db.prepare(`UPDATE centres SET ${fields.map(f=>f+'=?').join(',')},features=?,theme=?,published=?,google_place_id=? WHERE id=? AND registered=1`).run(...values,JSON.stringify(features),b.theme,b.published===true?1:0,clean(b.google_place_id,250),user.centre));
 if(result.changes&&websiteDesign)(await db.prepare("INSERT INTO centre_design(centre_id,settings) VALUES(?,?) ON CONFLICT(centre_id) DO UPDATE SET settings=excluded.settings").run(user.centre,JSON.stringify(websiteDesign)));
 if(result.changes&&marketing!==undefined)(await db.prepare('INSERT INTO centre_marketing VALUES(?,?) ON CONFLICT(centre_id) DO UPDATE SET content=excluded.content').run(user.centre,marketing));
 return send(res,result.changes?200:404,{ok:!!result.changes});
 }
 if(route==='/api/centre-hero'&&req.method==='POST') {
 if(user.role!=='staff')return send(res,403,{error:'Only staff can change the hero photograph.'});
 const centre=(await db.prepare('SELECT id FROM centres WHERE id=? AND registered=1').get(user.centre));
 if(!centre)return send(res,404,{error:'Centre not found.'});
 const b=await body(req,4500000);
 if(b.remove===true){(await db.prepare("UPDATE centres SET hero_url='' WHERE id=?").run(user.centre));return send(res,200,{hero_url:''});}
 let image;try{image=decodeImage(b.image);}catch(error){return send(res,400,{error:error.message});}
 const bytes=image.bytes,filename=randomBytes(16).toString('hex')+'.'+image.extension;
 await writeUpload(filename,bytes);
 const hero='/uploads/'+filename;(await db.prepare('UPDATE centres SET hero_url=? WHERE id=?').run(hero,user.centre));
 return send(res,200,{hero_url:hero});
 }
 if(route==='/api/centre-gallery'&&req.method==='POST'){
 if(user.role!=='staff')return send(res,403,{error:'Only staff can change website photographs.'});
 if(!(await db.prepare('SELECT id FROM centres WHERE id=? AND registered=1').get(user.centre)))return send(res,404,{error:'Centre not found.'});
 const b=await body(req,4500000);
 const existing=(await db.prepare('SELECT gallery FROM centre_design WHERE centre_id=?').get(user.centre));
 let gallery=existing?JSON.parse(existing.gallery):[];
 if(b.remove){if(typeof b.remove!=='string'||!gallery.includes(b.remove))return send(res,404,{error:'Photograph not found.'});gallery=gallery.filter(url=>url!==b.remove);}
 else{
 if(gallery.length>=4)return send(res,400,{error:'Use up to four extra website photographs.'});
 let image;try{image=decodeImage(b.image);}catch(error){return send(res,400,{error:error.message});}
 const filename=randomBytes(16).toString('hex')+'.'+image.extension;
 await writeUpload(filename,image.bytes);gallery.push('/uploads/'+filename);
 }
 (await db.prepare('INSERT INTO centre_design(centre_id,settings,gallery) VALUES(?,?,?) ON CONFLICT(centre_id) DO UPDATE SET gallery=excluded.gallery').run(user.centre,JSON.stringify(defaultDesign),JSON.stringify(gallery)));
 return send(res,200,{gallery});
 }
 if(route==='/api/reviews'&&req.method==='GET'){
 if(user.role!=='staff')return send(res,403,{error:'Only staff can moderate reviews.'});
 return send(res,200,{reviews:(await db.prepare('SELECT id,display_name,rating,body,status,sample,created FROM reviews WHERE centre=? ORDER BY updated DESC,id DESC').all(user.centre))});
 }
 if(route==='/api/reviews'&&req.method==='POST'){
 if(user.role!=='parent')return send(res,403,{error:'Reviews can only be submitted by a linked parent.'});
 const b=await body(req),centre=Number(b.centre),rating=Number(b.rating),name=clean(b.display_name,60),text=clean(b.body,1500);
 if(b.consent!==true||!name||!text||!Number.isInteger(rating)||rating<1||rating>5)return send(res,400,{error:'Add a public display name, a rating, a review and permission to publish it.'});
 if(user.centre!==centre||!(await db.prepare('SELECT id FROM children WHERE centre=? AND parent=?').get(centre,user.id)))return send(res,403,{error:'You can only review your child’s crèche.'});
 if(!(await db.prepare('SELECT id FROM centres WHERE id=? AND registered=1 AND published=1').get(centre)))return send(res,404,{error:'This crèche page is not available.'});
 if(limited('review:'+user.id,6))return send(res,429,{error:'Please try again later.'});
 (await db.prepare("INSERT INTO reviews(centre,author,display_name,rating,body) VALUES(?,?,?,?,?) ON CONFLICT(centre,author) DO UPDATE SET display_name=excluded.display_name,rating=excluded.rating,body=excluded.body,status='pending',updated=CURRENT_TIMESTAMP").run(centre,user.id,name,rating,text));
 return send(res,201,{ok:true,status:'pending'});
 }
 if(/^\/api\/reviews\/\d+\/moderate$/.test(route)&&req.method==='POST'){
 if(user.role!=='staff')return send(res,403,{error:'Only staff can moderate reviews.'});
 const b=await body(req);if(!['approved','hidden'].includes(b.status))return send(res,400,{error:'Choose approve or hide.'});
 const result=(await db.prepare('UPDATE reviews SET status=?,updated=CURRENT_TIMESTAMP WHERE id=? AND centre=? AND sample=0').run(b.status,Number(route.split('/')[3]),user.centre));
 return send(res,result.changes?200:404,{ok:!!result.changes});
 }
 if(route==='/api/school-calendars'&&req.method==='POST'){
 if(user.role!=='staff')return send(res,403,{error:'Only staff can upload calendars.'});
 const b=await body(req,7100000),year=Number(b.year),title=clean(b.title,150);
 if(!Number.isInteger(year)||year<2000||year>2100||!title)return send(res,400,{error:'Enter a calendar title and year (2000–2100).'});
 if(typeof b.pdf!=='string'||!/^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/.test(b.pdf))return send(res,400,{error:'Choose a PDF calendar.'});
 const bytes=Buffer.from(b.pdf.split(',')[1],'base64');
 if(bytes.length>3*1024*1024||bytes.subarray(0,5).toString()!=='%PDF-'||!bytes.subarray(-2048).toString().includes('%%EOF'))return send(res,400,{error:'Choose a valid PDF up to 3 MB.'});
 const filename=randomBytes(16).toString('hex')+'.pdf';await writeUpload(filename,bytes);
 (await db.prepare('INSERT INTO school_calendars(centre,year,title,filename) VALUES(?,?,?,?) ON CONFLICT(centre,year) DO UPDATE SET title=excluded.title,filename=excluded.filename,published=0').run(user.centre,year,title,filename));
 return send(res,201,{ok:true});
 }
 if(/^\/api\/school-calendars\/\d+\/(publish|hide)$/.test(route)&&req.method==='POST'){
 if(user.role!=='staff')return send(res,403,{error:'Only staff can share calendars.'});
 const result=(await db.prepare('UPDATE school_calendars SET published=? WHERE id=? AND centre=?').run(route.endsWith('/publish')?1:0,Number(route.split('/')[3]),user.centre));
 return send(res,result.changes?200:404,{ok:!!result.changes});
 }
 if(/^\/api\/school-calendars\/\d+\/file$/.test(route)&&req.method==='GET'){
 const doc=(await db.prepare('SELECT * FROM school_calendars WHERE id=? AND centre=? AND (published=1 OR ?=1)').get(Number(route.split('/')[3]),user.centre,user.role==='staff'?1:0));
 const bytes=doc?await readUpload(doc.filename):null;
 if(!doc||!bytes)return send(res,404,{error:'Calendar unavailable.'});
 res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','attachment; filename="school-calendar-'+doc.year+'.pdf"');res.setHeader('Cache-Control','private, no-store');return res.end(bytes);
 }
 if(route==='/api/workspace'&&req.method==='GET'){
 const children=user.role==='staff'?(await q('SELECT * FROM children WHERE centre=?',user.centre)):(await q('SELECT * FROM children WHERE centre=? AND parent=?',user.centre,user.id));
 const entries=user.role==='staff'?(await q('SELECT * FROM entries WHERE centre=? ORDER BY id DESC',user.centre)):(await q(`SELECT * FROM entries WHERE centre=? AND ((kind IN ('announcement','event') AND published=1) OR (kind='message' AND child IN (SELECT id FROM children WHERE parent=?)) OR (kind IN ('weekly','term') AND published=1 AND child IN (SELECT id FROM children WHERE parent=?))) ORDER BY id DESC`,user.centre,user.id,user.id));
 for(const item of entries){if(item.kind==='announcement'){const link=(await db.prepare('SELECT event FROM activity_announcements WHERE announcement=?').get(item.id));if(link&&entries.some(e=>e.id===link.event))item.activity_id=link.event;}}
 return send(res,200,{user,children,entries,pickups:await pickupWorkspace(db,user),schoolCalendars:(await q('SELECT id,year,title,published FROM school_calendars WHERE centre=? AND (published=1 OR ?=1) ORDER BY year DESC',user.centre,user.role==='staff'?1:0)),reportTemplates:user.role==='staff'?{term:(await getReportFields(db,user.centre,'term')),weekly:(await getReportFields(db,user.centre,'weekly'))}:null,centre:publicCentre((await db.prepare(`SELECT ${publicColumns},published FROM centres WHERE id=?`).get(user.centre))),enquiries:user.role==='staff'?(await q('SELECT * FROM enquiries WHERE centre=? ORDER BY id DESC',user.centre)):[]});}
 if(route==='/api/report-template'&&req.method==='POST'){
 if(user.role!=='staff')return send(res,403,{error:'Only staff can customise report templates.'});
 const b=await body(req,50000);if(!['term','weekly'].includes(b.kind))return send(res,400,{error:'Choose weekly or term reports.'});
 let fields;try{fields=validateReportFields(b.fields);}catch(error){return send(res,400,{error:error.message});}
 (await db.prepare('INSERT INTO report_templates VALUES(?,?,?) ON CONFLICT(centre,kind) DO UPDATE SET fields=excluded.fields').run(user.centre,b.kind,JSON.stringify(fields)));
 return send(res,200,{ok:true,fields});
 }
 if(route==='/api/entries'&&req.method==='POST'){
 const b=await body(req,100000),kind=clean(b.kind,30),title=clean(b.title,150),child=Number(b.child)||null;
 let text=clean(b.body);
 if(b.report!==undefined){if(!['term','weekly'].includes(kind)||user.role!=='staff')return send(res,403,{error:'Only staff can prepare reports.'});try{text=(await createReportSnapshot(db,user.centre,kind,b.report));}catch(error){return send(res,400,{error:error.message});}}
 if(!['announcement','event','message','weekly','term'].includes(kind)||!title||!text)return send(res,400,{error:'Complete the required fields.'});
 if(user.role!=='staff'&&kind!=='message')return send(res,403,{error:'Only staff can create this item.'});
 if(child&&!(await db.prepare('SELECT id FROM children WHERE id=? AND centre=?'+(user.role==='parent'?' AND parent=?':'')).get(...(user.role==='parent'?[child,user.centre,user.id]:[child,user.centre]))))return send(res,403,{error:'Child access denied.'});
 if(['weekly','term','message'].includes(kind)&&!child)return send(res,400,{error:'Choose a child.'});
 if(kind==='event'){try{text=JSON.stringify(normaliseActivity(JSON.parse(text)));}catch(error){return send(res,400,{error:error.message||'Check the activity details.'});}}
 let linkedActivity=null;
 if(kind==='announcement'&&b.activity_id){linkedActivity=(await db.prepare("SELECT id,published FROM entries WHERE id=? AND centre=? AND kind='event'").get(Number(b.activity_id),user.centre));if(!linkedActivity)return send(res,400,{error:'Choose a calendar activity from your crèche.'});if(b.published===true&&!linkedActivity.published)return send(res,400,{error:'Publish the linked activity before sharing this announcement.'});}
 const published=kind==='message'?1:b.published===true?1:0;
 const result=(await db.prepare('INSERT INTO entries(centre,kind,title,body,child,author,published) VALUES(?,?,?,?,?,?,?)').run(user.centre,kind,title,text,child,user.id,published));
 const entryId=Number(result.lastInsertRowid);
 if(linkedActivity)(await db.prepare('INSERT INTO activity_announcements VALUES(?,?,0)').run(entryId,linkedActivity.id));
 if(kind==='event'&&b.announce===true){
 const announcement=(await db.prepare("INSERT INTO entries(centre,kind,title,body,author,published) VALUES(?,'announcement',?,?,?,?)").run(user.centre,title,JSON.parse(text).description||'See the linked calendar activity for details.',user.id,published));
 (await db.prepare('INSERT INTO activity_announcements VALUES(?,?,1)').run(Number(announcement.lastInsertRowid),entryId));
 }
 (await enqueueEntry(db,entryId));
 if(kind==='event')for(const linked of (await q('SELECT announcement FROM activity_announcements WHERE event=?',entryId)))(await enqueueEntry(db,linked.announcement));
 return send(res,201,{id:Number(result.lastInsertRowid)});}
 if(/^\/api\/entries\/\d+\/publish$/.test(route)&&req.method==='POST'){
 if(user.role!=='staff')return send(res,403,{error:'Only staff can publish.'});
 const entryId=Number(route.split('/')[3]);
 const linked=(await db.prepare('SELECT e.published FROM activity_announcements a JOIN entries e ON e.id=a.event WHERE a.announcement=? AND e.centre=?').get(entryId,user.centre));
 if(linked&&!linked.published)return send(res,400,{error:'Publish the calendar activity before its announcement.'});
 const result=(await db.prepare("UPDATE entries SET published=1 WHERE id=? AND centre=? AND kind IN ('weekly','term','announcement','event')").run(Number(route.split('/')[3]),user.centre));if(result.changes)(await db.prepare("UPDATE entries SET published=1 WHERE centre=? AND id IN (SELECT announcement FROM activity_announcements WHERE event=? AND generated=1)").run(user.centre,entryId));if(result.changes){(await enqueueEntry(db,entryId));for(const linked of (await q('SELECT announcement FROM activity_announcements WHERE event=? AND generated=1',entryId)))(await enqueueEntry(db,linked.announcement));}
 return send(res,result.changes?200:404,{ok:!!result.changes});}
 return send(res,404,{error:'Not found.'});}
 if(req.method!=='GET')return send(res,405,{error:'Method not allowed.'});
 if(/^\/uploads\/[a-f0-9]{32}\.(png|jpg|webp)$/.test(route)) {
 const filename=route.slice('/uploads/'.length),full=path.join(uploadDir,filename);
 // Only the current hero of a published, registered centre is public.
 const visibleImage=(await db.prepare(`SELECT c.id FROM centres c LEFT JOIN centre_design d ON d.centre_id=c.id WHERE (c.hero_url=? OR EXISTS (SELECT 1 FROM json_each(COALESCE(d.gallery,'[]')) WHERE value=?)) AND ((c.registered=1 AND c.published=1) OR c.id=?)`).get(route,route,user?.role==='staff'?user.centre:-1));
 if(!visibleImage)return send(res,404,{error:'Image unavailable.'});
 const bytes=await readUpload(filename);if(!bytes)return send(res,404,{error:'Image unavailable.'});
 res.setHeader('Content-Type',filename.endsWith('.jpg')?'image/jpeg':filename.endsWith('.png')?'image/png':'image/webp');res.setHeader('Cache-Control','no-cache');return res.end(bytes);
 }
 const appRoute=route==='/'||route==='/discover'||route==='/login'||/^\/centres\/[a-z0-9-]+$/.test(route)||/^\/workspace(?:\/[a-z-]+)?$/.test(route);
 const files={'/privacy':'privacy.html','/terms':'terms.html','/app.js':'app.js','/sw.js':'sw.js','/pickup-qr.js':'pickup-qr.js','/manifest.webmanifest':'manifest.webmanifest','/app-icon-192.png':'app-icon-192.png','/app-icon-512.png':'app-icon-512.png','/styles.css':'styles.css','/learning-space.svg':'learning-space.svg'};
 if(appRoute)files[route]='index.html';
 if(!files[route])return send(res,404,{error:'Not found.'});
 res.setHeader('Content-Type',route.endsWith('.png')?'image/png':route.endsWith('.webmanifest')?'application/manifest+json':route.endsWith('.js')?'text/javascript':route.endsWith('.css')?'text/css':route.endsWith('.svg')?'image/svg+xml':'text/html');res.setHeader('Cache-Control','no-cache');res.end(readFileSync(path.join(here,'public',files[route])));
 }catch(e){console.error(e.status?'Pickup request rejected.':e.message);send(res,e.status||400,{error:e.status?e.message:'The request could not be processed.'});}finally{if(process.env.VERCEL&&routeForNotifications(req.url))waitUntil(deliverNotifications(db).catch(()=>console.error('Notification processing failed.')));}
};
if(!process.env.VERCEL)http.createServer(handler).listen(port,host,()=>console.log(`Crèche Connect local development: http://${host}:${port}`));

let delivering=false;const notificationTimer=!process.env.VERCEL&&setInterval(async()=>{if(delivering)return;delivering=true;try{await deliverNotifications(db);}catch{console.error('Notification processing failed.');}finally{delivering=false;}},30000);if(notificationTimer)notificationTimer.unref();
