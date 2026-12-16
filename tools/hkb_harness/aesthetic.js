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
(async()=>{
  const br=await chromium.launch({executablePath:"/usr/bin/chromium",args:["--no-sandbox","--disable-dev-shm-usage"]});
  let totalDiff=0,totalChecked=0;
  for(const [k,orig,port] of pairs){
    const grab=async(url)=>{
      const pg=await (await br.newContext({viewport:{width:390,height:844}})).newPage();
      await pg.goto("file://"+url); await pg.waitForTimeout(600);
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
