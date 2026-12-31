diff --git a/app/src/main/assets/homekeeper.html b/app/src/main/assets/homekeeper.html
index e4224a4..bcf16a1 100644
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
@@ -26299,5 +26301,45 @@ window.SAVF_STDATTRIB = {"__future__":["CO_FUTURE_ABSOLUTE_IMPORT","CO_FUTURE_AN
 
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
 </body>
 </html>
\ No newline at end of file
