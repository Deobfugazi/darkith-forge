// In-memory fake of HomekeeperBridge.kt's contract (same return shapes, same ERROR: convention).
window.__fs = { "/sdcard/Darkith/": { d: { "notes.txt": "hello", "run.sh": "echo hi", "sub": null, "big.bin": "x" } }, "/sdcard/Download/": { d: { "a.apk": "A" } }, "/sdcard/Darkith/sub/": { d: { "inner.md": "# inner" } } };
window.__fail = {}; window.__calls = [];
(function () {
  const fs = window.__fs;
  const dirOf = (p) => { const q = p.endsWith("/") ? p : p + "/"; return fs[q]; };
  const split = (p) => { const i = p.lastIndexOf("/"); return [p.slice(0, i + 1), p.slice(i + 1)]; };
  const T = 1765850000000;
  const rec = (m, a) => { window.__calls.push([m].concat(a)); return window.__fail[m] || null; };
  window.darkith = {
    fileList(p) { const f = rec("fileList", [p]); if (f) return f; const d = dirOf(p); if (!d) return "ERROR: not found";
      return JSON.stringify(Object.keys(d.d).sort().map((n) => ({ name: n, type: d.d[n] === null ? "dir" : "file", bytes: d.d[n] === null ? 0 : d.d[n].length, mtime: T }))); },
    fileRead(p) { const f = rec("fileRead", [p]); if (f) return f; const [dp, n] = split(p); const d = dirOf(dp); if (!d || !(n in d.d)) return "ERROR: not found"; if (d.d[n] === null) return "ERROR: is a folder"; return d.d[n]; },
    fileWrite(p, c) { const f = rec("fileWrite", [p, c]); if (f) return f; const [dp, n] = split(p); const d = dirOf(dp); if (!d) return "ERROR: not found"; d.d[n] = c; return "OK"; },
    fileDirs(p) { const f = rec("fileDirs", [p]); if (f) return f; const q = p.endsWith("/") ? p : p + "/"; const [dp, n] = split(q.slice(0, -1)); dirOf(dp).d[n] = null; fs[q] = { d: {} }; return "OK"; },
    fileCopy(a, b) { const f = rec("fileCopy", [a, b]); if (f) return f; const [da, na] = split(a), [db, nb] = split(b); dirOf(db).d[nb] = dirOf(da).d[na]; return "OK"; },
    fileMove(a, b) { const f = rec("fileMove", [a, b]); if (f) return f; const [da, na] = split(a), [db, nb] = split(b); dirOf(db).d[nb] = dirOf(da).d[na]; delete dirOf(da).d[na]; return "OK"; },
    fileDelete(p) { const f = rec("fileDelete", [p]); if (f) return f; const [dp, n] = split(p.replace(/\/$/, "")); delete dirOf(dp).d[n]; return "OK"; },
    shellExec(c) { return this.shellExecT(c, 30); },
    shellExecT(c, s) { const f = rec("shell", [c]); if (f) return f; const m = /tar czf '([^']+)'/.exec(c); const dm = /cd '([^']+)'/.exec(c);
      if (m && dm) { dirOf(dm[1]).d[m[1]] = "TARBALL"; return "exit=0\n"; } if (/^sh '/.test(c)) return "exit=0\nran ok\n"; if (/chmod/.test(c)) return "exit=0\n"; return "exit=0\n"; }
  };
})();
