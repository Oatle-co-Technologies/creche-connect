if(!process.argv.includes('--initial-setup'))throw Error('One-time setup only. Re-running rotates device keys; use --initial-setup deliberately.');
import {execFileSync} from 'node:child_process';
import {generateVAPIDKeys} from 'web-push';
import {randomBytes} from 'node:crypto';
try{process.loadEnvFile('.env');}catch{}
const keys=generateVAPIDKeys();const values={APP_PUBLIC_URL:'https://creche-connect-navy.vercel.app',VAPID_PUBLIC_KEY:keys.publicKey,VAPID_PRIVATE_KEY:keys.privateKey,VAPID_SUBJECT:'mailto:oatle.technologies@gmail.com',CRON_SECRET:randomBytes(32).toString('hex'),EMAIL_DELIVERY_ENABLED:'false',GOOGLE_PLACES_DAILY_LIMIT:'20'};
if(process.env.GOOGLE_MAPS_API_KEY)values.GOOGLE_MAPS_API_KEY=process.env.GOOGLE_MAPS_API_KEY;
for(const [name,value]of Object.entries(values)){execFileSync('vercel',['env','add',name,'production','--scope','vinoliamoekwas-projects','--force','--yes',...(name.includes('PRIVATE')||name.includes('SECRET')||name.includes('API_KEY')?['--sensitive']:[])],{input:value+'\n',stdio:['pipe','pipe','pipe']});console.log('Configured '+name);}
