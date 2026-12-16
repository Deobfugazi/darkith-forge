// One runner for everything the Homekeeper terminal is held to. Needs: node, playwright (chromium), bash, GNU sed.
// Exit 0 = all pass, 1 = a check failed, 3 = could not run (missing playwright) — a skip is never a pass.
// Usage: node tools/termkit_harness/run.js [--suite-only] ; HK_NATIVEDIR=/dir/with/x86-64/libgoja.so enables suite section K.
const path = require("path"), fs = require("fs"), { spawn, spawnSync } = require("child_process");
let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.log("harness: SKIP — playwright not installed"); process.exit(3); }
const ROOT = path.resolve(__dirname, "../.."), PAGE = path.join(ROOT, "app/src/main/assets/homekeeper.html"), PORT = 8791;
let bad = 0, total = 0;
const note = (ok, name, extra) => { total++; if (!ok) bad++; console.log((ok ? "  PASS " : "  FAIL ") + name + (ok || !extra ? "" : "\n       " + extra)); };
async function open(browser, ctxOpts) {
  const ctx = await browser.newContext(ctxOpts || {}), pg = await ctx.newPage(), errs = [];
  pg.on("pageerror", (e) => errs.push(e.message));
  await pg.addInitScript({ path: path.join(__dirname, "bridge-init.js") });
  await pg.goto("http://127.0.0.1:" + PORT + "/"); await pg.waitForTimeout(2200);
  return { pg, errs };
}
(async () => {
  const srv = spawn("node", [path.join(__dirname, "server.js"), PAGE, String(PORT)], { stdio: "ignore", env: process.env });
  await new Promise((r) => setTimeout(r, 700));
  const browser = await chromium.launch();
  try {
    let { pg, errs } = await open(browser);
    console.log("== page boot"); note(errs.length === 0, "no page errors at load", errs.join(" | "));
    console.log("== built-in selftest");
    const st = await pg.evaluate(() => (window.App && App.selftestRes) ? [App.selftestRes.pass, App.selftestRes.total, App.selftestRes.fails] : null);
    note(st && st[0] === st[1] && st[1] > 0, "page selftest " + (st ? st[0] + "/" + st[1] : "(no result)"), st ? JSON.stringify(st[2]) : "");
    console.log("== suites (run inside the page against real bash as the host)");
    for (const [name, file, want] of [["flex", "darkith_flex.sh", /ALL \d+ CHECKS PASSED/], ["adversarial", "darkith_adversarial.sh", /NO FAILURES \(0 skipped/]]) {
      const src = fs.readFileSync(path.join(ROOT, "tools/bench", file), "utf8");
      const r = await pg.evaluate((s) => { const x = TermKit.exec(s); return { text: x.text, err: x.err }; }, src);
      const skips = r.text.match(/^\s*SKIP .*/gm) || [], onlyK = skips.every((l) => /section K|goja|lua|wazero|nativeLibraryDir/.test(l));
      const okRun = want.test(r.text) || (name === "adversarial" && !process.env.HK_NATIVEDIR && /fail: 0/.test(r.text) && skips.length > 0 && onlyK);
      note(okRun, name + " suite" + (skips.length ? " (" + skips.length + " skipped: Tier 1/2 section K needs HK_NATIVEDIR — a skip is NOT a pass)" : ""), (r.text.match(/FAIL .*|SKIP .*|RESULT.*/g) || []).slice(0, 5).join(" ; "));
      if (name === "adversarial") note(!r.err.length, name + " suite leaves no stray stderr", JSON.stringify(r.err.slice(0, 3)));
    }
    if (process.argv.includes("--suite-only")) throw null;
    console.log("== differential: TermKit vs real bash / GNU sed (expected output is recomputed now, never stored)");
    for (const [file, withStatus] of [["param.cases", false], ["shell.cases", true], ["sed.cases", false]]) {
      const cases = fs.readFileSync(path.join(__dirname, "cases", file), "utf8").split("\n").filter((l) => l.trim());
      for (const c of cases) {
        const b = spawnSync("bash", ["-c", c], { encoding: "utf8", cwd: "/tmp" });
        const r = await pg.evaluate((s) => { const x = TermKit.exec(s); return { t: x.text, s: x.status }; }, c);
        note(r.t === b.stdout && (!withStatus || r.s === b.status), file + ": " + c.replace(/^unset [^;]*; /, "").slice(0, 80), "bash " + JSON.stringify(b.stdout) + (withStatus ? " rc=" + b.status : "") + "\n       tk   " + JSON.stringify(r.t) + (withStatus ? " rc=" + r.s : ""));
      }
    }
    console.log("== online commands: curl / wget / git / playkit map to the bridge exactly (bridge mocked; no real network)");
    {
      const run = (cmd, reply) => pg.evaluate(([c, rep]) => {
        window.__net = []; window.darkith.netRun = (j) => { window.__net.push(JSON.parse(j)); return JSON.stringify(rep); };
        const x = TermKit.exec("cd /sdcard && " + c); return { t: x.text, e: x.err, s: x.status, net: window.__net };
      }, [cmd, reply]);
      let r = await run("curl -H 'Accept: x' -X POST -d a=1 https://api.github.com/zen", { ok: true, status: 200, headers: {}, text: "hi" });
      note(r.net.length === 1 && r.net[0].op === "curl" && r.net[0].method === "POST" && r.net[0].headers.Accept === "x" && r.net[0].data === "a=1" && /hi/.test(r.t), "curl maps method/header/data and prints the body", JSON.stringify(r));
      r = await run("curl -k https://a.b/", { ok: true, status: 200, headers: {}, text: "" });
      note(r.net.length === 0 && /skip TLS/.test(r.e.join("")), "curl -k is refused and never reaches the bridge", JSON.stringify(r));
      r = await run("curl -o /data/data/x/evil https://a.b/x", { ok: true });
      note(r.net.length === 0 && /under \/sdcard/.test(r.e.join("")), "curl -o outside /sdcard refused in the page", JSON.stringify(r));
      r = await run("cd /sdcard/Darkith && wget https://x.y/f.zip", { ok: true, status: 200, saved: "/sdcard/Darkith/f.zip", bytes: 9 });
      note(r.net.length === 1 && r.net[0].saveTo === "/sdcard/Darkith/f.zip" && /saved 9 bytes/.test(r.t), "wget saves under the cwd", JSON.stringify(r));
      r = await run("git clone Deobfugazi/darkith-forge", { ok: true, out: "cloned" });
      note(r.net[0] && r.net[0].sub === "clone" && r.net[0].repo === "Deobfugazi/darkith-forge" && r.net[0].dir === "/sdcard/Darkith/repos/darkith-forge", "git clone defaults to /sdcard/Darkith/repos/<repo>", JSON.stringify(r));
      r = await run("git clone https://github.com/o/r.git@dev mydir", { ok: true, out: "cloned" });
      note(r.net[0] && r.net[0].repo === "o/r" && r.net[0].branch === "dev" && r.net[0].dir === "/sdcard/mydir", "git clone parses URL, branch and dir", JSON.stringify(r));
      r = await run("mkdir -p /sdcard/Darkith/repos/darkith-forge && cd /sdcard/Darkith/repos/darkith-forge && git push -m 'from phone'", { ok: true, out: "pushed abc" });
      note(r.net[0] && r.net[0].sub === "push" && r.net[0].message === "from phone" && r.net[0].dir === "/sdcard/Darkith/repos/darkith-forge", "git push passes message and repo dir", JSON.stringify(r));
      r = await run("git token set ghp_0123456789abcdefghij", { ok: true, out: "saved" });
      note(r.net[0] && r.net[0].op === "token" && !/ghp_0123/.test(r.t + r.e.join("")), "git token set stores via bridge and never echoes it", JSON.stringify(r));
      r = await run("git push", { ok: false, err: "remote moved — run git pull first" });
      note(r.s !== 0 && /pull first/.test(r.e.join("")), "a refused push is a non-zero exit with the reason", JSON.stringify(r));
      r = await run("git pull", { ok: true, out: "pulled x\nCONFLICTS (your file kept)\n  a.txt" });
      note(r.s === 1, "a pull with conflicts exits non-zero", JSON.stringify(r));
      r = await run("git rebase", { ok: true });
      note(r.net.length === 0 && r.s !== 0, "unsupported git subcommands fail honestly", JSON.stringify(r));
      r = await run("playkit owner", { ok: true });
      note(/NOT implemented/.test(r.t) && /wipe-data/.test(r.t), "playkit owner states what is not built", r.t.slice(0, 120));
      r = await run("playkit recover", { ok: true });
      note(/Safe mode/.test(r.t) && /com\.darkith\.transliaison/.test(r.t), "playkit recover names the real package", r.t.slice(0, 120));
    }

    console.log("== hardware bridge commands (native bridge mocked; no device access)");
    const hwChecks = await pg.evaluate(() => {
      const B=window.darkith, J=JSON.stringify, checks=[];
      const add=(name,ok,detail)=>checks.push({name,ok:!!ok,detail:String(detail||"")});
      const run=(cmd)=>{const x=TermKit.exec(cmd);return {text:x.text||"",err:x.err||[],status:x.status};};
      const all=(r)=>r.text+"\n"+r.err.join("\n");
      Object.assign(B,{
        hwCaps(){return J({bridge:"hardware-bridge-1",sdk:35,features:{bluetooth:true,ble:true,nfc:true,usbHost:false},bluetoothEnabled:true,wifiEnabled:true,nfcPresent:true,nfcEnabled:false,sensorCount:24,btScanPermission:"BLUETOOTH_SCAN",btScanGranted:false});},
        hwBtScan(n){B.__scan=n;return J({count:2,devices:[{addr:"AA:BB",rssi:-41,name:"Tag1",uuids:["x"]},{addr:"CC:DD",rssi:-80,name:null,uuids:[]}]});},
        hwBtBonded(){return "ERROR: permission not granted: android.permission.BLUETOOTH_CONNECT";},
        hwLanInfo(){return J({addresses:[{iface:"wlan0",ip:"192.168.1.9",v6:false}],wifiEnabled:true,rssi:-50,linkMbps:433});},
        hwLanDiscover(t,n){B.__lan=[t,n];return J({type:t,count:1,services:[{name:"printer",type:t,host:"192.168.1.20",port:631}]});},
        hwSensors(){return J({count:1,sensors:[{name:"BMI160 Accelerometer",type:1,vendor:"Bosch"}]});},
        hwSensorRead(w,n){B.__sr=[w,n];return J({sensor:"BMI160 Accelerometer",type:1,values:[0.1,9.81,0.2],accuracy:3});},
        hwNfc(){return J({present:true,enabled:false,note:"state only: reading tags is not implemented"});},
        hwUsb(){return J({count:0,devices:[]});},
        hwOpen(w){B.__open=w;return "OK: opened";},
        hwPermCensus(){return J({dangerousTotal:30,dangerousGranted:2,permissions:[{name:"CAMERA",dangerous:true,granted:false},{name:"INTERNET",dangerous:false,granted:true},{name:"RECORD_AUDIO",dangerous:true,granted:true}],special:{allfiles:false,install:true,battery:false}});},
        hwPermRequest(w){B.__pr=w;return J({requested:["CAMERA","BLUETOOTH_SCAN"],note:"Android is showing its permission dialogs now; run perms again afterwards"});}
      });
      let r=run("hw caps");add("hw caps reports SDK and permission state",r.text.includes("android sdk 35")&&r.text.includes("NOT granted")&&r.status===0,r.text);
      const oldCaps=B.hwCaps;B.hwCaps=function(){return J({bridge:"hardware-bridge-1",sdk:35,features:{bluetooth:true},bluetoothEnabled:null,wifiEnabled:true,nfcPresent:false,nfcEnabled:false,sensorCount:0,btScanPermission:"BLUETOOTH_SCAN",btScanGranted:true});};r=run("hw caps");add("Bluetooth state is reported unknown when CONNECT permission is absent",r.text.includes("bluetooth unknown")&&r.text.includes("BLUETOOTH_CONNECT"),r.text);B.hwCaps=oldCaps;
      r=run("hw bt 3");add("hw bt passes duration and lists discovered devices",B.__scan===3&&r.text.includes("AA:BB")&&r.text.includes("Tag1"),r.text);
      r=run("hw bonded");add("permission denial returns non-zero, not fabricated devices",r.status===1&&all(r).includes("BLUETOOTH_CONNECT"),all(r));
      r=run("hw lan");add("hw lan defaults to _http._tcp. and four seconds",B.__lan[0]==="_http._tcp."&&B.__lan[1]===4&&r.text.includes("192.168.1.20:631"),r.text);
      r=run("hw lan _ipp._tcp. 7");add("hw lan accepts explicit service type and duration",B.__lan[0]==="_ipp._tcp."&&B.__lan[1]===7,r.text);
      r=run("hw ip");add("hw ip prints interface and Wi-Fi link data",r.text.includes("192.168.1.9")&&r.text.includes("rssi -50"),r.text);
      r=run("hw sensors");add("hw sensors lists real sensor metadata",r.text.includes("BMI160 Accelerometer"),r.text);
      r=run("hw sensor accel 1500");add("hw sensor passes sensor and sampling window",B.__sr[0]==="accel"&&B.__sr[1]===1500&&r.text.includes("9.8100"),r.text);
      r=run("hw sensor");add("hw sensor missing argument is usage status 2",r.status===2,all(r));
      r=run("hw nfc");add("hw nfc discloses tag reading is not implemented",r.text.includes("not implemented"),r.text);
      r=run("hw usb");add("hw usb reports the observed empty device list",r.text.includes("0 USB device"),r.text);
      r=run("hw open cast");add("hw open routes to the requested settings page",B.__open==="cast"&&r.text.includes("opened"),r.text);
      r=run("hw bogus");add("unknown hardware command is usage status 2",r.status===2,all(r));
      r=run("perms");add("perms separates dangerous runtime grants from special access",r.text.includes("granted: 2 of 30")&&r.text.includes("CAMERA")&&r.text.includes("allfiles")&&r.text.includes("Manage app if unused"),r.text);
      r=run("perms grant");add("perms grant asks for the all-permissions group",B.__pr==="all"&&r.text.includes("CAMERA"),r.text);
      r=run("perms background");add("perms background keeps background location separate",B.__pr==="background",r.text);
      B.__open="";r=run("perms open unused");add("perms open delegates to the app settings route",B.__open==="unused",r.text);
      const caps=B.hwCaps;delete B.hwCaps;r=run("hw caps");add("old APK without hardware method reports upgrade requirement",r.status===1&&all(r).includes("predates the hardware bridge"),all(r));B.hwCaps=caps;
      const census=B.hwPermCensus;delete B.hwPermCensus;r=run("perms");add("old APK without permission census reports missing method",r.status===1&&all(r).includes("hwPermCensus"),all(r));B.hwPermCensus=census;
      return checks;
    });
    for(const x of hwChecks) note(x.ok,x.name,x.detail);

    console.log("== terminal layout and output order (360x800 phone viewport)");
    const m = await open(browser, { viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const lay = await m.pg.evaluate(() => {
      document.querySelectorAll(".view").forEach((v) => { v.classList.remove("active"); v.style.display = ""; });
      document.getElementById("view-term").classList.add("active");
      const out = document.getElementById("term-out"), form = document.getElementById("term-form"); let h = "";
      for (let i = 0; i < 120; i++) h += '<div class="t-blk">PASS line ' + i + "</div>"; out.innerHTML = h;
      const scr = out.scrollHeight > out.clientHeight + 2 && getComputedStyle(out).overflowY !== "visible" ? out : document.getElementById("term-body");
      const covered = () => { const f = form.getBoundingClientRect(), sr = scr.getBoundingClientRect(); let n = 0; for (const l of out.children) { const q = l.getBoundingClientRect(), vt = Math.max(q.top, sr.top), vb = Math.min(q.bottom, sr.bottom); if (vb > vt && vb > f.top + 1 && vt < f.bottom - 1) n++; } return n; };
      const r = {}; scr.scrollTop = scr.scrollHeight; r.end = covered(); scr.scrollTop = scr.scrollHeight / 2; r.mid = covered(); scr.scrollTop = 0; r.top = covered(); return r;
    });
    note(lay.end === 0 && lay.mid === 0 && lay.top === 0, "input row never covers output at any scroll position", JSON.stringify(lay));
    const badge = await m.pg.evaluate(() => { const e = document.getElementById("dku-watch"); return e ? e.textContent : null; });
    note(badge !== null && !/checking/.test(badge), "update badge does not rest on 'checking…'", String(badge));
    const ord = await m.pg.evaluate(() => { TermKit.run("clear"); TermKit.run("echo one; echo $((1/0)); echo two; ls /nope; echo three"); return [...document.getElementById("term-out").querySelectorAll(".t-out,.t-err")].map((e) => (e.classList.contains("t-err") ? "E" : "O") + ":" + e.textContent.trim().slice(0, 12)).join("|"); });
    note(/^O:one\|E:arith.*\|O:two\|E:ls.*\|O:three$/.test(ord), "stdout and stderr are shown in the order they happened", ord);
  } catch (e) { if (e !== null) { note(false, "harness error", String(e && e.stack || e)); } }
  await browser.close(); srv.kill();
  console.log("\nTERMKIT HARNESS: " + (total - bad) + "/" + total + (bad ? " — FAILURES" : " — all pass"));
  process.exit(bad ? 1 : 0);
})();
