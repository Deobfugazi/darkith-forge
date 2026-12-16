const { chromium } = require("playwright-core");
const path=require("path");
const A="/workspace/project/darkith-forge/app/src/main/assets";
const S="/workspace/project/port_work/src";
const pairs=[["files","files.html","darkith-omega-file-commander.html"],
             ["launcher","launcher.html","darkith-omega-homekeeper.html"],
             ["browser","browser.html","darkith-omega-diamondkeep.html"],
             ["term","term.html","darkith-omega-termkit.html"],
             ["player","player.html","darkith-omega-omni-player.html"]];
const PROPS=["color","backgroundColor","fontFamily","fontSize","fontWeight","letterSpacing",
             "borderRadius","borderColor","borderWidth","boxShadow","textTransform","lineHeight"];
// The original pages rendered invented data. To compare style with style, the
// ported pages are given the same data through the bridge, so the same elements
// exist in both and only styling can differ.
const SAME_DATA = `
(function(){
  // Enough of the real contract for the adapter to consider the bridge live,
  // answering with the exact data the original pages hardcoded.
  window.darkith = {
    fileList: function(p){
      return JSON.stringify([
        {name:"screens",path:"/sdcard/Darkith/screens",isDir:true,size:0,modified:0},
        {name:"TermKitShell.html",path:"/sdcard/Darkith/screens/termkit-shell/TermKitShell.html",isDir:false,size:36420,modified:0}
      ]);
    },
    fileStat: function(p){
      return JSON.stringify({path:p,size:36420,isDir:false,mode:"-rw-rw----",owner:"u0_a248",group:"sdcard_rw",modified:0});
    },
    shellExec: function(cmd){
      if (/^ps /.test(cmd)) return "exit=0\\n  PID   RSS NAME\\n" +
        ["1042 184000 HomekeeperLauncher","1088 142000 DarkithBridge.kt","1124 92000 TermKitDaemon",
         "1190 410000 SovereignBrowser","1246 118000 FilesCommander","1312 256000 OCP1MediaEngine",
         "1380 48000 AutophagyGC","1445 76000 OmegaGateVerifier","1510 64000 proot-alpine-arm64"]
        .map(function(l){return " "+l;}).join("\\n")+"\\n";
      return "exit=0\\n";
    },
    shellExecT: function(cmd, secs){
      return window.darkith.shellExec(cmd);
    },
    memInfo: function(){
      return JSON.stringify({total:3933000000,avail:1200000000,threshold:200000000,low:false,pssKb:180000});
    },
    sysInfo: function(){ return JSON.stringify({sdk:34,release:"13",abi:"arm64-v8a"}); },
    sysPermissions: function(){ return JSON.stringify({storage:true,allFiles:true,manage:true,overlay:true,usage:true,accessibility:true,battery:true}); }
  };
})();`;
(async()=>{
  const br=await chromium.launch({executablePath:"/usr/bin/chromium",args:["--no-sandbox","--disable-dev-shm-usage"]});
  let totalDiff=0,totalChecked=0;
  for(const [k,orig,port] of pairs){
    const grab=async(url)=>{
      const pg=await (await br.newContext({viewport:{width:390,height:844}})).newPage();
      // Give the ported page a bridge answering with the original's data, so both
      // pages hold the same elements and only styling can differ.
      await pg.addInitScript(SAME_DATA);
      await pg.goto("file://"+url); await pg.waitForTimeout(700);
      // Open the same view on both pages, so the same elements exist to compare.
      await pg.evaluate(() => {
        const tab = [...document.querySelectorAll("[data-view]")].find((b) => b.dataset.view === "services");
        if (tab) tab.click();
      });
      await pg.waitForTimeout(500);
      const r=await pg.evaluate((PROPS)=>{
        // Key every element by tag + class list + DOM depth. This is stable across
        // a port that only removes data rows, and it never compares unlike elements.
        const out={};
        document.querySelectorAll("*").forEach(e=>{
          let d=0,p=e; while(p=p.parentElement) d++;
          const key=`${e.tagName}|${(e.className||"").toString().trim()}|${d}`;
          if(out[key]) return;                    // first instance is the archetype
          const cs=getComputedStyle(e);
          const o={}; PROPS.forEach(p=>o[p]=cs[p]);
          out[key]=o;
        });
        return out;
      },PROPS);
      await pg.close(); return r;
    };
    const o=await grab(path.join(S,orig)), n=await grab(path.join(A,port));
    const keys=Object.keys(o).filter(k=>k in n);
    let diffs=[];
    for(const key of keys) for(const p of PROPS){
      totalChecked++;
      if(o[key][p]!==n[key][p]) diffs.push(`${key}.${p}: ${o[key][p]} -> ${n[key][p]}`);
    }
    totalDiff+=diffs.length;
    console.log(`${k}: ${keys.length} matched archetypes, ${diffs.length} style diffs`);
    diffs.slice(0,8).forEach(d=>console.log("   ",d));
  }
  console.log(`\nTOTAL: ${totalDiff} diffs / ${totalChecked} comparisons`);
  await br.close();
})();
