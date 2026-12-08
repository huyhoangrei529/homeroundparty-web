import * as THREE from '/vendor/three.module.js';
import {applyHlsVideoQuality} from './video-quality.js';
import {attachDash} from './dash-player.js';

// One decoder, transport and GPU texture per face. No DOM playback controls.
export class TowerFaceVideo {
  constructor(face, report) {
    this.face = face;
    this.report = report;
    this.events = new AbortController();
    const video = this.video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.playsInline = true;
    video.muted = true;
    video.preload = 'auto';
    this.texture = new THREE.VideoTexture(video);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    const on = (event, fn) => video.addEventListener(event, fn, {signal: this.events.signal});
    on('loadedmetadata', () => this.sync());
    on('resize', () => this.fit());
    on('loadeddata', () => { this.sync(); this.showPicture(); });
    on('seeked', () => this.showPicture());
    on('playing', () => this.showPicture());
    on('error', () => this.report('KHÔNG TẢI ĐƯỢC NGUỒN VIDEO'));
  }

  fit() {
    const {video, face, texture} = this;
    if (!video.videoWidth || !video.videoHeight) return;
    const ratio = (video.videoWidth / video.videoHeight) / (face.width / face.height);
    texture.repeat.set(Math.min(1, 1 / ratio), Math.min(1, ratio));
    texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2);
  }

  showPicture() {
    if (this.video.seeking || this.video.readyState < 2) return;
    if(!this.video.videoWidth||!this.video.videoHeight){
      this.video.muted=true;this.video.pause();this.report('NGUỒN KHÔNG CÓ HÌNH');return;
    }
    this.fit();
    for(const face of this.faces??[this.face]){
      if(face.displayMaterial.map!==this.texture){
        face.displayMaterial.map=this.texture;
        face.displayMaterial.needsUpdate=true;
      }
    }
    if(!this.pictureReady){this.pictureReady=true;this.onPicture?.();}
  }

  // Preserve every available timestamp. When a clip is too short, choose
  // distinct quarters in the same chronological order as the tower segments.
  startOffset() {
    const {video, face} = this;
    if (video.srcObject) return null;
    if (Number.isFinite(video.duration) && video.duration > 0 && !this.live) {
      if (face.startSeconds < video.duration) return face.startSeconds;
      return video.duration * {north:0, east:0.25, west:0.5, south:0.75}[face.side];
    }
    for (let i = 0; i < video.seekable.length; ++i) {
      if (face.startSeconds >= video.seekable.start(i) && face.startSeconds < video.seekable.end(i)) return face.startSeconds;
    }
    return null;
  }

  sync() {
    const state = this.state;
    const video = this.video;
    if (!state || !video.readyState) return;
    const offset = this.startOffset();
    if (offset !== null) {
      const elapsed = state.playing ? Math.max(0,(this.now?.()??Date.now())-state.updatedAt) / 1000 * state.rate : 0;
      const target = Math.min(video.duration, offset + state.time + elapsed);
      if (Number.isFinite(target) && Math.abs(video.currentTime - target) > 0.6) video.currentTime = target;
    }
    video.playbackRate = state.rate;
    if (!state.playing) video.pause();
    else if (video.paused && !video.ended) video.play().catch(error => {
      if (!this.events.signal.aborted && error.name !== 'AbortError') this.report('KHÔNG THỂ PHÁT VIDEO');
    });
  }

  setQuality(mode){
    this.quality=mode;
    applyHlsVideoQuality(this.hls,mode);
  }

  async load(media, ensureHls) {
    const video = this.video;
    if (media.type === 'webrtc') return this.connectWhep(media.url);
    if (media.type === 'dash'){
      try{
        const current=()=>!this.events.signal.aborted;
        const dash=await attachDash(video,media.url,current,()=>this.report('KHÔNG PHÁT ĐƯỢC DASH'),live=>{this.live=live;});
        if(current())this.dash=dash;else dash?.reset();
      }catch{this.report('KHÔNG TẢI ĐƯỢC BỘ PHÁT DASH');}
      return;
    }
    if (media.type !== 'hls') {
      video.src = media.url;
      return;
    }
    const useNative=()=>{
      if(this.events.signal.aborted)return;
      if(video.canPlayType('application/vnd.apple.mpegurl'))video.src=media.url;
      else this.report('TRÌNH DUYỆT KHÔNG HỖ TRỢ HLS');
    };
    if(!window.MediaSource&&!window.ManagedMediaSource){useNative();return;}
    try {
      const Hls = await ensureHls();
      if (this.events.signal.aborted) return;
      if(!Hls.isSupported()){useNative();return;}
      const hls = this.hls = new Hls({enableWorker:true, lowLatencyMode:true, backBufferLength:30});
      hls.on(Hls.Events.MEDIA_ATTACHED, () => hls.loadSource(media.url));
      hls.on(Hls.Events.MANIFEST_PARSED,()=>applyHlsVideoQuality(hls,this.quality,true));
      hls.on(Hls.Events.LEVEL_LOADED, (_, data) => { this.live = data.details.live; });
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (!data.fatal) return;
        this.report('LUỒNG HLS BỊ GIÁN ĐOẠN');
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) hls.startLoad();
        else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
      });
      hls.attachMedia(video);
    } catch {
      useNative();
    }
  }

  async connectWhep(url, attempt = 0) {
    try {
      const pc = this.peer = new RTCPeerConnection();
      const current = () => this.peer === pc && !this.events.signal.aborted;
      pc.addTransceiver('video', {direction:'recvonly'});
      pc.addTransceiver('audio', {direction:'recvonly'});
      pc.ontrack = event => {
        if (current()) this.video.srcObject = event.streams[0] || new MediaStream([event.track]);
      };
      pc.onconnectionstatechange = () => {
        if (!current() || this.retry || attempt >= 3 || !['failed','disconnected'].includes(pc.connectionState)) return;
        this.retry = setTimeout(() => {
          this.closePeer();
          this.connectWhep(url, attempt + 1);
        }, 1800);
      };
      await pc.setLocalDescription(await pc.createOffer());
      if (pc.iceGatheringState !== 'complete') await new Promise(resolve => {
        const done = () => { clearTimeout(timer); pc.removeEventListener('icegatheringstatechange', check); resolve(); };
        const check = () => { if (pc.iceGatheringState === 'complete') done(); };
        const timer = setTimeout(done, 1800);
        pc.addEventListener('icegatheringstatechange', check);
      });
      if (!current()) return;
      const response = await fetch(url, {method:'POST', headers:{'Content-Type':'application/sdp', Accept:'application/sdp'}, body:pc.localDescription.sdp});
      if (!response.ok) throw Error('WHEP ' + response.status);
      const location = response.headers.get('Location');
      const session = location && new URL(location, url).href;
      if (!current()) {
        if (session) fetch(session, {method:'DELETE', keepalive:true}).catch(() => {});
        return;
      }
      this.session = session;
      await pc.setRemoteDescription({type:'answer', sdp:await response.text()});
    } catch {
      if (!this.events.signal.aborted) this.report('WEBRTC/WHEP KHÔNG KHẢ DỤNG');
    }
  }

  closePeer() {
    clearTimeout(this.retry);
    this.retry = null;
    this.peer?.close();
    this.peer = null;
    if (this.session) fetch(this.session, {method:'DELETE', keepalive:true}).catch(() => {});
    this.session = null;
  }

  dispose() {
    this.events.abort();
    this.hls?.destroy();
    this.dash?.reset();
    this.closePeer();
    for(const face of this.faces??[this.face])face.displayMaterial.map=face.mesh.userData.displayTexture;
    this.texture.dispose();
    this.video.pause();
    this.video.srcObject = null;
    this.video.removeAttribute('src');
    this.video.load();
  }
}
