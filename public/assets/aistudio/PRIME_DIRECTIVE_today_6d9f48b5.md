# PRIME DIRECTIVE: remove the Operator's burden (finish today)

You are the builder for Deobfugazi/darkith-forge (Homekeeper, com.darkith.transliaison).
Goal: the Operator signs in once, updates in one tap, runs scripts by name, forges apps
without cleanup or rework. Fix the whole class of each burden, not one example.
Facts below were read at commit e06c399. Fetch first and re-check them.

## Token budget
- Do not load DARKITH.md, AGENTS.md or TASKS.md whole. Read AGENTS.md's first boot section,
  then search for what the current task needs.
- Open only the files named here, by symbol. No repo tours, no restating this directive.
- One workstream at a time, in order. Commit each before starting the next.
- If tokens run low, stop at a committed state and write the exact next step in RESUME.md.

## Truth rules
- Repo laws hold. Verification goes through savf.py; build no parallel harness.
- SKIP, compiled or sandbox results are never reported as device PASS.
- Never delete, rename or re-sign anything of the Operator's without saying so first.

## W1. Sign in once (everywhere)
WebView and Chrome Custom Tab do not share cookies. The Custom Tab (Chrome) holds the login.
- One auth router for every provider (Google, GitHub, Microsoft, Apple, any OAuth):
  browser tabs, popups (onCreateWindow), suite apps, TermKit links, forged apps.
- Never render a provider sign-in form in a WebView, including during the auto-handoff
  cooldown. Start: WebSurfaces.kt (isGoogleAuthUrl, isThirdPartyAuthUrl,
  maybeHandoffGoogleSso, onPageStarted); HomekeeperActivity.openAuthCustomTab.
- A session made in the Custom Tab does not come back to the WebView. So a site that needs
  login must open as a whole in the Custom Tab, and stay routed there next time
  (remember by host; let the Operator remove a host).
- Remove "Stay in WebView" for provider sign-in. Update tools/test_launcher_adversarial.js.
- Do not store passwords or copy cookies. Cookie or data wipe needs a confirm.
Done when: every path above is tested for each provider and none shows a login form in-app.

## W2. Updates never log him out
A changed signing certificate forces uninstall, which erases app data and logins.
- build-apk.yml only warns when HK_KEYSTORE_B64 is missing. Compare the certificate of the
  installed APK, the CI APK and the on-device key (/sdcard/Darkith/keys) BEFORE changing
  anything. Then make CI fail rather than publish a differently signed APK.
- If any step would force one uninstall, stop and ask the Operator.
- Update flow: tapping the "update downloaded" notification starts the install directly,
  with no trip through TermKit. Try USER_ACTION_NOT_REQUIRED (ApkInstaller.kt); where
  Android still asks, one confirm is the limit.

## W3. TermKit
- Add `go <name>` (run newest copy of a script, refuse a broken one) and `rerun`.
- Generated scripts live in /sdcard/Darkith/scripts and are overwritten in place.
  installOmegaBench in darkith-omega-termkit.html writes into Download: stop that.
- Cleanup removes only files the app itself wrote, lists them, and asks once.

## W4. App forger
- Name to APK in one tap using detected defaults; permission editing stays optional.
- Forged apps get the W1 router and the stable key.
- Android runtime permissions are requested at first use; they cannot be pre-granted.

## W5. Default launcher and browser
- Home and browser roles are asked once and re-checked after update and reboot
  (DefaultsBridge.kt). No repeat prompts when already held.
- With Homekeeper as default browser, auth links must still reach Chrome, with no loop.

## Deliver
Small commits to main. build-apk runs only after unified CI passes on the same commit.
Report per workstream: commit, what was run, result, what only the phone can prove
(give one short tap-by-tap check). Anything unfinished is listed as unfinished.

## Limits: state them, do not claim to remove them
Google or another provider can still ask to verify. Android can still ask to confirm
installs and permissions. No design here is "invulnerable".
