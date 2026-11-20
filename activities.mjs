export function prepareActivities(db){db.exec(`CREATE TABLE IF NOT EXISTS activity_announcements(announcement INTEGER PRIMARY KEY REFERENCES entries(id),event INTEGER NOT NULL REFERENCES entries(id),generated INTEGER NOT NULL DEFAULT 0)`);}
export function normaliseActivity(raw){
 const d=typeof raw.date==='string'&&raw.date.match(/^(\d{4})-(\d{2})-(\d{2})$/),t=typeof raw.time==='string'&&raw.time.match(/^(\d{2}):(\d{2})$/);
 if(!d||!t||Number(d[1])<2000||Number(d[1])>2100||new Date(Date.UTC(+d[1],+d[2]-1,+d[3])).toISOString().slice(0,10)!==raw.date||+t[1]>23||+t[2]>59)throw Error('Enter a valid activity date and time.');
 const type=raw.fee?.type||'confirm';if(!['free','paid','confirm'].includes(type))throw Error('Choose free, paid or cost to be confirmed.');
 const basis=raw.fee?.basis||'per child';if(!['per child','per family','per person','total'].includes(basis))throw Error('Choose what the activity fee covers.');
 let amount=null;
 if(type==='paid'){amount=raw.fee?.amount;if(typeof amount!=='number'||!Number.isFinite(amount)||amount<=0||amount>1000000||Math.abs(amount*100-Math.round(amount*100))>.000001)throw Error('Enter a valid activity amount in rand.');}
 if(type==='free')amount=0;
 return {date:raw.date,time:raw.time,location:typeof raw.location==='string'?raw.location.trim().slice(0,300):'',description:typeof raw.description==='string'?raw.description.trim().slice(0,8000):'',fee:{type,amount,basis}};
}
