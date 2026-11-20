const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
export const emptyPricing = {plans:[],note:''};
export const emptyMenu = {days:[],note:''};
export function prepareMarketing(db) {
  // Fill only newly introduced fields, preserving centre-written homepage content.
  const row = db.prepare('SELECT content FROM centre_marketing WHERE centre_id=1').get();
  if (row) {
    const content = JSON.parse(row.content);
    let changed = false;
    if (content.pricing === undefined) {
      content.pricing = {plans:[
        {name:'Half day',amount:1900,period:'month',details:'Morning care and play. Confirm collection times with the centre.'},
        {name:'Full day',amount:2800,period:'month',details:'A full day of care, learning and play during our opening hours.'},
        {name:'Registration',amount:500,period:'once',details:'An illustrative once-off registration fee.'}
      ],note:'Illustrative prices for this fictional crèche. Confirm inclusions, payment terms and any additional costs before enrolling.'};
      changed = true;
    }
    if (content.menu === undefined) {
      content.menu = {days:[
        {day:'Monday',breakfast:'Oats with fruit',lunch:'Vegetable pasta',snack:'Yoghurt and fruit'},
        {day:'Tuesday',breakfast:'Porridge with banana',lunch:'Chicken, rice and vegetables',snack:'Wholewheat toast'},
        {day:'Wednesday',breakfast:'Scrambled egg and toast',lunch:'Lentil stew with rice',snack:'Fruit and yoghurt'},
        {day:'Thursday',breakfast:'Oats with apple',lunch:'Fish, mash and peas',snack:'Cheese and crackers'},
        {day:'Friday',breakfast:'Porridge with fruit',lunch:'Vegetable and bean rice',snack:'Yoghurt and fruit'}
      ],note:'Example menu only; meals may change. Please discuss allergies, dietary needs and age-appropriate food preparation directly with the centre.'};
      changed = true;
    }
    if (changed) db.prepare('UPDATE centre_marketing SET content=? WHERE centre_id=1').run(JSON.stringify(content));
  }
  db.exec(`CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    centre INTEGER NOT NULL REFERENCES centres(id),
    author INTEGER REFERENCES users(id),
    display_name TEXT NOT NULL, rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','hidden')),
    sample INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(centre,author)
  );`);
  const sample = db.prepare("INSERT OR IGNORE INTO reviews(id,centre,display_name,rating,body,status,sample) VALUES(?,1,?,?,?,'approved',1)");
  sample.run(-1,'Example parent A',5,'The gentle morning routine and time outdoors are the kind of things our family would value.');
  sample.run(-2,'Example parent B',4,'It is helpful to see the daily rhythm and ask questions before arranging a visit.');
}
export function validatePricing(value) {
  if (!value || !Array.isArray(value.plans) || value.plans.length > 6) throw Error('Add up to six pricing options.');
  const plans = value.plans.map(p => {
    if (typeof p?.amount !== 'number' || !Number.isFinite(p.amount) || p.amount < 0 || p.amount > 1000000 || Math.abs(Math.round(p.amount*100)-p.amount*100)>0.000001 || !['month','term','once'].includes(p.period) || !text(p.name,100)) throw Error('Each price needs a name, a valid rand amount and a billing period.');
    return {name:text(p.name,100),amount:p.amount,period:p.period,details:text(p.details,500)};
  });
  return {plans,note:text(value.note,1500)};
}
export function validateMenu(value) {
  if (!value || !Array.isArray(value.days) || value.days.length > 7) throw Error('Add up to seven menu days.');
  const seen = new Set();
  const days = value.days.map(d => {
    if (!['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].includes(d?.day) || seen.has(d.day)) throw Error('Choose a different weekday for each menu row.');
    seen.add(d.day);
    const day={day:d.day,breakfast:text(d.breakfast,300),lunch:text(d.lunch,300),snack:text(d.snack,300)};
    if (!day.breakfast && !day.lunch && !day.snack) throw Error('Add at least one meal for each menu day.');
    return day;
  });
  return {days,note:text(value.note,1500)};
}
export async function publicReviews(db,centre) {
  const reviews=(await db.prepare("SELECT id,display_name,rating,body,sample,created FROM reviews WHERE centre=? AND status='approved' ORDER BY sample,updated DESC,id DESC").all(centre));
  const genuine=reviews.filter(r=>!r.sample);
  return {items:reviews,count:genuine.length,average:genuine.length?genuine.reduce((sum,r)=>sum+r.rating,0)/genuine.length:null};
}
