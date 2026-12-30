export function isLanAddress(s){
 if(typeof s!=='string'||!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(s))return false;
 const parts=s.split('.');if(parts.some(n=>String(Number(n))!==n||Number(n)>255))return false;
 const [a,b]=parts.map(Number);
 return a===10||a===192&&b===168||a===172&&b>=16&&b<=31||a===100&&b>=64&&b<=127;
}
export function launchLanHints(origin){
 if(!/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(origin.hostname??''))return [];
 const fragment=typeof origin.hash==='string'?origin.hash.slice(1):'';
 return [...new Set(new URLSearchParams(fragment).getAll('lan').filter(isLanAddress))].slice(0,12);
}
export function roomInvite(code,origin,lan=''){
 const url=new URL('/',origin.origin);
 if(lan&&launchLanHints(origin).includes(lan))url.hostname=lan;
 url.searchParams.set('room',code);
 return url.href;
}

// Codes belong to the server that created them. A full URL carries that choice.
export function normalizeRoomCode(value){
 if(typeof value!=='string')return '';
 const code=value.trim();return /^[0-9a-f]{4}-?[0-9a-f]{4}$/i.test(code)?code.replace('-','').toLowerCase():'';
}
export function publicLobbyUrl(address,inviteCode){
 const input=String(address??'').trim();
 if(!input)throw new Error('Enter your group’s public HTTPS server address.');
 let raw;
 try{raw=new URL(input);}catch{throw new Error('Enter a full server address starting with https://.');}
 if(raw.protocol!=='https:'||raw.username||raw.password)throw new Error('Use a public https:// address without a username or password.');
 const result=new URL('/',raw.origin);
 if(inviteCode!==undefined){
  const code=normalizeRoomCode(inviteCode);
  if(!code)throw new Error('Enter the 8-character invite code.');
  result.searchParams.set('room',code);
 }else result.searchParams.set('mode','multiplayer');
 return result;
}
export function publicInviteUrl(link){
 let u;
 try{u=new URL(String(link??'').trim());}catch{throw new Error('Paste the full invite link your friend sent.');}
 const code=normalizeRoomCode(u.searchParams.get('room'));
 if(!code)throw new Error('This link does not contain an Apex / Afterdark invite code.');
 return publicLobbyUrl(u.href,code);
}
