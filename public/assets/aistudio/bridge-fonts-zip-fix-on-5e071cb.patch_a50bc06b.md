diff --git a/app/src/main/assets/homekeeper.html b/app/src/main/assets/homekeeper.html
index 6fa50ab..90dd658 100644
--- a/app/src/main/assets/homekeeper.html
+++ b/app/src/main/assets/homekeeper.html
@@ -17,9 +17,7 @@
   --sat:max(env(safe-area-inset-top,0px),20px); --sab:env(safe-area-inset-bottom,0px);
   --task-h:52px; --nav-space:96px; --cols:4;
   --sphere-size:64px; --sphere-x:88vw; --sphere-y:62vh; --dp:0; --tilt:0deg;
-  --lux-serif:"Didot","Bodoni MT","Palatino Linotype","Book Antiqua","Palatino",Georgia,"Noto Serif",serif;
-  --lux-sans:"Avenir Next","Avenir","Optima","Helvetica Neue",system-ui,-apple-system,sans-serif;
-  --font:var(--lux-sans);
+      --font:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
   --mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace;
   --base-size:15px;
 }
@@ -51,9 +49,9 @@ body.light-mode .glass{background:linear-gradient(180deg,rgba(255,255,255,.94),r
 .view{position:absolute;inset:0;display:none;flex-direction:column;background:transparent}
 .view.active{display:flex}
 .view-header{padding:calc(var(--sat) + 8px) 22px 8px;flex-shrink:0}
-.view-title{font-family:var(--lux-serif);font-size:31px;font-weight:500;letter-spacing:.012em;color:#f4ead2;line-height:1.12}
+.view-title{font-family:var(--font);font-size:30px;font-weight:800;letter-spacing:-.01em;color:#f4ead2;line-height:1.12}
 body.light-mode .view-title{color:#161412}
-.view-sub{font-family:var(--lux-sans);font-size:12px;color:var(--dim);margin-top:3px;letter-spacing:.01em}
+.view-sub{font-family:var(--font);font-size:12px;color:var(--dim);margin-top:3px;letter-spacing:.01em}
 .view-body{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:8px 20px calc(var(--sab) + var(--task-h) + 120px);touch-action:pan-y}
 
 /* TERMINAL — a first-class view, never a floating overlay */
@@ -593,18 +591,18 @@ body.native-imm-pill #viewer-pill{display:none!important}
 .br-state.notrun{color:#9ca3af;background:rgba(156,163,175,.1);border:1px solid rgba(156,163,175,.3)}
 .br-probe-out.err{color:#ff6b78}
 .br-probe-out.warn{color:#fbbf24}
-.br-probe-all{padding:9px 16px;border-radius:999px;border:1px solid rgba(232,194,104,.35);background:transparent;color:#e8c268;font:600 12px var(--lux-sans);letter-spacing:.02em;cursor:pointer;min-height:38px;transition:background .18s ease,opacity .18s ease}
-.br-btn-circuit{padding:9px 18px;border-radius:999px;border:0;background:#e8c268;color:#0b0a08;font:600 12px var(--lux-sans);letter-spacing:.025em;cursor:pointer;min-height:38px;transition:opacity .18s ease,transform .18s ease}
-.br-btn-rejuv{padding:9px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.04);color:#e6e8ec;font:500 12px var(--lux-sans);letter-spacing:.02em;cursor:pointer;min-height:38px;transition:background .18s ease}
-.br-btn-grant{padding:5px 10px;border-radius:999px;border:1px solid rgba(232,194,104,.45);background:rgba(232,194,104,.1);color:#e8c268;font:600 11px var(--lux-sans);cursor:pointer;min-height:30px;flex-shrink:0}
-#view-bridge .hios-big{font-family:var(--lux-serif);font-size:34px;font-weight:500;letter-spacing:-.01em;color:#f5ebd4;line-height:1.08}
-#view-bridge .hios-sub{font-family:var(--lux-sans);font-size:12px;color:#9aa3b2;line-height:1.45;margin-top:5px}
-.br-root-bar{margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,.07);font:11px var(--lux-sans);color:var(--dim);display:flex;flex-wrap:wrap;gap:8px;align-items:center}
+.br-probe-all{padding:9px 16px;border-radius:999px;border:1px solid rgba(232,194,104,.35);background:transparent;color:#e8c268;font:600 12px var(--font);letter-spacing:.02em;cursor:pointer;min-height:38px;transition:background .18s ease,opacity .18s ease}
+.br-btn-circuit{padding:9px 18px;border-radius:999px;border:0;background:#e8c268;color:#0b0a08;font:600 12px var(--font);letter-spacing:.025em;cursor:pointer;min-height:38px;transition:opacity .18s ease,transform .18s ease}
+.br-btn-rejuv{padding:9px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.04);color:#e6e8ec;font:500 12px var(--font);letter-spacing:.02em;cursor:pointer;min-height:38px;transition:background .18s ease}
+.br-btn-grant{padding:5px 10px;border-radius:999px;border:1px solid rgba(232,194,104,.45);background:rgba(232,194,104,.1);color:#e8c268;font:600 11px var(--font);cursor:pointer;min-height:30px;flex-shrink:0}
+#view-bridge .hios-big{font-family:var(--font);font-size:34px;font-weight:500;letter-spacing:-.01em;color:#f5ebd4;line-height:1.08}
+#view-bridge .hios-sub{font-family:var(--font);font-size:12px;color:#9aa3b2;line-height:1.45;margin-top:5px}
+.br-root-bar{margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,.07);font:11px var(--font);color:var(--dim);display:flex;flex-wrap:wrap;gap:8px;align-items:center}
 .br-root-pin{font:10.5px var(--mono);color:#e5d8b8;letter-spacing:.01em}
 .br-root-pin.ok{color:#86efac}
 .br-root-pin.drift{color:#fda4af}
 .br-gates{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}
-.br-gate{font:600 8.5px var(--lux-sans);padding:1px 5px;border-radius:3px;border:1px solid rgba(255,255,255,.1);color:#8b93a1;background:transparent;letter-spacing:.04em}
+.br-gate{font:600 8.5px var(--font);padding:1px 5px;border-radius:3px;border:1px solid rgba(255,255,255,.1);color:#8b93a1;background:transparent;letter-spacing:.04em}
 .br-gate.ok{color:#86efac;border-color:rgba(74,222,128,.35)}
 .br-gate.err{color:#fda4af;border-color:rgba(255,71,87,.4)}
 .br-gate.warn{color:#fde68a;border-color:rgba(251,191,36,.35)}
@@ -614,32 +612,32 @@ body.native-imm-pill #viewer-pill{display:none!important}
 #br-ov-canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
 .br-ov-scrim{position:relative;z-index:2;width:100%;max-width:440px;padding:calc(var(--sat) + 46px) 28px calc(var(--sab) + 38px);display:flex;flex-direction:column;justify-content:space-between;align-items:center;text-align:center;pointer-events:none}
 .br-ov-top,.br-ov-bottom{width:100%;display:flex;flex-direction:column;align-items:center}
-.br-ov-mode{font:500 10.5px var(--lux-sans);letter-spacing:.26em;text-transform:uppercase;color:rgba(232,194,104,.88);margin-bottom:8px}
-.br-ov-reg{font:400 10px var(--lux-sans);letter-spacing:.16em;color:rgba(226,232,240,.54)}
-.br-overlay-count{font-family:var(--lux-serif);font-size:54px;font-weight:400;line-height:1;letter-spacing:.02em;font-variant-numeric:tabular-nums;color:#fbf4e4;text-shadow:0 0 32px rgba(232,194,104,.18),0 2px 24px rgba(0,0,0,.65)}
-.br-ov-pct{font:500 11.5px var(--lux-sans);letter-spacing:.2em;color:rgba(232,194,104,.92);margin-top:9px;font-variant-numeric:tabular-nums}
+.br-ov-mode{font:500 10.5px var(--font);letter-spacing:.26em;text-transform:uppercase;color:rgba(232,194,104,.88);margin-bottom:8px}
+.br-ov-reg{font:400 10px var(--font);letter-spacing:.16em;color:rgba(226,232,240,.54)}
+.br-overlay-count{font-family:var(--font);font-size:54px;font-weight:400;line-height:1;letter-spacing:.02em;font-variant-numeric:tabular-nums;color:#fbf4e4;text-shadow:0 0 32px rgba(232,194,104,.18),0 2px 24px rgba(0,0,0,.65)}
+.br-ov-pct{font:500 11.5px var(--font);letter-spacing:.2em;color:rgba(232,194,104,.92);margin-top:9px;font-variant-numeric:tabular-nums}
 .br-overlay-bar{width:min(248px,66vw);height:1.5px;background:rgba(255,255,255,.14);overflow:hidden;margin:18px 0 16px}
 .br-overlay-bar>i{display:block;height:100%;width:0%;background:linear-gradient(90deg,rgba(232,194,104,.55),#fbf4e4);box-shadow:0 0 10px rgba(232,194,104,.45);transition:width .16s cubic-bezier(.16,1,.3,1)}
-.br-ov-plain{font:400 15px/1.4 var(--lux-sans);color:#f3f5f8;letter-spacing:.01em;min-height:22px}
+.br-ov-plain{font:400 15px/1.4 var(--font);color:#f3f5f8;letter-spacing:.01em;min-height:22px}
 .br-overlay-leaf{font:400 11px var(--mono);color:rgba(232,194,104,.82);margin-top:6px;min-height:16px;letter-spacing:.02em;word-break:break-word}
-.br-ov-lanes{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 14px;margin-top:16px;font:400 10.5px var(--lux-sans);font-variant-numeric:tabular-nums;color:rgba(216,222,232,.72);letter-spacing:.02em}
+.br-ov-lanes{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 14px;margin-top:16px;font:400 10.5px var(--font);font-variant-numeric:tabular-nums;color:rgba(216,222,232,.72);letter-spacing:.02em}
 .br-ov-lanes b{font-weight:600;color:#f5ebd4;margin-left:3px}
-.br-ov-sub{font:400 10.5px/1.4 var(--lux-sans);color:rgba(164,174,190,.62);margin-top:14px;max-width:300px}
-.br-ov-dismiss{margin-top:12px;border:0;background:transparent;color:rgba(232,194,104,.86);font:500 11px var(--lux-sans);letter-spacing:.18em;text-transform:uppercase;cursor:pointer;pointer-events:auto;padding:8px 16px}
+.br-ov-sub{font:400 10.5px/1.4 var(--font);color:rgba(164,174,190,.62);margin-top:14px;max-width:300px}
+.br-ov-dismiss{margin-top:12px;border:0;background:transparent;color:rgba(232,194,104,.86);font:500 11px var(--font);letter-spacing:.18em;text-transform:uppercase;cursor:pointer;pointer-events:auto;padding:8px 16px}
 .br-info-card{margin-top:14px;border-radius:18px;border:1px solid rgba(255,255,255,.09);background:rgba(11,13,18,.94);padding:16px 15px 14px}
 .br-info-h{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px}
-.br-info-title{font-family:var(--lux-serif);font-size:17px;font-weight:500;color:#f3e9d2;letter-spacing:.01em}
+.br-info-title{font-family:var(--font);font-size:17px;font-weight:500;color:#f3e9d2;letter-spacing:.01em}
 .br-sensory-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
-.br-sens-btn{padding:5px 11px;border-radius:999px;border:1px solid rgba(255,255,255,.12);background:transparent;color:var(--dim);font:500 10.5px var(--lux-sans);letter-spacing:.03em;cursor:pointer;min-height:30px;white-space:nowrap;display:inline-flex;align-items:center}
+.br-sens-btn{padding:5px 11px;border-radius:999px;border:1px solid rgba(255,255,255,.12);background:transparent;color:var(--dim);font:500 10.5px var(--font);letter-spacing:.03em;cursor:pointer;min-height:30px;white-space:nowrap;display:inline-flex;align-items:center}
 .br-sens-btn.on{color:#e8c268;border-color:rgba(232,194,104,.45);background:rgba(232,194,104,.08)}
 .br-flow{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin:4px 0 14px;padding:10px 0;border-top:1px solid rgba(255,255,255,.06);border-bottom:1px solid rgba(255,255,255,.06)}
 .br-flow-step{text-align:center;min-width:0;padding:0 2px}
-.br-flow-num{font-family:var(--lux-serif);font-size:12px;font-weight:500;color:rgba(232,194,104,.85);letter-spacing:.04em}
-.br-flow-lbl{font:600 10px var(--lux-sans);color:#eef1f5;margin-top:3px;line-height:1.2}
-.br-flow-sub{font:400 8.5px var(--lux-sans);color:var(--dim);margin-top:2px;line-height:1.2}
+.br-flow-num{font-family:var(--font);font-size:12px;font-weight:500;color:rgba(232,194,104,.85);letter-spacing:.04em}
+.br-flow-lbl{font:600 10px var(--font);color:#eef1f5;margin-top:3px;line-height:1.2}
+.br-flow-sub{font:400 8.5px var(--font);color:var(--dim);margin-top:2px;line-height:1.2}
 .br-tree-svg{display:block;width:100%;height:auto;max-height:178px;margin:2px 0 10px}
-.br-matrix-h{display:flex;align-items:center;justify-content:space-between;gap:8px;font:10.5px var(--lux-sans);color:var(--dim);margin:8px 0 7px;flex-wrap:wrap}
-.br-legend{display:flex;gap:10px;flex-wrap:wrap;font:10px var(--lux-sans);color:#9aa3b2}
+.br-matrix-h{display:flex;align-items:center;justify-content:space-between;gap:8px;font:10.5px var(--font);color:var(--dim);margin:8px 0 7px;flex-wrap:wrap}
+.br-legend{display:flex;gap:10px;flex-wrap:wrap;font:10px var(--font);color:#9aa3b2}
 .br-legend b{font-family:var(--mono);font-weight:700;margin-right:2px}
 .br-matrix{display:grid;grid-template-columns:repeat(auto-fill,minmax(19px,1fr));gap:3px}
 .br-cell{height:19px;border-radius:4px;border:1px solid rgba(255,255,255,.1);background:rgba(156,163,175,.1);color:#9ca3af;font:700 8.5px/1 var(--mono);padding:0;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:transform .14s ease,opacity .14s ease}
@@ -1146,7 +1144,7 @@ body.native-imm-pill #viewer-pill{display:none!important}
   <div class="br-ov-scrim">
     <div class="br-ov-top">
       <div class="br-ov-mode" id="br-ov-mode">Unified Bridge Verification</div>
-      <div class="br-ov-reg" id="br-ov-reg">Visual · Haptic · Audio</div>
+      <div class="br-ov-reg" id="br-ov-reg">Leaves visited · certified count is on the map</div>
     </div>
     <div class="br-ov-bottom">
       <div class="br-overlay-count" id="br-ov-count">00 / 111</div>
@@ -4168,11 +4166,13 @@ document.getElementById('f').addEventListener('submit',function(e){e.preventDefa
         }
         case'zipPaths':{
           d.fileWrite(f1,'dk-zip');
+          d.fileDelete(zf);
           const r=String(d.zipPaths(JSON.stringify([f1]),zf));
           return /^ERROR/i.test(r)?{ok:false,status:'LIED',raw:r}:{ok:true,status:'SANDBOX_OK',raw:'OK (scratch zip)'};
         }
         case'unzipTo':{
           d.fileWrite(f1,'dk-uz');
+          d.fileDelete(zf);
           d.zipPaths(JSON.stringify([f1]),zf);
           const r=String(d.unzipTo(zf,uz));
           return /^ERROR/i.test(r)?{ok:false,status:'LIED',raw:r}:{ok:true,status:'SANDBOX_OK',raw:'OK (scratch unzip)'};
@@ -4399,7 +4399,7 @@ document.getElementById('f').addEventListener('submit',function(e){e.preventDefa
     if(ov){
       const tEl=document.getElementById('toast');if(tEl)tEl.classList.remove('on');
       if(ovMode)ovMode.textContent=opts.mode==='rejuvenate'?'Autophagic Rejuvenation':'Unified Bridge Verification';
-      if(ovReg)ovReg.textContent=['Visual',this.settings.haptics!==false?'Haptic':'Haptic off',this.settings.brAudio!==false?'Audio':'Muted'].join(' · ');
+      if(ovReg)ovReg.textContent=['Visited, not certified',this.settings.haptics!==false?'Haptic':'Haptic off',this.settings.brAudio!==false?'Audio':'Muted'].join(' · ');
       if(ovDis)ovDis.textContent='Dismiss';
       ov.classList.add('on');
       if(opts.stream)this._startSplashCinema();
@@ -5559,7 +5559,7 @@ document.getElementById('f').addEventListener('submit',function(e){e.preventDefa
           C.row(I.phone,'Version info','Model, OS, Android, build, security patch, CPU ABI',el('span','',I.chev),()=>A.settingsPush('device')),
           C.row(I.mem,'Memory & autophagy','Android OS RAM breakdown, booster & recycle bin',el('span','',I.chev),()=>A.settingsPush('memory')),
           C.row(I.battery,'Battery & thermal','Charge state, level & power notes',el('span','',I.chev),()=>A.settingsPush('battery')),
-          C.row(I.bridge,'Unified Bridge Map','106 HomekeeperBridge.kt methods & live probes',el('span','',I.chev),()=>A.nav('bridge')),
+          C.row(I.bridge,'Unified Bridge Map','111 bridge methods · Merkle-pinned live probes',el('span','',I.chev),()=>A.nav('bridge')),
           C.row(I.shield,'Browser settings','Privacy, sensors, zoom & page shield',el('span','',I.chev),()=>A.openBrowserSettings(true))]),
         C.group('Homekeeper Shell',[
           C.row(I.pal,'Appearance & wallpaper','Theme, accent, glass, wallpaper',el('span','',I.chev),()=>A.settingsPush('appearance')),
