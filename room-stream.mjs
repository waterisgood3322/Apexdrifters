// Same-origin SSE using fetch: room access stays in Authorization, not the URL.
export function eventParser(onEvent){
 let queue='';
 return text=>{
  queue+=text;
  let boundary;
  while((boundary=/\r?\n\r?\n/.exec(queue))){
   const record=queue.slice(0,boundary.index);queue=queue.slice(boundary.index+boundary[0].length);
   let type='message';const data=[];
   for(const line of record.split(/\r?\n/)){
    if(line.startsWith('event:'))type=line.slice(6).trim();
    if(line.startsWith('data:'))data.push(line.slice(5).replace(/^ /,''));
   }
   if(data.length&&(type==='room'||type==='frame')){
    let parsed;try{parsed=JSON.parse(data.join('\n'));}catch{continue;}
    if(parsed&&typeof parsed==='object')onEvent(type,parsed);
   }
  }
  if(queue.length>262144)throw Error('Overlong room stream.');
 };
}
export function openRoomStream(path,key,handlers,{fetcher=fetch,retryMs=1400}={}){
 const controller=new AbortController();let timer=null;
 const close=()=>{controller.abort();if(timer!==null)clearTimeout(timer);};
 async function pump(){
  if(controller.signal.aborted)return;
  try{
   const res=await fetcher(path,{headers:{accept:'text/event-stream',authorization:`Bearer ${key}`},cache:'no-store',redirect:'error',signal:controller.signal});
   if(controller.signal.aborted)return;
   if([400,401,403,404,410].includes(res.status)){
    await res.body?.cancel();close();handlers.closed();return;
   }
   if(!res.ok||!res.body||!res.headers.get('content-type')?.startsWith('text/event-stream')){
    await res.body?.cancel();throw Error('No room stream.');
   }
   handlers.open();
   const parse=eventParser((type,value)=>{if(!controller.signal.aborted)handlers.event(type,value);}), decoder=new TextDecoder();
   const reader=res.body.getReader();
   try{
    for(;;){const {value,done}=await reader.read();if(done)break;parse(decoder.decode(value,{stream:true}));}
   }finally{try{await reader.cancel();}catch{}reader.releaseLock();}
  }catch{}
  if(!controller.signal.aborted){handlers.retry();timer=setTimeout(pump,retryMs);}
 }
 pump();return {close};
}
