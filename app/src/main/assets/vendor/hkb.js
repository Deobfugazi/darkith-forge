/* HKB:BEGIN — shared bridge adapter for the Darkith suite.
 * Real contract: window.darkith, registered by HomekeeperActivity.kt:130 as
 * addJavascriptInterface(HomekeeperBridge(...), "darkith"). 86 methods.
 *
 * The uploaded pages called window.Homekeeper, which no activity ever registers,
 * so every file action was a silent no-op against mock data. This adapter is the
 * single place that talks to the device, and every result it returns says whether
 * the device actually did the thing.
 */
window.HKB = (function () {
  var raw = function () { return window.darkith || window.darkithNative || null; };
  var isErr = function (s) { return typeof s === "string" && s.indexOf("ERROR") === 0; };

  function has(m) { var b = raw(); return !!b && typeof b[m] === "function"; }

  function call(m) {
    var a = Array.prototype.slice.call(arguments, 1);
    if (!has(m)) return { live: false, ok: false, out: "", err: "bridge method '" + m + "' absent" };
    try {
      var o = raw()[m].apply(raw(), a);
      var s = o == null ? "" : String(o);
      return isErr(s)
        ? { live: true, ok: false, out: s, err: s.replace(/^ERROR:\s*/, "") }
        : { live: true, ok: true, out: s, err: "" };
    } catch (e) {
      return { live: true, ok: false, out: "", err: String((e && e.message) || e) };
    }
  }

  // POSIX single-quote. A filename with an apostrophe must not become shell syntax.
  function shq(s) { return "'" + String(s).replace(/'/g, "'\\''") + "'"; }

  // shellExec/shellExecT answer "exit=<n>\n<output>". Anything else means the
  // bridge failed before a process ran, and must not be read as success.
  function sh(cmd, secs) {
    var r = secs ? call("shellExecT", cmd, secs) : call("shellExec", cmd);
    if (!r.ok) return r;
    var m = /^exit=(-?\d+)\r?\n?/.exec(r.out);
    if (!m) return { live: true, ok: false, code: -1, out: r.out, err: "unrecognised shell reply" };
    var code = Number(m[1]);
    var body = r.out.slice(m[0].length);
    return {
      live: true, ok: code === 0, code: code, out: body,
      err: code === 0 ? "" : ("exit " + code + ": " + body.trim().slice(0, 200))
    };
  }

  function list(path) {
    var r = call("fileList", path);
    if (!r.ok) return r;
    try {
      var items = JSON.parse(r.out);
      if (!Array.isArray(items)) throw new Error("not an array");
      return { live: true, ok: true, items: items, out: "", err: "" };
    } catch (e) {
      return { live: true, ok: false, items: [], out: r.out, err: "fileList returned non-JSON" };
    }
  }

  function stat(path) {
    var r = call("fileStat", path);
    if (!r.ok) return r;
    try { return { live: true, ok: true, item: JSON.parse(r.out), err: "" }; }
    catch (e) { return { live: true, ok: false, err: "fileStat returned non-JSON" }; }
  }

  function exists(path) { return stat(path).ok; }

  // shareFiles takes a JSON array of paths, not (path, pkg).
  function share(paths) {
    var arr = Array.isArray(paths) ? paths : [paths];
    return call("shareFiles", JSON.stringify(arr));
  }

  /* Perform a mutation, then prove it landed. `verify` returns true when the
   * device shows the effect. A mutation is never reported PASS on optimism:
   * that is exactly the bug that made every action a silent no-op. */
  function mutate(label, doIt, verify) {
    var r = doIt();
    if (!r || !r.ok) return { ok: false, label: label, err: (r && r.err) || "not attempted", verified: false };
    var ok = true;
    if (typeof verify === "function") ok = !!verify();
    return { ok: ok, label: label, err: ok ? "" : "the device does not show the change", verified: ok };
  }

  return {
    has: has, call: call, sh: sh, shq: shq, list: list, stat: stat,
    exists: exists, share: share, mutate: mutate,
    live: function () { return has("fileList"); },
    name: function () { var b = raw(); return b ? (b === window.darkith ? "darkith" : "darkithNative") : null; }
  };
})();
/* HKB:END */
