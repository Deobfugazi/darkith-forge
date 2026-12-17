#!/usr/bin/env node
/**
 * test_nav_gestures.js — the shell's edge-swipe history, proven by driving it.
 *
 * The class: navigation that exists only as a method is not navigation the user
 * can perform. back() and forward() can both be correct while an edge strip is
 * wired to the wrong one, or to nothing, and every unit test still passes.
 *
 * The specimen (measured 2026-12-17): the right edge strip called back(), a
 * duplicate of the left edge, and no forward history existed at all — navStack
 * only pushed and popped. So "swipe left from the right edge to go forward"
 * silently went backwards. Reading the code showed a plausible gesture; only
 * driving real pointer events showed it went the wrong way.
 *
 * The gate: boot the shell in a real DOM, dispatch pointerdown/move/up on each
 * edge strip, and assert the resulting view AND the stack mechanics. The
 * stack-shrink assertion is what makes it honest: a right edge wired to back()
 * pushes an entry instead of consuming one, so a view-equality check alone can
 * pass by coincidence whenever the history is deeper than one step.
 *
 * jsdom has no Web Animations API (Android WebView does), so Element.animate is
 * stubbed. jsdom 31 supplies PointerEvent with real coordinates; on an older
 * jsdom the pointer events carry nothing and this file reports UNMEASURED rather
 * than a false pass.
 */
const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
let pass=0,fail=0;const F=[];
const chk=(n,ok,d)=>ok?pass++:(fail++,F.push(n+(d?' — '+d:'')));
(async()=>{
 const errs=[];const vc=new VirtualConsole();
 vc.on('jsdomError',e=>errs.push(String(e.message||e).split('\n')[0]));
 const dom=new JSDOM(fs.readFileSync(process.env.HK_HTML||require('path').join(__dirname,'..','app/src/main/assets/homekeeper.html'),'utf8'),
  {runScripts:'dangerously',pretendToBeVisual:true,url:'https://local/',virtualConsole:vc,
   beforeParse(w){
     w.HTMLCanvasElement.prototype.getContext=function(){return new Proxy({},{get:(t,k)=>(k==='canvas'?this:()=>{})});};
     // jsdom has no Web Animations API; Android WebView does. Stub it so nav() can run.
     w.Element.prototype.animate=function(){const a={onfinish:null,cancel(){},finish(){}};
       setTimeout(()=>{if(typeof a.onfinish==='function')a.onfinish();},0);return a;};
   }});
 await new Promise(r=>setTimeout(r,1500));
 const w=dom.window,d=w.document,App=w.App;
 // A jsdom without PointerEvent would dispatch nothing and every gesture check
 // would pass on an app that never received a touch. UNMEASURED, not PASS.
 if(typeof w.PointerEvent!=='function'){
   console.log('NAV GESTURES: UNMEASURED - this jsdom has no PointerEvent (need jsdom>=31)');
   process.exit(3);
 }
 {const probe=new w.PointerEvent('pointerdown',{clientX:7});
  if(probe.clientX!==7){
    console.log('NAV GESTURES: UNMEASURED - PointerEvent drops coordinates, gestures cannot be driven');
    process.exit(3);
  }}
 chk('boots clean',errs.length===0,errs[0]);
 chk('forward() exists',typeof App.forward==='function');

 // navigate home -> settings -> bookmarks
 App.nav('settings');await new Promise(r=>setTimeout(r,300));
 App.nav('bookmarks');await new Promise(r=>setTimeout(r,300));
 chk('at bookmarks',App.view==='bookmarks',App.view);
 chk('forward empty at deepest point',App.fwdStack.length===0,JSON.stringify(App.fwdStack));

 // BACK -> settings, forward must now hold bookmarks
 App.back();await new Promise(r=>setTimeout(r,300));
 chk('back lands on settings',App.view==='settings',App.view);
 chk('forward stack holds bookmarks',App.fwdStack.includes('bookmarks'),JSON.stringify(App.fwdStack));

 // FORWARD -> bookmarks again
 const moved=App.forward();await new Promise(r=>setTimeout(r,300));
 chk('forward() reports success',moved===true,String(moved));
 chk('forward lands on bookmarks',App.view==='bookmarks',App.view);
 chk('forward stack drained',App.fwdStack.length===0,JSON.stringify(App.fwdStack));
 chk('back stack intact after forward',App.navStack[App.navStack.length-1]==='bookmarks',JSON.stringify(App.navStack));

 // A FRESH navigation must wipe forward history (browser semantics)
 App.back();await new Promise(r=>setTimeout(r,300));
 chk('back again -> settings',App.view==='settings',App.view);
 App.nav('ai');await new Promise(r=>setTimeout(r,300));
 chk('fresh nav wipes forward stack',App.fwdStack.length===0,JSON.stringify(App.fwdStack));
 chk('forward() is a no-op with empty stack',App.forward()===false);
 chk('view unchanged by no-op forward',App.view==='ai',App.view);

 // PING-PONG: 5 back/forward cycles must not corrupt either stack
 App.nav('home');await new Promise(r=>setTimeout(r,200));
 App.nav('settings');await new Promise(r=>setTimeout(r,200));
 let ok=true;
 for(let i=0;i<5;i++){
   App.back();await new Promise(r=>setTimeout(r,120));
   if(App.view!=='home'){ok=false;break}
   App.forward();await new Promise(r=>setTimeout(r,120));
   if(App.view!=='settings'){ok=false;break}
 }
 chk('5 back/forward cycles stay consistent',ok,App.view+' fwd='+JSON.stringify(App.fwdStack));

 // GESTURE-DRIVEN: the edge strips must actually drive back/forward.
 const W=w.innerWidth||1024;
 const R=d.querySelector('.edge-back.right'),L=d.querySelector('.edge-back.left');
 function swipe(zone,x0,y0,x1,y1,steps=6){
   const o=(x,y)=>({bubbles:true,cancelable:true,clientX:x,clientY:y,pointerId:1,pointerType:'touch',isPrimary:true});
   zone.dispatchEvent(new w.PointerEvent('pointerdown',o(x0,y0)));
   for(let i=1;i<=steps;i++)zone.dispatchEvent(new w.PointerEvent('pointermove',o(x0+(x1-x0)*i/steps,y0+(y1-y0)*i/steps)));
   zone.dispatchEvent(new w.PointerEvent('pointerup',o(x1,y1)));
 }
 // Reset to a minimal, known history so a coincidental landing cannot pass.
 App.navStack=['home'];App.fwdStack=[];App.view='home';
 App.nav('settings');await new Promise(r=>setTimeout(r,200));
 chk('setup: at settings with clean history',
     App.view==='settings'&&App.navStack.length===2,App.view+' stack='+JSON.stringify(App.navStack));

 swipe(L,2,300,Math.round(W*0.6),305);await new Promise(r=>setTimeout(r,300));
 chk('LEFT-edge swipe goes BACK',App.view==='home',App.view);
 chk('gesture-back armed exactly one forward entry',
     App.fwdStack.length===1&&App.fwdStack[0]==='settings',JSON.stringify(App.fwdStack));

 // Forward must CONSUME the forward stack. Asserting the stack shrinks catches a
 // right edge wired to back() too, which would push instead and land on the same
 // view whenever the history happens to be deeper than one step.
 const fwdBefore=App.fwdStack.length;
 swipe(R,W-2,300,Math.round(W*0.4),305);await new Promise(r=>setTimeout(r,300));
 chk('RIGHT-edge swipe goes FORWARD',App.view==='settings',App.view);
 chk('forward CONSUMED the stack (not pushed)',
     App.fwdStack.length===fwdBefore-1,'before='+fwdBefore+' after='+JSON.stringify(App.fwdStack));

 chk('no errors after all navigation',errs.length===0,errs[0]);

 console.log(`\nFORWARD-NAV ADVERSARIAL: ${fail?('FAIL '+fail+'/'+(pass+fail)):('ALL PASS '+pass+' checks')}`);
 F.forEach(f=>console.log('  - '+f));
 process.exit(fail?1:0);
})();
