import {createHash, randomBytes} from 'node:crypto';
import {OAuth2Client} from 'google-auth-library';

const SESSION_COOKIE = 'eparty_session';
const FLOW_COOKIE = 'eparty_google_flow';
const BLOCK_COOKIE = 'eparty_blocked_login';
const FLOW_TTL = 10 * 60 * 1000;
const SESSION_TTL = 7 * 24 * 60 * 60 * 1000;
const POLICY_VERSION = '2026-11-27.2';
const randomToken = () => randomBytes(32).toString('base64url');
const digest = token => createHash('sha256').update(token).digest('base64url');

function readCookie(header, name) {
  for (const cookie of (header || '').split(';')) {
    const pair = cookie.trim();
    if (!pair.startsWith(name + '=')) continue;
    const value = pair.slice(name.length + 1);
    if (/^[A-Za-z0-9_-]{43}$/.test(value)) return value;
  }
  return '';
}

export function installGoogleAuth(app, {port, onSessionEnd, moderation, clientIp, authorizeLogin}) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const secret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const origin = new URL(process.env.PUBLIC_ORIGIN || 'http://localhost:' + port).origin;
  const redirectUri = origin + '/auth/google/callback';
  const secure = origin.startsWith('https:');
  const enabled = Boolean(clientId && secret &&
    (secure || ['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname)));
  const google = enabled ? new OAuth2Client(clientId, secret, redirectUri) : null;
  const pending = new Map();
  const sessions = new Map();
  const blocked = new Map();

  const sessionKey = header => {
    const token = readCookie(header, SESSION_COOKIE);
    return token ? digest(token) : '';
  };
  function account(key) {
    const session = sessions.get(key);
    return session && session.expiresAt > Date.now() ? session.account : null;
  }
  function policyRequired(key){
    const principal=account(key);
    return !!principal&&!(principal.emailVerified&&moderation.isPrivileged(principal))&&
      sessions.get(key).acceptedPolicyVersion!==POLICY_VERSION;
  }
  const authorizedAccount=key=>policyRequired(key)?null:account(key);
  function revoke(key) {
    if (sessions.delete(key)) onSessionEnd(key);
  }
  function restriction(key,ip) {
    const denied=blocked.get(key);
    const principal=account(key)||(denied?.expiresAt>Date.now()?denied.account:null);
    return moderation.access(principal,ip);
  }
  function restrictionFor(req){
    const key=sessionKey(req.headers.cookie), ip=clientIp(req);
    if(account(key))return restriction(key,ip);
    return restriction(key,ip)||restriction(digest(readCookie(req.headers.cookie,BLOCK_COOKIE)),ip);
  }
  function rememberBlocked(key,principal,expiresAt){
    if(blocked.size>=8192)blocked.delete(blocked.keys().next().value);
    blocked.set(key,{account:principal,expiresAt});
  }
  function enforceSessions(){
    for(const [key,session] of sessions){
      if(!moderation.access(session.account,session.ip))continue;
      rememberBlocked(key,session.account,session.expiresAt);
      revoke(key);
    }
  }
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [key, flow] of pending) if (flow.expiresAt <= now) pending.delete(key);
    for (const [key, session] of sessions) if (session.expiresAt <= now) revoke(key);
    for (const [key, attempt] of blocked) if (attempt.expiresAt <= now) blocked.delete(key);
  }, 60_000);
  sweep.unref();

  const cookieOptions = {httpOnly:true, secure, sameSite:'lax', path:'/'};
  const noStore = (req, res, next) => {
    res.set('Cache-Control','no-store');
    res.set('Referrer-Policy','no-referrer');
    next();
  };
  app.get('/api/auth/session', noStore, (req,res) => {
    const suspended=restrictionFor(req);
    const key=sessionKey(req.headers.cookie),principal=suspended?null:account(key);
    const required=!!principal&&policyRequired(key);
    const policy=required?{required,version:POLICY_VERSION,challenge:sessions.get(key).policyChallenge??=randomToken()}:null;
    res.json({authenticated:!!principal,enabled,name:principal?.name||null,role:moderation.role(principal),
      restriction:suspended,chatRestriction:moderation.chatRestriction(principal),
      eventPermissions:required?[]:moderation.eventPermissions(principal),policy});
  });
  app.post('/api/auth/policy',noStore,(req,res)=>{
    if(!req.is('application/json')||(req.get('Origin')&&req.get('Origin')!==origin)){
      return res.status(403).json({error:'FORBIDDEN'});
    }
    const suspended=restrictionFor(req);
    if(suspended)return res.status(403).json({error:'ACCESS_RESTRICTED',restriction:suspended});
    const key=sessionKey(req.headers.cookie),principal=account(key);
    if(!principal)return res.status(401).json({error:'AUTH_REQUIRED'});
    if(!policyRequired(key))return res.json({ok:true});
    const session=sessions.get(key),{accepted,version,challenge}=req.body||{};
    if(accepted!==true)return res.status(400).json({error:'CONSENT_REQUIRED'});
    if(version!==POLICY_VERSION||!session.policyChallenge||challenge!==session.policyChallenge){
      return res.status(409).json({error:'POLICY_CHANGED'});
    }
    try{
      moderation.recordPolicyAcceptance(principal,POLICY_VERSION,Date.now());
    }catch{
      return res.status(500).json({error:'PERSISTENCE_FAILED'});
    }
    session.acceptedPolicyVersion=POLICY_VERSION;
    delete session.policyChallenge;
    res.json({ok:true});
  });
  app.get('/auth/google', noStore, (req,res) => {
    const destination=req.query.from==='homepage'?'/trang-chu':'/';
    if (!google) return res.redirect(303,destination+'?auth=unavailable');
    if (pending.size >= 2048) return res.status(503).send('Hãy thử đăng nhập lại sau.');
    pending.delete(readCookie(req.headers.cookie,FLOW_COOKIE));
    const state = randomToken(), verifier = randomToken(), nonce = randomToken();
    pending.set(state,{verifier,nonce,destination,expiresAt:Date.now()+FLOW_TTL});
    res.cookie(FLOW_COOKIE,state,{...cookieOptions,maxAge:FLOW_TTL});
    const url = google.generateAuthUrl({
      access_type:'online', scope:['openid','profile','email'], state, nonce,
      code_challenge_method:'S256', code_challenge:digest(verifier), prompt:'select_account'
    });
    res.redirect(303,url);
  });
  app.get('/auth/google/callback', noStore, async (req,res) => {
    const state = readCookie(req.headers.cookie,FLOW_COOKIE);
    const flow = pending.get(state);
    const location=status=>(flow?.destination??'/')+'?auth='+status;
    if (!google || !flow || state !== req.query.state || flow.expiresAt <= Date.now()) {
      return res.redirect(303,location('failed'));
    }
    pending.delete(state);
    res.clearCookie(FLOW_COOKIE,cookieOptions);
    if (typeof req.query.code !== 'string' || !req.query.code || req.query.error) {
      return res.redirect(303,location('cancelled'));
    }
    try {
      const {tokens} = await google.getToken({code:req.query.code,codeVerifier:flow.verifier});
      const ticket = await google.verifyIdToken({idToken:tokens.id_token,audience:clientId});
      const identity = ticket.getPayload();
      if (!identity || identity.nonce !== flow.nonce || !/^[A-Za-z0-9_-]{1,64}$/.test(identity.sub || '') ||
          identity.email_verified!==true || typeof identity.email!=='string' || !/^[^\s@]+@[^\s@]+$/.test(identity.email)) {
        return res.redirect(303,location('failed'));
      }
      const principal={accountId:identity.sub,profileId:'google_'+identity.sub,
        name:typeof identity.name==='string'?identity.name.slice(0,100):'Khách',
        email:identity.email.trim().toLowerCase().slice(0,254),emailVerified:true};
      const token = randomToken();
      const ip=clientIp(req);
      const suspended=authorizeLogin(principal,ip);
      if(suspended){
        revoke(sessionKey(req.headers.cookie));
        res.clearCookie(SESSION_COOKIE,cookieOptions);
        rememberBlocked(digest(token),principal,Date.now()+SESSION_TTL);
        res.cookie(BLOCK_COOKIE,token,{...cookieOptions,maxAge:SESSION_TTL});
        return res.redirect(303,location('restricted'));
      }
      revoke(sessionKey(req.headers.cookie));
      blocked.delete(digest(readCookie(req.headers.cookie,BLOCK_COOKIE)));
      res.clearCookie(BLOCK_COOKIE,cookieOptions);
      sessions.set(digest(token),{
        expiresAt:Date.now()+SESSION_TTL,
        account:principal,ip
      });
      res.cookie(SESSION_COOKIE,token,{...cookieOptions,maxAge:SESSION_TTL});
      res.redirect(303,location('success'));
    } catch {
      res.redirect(303,location('failed'));
    }
  });
  app.post('/api/auth/logout', noStore, (req,res) => {
    if (req.get('Origin') && req.get('Origin') !== origin) {
      return res.status(403).json({error:'FORBIDDEN'});
    }
    revoke(sessionKey(req.headers.cookie));
    blocked.delete(digest(readCookie(req.headers.cookie,BLOCK_COOKIE)));
    res.clearCookie(SESSION_COOKIE,cookieOptions);
    res.clearCookie(BLOCK_COOKIE,cookieOptions);
    res.json({ok:true});
  });
  return {account, authorizedAccount, policyRequired, sessionKey, restriction, restrictionFor, enforceSessions, revoke};
}
