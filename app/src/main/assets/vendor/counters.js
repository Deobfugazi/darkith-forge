(function (root) {
  "use strict";

  var SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

  function toNum(v) {
    var n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  /**
   * 1-based Excel-style sequential row/tile index.
   * @param {number} idx zero-based index
   * @param {number} [offset=0] optional starting offset across pages
   * @returns {number}
   */
  function indexNumber(idx, offset) {
    var base = Number.isFinite(idx) && idx >= 0 ? Math.floor(idx) : 0;
    var off = Number.isFinite(offset) && offset >= 0 ? Math.floor(offset) : 0;
    return base + off + 1;
  }

  /**
   * Compute single-source app summary counts so tile badges and card headers
   * can never disagree (fixes the DevCheck 85 vs 86 discrepancy class).
   *
   * @param {Array<object>} apps
   * @param {number} [nowMs=Date.now()]
   * @returns {{user:number,system:number,total:number,updated7d:number,installed7d:number}}
   */
  function summarizeApps(apps, nowMs) {
    var list = Array.isArray(apps) ? apps : [];
    var now = Number.isFinite(nowMs) && nowMs > 0 ? nowMs : Date.now();
    var cutoff = now - SEVEN_DAYS_MS;
    var user = 0;
    var system = 0;
    var updated7d = 0;
    var installed7d = 0;

    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (!a) continue;
      if (a.system) system++;
      else user++;
      var inst = toNum(a.firstInstallMs);
      var upd = toNum(a.lastUpdateMs);
      if (inst >= cutoff && inst <= now + 60000) installed7d++;
      if (upd >= cutoff && upd <= now + 60000) updated7d++;
    }

    return {
      user: user,
      system: system,
      total: user + system,
      updated7d: updated7d,
      installed7d: installed7d
    };
  }

  /**
   * Compute single-source directory / file / total counts.
   *
   * @param {Array<object>} items
   * @returns {{total:number,dirs:number,files:number,errors:number}}
   */
  function summarizeItems(items) {
    var list = Array.isArray(items) ? items : [];
    var dirs = 0;
    var files = 0;
    var errors = 0;
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      if (!it) continue;
      if (it.type === "error") errors++;
      else if (it.dir === true || it.type === "dir") dirs++;
      else files++;
    }
    return {
      total: dirs + files + errors,
      dirs: dirs,
      files: files,
      errors: errors
    };
  }

  /**
   * Strict binary truth helper: TRUE only when source, device, and screen
   * were each verified independently and agree. Everything else is FALSE.
   *
   * @param {{source?:boolean,device?:boolean,screen?:boolean,agree?:boolean}} legs
   * @returns {boolean}
   */
  function isTriadProven(legs) {
    if (!legs || typeof legs !== "object") return false;
    return legs.source === true && legs.device === true && legs.screen === true && legs.agree === true;
  }

  var api = {
    SEVEN_DAYS_MS: SEVEN_DAYS_MS,
    indexNumber: indexNumber,
    summarizeApps: summarizeApps,
    summarizeItems: summarizeItems,
    isTriadProven: isTriadProven
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.DarkithCounters = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : (typeof window !== "undefined" ? window : this));
