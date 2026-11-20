import {isIP} from 'node:net';
// Vercel supplies trusted client-IP headers; direct local requests use the socket.
export function clientAddress(req,onVercel=!!process.env.VERCEL){
 if(onVercel){for(const name of ['x-real-ip','x-forwarded-for']){const raw=req.headers?.[name],ip=typeof raw==='string'?raw.split(',')[0].trim():'';if(isIP(ip))return ip;}}
 return req.socket?.remoteAddress||'unknown';
}
