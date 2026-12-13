// JR Shortly - Render / VPS / Railway version - NO KV LIMIT
// Node built-in only. Storage = data.json file (unlimited reads/writes).
// Run: node server.js  (PORT env, default 10000)
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const PORT = process.env.PORT || 10000;
const DATA_FILE = path.join(__dirname, 'data.json');
const ADMIN_EMAIL = 'tanvirhasanrubel512@gmail.com';
const ADMIN_PASSWORDS = ['tanvir512','Tanvir512@JR','Tanvir512','tanvir512@jr','admin1234'];
const SUB = 'abcdefghijklmnopqrstuvwxyz';
const CODE = 'abcdefghijklmnopqrstuvwxyz0123456789';
function randSub(){let s='';for(let i=0;i<5;i++)s+=SUB[Math.floor(Math.random()*26)];return s;}
function randCode(){let c='';do{c='';for(let i=0;i<5;i++)c+=CODE[Math.floor(Math.random()*36)];}while(!/[0-9]/.test(c));return c;}
function sha(s){return crypto.createHash('sha256').update(s).digest('hex');}
function randTok(){return crypto.randomBytes(24).toString('hex');}
let DB = { users:{}, sessions:{}, codes:[], links:{}, verifies:{} };
try{ if(fs.existsSync(DATA_FILE)) DB = JSON.parse(fs.readFileSync(DATA_FILE,'utf8')); }catch(e){}
function save(){ try{ fs.writeFileSync(DATA_FILE, JSON.stringify(DB)); }catch(e){ console.log('save err', e.message); } }
function adminPassOk(pw){ const q=(pw||'').trim().toLowerCase(); return ADMIN_PASSWORDS.some(x=>x.toLowerCase()===q); }
function send(res, obj, status=200){ res.writeHead(status, {'Content-Type':'application/json'}); res.end(JSON.stringify(obj)); }
function sendHTML(res, html){ res.writeHead(200, {'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}); res.end(html); }
let INDEX_HTML = '';
try{ INDEX_HTML = fs.readFileSync(path.join(__dirname,'index.html'),'utf8'); }catch(e){ INDEX_HTML = '<h1>JR Shortly - index.html missing</h1>'; }
let ADMIN_HTML = '';
try{ ADMIN_HTML = fs.readFileSync(path.join(__dirname,'admin.html'),'utf8'); }catch(e){ ADMIN_HTML = '<h1>Admin - admin.html missing</h1>'; }
async function me(req){
  const h = req.headers['authorization']||'';
  const tok = h.replace('Bearer ','').trim();
  if(!tok) return null;
  const em = DB.sessions[tok];
  if(!em) return null;
  if(em.toLowerCase()===ADMIN_EMAIL) return em;
  const u = DB.users[em];
  if(!u || u.verified!==true) return null;
  if(!DB.verifies[em]) return null;
  return em;
}
const server = http.createServer(async (req,res)=>{
  try{
    const url = new URL(req.url, 'http://localhost');
    const host = (req.headers['host']||'').split(':')[0];
    const pathn = url.pathname;
    let body = '';
    if(req.method==='POST'){
      body = await new Promise(r=>{ let d=''; req.on('data',c=>d+=c); req.on('end',()=>r(d)); });
    }
    let b={}; try{ b = body?JSON.parse(body):{}; }catch(e){ b={}; }
    // ---- API ----
    if(pathn==='/api/version') return send(res,{version:'render-v1', admin:ADMIN_EMAIL, hasAdminLogin:true, kv:true, storage:'sqlite-file-no-limit'});
    if(pathn==='/api/signup' && req.method==='POST'){
      const em=(b.email||'').toLowerCase().trim();
      if(!em||em.indexOf('@')===-1) return send(res,{error:'Enter a valid Gmail'});
      if(!b.password||b.password.length<6) return send(res,{error:'Password must be at least 6 characters'});
      if(DB.users[em]) return send(res,{error:'An account with this email already exists'});
      if(em===ADMIN_EMAIL){
        DB.users[em]={email:em, pass:sha(b.password), name:b.name||'Admin', verified:true, deviceId:b.deviceId||''};
        DB.verifies[em]='ADMIN'; save();
        const tok=randTok(); DB.sessions[tok]=em; save();
        return send(res,{token:tok,email:em});
      }
      // normal user needs code
      const codeEntry = DB.codes.find(c=>c.code===String(b.code||''));
      if(!codeEntry) return send(res,{needCode:true, email:em});
      if(codeEntry.used) return send(res,{error:'This code is already used'});
      codeEntry.used=true; codeEntry.usedBy=em;
      DB.users[em]={email:em, pass:sha(b.password), name:b.name||'', verified:true, deviceId:b.deviceId||''};
      DB.verifies[em]=codeEntry.code; save();
      const tok=randTok(); DB.sessions[tok]=em; save();
      return send(res,{token:tok,email:em});
    }
    if(pathn==='/api/login' && req.method==='POST'){
      const em=(b.email||'').toLowerCase().trim();
      const u=DB.users[em];
      if(!u) return send(res,{error:'Account not found - signup first'});
      if(em===ADMIN_EMAIL){
        if(!adminPassOk(b.password)) return send(res,{error:'Wrong admin password'});
      } else {
        if(u.pass!==sha(b.password)) return send(res,{error:'Wrong password'});
        if(u.verified!==true) return send(res,{error:'Not verified'});
        if(!DB.verifies[em]) return send(res,{error:'Code deleted - contact admin'});
      }
      const tok=randTok(); DB.sessions[tok]=em; save();
      return send(res,{token:tok,email:em});
    }
    if(pathn==='/api/admin-login' && req.method==='POST'){
      if((b.email||'').toLowerCase().trim()!==ADMIN_EMAIL) return send(res,{error:'Admin only'});
      if(!adminPassOk(b.password)) return send(res,{error:'Wrong admin password'});
      const tok=randTok(); DB.sessions[tok]=ADMIN_EMAIL; save();
      return send(res,{token:tok,email:ADMIN_EMAIL});
    }
    if(pathn==='/api/generate-code' && req.method==='POST'){
      const m=await me(req); if(!m||m.toLowerCase()!==ADMIN_EMAIL) return send(res,{error:'Admin only'});
      let code=''; do{ code=''+Math.floor(100000+Math.random()*900000); }while(DB.codes.some(c=>c.code===code));
      const entry={code, created:Date.now(), by:ADMIN_EMAIL, name:b.name||'', used:false};
      DB.codes.push(entry); save();
      return send(res, entry);
    }
    if(pathn==='/api/codes'){
      const m=await me(req); if(!m||m.toLowerCase()!==ADMIN_EMAIL) return send(res,{error:'Admin only'});
      return send(res, DB.codes);
    }
    if(pathn==='/api/delete-code' && req.method==='POST'){
      const m=await me(req); if(!m||m.toLowerCase()!==ADMIN_EMAIL) return send(res,{error:'Admin only'});
      const code=String(b.code||'');
      DB.codes = DB.codes.filter(c=>c.code!==code);
      // deleting code blocks that user: remove verify
      for(const em in DB.verifies){ if(DB.verifies[em]===code) delete DB.verifies[em]; }
      save(); return send(res,{ok:true});
    }
    if(pathn==='/api/links'){
      const m=await me(req); if(!m) return send(res,{error:'Please login first'});
      const out=Object.values(DB.links).filter(l=>l.owner===m).sort((a,b2)=>b2.created-a.created);
      return send(res, out);
    }
    if(pathn==='/api/create' && req.method==='POST'){
      const m=await me(req); if(!m) return send(res,{error:'Please login first'});
      if(!b.url) return send(res,{error:'Enter a URL'});
      let code=(b.slug||'').toLowerCase().replace(/[^a-z0-9-]/g,'')||randCode();
      let sub=randSub(); let id=sub+'_'+code;
      while(DB.links[id]){ code=randCode(); sub=randSub(); id=sub+'_'+code; }
      const rec={id, short:'https://'+sub+'.jrshortly.shop/'+code, url:b.url.startsWith('http')?b.url:'https://'+b.url, clicks:0, destClicks:0, created:Date.now(), sub, code, owner:m};
      DB.links[id]=rec; save(); return send(res, rec);
    }
    if(pathn==='/api/create-bulk' && req.method==='POST'){
      const m=await me(req); if(!m) return send(res,{error:'Please login first'});
      const clean=(Array.isArray(b.urls)?b.urls:[]).map(u=>String(u||'').trim()).filter(u=>u).map(u=>u.startsWith('http')?u:'https://'+u);
      if(clean.length<2) return send(res,{error:'Enter at least 2 links'});
      let code=(b.slug||'').toLowerCase().replace(/[^a-z0-9-]/g,'')||randCode();
      let sub=randSub(); let id=sub+'_'+code;
      while(DB.links[id]){ code=randCode(); sub=randSub(); id=sub+'_'+code; }
      const rec={id, short:'https://'+sub+'.jrshortly.shop/'+code, url:clean[0], urls:clean, type:'bulk', clicks:0, destClicks:0, created:Date.now(), sub, code, owner:m};
      DB.links[id]=rec; save(); return send(res, rec);
    }
    if(pathn==='/api/delete' && req.method==='POST'){
      const m=await me(req); const id=url.searchParams.get('id')||b.id||b.code||'';
      const rec=DB.links[id];
      if(rec && rec.owner && rec.owner!==m) return send(res,{error:'Not allowed'});
      delete DB.links[id]; save(); return send(res,{ok:true});
    }
    if(pathn==='/api/update' && req.method==='POST'){
      const rec=DB.links[b.id]; if(!rec) return send(res,{error:'Not found'});
      const m=await me(req); if(rec.owner && rec.owner!==m) return send(res,{error:'Not allowed'});
      if(Array.isArray(b.urls)&&b.urls.length>=2){ rec.urls=b.urls.map(u=>String(u).trim()).filter(u=>u).map(u=>u.startsWith('http')?u:'https://'+u); rec.url=rec.urls[0]; rec.type='bulk'; }
      else if(b.url){ rec.url=b.url.startsWith('http')?b.url:'https://'+b.url; }
      save(); return send(res, rec);
    }
    if(pathn==='/api/update-name' && req.method==='POST'){
      const m=await me(req); if(!m) return send(res,{error:'Please login first'});
      if(DB.users[m]) DB.users[m].name=b.name||''; save(); return send(res,{ok:true});
    }
    if(pathn==='/api/change-password' && req.method==='POST'){
      const m=await me(req); if(!m) return send(res,{error:'Please login first'});
      const u=DB.users[m]; if(!u) return send(res,{error:'Not found'});
      if(m.toLowerCase()!==ADMIN_EMAIL && u.pass!==sha(b.oldPassword)) return send(res,{error:'Wrong old password'});
      if(m.toLowerCase()===ADMIN_EMAIL && !adminPassOk(b.oldPassword)) return send(res,{error:'Wrong old password'});
      u.pass=sha(b.newPassword); save(); return send(res,{ok:true});
    }
    if(pathn==='/admin'){ return sendHTML(res, ADMIN_HTML); }
    if(pathn==='/'||pathn===''){
      return sendHTML(res, INDEX_HTML);
    }
    if(pathn && pathn!=='/'){
      const code=decodeURIComponent(pathn.slice(1)).split('/')[0].toLowerCase();
      const sub=host.split('.')[0];
      const tries=[sub+'_'+code, code];
      for(const tk of tries){
        const rec=DB.links[tk];
        if(rec){
          rec.clicks=(rec.clicks||0)+1; rec.destClicks=(rec.destClicks||0)+1; save();
          if(rec.type==='bulk' && rec.urls && rec.urls.length>1){
            const pg='<!DOCTYPE html><html><head><meta charset="utf-8"><title>Opening...</title></head><body style="background:#120826;color:#fff;font-family:sans-serif;text-align:center;padding:60px"><h2>Opening your links...</h2><p>All links will open now</p><script>var urls='+JSON.stringify(rec.urls)+';var u=urls[0];urls.slice(1).forEach(function(x){window.open(x,"_blank");});window.location.href=u;</'+'script></body></html>';
            res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'}); return res.end(pg);
          }
          res.writeHead(302,{Location:rec.url}); return res.end();
        }
      }
      return sendHTML(res, INDEX_HTML);
    }
    res.writeHead(404,{'Content-Type':'text/plain'}); return res.end('Not Found - JR Shortly');
  }catch(e){
    console.log('ERR', e);
    return send(res, {error:'Server error: '+e.message}, 500);
  }
});
server.listen(PORT, ()=>console.log('JR Shortly running on '+PORT));
