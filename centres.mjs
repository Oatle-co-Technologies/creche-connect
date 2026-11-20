// Public listings are separate from private family and classroom records.
export function prepareCentres(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS centres (
    id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
    area TEXT NOT NULL, city TEXT NOT NULL, headline TEXT NOT NULL,
    introduction TEXT NOT NULL, about TEXT NOT NULL, ages TEXT NOT NULL,
    hours TEXT NOT NULL, address TEXT NOT NULL, email TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '', features TEXT NOT NULL DEFAULT '[]',
    theme TEXT NOT NULL DEFAULT '#285c45', hero_url TEXT NOT NULL DEFAULT '',
    registered INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 0
  );`);
  const insert = db.prepare(`INSERT OR IGNORE INTO centres
    (id,slug,name,area,city,headline,introduction,about,ages,hours,address,email,features,theme,registered,published)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,1)`);
  const examples = [
    [1,'little-oaks','Little Oaks','Pretoria East','Pretoria','Little roots. Big possibilities.',
      'A playful, caring place for little people to grow, explore and find their confidence.',
      'From muddy garden adventures to quiet story time, we make space for every kind of little learner. Our days bring together creative play, gentle routines and time to make friends. Come and meet our team and see whether Little Oaks feels like the right fit for your family.',
      '2–5 years','Monday–Friday · 07:00–17:00','Pretoria East · arrange a visit for directions','hello@littleoaks.test',
      JSON.stringify(['Outdoor discovery','Creative play','Early learning','Parent updates']),'#285c45'],
    [2,'sunbird-house','Sunbird House','Garsfontein','Pretoria','Room for every little spark.',
      'Colourful days, curious minds and a warm welcome for your family in Garsfontein.',
      'We enjoy hands-on discovery, music, stories and plenty of imaginative play. Families can arrange a visit to meet the team and ask about our daily routine.',
      '1–5 years','Monday–Friday · 06:30–17:30','Garsfontein · visits by arrangement','hello@sunbird.test',
      JSON.stringify(['Music & movement','Imaginative play','Outdoor time']),'#9b4b32'],
    [3,'willow-nest','Willow Nest','Lynnwood','Pretoria','A gentle start to a big world.',
      'A calm, welcoming early learning space in Lynnwood, filled with everyday discovery.',
      'Our days balance familiar routines with opportunities to explore, create and connect. Visit us to learn more about the environment and our approach to early learning.',
      '2–6 years','Monday–Friday · 07:00–17:00','Lynnwood · visits by arrangement','hello@willownest.test',
      JSON.stringify(['Story time','Sensory play','Creative exploration']),'#3d627d'],
  ];
  for (const row of examples) insert.run(...row);
  db.exec(`CREATE TABLE IF NOT EXISTS centre_marketing (
    centre_id INTEGER PRIMARY KEY REFERENCES centres(id), content TEXT NOT NULL
  )`);
  db.prepare('INSERT OR IGNORE INTO centre_marketing VALUES(1,?)').run(JSON.stringify({
    routine: [
      {title:'A gentle hello',description:'Time to settle in, greet friends and ease into the day with familiar play.'},
      {title:'Little discoveries',description:'Stories, making, movement and hands-on play create space for curiosity.'},
      {title:'Time to recharge',description:'A quieter rhythm with rest, relaxed play and time to reconnect before home.'}
    ],
    faqs: [
      {question:'Can we visit before deciding?',answer:'Yes. Send an enquiry to arrange a visit, meet the team and ask about our approach.'},
      {question:'How do we find out about fees and available places?',answer:'Tell us your child’s age and what you are looking for in the enquiry form. Our team can discuss current fees, options and availability with you.'},
      {question:'How will we hear about our child’s day?',answer:'Enrolled families use their private parent space for announcements, messages, weekly updates and term report cards.'}
    ]
  }));
}
export const publicColumns = `id,slug,name,area,city,headline,introduction,about,ages,hours,address,email,phone,features,theme,hero_url,(SELECT content FROM centre_marketing WHERE centre_id=centres.id) AS marketing,(SELECT json_object('settings',json(settings),'gallery',json(gallery)) FROM centre_design WHERE centre_id=centres.id) AS design`;
export function publicCentre(row) {
  return row ? {...row,design:row.design?JSON.parse(row.design):{settings:{template:'garden',font:'serif',background:'#fbfaf4',hero:'split'},gallery:[]},features:JSON.parse(row.features),marketing:row.marketing?JSON.parse(row.marketing):{routine:[],faqs:[]}} : null;
}
