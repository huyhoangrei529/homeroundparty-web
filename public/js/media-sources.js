const YOUTUBE_HOSTS = new Set(['youtube.com','m.youtube.com','music.youtube.com','youtu.be','youtube-nocookie.com']);
const VIDEO_EXTENSIONS = new Map([['.mp4','direct'],['.m4v','direct'],['.webm','direct'],['.ogv','direct'],['.ogg','direct'],['.m3u8','hls'],['.mpd','dash']]);
export function officialEmbedUrl(url){
  try{
    const p=new URL(url);
    if(p.protocol!=='https:'||p.username||p.password)return '';
    if(p.hostname==='player.vimeo.com'&&/^\/video\/\d+\/?$/.test(p.pathname))return p.href;
    if(p.hostname==='www.dailymotion.com'&&/^\/embed\/video\/[\w-]+\/?$/.test(p.pathname))return p.href;
    if(p.hostname==='geo.dailymotion.com'&&/^\/player\/[\w-]+\.html$/.test(p.pathname)&&/^[\w-]+$/.test(p.searchParams.get('video')||''))return p.href;
  }catch{}
  return '';
}

export function detectMediaSource(value) {
  const raw=String(value||'').trim();
  if(/^[A-Za-z0-9_-]{11}$/.test(raw))return{kind:'youtube',videoId:raw,url:raw};
  let url;try{url=new URL(raw);}catch{return{kind:'unsupported',url:raw,reason:'URL không hợp lệ'};}
  if(url.protocol!=='https:'||url.username||url.password)return{kind:'unsupported',url:raw,reason:'Nguồn cần là URL HTTPS công khai'};
  const host=url.hostname.toLowerCase().replace(/^www\./,'');
  if(YOUTUBE_HOSTS.has(host)){
    const id=url.hostname.includes('youtu.be')?url.pathname.split('/').filter(Boolean)[0]:url.searchParams.get('v')||url.pathname.match(/^\/(?:embed|live|shorts)\/([\w-]{11})/)?.[1];
    return /^[A-Za-z0-9_-]{11}$/.test(id||'')?{kind:'youtube',videoId:id,url:url.href}: {kind:'unsupported',url:url.href,reason:'Không nhận diện được video YouTube'};
  }
  const path=url.pathname.toLowerCase();
  if(path.endsWith('/whep')||path.endsWith('/whep/'))return{kind:'webrtc',url:url.href};
  const extension=[...VIDEO_EXTENSIONS.keys()].find(ext=>path.endsWith(ext));
  if(extension)return{kind:VIDEO_EXTENSIONS.get(extension),url:url.href};
  if(officialEmbedUrl(url.href))return{kind:'web',url:url.href};
  return{kind:'web',url:url.href,reason:'Hãy dùng liên kết video trực tiếp hoặc trình phát nhúng chính thức.'};
}

export function validMediaUrl(url) {
  try { const parsed=new URL(url);return parsed.protocol==='https:'&&!parsed.username&&!parsed.password&&!['localhost','127.0.0.1','::1'].includes(parsed.hostname); } catch { return false; }
}

export function playbackCapabilities(media){
  const known=media?.type;
  const live=media?.live===true;
  const vimeo=known==='web'&&String(media.url).startsWith('https://player.vimeo.com/video/');
  const seek=!live&&(known==='video'||known==='direct'||known==='dash'||vimeo||(known==='hls'&&media.live===false));
  const dvr=known==='hls'&&live&&media.liveWindow>2;
  return {live,seek,dvr,goLive:dvr||known==='webrtc',
    transport:vimeo||['video','livestream','direct','hls','dash','webrtc'].includes(known)};
}
