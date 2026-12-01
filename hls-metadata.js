import {lookup} from 'node:dns';
import {request} from 'node:https';
import ipaddr from 'ipaddr.js';

const MAX_PLAYLIST_BYTES=128*1024;
const publicAddress=address=>ipaddr.isValid(address)&&ipaddr.process(address).range()==='unicast';

function lookupPublic(hostname,options,callback){
  lookup(hostname,{all:true,family:options.family},(error,addresses)=>{
    if(error)return callback(error);
    const usable=addresses.filter(entry=>publicAddress(entry.address));
    if(!usable.length)return callback(Error('HLS_PUBLIC_ADDRESS_REQUIRED'));
    if(options.all)return callback(null,usable);
    callback(null,usable[0].address,usable[0].family);
  });
}

async function fetchPlaylist(url,signal){
  const host=url.hostname.replace(/^\[|\]$/g,'');
  if(url.protocol!=='https:'||url.username||url.password||
      (url.port&&url.port!=='443')||(ipaddr.isValid(host)&&!publicAddress(host)))return null;
  return new Promise((resolve,reject)=>{
    const req=request(url,{lookup:lookupPublic,agent:false,signal,headers:{Accept:'application/vnd.apple.mpegurl, application/x-mpegURL'}},response=>{
      if(response.statusCode!==200||Number(response.headers['content-length'])>MAX_PLAYLIST_BYTES){
        resolve(null);response.destroy();return;
      }
      let size=0;
      const chunks=[];
      response.on('data',chunk=>{
        size+=chunk.length;
        if(size>MAX_PLAYLIST_BYTES){response.destroy(Error('HLS_PLAYLIST_TOO_LARGE'));return;}
        chunks.push(chunk);
      });
      response.on('end',()=>resolve(Buffer.concat(chunks).toString('utf8')));
      response.on('error',reject);
    });
    req.on('error',reject);
    req.end();
  });
}

export function parseHlsMetadata(body){
  const lines=body?.trim().split(/\r?\n/).map(line=>line.trim())||[];
  if(lines[0]!=='#EXTM3U')return null;
  let variant=null,duration=0;
  for(const [i,line] of lines.entries()){
    if(line.startsWith('#EXT-X-STREAM-INF:')&&!variant){
      const next=lines[i+1];
      if(next&&!next.startsWith('#'))variant=next;
    }
    const segment=line.match(/^#EXTINF:(\d+(?:\.\d+)?)(?:,|$)/);
    if(segment)duration+=Number(segment[1]);
  }
  if(duration>0&&Number.isFinite(duration)){
    const live=!lines.includes('#EXT-X-ENDLIST');
    return live?{live:true,liveWindow:Math.floor(duration)}:{live:false,duration};
  }
  return variant?{variant}:null;
}

export async function inspectHlsMetadata(source){
  try{
    const signal=AbortSignal.timeout(4500);
    const url=new URL(source);
    const result=parseHlsMetadata(await fetchPlaylist(url,signal));
    if(!result?.variant)return result;
    const variant=parseHlsMetadata(await fetchPlaylist(new URL(result.variant,url),signal));
    return variant?.variant?null:variant;
  }catch{return null;}
}
