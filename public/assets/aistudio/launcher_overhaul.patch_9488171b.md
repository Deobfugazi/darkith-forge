diff --git a/app/src/main/assets/homekeeper.html b/app/src/main/assets/homekeeper.html
index e4224a4..20e09bb 100644
--- a/app/src/main/assets/homekeeper.html
+++ b/app/src/main/assets/homekeeper.html
@@ -1792,6 +1792,8 @@ const Press={
     document.addEventListener('contextmenu',e=>{
       const n=this.find(e);if(!n)return;
       e.preventDefault();e.stopPropagation();
+      /* A finger is still down: Android fires contextmenu on long-press. Lift, keep the drag alive; up() opens the sheet. */
+      if(this.st){if(!this.st.lifted){clearTimeout(this.st.t);this.lift()}return}
       this.cleanup();this.eatClick=performance.now();
       this.openFor(n);
     },true);
@@ -26299,5 +26301,106 @@ window.SAVF_STDATTRIB = {"__future__":["CO_FUTURE_ABSOLUTE_IMPORT","CO_FUTURE_AN
 
 </script>
 <!-- END GENERATED update-watcher -->
+<style id="omega-obsidian">
+:root:not([data-theme="light"]){--bg:#000;--panel-solid:#08080a;--line:rgba(255,255,255,.07)}
+:root:not([data-theme="light"]) #drawer{background:#000}
+:root:not([data-theme="light"]) .app-icon .glyph{background:#121318;box-shadow:none;border-radius:30%}
+.app-icon:active .glyph{transform:scale(.92)}
+#drawer-body{padding-right:30px}
+#az-rail{position:absolute;right:2px;bottom:calc(var(--sab) + var(--task-h) + 16px);max-height:62%;display:flex;flex-direction:column;z-index:5;touch-action:none;user-select:none}
+#az-rail span{flex:1 1 17px;min-height:0;width:24px;display:flex;align-items:center;justify-content:center;font:700 10px var(--mono);color:var(--dim)}
+#az-rail span.on{color:var(--accent);transform:scale(1.7)}
+</style>
+<script id="omega-az">
+(function(){
+  var body=document.getElementById('drawer-body'),drawer=document.getElementById('drawer');
+  if(!body||!drawer)return;
+  var rail=document.createElement('div');rail.id='az-rail';drawer.appendChild(rail);
+  function letter(n){var l=n.querySelector('.label'),t=((l&&l.textContent)||n.dataset.label||'').trim().charAt(0).toUpperCase();return /[A-Z]/.test(t)?t:'#'}
+  function tiles(){return body.querySelectorAll('[data-act="app"],[data-act="android"]')}
+  function build(){
+    var seen={};tiles().forEach(function(n){seen[letter(n)]=1});
+    var keys=Object.keys(seen).sort();
+    if(keys.join('')===rail.textContent)return;
+    rail.innerHTML=keys.map(function(k){return '<span>'+k+'</span>'}).join('');
+  }
+  var last='';
+  function go(e){
+    var r=rail.getBoundingClientRect(),n=rail.children.length;if(!n)return;
+    var i=Math.max(0,Math.min(n-1,Math.floor((e.clientY-r.top)/r.height*n))),k=rail.children[i].textContent;
+    Array.prototype.forEach.call(rail.children,function(c,j){c.classList.toggle('on',j===i)});
+    if(k===last)return;last=k;
+    var hit=Array.prototype.find.call(tiles(),function(t){return letter(t)===k});
+    if(hit)hit.scrollIntoView({block:'center',inline:'start'});
+    if(navigator.vibrate)navigator.vibrate(8);
+  }
+  function end(){last='';Array.prototype.forEach.call(rail.children,function(c){c.classList.remove('on')})}
+  rail.addEventListener('pointerdown',function(e){e.preventDefault();rail.setPointerCapture(e.pointerId);go(e)});
+  rail.addEventListener('pointermove',function(e){if(rail.hasPointerCapture(e.pointerId))go(e)});
+  rail.addEventListener('pointerup',end);rail.addEventListener('pointercancel',end);
+  new MutationObserver(build).observe(body,{childList:true,subtree:true});build();
+})();
+</script>
+<script id="omega-overhaul">
+(function(){
+  if(typeof App==='undefined')return;
+  /* 1. Installed apps grouped by type when grouping is on */
+  var RULES=[['Chat & calls',/messag|messenger|chat|whatsapp|telegram|phone|dialer|contacts|mail|discord|viber/i],
+    ['Social',/facebook|instagram|tiktok|twitter|reddit|snapchat/i],
+    ['Media',/music|video|player|youtube|spotify|camera|gallery|photo|netflix|record/i],
+    ['Games',/game|roblox|puzzle|legends|clash|craft/i],
+    ['Money',/bank|wallet|gcash|maya|pay|crypto|trade/i],
+    ['Dev & files',/termux|terminal|code|github|git|file|ide\b|apk|editor|forge/i],
+    ['System',/setting|clock|calculator|calendar|weather|clean|boost|security|android/i]];
+  function kind(a){var t=(a.name||'')+' '+(a.pkg||'');for(var i=0;i<RULES.length;i++)if(RULES[i][1].test(t))return RULES[i][0];return'Other'}
+  var flat=App.renderAndroidApps;
+  App.renderAndroidApps=function(body,f){
+    if(!this.groupMode||f||!this.hasNative('getInstalledApps'))return flat.call(this,body,f);
+    var all=this.loadAndroidApps(),self=this,gr={};
+    if(this._apkErr||!all.length)return flat.call(this,body,f);
+    all.forEach(function(a){(gr[kind(a)]=gr[kind(a)]||[]).push(a)});
+    Object.keys(gr).sort().forEach(function(k){
+      body.appendChild(el('div','group-label',k+' · '+gr[k].length));
+      var g=el('div','app-grid');gr[k].forEach(function(a,i){g.appendChild(self.apkTile(a,i+1))});body.appendChild(g);self.apkFillIcons(g);
+    });
+    return{total:all.length,shown:all.length};
+  };
+  /* 2. Most-used row at the bottom of Home, within thumb reach */
+  var KEY='omega_use',use={};try{use=JSON.parse(localStorage.getItem(KEY))||{}}catch(_){}
+  var pg=document.getElementById('pg1');
+  function row(){
+    if(!pg)return;
+    var list=App.allApps().filter(function(a){return use[a.id]}).sort(function(a,b){return use[b.id]-use[a.id]}).slice(0,App.settings.cols||4);
+    var old=document.getElementById('omega-freq');if(old)old.remove();
+    if(!list.length)return;
+    var w=el('div');w.id='omega-freq';w.appendChild(el('div','group-label','Most used'));
+    var g=el('div','app-grid');list.forEach(function(a){g.appendChild(App.appTile(a))});w.appendChild(g);pg.appendChild(w);
+  }
+  document.addEventListener('click',function(e){
+    if(e.defaultPrevented)return;
+    var n=e.target.closest&&e.target.closest('[data-act="app"][data-id]');if(!n)return;
+    var id=n.dataset.id;use[id]=(use[id]||0)+1;try{localStorage.setItem(KEY,JSON.stringify(use))}catch(_){}
+    setTimeout(row,0);
+  },true);
+  var home=App.renderHome;App.renderHome=function(){home.apply(this,arguments);row()};
+  row();
+  /* 3. Accent colour taken from the wallpaper image */
+  var wp=document.getElementById('wp-base'),root=document.documentElement,prev=null,seen='';
+  function tint(){
+    var m=/url\(["']?(data:image[^"')]+)/.exec(wp.style.backgroundImage||'');
+    if((m?m[1]:'')===seen)return;seen=m?m[1]:'';
+    if(!m){if(prev!==null){root.style.setProperty('--accent',prev[0]);root.style.setProperty('--accent-dim',prev[1]);prev=null}return}
+    var img=new Image();img.onload=function(){
+      var c=document.createElement('canvas');c.width=c.height=24;var x=c.getContext('2d');x.drawImage(img,0,0,24,24);
+      var d=x.getImageData(0,0,24,24).data,r=0,g=0,b=0,t=0;
+      for(var i=0;i<d.length;i+=4){var hi=Math.max(d[i],d[i+1],d[i+2]),w=(hi-Math.min(d[i],d[i+1],d[i+2]))*hi;r+=d[i]*w;g+=d[i+1]*w;b+=d[i+2]*w;t+=w}
+      if(!t)return;var k=235/Math.max(r/t,g/t,b/t),rgb=[r,g,b].map(function(v){return Math.round(v/t*k)}).join(',');
+      if(prev===null)prev=[root.style.getPropertyValue('--accent'),root.style.getPropertyValue('--accent-dim')];
+      root.style.setProperty('--accent','rgb('+rgb+')');root.style.setProperty('--accent-dim','rgba('+rgb+',.14)');
+    };img.src=m[1];
+  }
+  if(wp){new MutationObserver(tint).observe(wp,{attributes:true,attributeFilter:['style']});tint()}
+})();
+</script>
 </body>
 </html>
\ No newline at end of file
