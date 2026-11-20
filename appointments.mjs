const endpoint='https://www.oatle-technologies.co.za/api/backend/appointments/discovery';
export const appointmentSchema=()=>`CREATE TABLE IF NOT EXISTS staff_appointments(request_id TEXT PRIMARY KEY,staff INTEGER NOT NULL REFERENCES users(id),centre INTEGER NOT NULL,title TEXT NOT NULL,start_time TEXT NOT NULL,end_time TEXT NOT NULL,contact_name TEXT NOT NULL,contact_email TEXT NOT NULL,status TEXT NOT NULL,company_id INTEGER,google_event_id TEXT,created BIGINT NOT NULL);`;
function fail(message,status=400){throw Object.assign(Error(message),{status});}
export function bookingInput(body,now=Date.now()){
 const requestId=String(body.request_id||''),title=String(body.title||'').trim(),name=String(body.name||'').trim(),email=String(body.email||'').trim().toLowerCase(),notes=String(body.notes||'').trim(),date=String(body.date||''),time=String(body.time||''),duration=Number(body.duration);
 if(!/^[a-f0-9-]{36}$/i.test(requestId))fail('Please reload the booking form.');
 if(!title||title.length>120||!name||name.length>100||notes.length>1500)fail('Enter your name, a short appointment subject and notes up to 1,500 characters.');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||/\.(test|invalid|localhost)$/.test(email))fail('Enter a real contact email for this appointment.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(time)||![30,45,60].includes(duration))fail('Choose a date, time and meeting duration.');
 const start=Date.parse(date+'T'+time+':00+02:00');
 if(!Number.isFinite(start)||new Date(start+7200000).toISOString().slice(0,16)!==date+'T'+time||start<=now||start>now+180*86400000)fail('Choose a future appointment within the next six months. Times are South African time.');
 return {requestId,title,name,email,notes,start:new Date(start).toISOString(),end:new Date(start+duration*60000).toISOString()};
}
export async function listAppointments(db,user){if(user.role!=='staff')fail('Only school staff can book appointments with Ntombi.',403);return db.prepare('SELECT request_id,title,start_time,end_time,status FROM staff_appointments WHERE staff=? AND centre=? ORDER BY start_time DESC LIMIT 100').all(user.id,user.centre);}
export async function bookAppointment(db,user,body,{fetchImpl=fetch,now=Date.now()}={}){
 if(user.role!=='staff')fail('Only school staff can book appointments with Ntombi.',403);
 const input=bookingInput(body,now),{requestId,title,name,email,notes,start,end}=input;
 const claim=await db.prepare("INSERT OR IGNORE INTO staff_appointments VALUES(?,?,?,?,?,?,?,?, 'submitting',NULL,NULL,?)").run(requestId,user.id,user.centre,title,start,end,name,email,now);
 if(!claim.changes){const row=await db.prepare('SELECT * FROM staff_appointments WHERE request_id=? AND staff=? AND centre=?').get(requestId,user.id,user.centre);if(!row)fail('Please reload this booking form.',409);return {status:row.status,request_id:requestId};}
 const centre=await db.prepare('SELECT name FROM centres WHERE id=?').get(user.centre);
 try{
 const response=await fetchImpl(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({participant_name:name,participant_email:email,title:'Crèche meeting — '+title,appointment_type:'creche_staff',start_time:start,end_time:end,location:'Online appointment with Oatle Technologies',notes:`School: ${centre?.name||'School staff'}\nContact: ${name} <${email}>\nReference: ${requestId}\n\n${notes}`}),signal:AbortSignal.timeout(45000)});
 if(response.status===409){await db.prepare("UPDATE staff_appointments SET status='unavailable' WHERE request_id=?").run(requestId);return {status:'unavailable',request_id:requestId};}
 if(!response.ok)throw Error('Booking service unavailable');
 const result=await response.json();if(!result.google_event_id||!Number.isInteger(result.id))throw Error('Calendar confirmation missing');
 await db.prepare("UPDATE staff_appointments SET status='confirmed',company_id=?,google_event_id=? WHERE request_id=?").run(result.id,result.google_event_id,requestId);
 return {status:'confirmed',request_id:requestId};
 }catch{
 // A timeout may occur after Google has created the event. Never retry automatically.
 await db.prepare("UPDATE staff_appointments SET status='check_needed' WHERE request_id=?").run(requestId);
 return {status:'check_needed',request_id:requestId};
 }
}
