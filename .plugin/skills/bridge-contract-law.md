---
paths:
  - "app/src/main/assets/*.html"
  - "app/src/main/assets/games/**"
  - "app/src/main/java/com/darkith/transliaison/**"
---

# Bridge contract law (injected because you touched the WebView bridge)

1. **The JS interface is `window.darkith`.** It is registered by
   `HomekeeperActivity` via
   `addJavascriptInterface(HomekeeperBridge(...), "darkith")`. There is no
   `window.Homekeeper`. A page that calls `window.Homekeeper` runs on mock data and
   every file action is a silent no-op.

2. **Pages must go through the `HKB` adapter**, which is inlined in each page between
   `/* HKB:BEGIN */` and `/* HKB:END */`. Do not call `window.darkith` directly from a
   page: `HKB` is what reports whether the device actually did the thing
   (`{live, ok, out, err}`), and what single-quotes shell arguments via `HKB.shq`.

3. **A mutation is never PASS on optimism.** Use `HKB.mutate(label, doIt, verify)`.
   It re-reads the device and reports `verified: false` when the change is not visible.
   Reporting success because the call did not throw is the defect this adapter exists
   to kill.

4. **`shellExec` / `shellExecT` answer `exit=<n>\n<output>`.** Anything else means the
   bridge failed before a process ran. Never parse a bare string as success.

5. **`shareFiles` takes a JSON array of paths, not `(path, pkg)`.** `openWith` and
   `shareFiles` need the `HkFileProvider` content authority
   (`com.darkith.transliaison.hkfiles`); without it they can only answer
   "needs a FileProvider".

6. **Audit the contract before you claim it is complete.** Run
   `python3 tools/bridge_contract_audit.py <page.html> app/src/main/java/com/darkith/transliaison/HomekeeperBridge.kt`.
   A result of `UI methods called : 0` is a broken regex, not a complete contract —
   investigate before believing it.

7. **No androidx.** SPI-5. `androidx.*` is not in the raw `android.jar`; hand-roll the
   equivalent from `android.*`. `HkFileProvider` is the worked example.
