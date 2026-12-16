/* fakehk.js — an in-memory stand-in for window.darkith.
 *
 * It implements the same contract HomekeeperBridge.kt exposes: same method names,
 * same reply shapes ("OK", "ERROR: ...", "exit=<n>\n<out>", JSON arrays). A page
 * that passes against this fake is talking to the real contract, not to a mock of
 * its own invention.
 */
(function () {
  var FS = {}, CALLS = [], FAIL = {};
  window.__calls = CALLS;
  window.__fail = FAIL;
  window.__fs = FS;

  function dir(p) { FS[norm(p)] = { type: "dir", mtime: 1765850000000 }; }
  function file(p, c) { FS[norm(p)] = { type: "file", content: c || "", mtime: 1765850000000 }; }
  function norm(p) {
    var s = String(p == null ? "" : p).replace(/\/+/g, "/").replace(/\/$/, "");
    return s || "/";
  }
  function isDir(p) { var e = FS[norm(p)]; return !!e && e.type === "dir"; }
  function kids(p) {
    p = norm(p);
    return Object.keys(FS).filter(function (k) {
      return k !== p && k.indexOf(p + "/") === 0 && k.slice(p.length + 1).indexOf("/") < 0;
    }).sort(function (a, b) {
      var da = isDir(a), db = isDir(b);
      if (da !== db) return da ? -1 : 1;
      return a.slice(a.lastIndexOf("/") + 1).toLowerCase().localeCompare(b.slice(b.lastIndexOf("/") + 1).toLowerCase());
    });
  }
  function rm(p) {
    p = norm(p);
    Object.keys(FS).forEach(function (k) { if (k === p || k.indexOf(p + "/") === 0) delete FS[k]; });
  }
  // POSIX-ish word split so quoted paths survive as one token.
  function words(s) {
    var out = [], cur = "", inq = false, has = false;
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (inq) { if (c === "'") inq = false; else cur += c; }
      else if (c === "'") { inq = true; has = true; }
      else if (c === "\\" && s[i + 1] === "'") { cur += "'"; i++; has = true; }
      else if (/\s/.test(c)) { if (has || cur) { out.push(cur); cur = ""; has = false; } }
      else { cur += c; has = true; }
    }
    if (has || cur) out.push(cur);
    return out;
  }

  dir("/sdcard");
  dir("/sdcard/Darkith");
  dir("/sdcard/Download");
  dir("/sdcard/Darkith/apps");
  dir("/sdcard/Darkith/docs");
  file("/sdcard/Darkith/notes.txt", "hello\n");
  file("/sdcard/Darkith/run.sh", "echo hi\n");
  file("/sdcard/Darkith/a'b.sh", "echo q\n");
  file("/sdcard/Darkith/x.bin", "PK\u0003\u0004bin");
  file("/sdcard/Darkith/<img src=x onerror=window.__pwn=1>", "evil");
  file("/sdcard/Darkith/apps/inner.txt", "inner\n");
  file("/sdcard/Download/existing.txt", "there\n");

  var B = {
    version: function () { return "fake-1"; },
    apkVersion: function () { return "fake-1"; },
    storageGranted: function () { return true; },
    requestStorage: function () { return "OK"; },
    fileRoots: function () { return "/sdcard\u0001/sdcard/Android/data/fake"; },

    fileList: function (p) {
      CALLS.push(["fileList", p]);
      if (FAIL.list) return "ERROR: " + FAIL.list;
      p = norm(p);
      if (!FS[p]) return "ERROR: not found";
      if (FS[p].type !== "dir") return "ERROR: not a folder";
      return JSON.stringify(kids(p).map(function (k) {
        var e = FS[k];
        return {
          name: k.slice(k.lastIndexOf("/") + 1),
          type: e.type,
          bytes: e.type === "dir" ? 0 : e.content.length,
          mtime: e.mtime
        };
      }));
    },
    fileStat: function (p) {
      p = norm(p);
      if (!FS[p]) return "ERROR: not found";
      var e = FS[p];
      return JSON.stringify({
        name: p.slice(p.lastIndexOf("/") + 1), path: p, type: e.type,
        bytes: e.type === "dir" ? 0 : e.content.length, mtime: e.mtime
      });
    },
    fileRead: function (p) {
      CALLS.push(["fileRead", p]);
      p = norm(p);
      if (!FS[p]) return "ERROR: not found";
      if (FS[p].type === "dir") return "ERROR: is a folder";
      if (/\.bin$/.test(p)) return "ERROR: BINARY_REFUSAL";
      return FS[p].content;
    },
    fileWrite: function (p, c) {
      CALLS.push(["fileWrite", p, c]);
      if (FAIL.write) return "ERROR: " + FAIL.write;
      p = norm(p);
      FS[p] = { type: "file", content: c == null ? "" : String(c), mtime: Date.now() };
      return "OK";
    },
    fileDirs: function (p) {
      CALLS.push(["fileDirs", p]);
      if (FAIL.dirs) return "ERROR: " + FAIL.dirs;
      p = norm(p);
      if (!FS[p]) dir(p);
      return "OK";
    },
    fileCopy: function (a, b) {
      CALLS.push(["fileCopy", a, b]);
      if (FAIL.copy) return "ERROR: " + FAIL.copy;
      a = norm(a); b = norm(b);
      if (!FS[a]) return "ERROR: not found";
      // Real Kotlin copyTo() throws on an existing file; mirror that.
      if (FS[b] && FS[a].type === "file") return "ERROR: destination exists";
      Object.keys(FS).forEach(function (k) {
        if (k === a || k.indexOf(a + "/") === 0) FS[b + k.slice(a.length)] = JSON.parse(JSON.stringify(FS[k]));
      });
      return "OK";
    },
    fileMove: function (a, b) {
      CALLS.push(["fileMove", a, b]);
      if (FAIL.move) return "ERROR: move failed";
      a = norm(a); b = norm(b);
      if (!FS[a]) return "ERROR: move failed";
      Object.keys(FS).forEach(function (k) {
        if (k === a || k.indexOf(a + "/") === 0) { FS[b + k.slice(a.length)] = FS[k]; delete FS[k]; }
      });
      return "OK";
    },
    fileDelete: function (p) {
      CALLS.push(["fileDelete", p]);
      if (FAIL.del) return "ERROR: delete failed";
      p = norm(p);
      if (!FS[p]) return "ERROR: delete failed";
      rm(p);
      return "OK";
    },
    openWith: function (p, mime, pkg) {
      CALLS.push(["openWith", p, mime, pkg]);
      return "ERROR: open-with needs a FileProvider; not in this raw-chain build";
    },
    shareFiles: function (json) {
      CALLS.push(["shareFiles", json]);
      return "ERROR: sharing needs a FileProvider; not in this raw-chain build";
    },
    openExternal: function (u) { CALLS.push(["openExternal", u]); return "OK"; },
    copyText: function (t) { CALLS.push(["copyText", t]); return "OK"; },
    browserOpen: function (u) { CALLS.push(["browserOpen", u]); return "OK"; },
    browserClose: function () { CALLS.push(["browserClose"]); return "OK"; },
    memInfo: function () {
      CALLS.push(["memInfo"]);
      if (FAIL.mem) return "ERROR: " + FAIL.mem;
      return JSON.stringify({ total: 3933000000, avail: 1200000000, threshold: 200000000, low: false, pssKb: 180000 });
    },
    sysPermissions: function () {
      CALLS.push(["sysPermissions"]);
      return JSON.stringify([
        { name: "android.permission.CAMERA", granted: true },
        { name: "android.permission.RECORD_AUDIO", granted: false },
        { name: "android.permission.READ_CONTACTS", granted: true }
      ]);
    },
    sysInfo: function () {
      return JSON.stringify({ sdk: 33, release: "13", device: "TECNO", model: "fake", manufacturer: "TECNO", abi: "arm64-v8a", package: "com.darkith.transliaison" });
    },
    mediaList: function (k, n) {
      CALLS.push(["mediaList", k, n]);
      return JSON.stringify([
        { name: "omega_trailer.ocp1", path: "/sdcard/Darkith/media/omega_trailer.ocp1", bytes: 20480, mime: "video/mp4" }
      ]);
    },

    shellExec: function (cmd) { return B.shellExecT(cmd, 30); },
    shellExecT: function (cmd, secs) {
      CALLS.push(["sh", cmd]);
      if (FAIL.sh) return "exit=1\n" + FAIL.sh + "\n";
      var m;
      if ((m = /^cp -r (.+)$/.exec(cmd))) {
        var w = words(m[1]), a = norm(w[0]), b = norm(w[1]);
        Object.keys(FS).forEach(function (k) {
          if (k === a || k.indexOf(a + "/") === 0) FS[b + k.slice(a.length)] = JSON.parse(JSON.stringify(FS[k]));
        });
        return "exit=0\n";
      }
      if ((m = /^mv (.+)$/.exec(cmd))) {
        var w2 = words(m[1]), a2 = norm(w2[0]), b2 = norm(w2[1]);
        Object.keys(FS).forEach(function (k) {
          if (k === a2 || k.indexOf(a2 + "/") === 0) { FS[b2 + k.slice(a2.length)] = FS[k]; delete FS[k]; }
        });
        return "exit=0\n";
      }
      if ((m = /^cd (.+) && tar czf (.+)$/.exec(cmd))) {
        var wd = words(m[1])[0], w3 = words(m[2]);
        FS[norm(wd) + "/" + w3[0]] = { type: "file", content: "TARGZ:" + w3.slice(1).join(","), mtime: Date.now() };
        return "exit=0\n";
      }
      if (/^chmod /.test(cmd)) return "exit=0\n";
      if (cmd === "ps -A -o PID,RSS,NAME") {
        if (FAIL.ps) return "exit=1\n" + FAIL.ps + "\n";
        return "exit=0\n  PID   RSS NAME\n 1042 184000 system_server\n 1088  92000 com.darkith.transliaison\n";
      }
      if ((m = /^echo (.*)$/.exec(cmd))) return "exit=0\n" + m[1] + "\n";
      if ((m = /^sh (.+)$/.exec(cmd))) return "exit=0\nran " + words(m[1])[0] + "\n";
      return "exit=127\nsh: not found\n";
    }
  };

  window.darkith = B;
})();
