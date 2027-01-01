// Faithful stand-in for HomekeeperBridge's shell family: REAL bash processes, Kotlin-equivalent semantics
// (shared cwd/env state, "exit=N\n<out>", bounded run with real deadline, 124 on timeout),
// plus static asset serving for PAGE's asset directory and a writable scratch /sdcard mirror when
// running on a Linux CI host without /sdcard.
const http=require('http'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process');
const PAGE=path.resolve(process.argv[2]), PORT=+process.argv[3]||8791;
const ASSET_DIR=path.dirname(PAGE);

const HAS_REAL_SD=(()=>{
  try{fs.accessSync('/sdcard',fs.constants.W_OK);return fs.statSync('/sdcard').isDirectory();}
  catch(_){return false;}
})();
const SD_ROOT=HAS_REAL_SD?null:fs.mkdtempSync(path.join(os.tmpdir(),'dk-sdcard-'));
if(SD_ROOT){
  try{fs.mkdirSync(path.join(SD_ROOT,'Darkith'),{recursive:true});}catch(_){}
  const cleanup=()=>{try{fs.rmSync(SD_ROOT,{recursive:true,force:true});}catch(_){}};
  process.on('exit',cleanup);
  process.on('SIGINT',()=>{cleanup();process.exit(130);});
  process.on('SIGTERM',()=>{cleanup();process.exit(143);});
}

function mapPath(raw){
  let p=(raw||'').trim();
  if(!p)p='/sdcard/';
  if(!SD_ROOT)return p;
  if(p==='/sdcard'||p.startsWith('/sdcard/'))return SD_ROOT+p.slice(7);
  if(p==='/storage/emulated/0'||p.startsWith('/storage/emulated/0/'))return SD_ROOT+p.slice(19);
  return p;
}
function mapCmd(cmd){
  if(!SD_ROOT)return String(cmd||'');
  return String(cmd||'').replace(/\/(?:storage\/emulated\/0|sdcard)(?=\/|$|[^A-Za-z0-9_.-])/g,SD_ROOT);
}
function unmapText(s){
  if(!SD_ROOT||!s)return s;
  return String(s).split(SD_ROOT).join('/sdcard');
}

const MIME={
  '.html':'text/html;charset=utf-8',
  '.htm':'text/html;charset=utf-8',
  '.js':'application/javascript;charset=utf-8',
  '.mjs':'application/javascript;charset=utf-8',
  '.css':'text/css;charset=utf-8',
  '.json':'application/json;charset=utf-8',
  '.svg':'image/svg+xml',
  '.png':'image/png',
  '.jpg':'image/jpeg',
  '.jpeg':'image/jpeg',
  '.txt':'text/plain;charset=utf-8',
};

let cwd='/tmp', extra={}, hist=[]; const log=[];
function run(cmd,secs){return new Promise(res=>{
  hist.push(cmd); if(hist.length>200)hist.shift();
  const env=Object.assign({},process.env,{PWD:cwd},extra);
  const p=spawn('sh',['-c','exec 2>&1; exec bash -c "$1"','sh',mapCmd(cmd)],{cwd,env,detached:true}); try{p.stdin.end()}catch(e){}
  let out='',timedOut=false,capped=false;const CAP=4*1024*1024;
  const add=d=>{if(out.length<CAP){out+=d;if(out.length>CAP){out=out.slice(0,CAP);capped=true}}else capped=true};
  p.stdout.on('data',add); p.stderr.on('data',add);
  const t=setTimeout(()=>{timedOut=true;try{process.kill(-p.pid,'SIGKILL')}catch(e){p.kill('SIGKILL')}},secs*1000);
  p.on('close',code=>{clearTimeout(t);res('exit='+(timedOut?124:code)+'\n'+unmapText(out)+(timedOut?'\n[timeout after '+secs+'s]\n':'')+(capped?'\n[output capped at '+CAP+' chars]\n':''))});
});}

const sess={};let sid=0;
function xBegin(cmd,o){
  if(o&&o.backend==='wasm')return 'ERROR: wasm runtime unavailable';
  if(Object.keys(sess).length>=8)return 'ERROR: too many live sessions (8); read or kill one first';
  const id='x'+(++sid);
  const reqCwd=o.cwd?mapPath(o.cwd):'';
  const useCwd=reqCwd&&fs.existsSync(reqCwd)?reqCwd:cwd;
  const p=spawn('sh',['-c','exec 2>&1; exec bash -c "$1"','sh',mapCmd(cmd)],{cwd:useCwd,env:Object.assign({},process.env,extra,o.env||{}),detached:true});
  const S={p,buf:'',exit:null,cmd};sess[id]=S;p.stdout.on('data',d=>S.buf+=d);p.stderr.on('data',d=>S.buf+=d);
  p.on('close',(c,sg)=>{S.exit=c!==null?c:(sg==='SIGTERM'?143:sg==='SIGKILL'?137:129)});
  if(o.stdin)p.stdin.write(o.stdin);if(o.closeStdin)p.stdin.end();return JSON.stringify({id});
}
function xRead(id){
  const S=sess[id];if(!S)return 'ERROR: no such session: '+id;
  const o=unmapText(S.buf);S.buf='';const done=S.exit!==null;if(done)delete sess[id];
  return JSON.stringify({out:o,err:'',status:done?S.exit:null,done,dropped:0});
}

http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://x'); const q=Object.fromEntries(u.searchParams);
  res.setHeader('Access-Control-Allow-Origin','*');
  const send=t=>{res.setHeader('Content-Type','text/plain;charset=utf-8');res.end(t)};
  log.push(u.pathname);
  if(u.pathname==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(fs.readFileSync(PAGE))}
  if(u.pathname.startsWith('/file')){
    const f=mapPath(q.p), nm=u.pathname;
    try{
      if(nm==='/fileList'){if(!fs.existsSync(f))return send('ERROR: not found');const st=fs.statSync(f);if(!st.isDirectory())return send('ERROR: not a folder');
        const a=fs.readdirSync(f,{withFileTypes:true}).map(d=>{let s2;try{s2=fs.statSync(f.replace(/\/$/,'')+'/'+d.name)}catch(e){return null}return {name:d.name,type:s2.isDirectory()?'dir':'file',bytes:s2.isDirectory()?0:s2.size,mtime:Math.floor(s2.mtimeMs)}}).filter(Boolean).sort((x,y)=>(x.type==='dir'?0:1)-(y.type==='dir'?0:1)||x.name.toLowerCase().localeCompare(y.name.toLowerCase()));return send(JSON.stringify(a))}
      if(nm==='/fileRead'){if(!fs.existsSync(f))return send('ERROR: not found');if(fs.statSync(f).isDirectory())return send('ERROR: is a folder');return send(fs.readFileSync(f).toString('utf8'))}
      if(nm==='/fileWrite'){if(fs.existsSync(f)&&fs.statSync(f).isDirectory())return send('ERROR: is a folder');fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,q.c||'');return send('OK')}
      if(nm==='/fileDirs'){fs.mkdirSync(f,{recursive:true});return send('OK')}
      if(nm==='/fileDelete'){fs.rmSync(f,{recursive:true,force:true});return send('OK')}
      if(nm==='/fileStat'){if(!fs.existsSync(f))return send('ERROR: not found');const s2=fs.statSync(f);return send(JSON.stringify({name:path.basename(f),path:unmapText(f),type:s2.isDirectory()?'dir':'file',bytes:s2.isDirectory()?0:s2.size,mtime:Math.floor(s2.mtimeMs)}))}
      if(nm==='/fileMove'){fs.renameSync(f,mapPath(q.d));return send('OK')}
      if(nm==='/fileCopy'){fs.copyFileSync(f,mapPath(q.d));return send('OK')}
    }catch(e){return send('ERROR: '+e.message)}
  }
  if(u.pathname==='/log')return send(log.join('\n'));
  if(u.pathname==='/shellExec')return send(await run(q.cmd,30));
  if(u.pathname==='/shellExecT')return send(await run(q.cmd,Math.min(600,Math.max(1,+q.secs))));
  if(u.pathname==='/shell')return send((await run(q.cmd,120)).replace(/^exit=\d+\n/,'')||'(no output)');
  if(u.pathname==='/shellSetCwd'){const d=mapPath(q.p);if(fs.existsSync(d)&&fs.statSync(d).isDirectory()){cwd=fs.realpathSync(d);return send('OK cwd='+unmapText(cwd))}return send('ERROR: not a directory: '+q.p)}
  if(u.pathname==='/shellSetEnv'){if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(q.k))return send('ERROR: invalid env name');
    if(!q.v)delete extra[q.k];else extra[q.k]=q.v; return send('OK '+q.k+'='+(extra[q.k]||'(unset)'))}
  if(u.pathname==='/shellEnv')return send(JSON.stringify({cwd:unmapText(cwd),env:Object.assign({PWD:unmapText(cwd)},extra)}));
  if(u.pathname==='/shellHistory')return send(JSON.stringify(hist));
  if(u.pathname==='/execCaps')return send(JSON.stringify({abi:'x86_64',nativeDir:(process.env.HK_NATIVEDIR||'/nonexistent'),native:['aapt2','zipalign'],interpreters:[],shell:'/system/bin/sh',wasm:[],proot:false,tiers:{native:{state:'available',reason:'shell + 2 lib*.so'},wasm:{state:'unavailable',reason:'no WASI runtime shipped'},proot:{state:'unavailable',reason:'libproot.so is not in the APK'}},pty:false,streams:'merged'}));
  if(u.pathname==='/execBegin'){let o={};try{o=q.opts?JSON.parse(q.opts):{}}catch(e){};return send(xBegin(q.cmd,o))}
  if(u.pathname==='/execRead')return send(xRead(q.id));
  if(u.pathname==='/execWrite'){const S=sess[q.id];if(!S)return send('ERROR: no such session: '+q.id);S.p.stdin.write(q.data);return send('OK')}
  if(u.pathname==='/execSignal'){const S=sess[q.id];if(!S)return send('ERROR: no such session: '+q.id);const g=(q.sig||'').toUpperCase();if(g==='EOF'){S.p.stdin.end();return send('OK')}
    try{process.kill(-S.p.pid,'SIG'+g);return send('OK')}catch(e){return send('ERROR: '+e.message)}}
  if(u.pathname==='/execList')return send(JSON.stringify(Object.keys(sess).map(id=>({id,cmd:sess[id].cmd,running:sess[id].exit===null,ageMs:1000}))));
  try{
    const rel=decodeURIComponent(u.pathname).replace(/^\/+/,'');
    if(rel){
      const cand=path.resolve(ASSET_DIR,rel);
      if(cand.startsWith(ASSET_DIR+path.sep)&&fs.existsSync(cand)&&fs.statSync(cand).isFile()){
        const ext=path.extname(cand).toLowerCase();
        res.setHeader('Content-Type',MIME[ext]||'application/octet-stream');
        return res.end(fs.readFileSync(cand));
      }
    }
  }catch(_){}
  send('ERROR: no such endpoint');
}).listen(PORT,()=>console.log('up',PORT));
