import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {isIP} from 'node:net';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {startServer} from './server.mjs';
import {isLanAddress} from './public/links.mjs';

export const installURL='https://nodejs.org/en/download';
export function makeLaunchLinks(bound, interfaces={}){
 const {address,port}=bound, any=address==='0.0.0.0'||address==='::';
 const pageHost=any||address==='127.0.0.1'?'localhost':isIP(address)===6?`[${address}]`:address;
 const url=new URL(`http://${pageHost}:${port}/?mode=multiplayer`);
 const entries=Object.values(interfaces).flat().filter(x=>x&&!x.internal&&isLanAddress(x.address));
 const lan=any?[...new Set(entries.map(x=>x.address))].slice(0,12):[];
 const params=new URLSearchParams();for(const ip of lan)params.append('lan',ip);
 if(lan.length)url.hash=params.toString();
 return {url:url.href,lan:lan.map(ip=>`http://${ip}:${port}/?mode=multiplayer`)};
}
export async function startLocal({port=8080,host='0.0.0.0',fallback=true,start=startServer}={}){
 if(!Number.isInteger(port)||port<0||port>65535)throw new Error('PORT must be a number from 0 to 65535.');
 for(let attempt=0;;attempt++){
  const use=attempt===0?port:port+attempt;
  try{const server=start({port:use,host});await once(server,'listening');return server;}
  catch(e){if(!(e?.code==='EADDRINUSE'&&fallback&&port>0&&attempt<8&&use<65535))throw e;}
 }
}
function openBrowser(url){
 const [cmd,args]=process.platform==='win32'?['rundll32.exe',['url.dll,FileProtocolHandler',url]]:process.platform==='darwin'?['open',[url]]:['xdg-open',[url]];
 const fallback=()=>console.log('Could not open the browser automatically. Copy the Play link above.');
 const child=spawn(cmd,args,{stdio:'ignore',windowsHide:true});
 child.once('error',fallback);child.once('exit',code=>{if(code)fallback();});child.unref();
}
export async function main(args=process.argv.slice(2)){
 if(Number(process.versions.node.split('.')[0])<20)throw new Error(`Install Node.js 20 or newer: ${installURL}`);
 const explicit=process.env.PORT!==undefined;
 const server=await startLocal({host:process.env.HOST||'0.0.0.0',port:explicit?Number(process.env.PORT):8080,fallback:!explicit});
 const {url,lan}=makeLaunchLinks(server.address(),networkInterfaces());
 console.log('\nAPEX / AFTERDARK  |  MULTIPLAYER HOST\n');
 console.log(`Play: ${url}`);
 if(lan.length){console.log('Same Wi-Fi / LAN addresses (pick the one on your shared network):');for(const link of lan)console.log(`  ${link}`);}
 console.log('\nCreate Room > Copy Invite Link. Keep this window open. Ctrl+C stops the host.');
 console.log('Friends outside your network need an already reachable, hosted server URL.\n');
 if(!args.includes('--no-open'))openBrowser(url);
 return server;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 main().catch(e=>{console.error(`Apex / Afterdark could not start: ${e.message}`);process.exitCode=1;});
}
