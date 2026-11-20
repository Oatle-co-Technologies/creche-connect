export const defaultReportFields = kind => kind === 'term'
  ? ['Social and emotional development','Language and communication','Physical development','Early thinking and numeracy','Creative play'].map((label,i)=>({id:'area-'+i,label,type:'choice',options:['Developing','Progressing well','Confident'],required:true})).concat([{id:'comments',label:'Teacher comments',type:'text',options:[],required:true}])
  : [{id:'highlights',label:'Highlights of the week',type:'text',options:[],required:true},{id:'notes',label:'Teacher notes',type:'text',options:[],required:false}];
export function prepareReportTemplates(db){db.exec('CREATE TABLE IF NOT EXISTS report_templates(centre INTEGER NOT NULL,kind TEXT NOT NULL,fields TEXT NOT NULL,PRIMARY KEY(centre,kind))');}
export async function getReportFields(db,centre,kind){const row=(await db.prepare('SELECT fields FROM report_templates WHERE centre=? AND kind=?').get(centre,kind));return row?JSON.parse(row.fields):defaultReportFields(kind);}
export function validateReportFields(fields){
 if(!Array.isArray(fields)||fields.length<1||fields.length>30)throw Error('Use between 1 and 30 report fields.');
 const ids=new Set();
 return fields.map(f=>{
  if(!f||!/^[-a-z0-9]{1,80}$/i.test(f.id)||ids.has(f.id)||typeof f.label!=='string'||!f.label.trim()||f.label.length>100||!['text','grade','number','choice'].includes(f.type))throw Error('Each field needs a unique identifier, a label and a supported answer type.');
  ids.add(f.id);const options=['grade','choice'].includes(f.type)?f.options:[];
  if(!Array.isArray(options)||options.length>30||(['grade','choice'].includes(f.type)&&!options.length)||options.some(v=>typeof v!=='string'||!v.trim()||v.length>100)||new Set(options.map(v=>v.trim())).size!==options.length)throw Error('Add up to 30 different grading options for letter grades or custom choices.');
  return {id:f.id,label:f.label.trim(),type:f.type,options:options.map(v=>v.trim()),required:f.required===true};
 });
}
export async function createReportSnapshot(db,centre,kind,report){
 if(!report||typeof report.values!=='object'||!report.values||Array.isArray(report.values))throw Error('Complete the report fields.');
 const fields=(await getReportFields(db,centre,kind)).map(field=>{
  const raw=report.values[field.id];const value=typeof raw==='string'?raw.trim():'';
  if(value.length>2000||(field.required&&!value))throw Error('Complete '+field.label+'.');
  if(value&&field.type==='number'&&!Number.isFinite(Number(value)))throw Error(field.label+' needs a number.');
  if(value&&['grade','choice'].includes(field.type)&&!field.options.includes(value))throw Error('Choose a valid answer for '+field.label+'.');
  return {id:field.id,label:field.label,type:field.type,value};
 });
 const period=typeof report.period==='string'?report.period.trim().slice(0,150):'';
 return JSON.stringify({format:'creche-report-v1',kind,period,fields});
}
