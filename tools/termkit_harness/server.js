// Faithful stand-in for HomekeeperBridge's shell family: REAL bash processes, Kotlin-equivalent semantics
// (shared cwd/env state, "exit=N\n<out>", bounded run with real deadline, 124 on timeout).
const http=require('http'),fs=require('fs'),{spawn}=require('child_process');
const PAGE=process.argv[2], PORT=+process.argv[3]||8791;
let cwd='/tmp', extra={}, hist=[]; const log=[];
function run(cmd,secs){return new Promise(res=>{
  hist.push(cmd); if(hist.length>200)hist.shift();
  const env=Object.assign({},process.env,{PWD:cwd},extra);
  const p=spawn('bash',['-c',cmd],{cwd,env,detached:true}); try{p.stdin.end()}catch(e){} let out='',done=false,timedOut=false,capped=false;const CAP=4*1024*1024;const add=d=>{if(out.length<CAP){out+=d;if(out.length>CAP){out=out.slice(0,CAP);capped=true}}else capped=true};
  p.stdout.on('data',add); p.stderr.on('data',add);
  const t=setTimeout(()=>{timedOut=true;try{process.kill(-p.pid,'SIGKILL')}catch(e){p.kill('SIGKILL')}},secs*1000);
  p.on('close',code=>{clearTimeout(t);res('exit='+(timedOut?124:code)+'\n'+out+(timedOut?'\n[timeout after '+secs+'s]\n':'')+(capped?'\n[output capped at '+CAP+' chars]\n':''))});
});}

const sess={};let sid=0;
function jq(s){return JSON.stringify(s)}
function xBegin(cmd,o){if(Object.keys(sess).length>=8)return 'ERROR: too many live sessions (8); read or kill one first';const id='x'+(++sid);const p=spawn('bash',['-c',cmd],{cwd:o.cwd&&fs.existsSync(o.cwd)?o.cwd:cwd,env:Object.assign({},process.env,extra,o.env||{}),detached:true});
  const S={p,buf:'',exit:null,cmd};sess[id]=S;p.stdout.on('data',d=>S.buf+=d);p.stderr.on('data',d=>S.buf+=d);p.on('close',(c,sg)=>{S.exit=c!==null?c:(sg==='SIGTERM'?143:sg==='SIGKILL'?137:129)});
  if(o.stdin)p.stdin.write(o.stdin);if(o.closeStdin)p.stdin.end();return JSON.stringify({id})}
function xRead(id){const S=sess[id];if(!S)return 'ERROR: no such session: '+id;const o=S.buf;S.buf='';const done=S.exit!==null;if(done)delete sess[id];
  return JSON.stringify({out:o,err:'',status:done?S.exit:null,done,dropped:0})}
http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://x'); const q=Object.fromEntries(u.searchParams);
  res.setHeader('Access-Control-Allow-Origin','*');
  const send=t=>{res.setHeader('Content-Type','text/plain;charset=utf-8');res.end(t)};
  log.push(u.pathname);
  if(u.pathname==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(fs.readFileSync(PAGE))}
  if(u.pathname.startsWith('/file')){
    const np=p=>{p=(p||'').trim();return p===''?'/sdcard/':p};
    const f=np(q.p), nm=u.pathname;
    try{
      if(nm==='/fileList'){if(!fs.existsSync(f))return send('ERROR: not found');const st=fs.statSync(f);if(!st.isDirectory())return send('ERROR: not a folder');
        const a=fs.readdirSync(f,{withFileTypes:true}).map(d=>{let s2;try{s2=fs.statSync(f.replace(/\/$/,'')+'/'+d.name)}catch(e){return null}return {name:d.name,type:s2.isDirectory()?'dir':'file',bytes:s2.isDirectory()?0:s2.size,mtime:Math.floor(s2.mtimeMs)}}).filter(Boolean).sort((x,y)=>(x.type==='dir'?0:1)-(y.type==='dir'?0:1)||x.name.toLowerCase().localeCompare(y.name.toLowerCase()));return send(JSON.stringify(a))}
      if(nm==='/fileRead'){if(!fs.existsSync(f))return send('ERROR: not found');if(fs.statSync(f).isDirectory())return send('ERROR: is a folder');return send(fs.readFileSync(f).toString('utf8'))}
      if(nm==='/fileWrite'){if(fs.existsSync(f)&&fs.statSync(f).isDirectory())return send('ERROR: is a folder');fs.mkdirSync(require('path').dirname(f),{recursive:true});fs.writeFileSync(f,q.c||'');return send('OK')}
      if(nm==='/fileDirs'){fs.mkdirSync(f,{recursive:true});return send('OK')}
      if(nm==='/fileDelete'){fs.rmSync(f,{recursive:true,force:true});return send('OK')}
      if(nm==='/fileStat'){if(!fs.existsSync(f))return send('ERROR: not found');const s2=fs.statSync(f);return send(JSON.stringify({name:require('path').basename(f),path:f,type:s2.isDirectory()?'dir':'file',bytes:s2.isDirectory()?0:s2.size,mtime:Math.floor(s2.mtimeMs)}))}
      if(nm==='/fileMove'){fs.renameSync(f,np(q.d));return send('OK')}
      if(nm==='/fileCopy'){fs.copyFileSync(f,np(q.d));return send('OK')}
    }catch(e){return send('ERROR: '+e.message)}
  }
  if(u.pathname==='/log')return send(log.join('\n'));
  if(u.pathname==='/shellExec')return send(await run(q.cmd,30));
  if(u.pathname==='/shellExecT')return send(await run(q.cmd,Math.min(600,Math.max(1,+q.secs))));
  if(u.pathname==='/shell')return send((await run(q.cmd,120)).replace(/^exit=\d+\n/,'')||'(no output)');
  if(u.pathname==='/shellSetCwd'){ if(fs.existsSync(q.p)&&fs.statSync(q.p).isDirectory()){cwd=fs.realpathSync(q.p);return send('OK cwd='+cwd)} return send('ERROR: not a directory: '+q.p)}
  if(u.pathname==='/shellSetEnv'){ if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(q.k))return send('ERROR: invalid env name');
    if(!q.v)delete extra[q.k];else extra[q.k]=q.v; return send('OK '+q.k+'='+(extra[q.k]||'(unset)'))}
  if(u.pathname==='/shellEnv')return send(JSON.stringify({cwd,env:Object.assign({PWD:cwd},extra)}));
  if(u.pathname==='/shellHistory')return send(JSON.stringify(hist));
  if(u.pathname==='/execCaps')return send(JSON.stringify({abi:'x86_64',nativeDir:(process.env.HK_NATIVEDIR||'/nonexistent'),native:['aapt2','zipalign'],interpreters:[],shell:'/system/bin/sh',wasm:[],proot:false,tiers:{native:{state:'available',reason:'shell + 2 lib*.so'},wasm:{state:'unavailable',reason:'no WASI runtime shipped'},proot:{state:'unavailable',reason:'libproot.so is not in the APK'}},pty:false,streams:'merged'}));
  if(u.pathname==='/execBegin'){let o={};try{o=q.opts?JSON.parse(q.opts):{}}catch(e){};return send(xBegin(q.cmd,o))}
  if(u.pathname==='/execRead')return send(xRead(q.id));
  if(u.pathname==='/execWrite'){const S=sess[q.id];if(!S)return send('ERROR: no such session: '+q.id);S.p.stdin.write(q.data);return send('OK')}
  if(u.pathname==='/execSignal'){const S=sess[q.id];if(!S)return send('ERROR: no such session: '+q.id);const g=(q.sig||'').toUpperCase();if(g==='EOF'){S.p.stdin.end();return send('OK')}
    try{process.kill(-S.p.pid,'SIG'+g);return send('OK')}catch(e){return send('ERROR: '+e.message)}}
  if(u.pathname==='/execList')return send(JSON.stringify(Object.keys(sess).map(id=>({id,cmd:sess[id].cmd,running:sess[id].exit===null,ageMs:1000}))));
  send('ERROR: no such endpoint');
}).listen(PORT,()=>console.log('up',PORT));
