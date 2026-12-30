import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {kitEntries} from './host-kit.mjs';

export const launcherNames=Object.freeze({
 windows:'Apex-Afterdark-Lobby-Windows.cmd',
 macos:'Apex-Afterdark-Lobby-macOS.sh',
 linux:'Apex-Afterdark-Lobby-Linux.sh',
});
const getSha=b=>createHash('sha256').update(b).digest('hex');
const lineChunks=s=>s.match(/.{1,96}/g)??[];

// The downloaded launcher unpacks this release in a new private temporary directory.
// It doesn't download Node, overwrite an existing installation, or change firewall settings.
export function bootstrapSource(digest){
 const expected=kitEntries.join('|');
 return String.raw`const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),z=require('node:zlib'),{createHash}=require('node:crypto'),{pathToFileURL}=require('node:url');
const arg=process.argv[1]==='-'?2:1,args=process.argv.slice(arg+1),self=process.argv[arg];
const expected='${expected}'.split('|');
const fail=e=>{console.error('Apex / Afterdark could not launch: '+e.message);process.exitCode=1;};
try{
 if(Number(process.versions.node.split('.')[0])<20)throw Error('Requires Node.js 20 or newer.');
 const encoded=fs.readFileSync(self,'utf8').split(/\r?\n/).filter(x=>x.startsWith('::APEX_DATA ')||x.startsWith('#APEX_DATA ')).map(x=>x.slice(x.indexOf(' ')+1)).join('');
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw Error('Incomplete launcher download.');
 const packed=Buffer.from(encoded,'base64');
 if(createHash('sha256').update(packed).digest('hex')!=='${digest}')throw Error('Launcher data is incomplete or damaged. Download it again.');
 const bundle=JSON.parse(z.gunzipSync(packed,{maxOutputLength:2000000}).toString('utf8'));
 if(!Array.isArray(bundle)||bundle.length!==expected.length||!bundle.every((p,i)=>Array.isArray(p)&&p.length===2&&p[0]===expected[i]&&typeof p[1]==='string'))throw Error('Unexpected launcher contents.');
 if(args.includes('--verify-only'))console.log('Launcher verified: '+bundle.length+' files. No server was started.');
 else{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'apex-afterdark-lobby-'));
  process.once('exit',()=>{try{fs.rmSync(dir,{recursive:true,force:true});}catch{}});
  process.once('SIGINT',()=>process.exit(0));process.once('SIGTERM',()=>process.exit(0));
  for(const [name,text] of bundle){const f=path.join(dir,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,text,{encoding:'utf8',flag:'wx',mode:0o600});}
  import(pathToFileURL(path.join(dir,'launch.mjs')).href).then(m=>m.main(args)).catch(fail);
 }
}catch(e){fail(e);}
`;
}
function windows(code, payload){
 // The quoted -e program stays below cmd.exe's command-length limit;
 // the longer archive is read as data from the file after the batch exit.
 const cmd=code.split('\n').map(x=>x.trim()).join(' ');
 if(cmd.length>7500||/["%]/.test(cmd))throw Error('Invalid Windows launcher bootstrap');
 return [
  '@echo off','setlocal DisableDelayedExpansion','title Apex Afterdark Multiplayer Lobby',
  'set "APEX_NODE=node.exe"','where node.exe >nul 2>nul','if not errorlevel 1 goto run',
  'if exist "%ProgramFiles%\\nodejs\\node.exe" goto programfiles',
  'if exist "%ProgramFiles(x86)%\\nodejs\\node.exe" goto programfiles86','goto neednode',
  ':programfiles','set "APEX_NODE=%ProgramFiles%\\nodejs\\node.exe"','goto run',
  ':programfiles86','set "APEX_NODE=%ProgramFiles(x86)%\\nodejs\\node.exe"',
  ':run',
  '"%APEX_NODE%" -e "process.exit(Math.min(Number(process.versions.node.split(\'.\')[0]),20)===20 ? 0 : 1)" >nul 2>nul',
  'if errorlevel 1 goto neednode',
  `"%APEX_NODE%" --input-type=commonjs -e "${cmd}" "%~f0"`, 
  'set "APEX_EXIT=%errorlevel%"','if not "%APEX_EXIT%"=="0" pause','exit /b %APEX_EXIT%',
  ':neednode','echo The host needs Node.js 20 or newer.','echo Download it from: https://nodejs.org/en/download','pause','exit /b 1',
  ...lineChunks(payload).map(line=>'::APEX_DATA '+line),'',
 ].join('\r\n');
}
function posix(code,payload,target){
 return [
  '#!/bin/sh',`# Apex / Afterdark multiplayer lobby for ${target==='macos'?'macOS':'Linux'}.`,
  'PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"','export PATH',
  'if ! command -v node >/dev/null 2>&1 || ! node -e \'process.exit(Number(process.versions.node.split(".")[0]) < 20 ? 1 : 0)\'; then',
  "    printf '%s\\n' 'The host needs Node.js 20 or newer.' 'Download it from: https://nodejs.org/en/download' >&2",'    exit 1','fi',
  'exec node --input-type=commonjs - "$0" "$@" <<\'APEX_BOOTSTRAP\'',code.trimEnd(),'APEX_BOOTSTRAP',
  ...lineChunks(payload).map(line=>'#APEX_DATA '+line),'',
 ].join('\n');
}
let cached;
async function payload(){
 if(!cached){cached=Promise.all(kitEntries.map(async name=>[name,await readFile(new URL(name,import.meta.url),'utf8')])).then(entries=>{
  const packed=gzipSync(Buffer.from(JSON.stringify(entries)),{level:9});return {packed,checksum:getSha(packed)};
 }).catch(e=>{cached=undefined;throw e;});}
 return cached;
}
export async function makeLauncher(platform){
 if(!Object.hasOwn(launcherNames,platform))throw Error('Unknown launcher platform');
 const {packed,checksum}=await payload(), encoded=packed.toString('base64'), code=bootstrapSource(checksum);
 return {name:launcherNames[platform],bytes:Buffer.from(platform==='windows'?windows(code,encoded):posix(code,encoded,platform))};
}
