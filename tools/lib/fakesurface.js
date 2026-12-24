// Fake of the web-surface half of HomekeeperBridge.kt (WebSurfaces.kt). Records every call and
// applies the SAME argument validation the Kotlin bridge does, so a page bug that would be
// refused on the phone is refused here too. Append AFTER fakebridge.js.
window.__surf = { calls: [], open: {}, bounds: {}, failOpen: null, configs: [], perms: [], downloads: [], finds: [], clears: [] };
(function () {
  const d = window.darkith, S = window.__surf;
  const validId = (id) => typeof id === "string" && /^tab_[0-9]+$/.test(id) && id.length >= 5 && id.length <= 24;
  const safeData = (u) => /^data:(text\/(html|plain|markdown|css|csv|xml)|image\/(png|jpe?g|gif|webp|svg\+xml|bmp|x-icon)|application\/(json|xhtml\+xml))(;[a-z0-9._-]+=[a-z0-9._+-]+)*(;base64)?,/i.test(String(u || "").trim());
  const refusal = (u) => { u = String(u || "").trim(); if (!u) return "empty url"; if (!/^https?:\/\//i.test(u)) return "not an http(s) url";
    const m = /^https?:\/\/([^\/?#:]+)/i.exec(u); if (!m) return "cannot determine host";
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.)/i.test(m[1])) return "refused: private address " + m[1]; return null; };
  const rec = (m, a) => S.calls.push([m].concat(a));
  d.webSurfaceOpen = (id, url) => { rec("webSurfaceOpen", [id, url]); if (!validId(id)) return "ERROR: bad tab id"; const r = refusal(url); if (r) return "ERROR: " + r;
    if (S.failOpen) return S.failOpen; S.open[id] = url; return "OK"; };
  d.webSurfaceOpenData = (id, dataUri, mime) => { rec("webSurfaceOpenData", [id, dataUri, mime]); if (!validId(id)) return "ERROR: bad tab id"; if (!safeData(dataUri)) return "ERROR: unsupported data URI"; S.open[id] = "data:" + (mime || ""); return "OK"; };
  d.webSurfaceGoto = (id, url) => { rec("webSurfaceGoto", [id, url]); if (!validId(id)) return "ERROR: bad tab id"; const r = refusal(url); if (r) return "ERROR: " + r; S.open[id] = url; return "OK"; };
  d.webSurfaceBounds = (id, x, y, w, h, v) => { rec("webSurfaceBounds", [id, x, y, w, h, v]); if (!validId(id)) return "ERROR: bad tab id";
    if ([x, y, w, h].some(n => typeof n !== "number" || isNaN(n))) return "ERROR: bad rectangle"; S.bounds[id] = { x, y, w, h, v }; return "OK"; };
  d.webSurfaceNav = (id, a) => { rec("webSurfaceNav", [id, a]); if (!validId(id)) return "ERROR: bad tab id"; if (!["back", "forward", "reload", "stop"].includes(a)) return "ERROR: unknown action"; return "OK"; };
  d.webSurfaceClose = (id) => { rec("webSurfaceClose", [id]); if (!validId(id)) return "ERROR: bad tab id"; delete S.open[id]; delete S.bounds[id]; return "OK"; };
  d.webSurfaceConfig = (json) => { rec("webSurfaceConfig", [json]); try { S.configs.push(JSON.parse(json || "{}")); } catch (e) { return "ERROR: bad config"; } return "OK"; };
  d.webSurfacePermReply = (reqId, allow, remember) => { rec("webSurfacePermReply", [reqId, allow, remember]); if (typeof reqId !== "string" || !/^perm_[0-9]+$/.test(reqId)) return "ERROR: bad perm id"; S.perms.push({ reqId, allow: !!allow, remember: !!remember }); return "OK"; };
  d.webSurfaceDownload = (id, url, name, mime) => { rec("webSurfaceDownload", [id, url, name, mime]); if (!validId(id)) return "ERROR: bad tab id"; const u = String(url || "").trim(); if (u.startsWith("data:") ? !safeData(u) : !!refusal(u)) return "ERROR: refused download"; S.downloads.push({ id, url: u, name, mime }); return "OK"; };
  d.webSurfaceFind = (id, query, dir) => { rec("webSurfaceFind", [id, query, dir]); if (!validId(id)) return "ERROR: bad tab id"; S.finds.push({ id, query, dir }); return "OK"; };
  d.webSurfaceClearData = (scope) => { rec("webSurfaceClearData", [scope]); if (!["cache", "cookies", "history", "all"].includes(scope)) return "ERROR: unknown scope"; S.clears.push(scope); return "OK"; };
  d.webSurfaceImmersive = (on) => { rec("webSurfaceImmersive", [!!on]); S.immersive = !!on; return "OK"; };
})();
