export const defaultDesign = {template:'garden',font:'serif',background:'#fbfaf4',hero:'split'};
export function prepareDesign(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS centre_design (
    centre_id INTEGER PRIMARY KEY REFERENCES centres(id),
    settings TEXT NOT NULL, gallery TEXT NOT NULL DEFAULT '[]'
  )`);
}
export function validateDesign(value) {
  if (!value || !['garden','playful','modern'].includes(value.template) || !['serif','rounded','clean'].includes(value.font) || !['split','background'].includes(value.hero) || !/^#[0-9a-f]{6}$/i.test(value.background)) throw Error('Choose a website style, font, hero layout and background colour.');
  const channels=value.background.slice(1).match(/../g).map(c=>parseInt(c,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
  const luminance=channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
  if(luminance<.8)throw Error('Choose a light background so your website text stays easy to read.');
  return {template:value.template,font:value.font,background:value.background.toLowerCase(),hero:value.hero};
}
export function decodeImage(data) {
  const match=typeof data==='string'&&data.match(/^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/=]+)$/);
  if(!match)throw Error('Choose a PNG, JPEG or WebP image.');
  const bytes=Buffer.from(match[2],'base64'),type=match[1];
  const valid=(type==='png'&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))||(type==='jpeg'&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)||(type==='webp'&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP');
  if(!valid||!bytes.length||bytes.length>3000000)throw Error('Use a valid image smaller than 3 MB.');
  return {bytes,extension:type==='jpeg'?'jpg':type};
}
