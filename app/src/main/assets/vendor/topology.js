/* DarkithTopology — Pure, decoupled adaptive app-order topology engine.
 * Works in both Node (CommonJS for node:test) and Homekeeper browser runtime (globalThis.DarkithTopology).
 *
 * Signals:
 *   1. Exponentially decayed launch frequency (7-day half-life)
 *   2. Transition pairs within <= 20s (A -> B co-launch momentum)
 *   3. Active domain / browser handoff affinity (web/docs -> browser/files/termkit/savf)
 *   4. Structural workflow graph edges (TermKit <-> Files <-> SAVF <-> Bridge <-> Clinic <-> Settings)
 *   5. Circadian phase bucket ('active' vs 'rest', coupled to omegaTime.phase() when provided)
 *   6. Fault penalties (LIED, RESTRICTED, NO-PTY, DRIFT) — lowers rank, NEVER hides an app
 *   7. Explicit manual overrides (pin floats to top; mute zeroes dynamic usage boost; reset clears history)
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.DarkithTopology = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var HALF_LIFE_MS = 7 * 24 * 3600 * 1000;
  var PAIR_WINDOW_MS = 20000;

  var FAULT_PENALTIES = {
    LIED: 3.0,
    RESTRICTED: 2.2,
    "NO-PTY": 1.8,
    DRIFT: 2.4
  };

  var STRUCTURAL_EDGES = {
    app_termkit: ["app_files", "app_savf", "sys9", "app_clinic"],
    app_files: ["app_termkit", "app_webbrowser", "app_savf"],
    app_savf: ["app_termkit", "sys13", "app_clinic", "app_files"],
    sys13: ["app_savf", "app_clinic", "sys2"],
    app_clinic: ["sys13", "sys2", "app_termkit", "app_savf"],
    app_webbrowser: ["sys5", "app_files", "app_omni"],
    sys5: ["app_webbrowser", "app_files"],
    sys9: ["app_termkit", "app_savf", "app_files"],
    sys2: ["app_clinic", "sys13"],
    app_omni: ["app_files", "app_webbrowser"],
    sys7: ["sys10", "sys8"],
    sys10: ["sys7", "sys8"]
  };

  var DOMAIN_AFFINITY = {
    browser: { app_webbrowser: 1.8, sys5: 1.3, app_files: 1.1, app_termkit: 0.7 },
    docs: { app_files: 1.7, app_webbrowser: 1.2, app_savf: 0.9 },
    shell: { app_termkit: 1.8, app_files: 1.2, app_savf: 1.0, sys13: 0.8 },
    audit: { app_savf: 1.8, sys13: 1.6, app_clinic: 1.2 },
    media: { app_omni: 1.9, app_files: 1.0 },
    clinic: { app_clinic: 1.8, sys13: 1.2, sys2: 1.0 }
  };

  function defaultState() {
    return {
      launches: {},
      pairs: {},
      pins: {},
      muted: {},
      faults: {},
      lastApp: null,
      lastAppAt: 0,
      lastRecompute: 0
    };
  }

  function cloneState(raw) {
    var base = defaultState();
    if (!raw || typeof raw !== "object") return base;
    base.launches = raw.launches && typeof raw.launches === "object" ? JSON.parse(JSON.stringify(raw.launches)) : {};
    base.pairs = raw.pairs && typeof raw.pairs === "object" ? JSON.parse(JSON.stringify(raw.pairs)) : {};
    base.pins = raw.pins && typeof raw.pins === "object" ? Object.assign({}, raw.pins) : {};
    base.muted = raw.muted && typeof raw.muted === "object" ? Object.assign({}, raw.muted) : {};
    base.faults = raw.faults && typeof raw.faults === "object" ? JSON.parse(JSON.stringify(raw.faults)) : {};
    base.lastApp = typeof raw.lastApp === "string" ? raw.lastApp : null;
    base.lastAppAt = Number(raw.lastAppAt) || 0;
    base.lastRecompute = Number(raw.lastRecompute) || 0;
    return base;
  }

  function decayFactor(dtMs) {
    if (!(dtMs > 0)) return 1;
    return Math.pow(0.5, dtMs / HALF_LIFE_MS);
  }

  function phaseBucket(nowMs, phaseOverride) {
    if (phaseOverride === "rest" || phaseOverride === "sleep" || phaseOverride === "night") return "rest";
    if (phaseOverride === "active" || phaseOverride === "day" || phaseOverride === "wake") return "active";
    var d = new Date(Number(nowMs) || Date.now());
    var h = d.getHours();
    return (h >= 22 || h < 6) ? "rest" : "active";
  }

  function recordLaunch(rawState, id, nowMs, opts) {
    var st = cloneState(rawState);
    if (!id || typeof id !== "string") return st;
    var t = Number(nowMs) || Date.now();
    var phase = phaseBucket(t, opts && opts.phase);
    var rec = st.launches[id] || { freq: 0, lastAt: t, buckets: { active: 0, rest: 0 } };
    var df = decayFactor(Math.max(0, t - (Number(rec.lastAt) || t)));
    rec.freq = (Number(rec.freq) || 0) * df + 1;
    rec.buckets = rec.buckets || { active: 0, rest: 0 };
    rec.buckets.active = (Number(rec.buckets.active) || 0) * df + (phase === "active" ? 1 : 0);
    rec.buckets.rest = (Number(rec.buckets.rest) || 0) * df + (phase === "rest" ? 1 : 0);
    rec.lastAt = t;
    st.launches[id] = rec;

    if (st.lastApp && st.lastApp !== id && st.lastAppAt > 0 && (t - st.lastAppAt) >= 0 && (t - st.lastAppAt) <= PAIR_WINDOW_MS) {
      var from = st.lastApp;
      if (!st.pairs[from]) st.pairs[from] = {};
      var pr = st.pairs[from][id] || { weight: 0, lastAt: t };
      var pdf = decayFactor(Math.max(0, t - (Number(pr.lastAt) || t)));
      pr.weight = (Number(pr.weight) || 0) * pdf + 1;
      pr.lastAt = t;
      st.pairs[from][id] = pr;
    }

    st.lastApp = id;
    st.lastAppAt = t;
    return st;
  }

  function togglePin(rawState, id) {
    var st = cloneState(rawState);
    if (!id) return st;
    if (st.pins[id]) delete st.pins[id];
    else st.pins[id] = true;
    return st;
  }

  function toggleMute(rawState, id) {
    var st = cloneState(rawState);
    if (!id) return st;
    if (st.muted[id]) delete st.muted[id];
    else st.muted[id] = true;
    return st;
  }

  function setFault(rawState, id, tags) {
    var st = cloneState(rawState);
    if (!id) return st;
    if (!tags || !tags.length) delete st.faults[id];
    else st.faults[id] = Array.from(new Set(tags.map(String)));
    return st;
  }

  function resetState() {
    return defaultState();
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function scoreApps(apps, rawState, ctx) {
    var list = Array.isArray(apps) ? apps.slice() : [];
    var st = cloneState(rawState);
    ctx = ctx || {};
    var now = Number(ctx.now) || Date.now();
    var phase = phaseBucket(now, ctx.phase);
    var currentId = ctx.currentId || st.lastApp || null;
    var activeDomain = String(ctx.activeDomain || "").toLowerCase();
    var extraFaults = ctx.faults || {};

    // Precompute decayed direct frequency for every app so structural neighbors can pull signal cleanly.
    var freqMap = {};
    list.forEach(function (a) {
      var rec = st.launches[a.id];
      if (!rec || st.muted[a.id]) {
        freqMap[a.id] = 0;
        return;
      }
      var df = decayFactor(Math.max(0, now - (Number(rec.lastAt) || now)));
      var baseCnt = Number(a.count) || 0;
      freqMap[a.id] = (Number(rec.freq) || 0) * df + Math.min(baseCnt, 50) * 0.15;
    });

    var explanations = {};
    var scored = list.map(function (app, idx) {
      var id = app.id;
      var muted = !!st.muted[id];
      var pinned = !!st.pins[id];
      var rec = st.launches[id];

      var reasons = [];
      var wFreq = 0;
      var wTrans = 0;
      var wDomain = 0;
      var wStruct = 0;
      var wPhase = 0;

      if (!muted) {
        wFreq = round2((freqMap[id] || 0) * 2.2);
        if (wFreq > 0) {
          reasons.push({ key: "frequency", label: "Decayed launch frequency", weight: wFreq });
        }

        if (currentId && st.pairs[currentId] && st.pairs[currentId][id]) {
          var pr = st.pairs[currentId][id];
          var pdf = decayFactor(Math.max(0, now - (Number(pr.lastAt) || now)));
          wTrans = round2((Number(pr.weight) || 0) * pdf * 3.0);
          if (wTrans > 0) {
            reasons.push({ key: "transition", label: "Followed " + currentId + " (<=20s)", weight: wTrans });
          }
        }

        if (activeDomain && DOMAIN_AFFINITY[activeDomain] && DOMAIN_AFFINITY[activeDomain][id]) {
          wDomain = round2(DOMAIN_AFFINITY[activeDomain][id]);
          reasons.push({ key: "domain", label: "Active " + activeDomain + " handoff", weight: wDomain });
        }

        var neighbors = STRUCTURAL_EDGES[id] || [];
        var structSum = 0;
        neighbors.forEach(function (nb) {
          var nbFreq = freqMap[nb] || 0;
          var activeBoost = currentId === nb ? 1.5 : 0;
          structSum += (nbFreq * 0.35) + activeBoost;
        });
        wStruct = round2(Math.min(4.0, structSum));
        if (wStruct > 0) {
          reasons.push({ key: "structure", label: "Workflow graph neighbor affinity", weight: wStruct });
        }

        if (rec && rec.buckets) {
          var dfb = decayFactor(Math.max(0, now - (Number(rec.lastAt) || now)));
          var bVal = (Number(rec.buckets[phase]) || 0) * dfb;
          wPhase = round2(bVal * 1.2);
          if (wPhase > 0) {
            reasons.push({ key: "circadian", label: "Circadian phase (" + phase + ")", weight: wPhase });
          }
        }
      }

      var rawTags = [];
      if (Array.isArray(st.faults[id])) rawTags = rawTags.concat(st.faults[id]);
      if (Array.isArray(extraFaults[id])) rawTags = rawTags.concat(extraFaults[id]);
      var faultTags = Array.from(new Set(rawTags));
      var penalty = 0;
      faultTags.forEach(function (tag) {
        penalty += FAULT_PENALTIES[tag] || 1.5;
      });
      penalty = round2(penalty);

      var rawScore = round2(wFreq + wTrans + wDomain + wStruct + wPhase - penalty);
      var effectiveScore = round2(rawScore + (pinned ? 1000 : 0));

      reasons.sort(function (a, b) {
        if (b.weight !== a.weight) return b.weight - a.weight;
        return a.key < b.key ? -1 : (a.key > b.key ? 1 : 0);
      });
      var top3 = reasons.slice(0, 3);
      if (top3.length === 0) {
        top3.push({
          key: muted ? "muted" : "baseline",
          label: muted ? "Signal muted (manual order held)" : "Baseline catalog position",
          weight: 0
        });
      }

      explanations[id] = {
        id: id,
        label: app.label || id,
        score: effectiveScore,
        rawScore: rawScore,
        pinned: pinned,
        muted: muted,
        penalty: penalty,
        faultTags: faultTags,
        override: pinned ? "PINNED" : (muted ? "MUTED" : "NONE"),
        reasons: top3,
        recomputedAt: now
      };

      return { app: app, idx: idx, effectiveScore: effectiveScore };
    });

    scored.sort(function (a, b) {
      if (b.effectiveScore !== a.effectiveScore) return b.effectiveScore - a.effectiveScore;
      return a.idx - b.idx;
    });

    return {
      ordered: scored.map(function (s) { return s.app; }),
      explanations: explanations,
      recomputedAt: now
    };
  }

  return {
    HALF_LIFE_MS: HALF_LIFE_MS,
    PAIR_WINDOW_MS: PAIR_WINDOW_MS,
    FAULT_PENALTIES: FAULT_PENALTIES,
    STRUCTURAL_EDGES: STRUCTURAL_EDGES,
    defaultState: defaultState,
    phaseBucket: phaseBucket,
    recordLaunch: recordLaunch,
    togglePin: togglePin,
    toggleMute: toggleMute,
    setFault: setFault,
    resetState: resetState,
    scoreApps: scoreApps
  };
});
