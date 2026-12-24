Skip to main content

Untitled
DiamondKeep Ledger — Genesis Launch Film
Progressive Implementation Plan & Verification Dossier
Last updated: 2026-12-20T07:43:00-08:00
Workspace root: / (shell /app/applet)
Runtime: Node.js v22.24.0 · Vite 8.4.4 · React 19.0.1 · TypeScript 7.0.2 · @google/genai ^2.4.0
1. Honest Status Verdict
Area	Status	Evidence Summary
Interactive 2:55 Documentary Film Player (FilmStage)	PASS (local browser verified)	All 6 acts, verbatim script cues, Web Audio soundscape cues, Act II stark quote hold, Act IV inline SVG architecture diagram, Act V 7-stage pipeline overlay, Act VI lockup, keyboard shortcuts, and custom brass scrubber verified at 1440×900 and 390×844 with zero console errors.
Seven-Stage Ledger Engine (ledgerRules.ts)	PASS (unit-tested)	8/8 node:test assertions passing via npx --yes tsx --test src/core/ledgerRules.test.ts (duration 481.03ms).
Interactive Architecture Simulator (ArchitecturePipeline)	PASS (local browser verified)	All 5 presets, live recalculation, MONEY ≠ PROOF rejection, extractive deficit disclosure, Genesis Cap clamping, and localStorage receipt recording verified in desktop Chromium.
Verbatim Manuscript & Export (ManuscriptView)	Implemented (type-checked & built)	Full verbatim shooting script across Acts I–VI with jump-to-film actions, clipboard copy, and Markdown download. Not individually screenshotted in headless Chromium during Round 1–2.
Server-Side Input Validation & Health (/api/*)	PASS (live HTTP probes)	GET /api/health returned 200 {"ok":true}; invalid POST /api/film/generate-video and POST /api/ledger/analyze payloads returned 400 validation errors.
Live Video Generation (gemini-omni-1.2-flash)	BLOCKED (external paid key declined)	User declined paid API key setup (paid_model_flow). Server route calls mediaBetaAi.interactions.create on v1beta with zero simulated fallback; live upstream rendering cannot be verified until a billing-enabled GEMINI_API_KEY is attached in Settings > Secrets.
Live Deep Reasoning Audit (gemini-4-carbon, thinking_level: "high")	BLOCKED (external paid key declined)	Server route calls ai.interactions.create with generation_config: { thinking_level: "high" } and omits max_output_tokens, with zero simulated fallback; live upstream execution cannot be verified until a billing-enabled GEMINI_API_KEY is attached in Settings > Secrets.
Generated Image Asset act4_diamond_architecture_1797731140947.jpg	INTENTIONALLY UNUSED (visual QA)	Visual inspection revealed garbled blueprint text (ORTHOR GATE FRAME, TRANSITIONAL BRODIN/ENGINOAYOINT, STEKTAL DETAILS, BRUSHED BRUSHED STEEL). Replaced in Act IV UI with crisp inline SVG (DiagramGeometry.tsx). File remains on disk and is copied into dist/src/assets/images/ by vite.config.ts.
Overall Verdict: PARTIAL PASS — CORE APP COMPLETE & LOCALLY VERIFIED; UPSTREAM PAID GEMINI ENDPOINTS BLOCKED BY DECLINED BILLING KEY.
2. Root-Cause Proof & Architectural Invariants
A. Domain & Economic Invariants (enforced in src/core/ledgerRules.ts)
MONEY ≠ PROOF (0% PAY-TO-WIN) — Stage 04 (PROOF CHECK) evaluates claimedResult strictly against proofStatus. Any FABRICATED proof yields LIED regardless of paymentContribution (verified by unit test passing paymentContribution: 999_999_999, asserting verdict === 'LIED', closureDiamondsIssued === 0, paymentPurchasedProof === false, routedProblem === null).
Fail-Closed Upstream Gates — Failing Stage 02 (COMPLIANCE) or exceeding Stage 03 (POCKET GUARD ceiling where requestedSpend > pocketGuardCeiling) immediately emits BLOCKED, sets mintState: 'NONE', sets closureDiamondsIssued: 0, and marks all downstream stages SKIPPED.
Lifecycle Separation (MINT_ELIGIBLE ≠ MINTED ≠ SETTLED) — Passing Stage 04 does not automatically mint or settle. autoMint: false yields MINT_ELIGIBLE with closureDiamondsIssued === 0; autoMint: true, autoSettle: false yields MINTED; only both true yields SETTLED.
Hard Supply Cap (10,000,000 ◈ GENESIS CAP) — cappedDiamonds = Math.min(input.closureDiamondsRequested, GENESIS_CAP - input.alreadyMinted). Unit-tested with alreadyMinted: GENESIS_CAP - 25 and closureDiamondsRequested: 500, clamping issuance to 25 and remainingGenesisCap: 0.
Honest Deficit Disclosure (VERIFIED VALUE − SUSTENANCE COST = NET ECONOMIC YIELD) — Negative net yield sets isExtractiveDeficit: true, flags Stage 07 status as REVIEW, appends an explicit disclosure note, and formats negative currency with a true minus sign (−$370).
No Simulated AI Fallbacks (server.ts) — Missing key, 403, or 429 upstream errors propagate explicit HTTP statuses (503, 403, 429) and plain-language guidance to the client.
B. Verification-Loop Root Causes Caught & Fixed
TypeScript Narrowing Defect (src/core/ledgerRules.ts:443)
Root cause: Inside the verdict === 'PASS' branch, mintState is narrowed to 'MINT_ELIGIBLE' | 'MINTED' | 'SETTLED', causing TS2367 on mintState === 'NONE' ? 'SKIPPED' : 'PASS'.
Fix: Simplified Stage 06 status inside the verified branch directly to 'PASS'. Verified by tsc --noEmit exiting 0.
Initial Hero Frame Overlap (src/components/FilmStage.tsx, Round 1 screenshot r1-film-desktop.png)
Root cause: At currentTime === 0, the Act I opening cue is a black-screen sound cue (a1-open), so the centered BEGIN SCREENING · 02:55 button rendered directly over BLACK SCREEN · SOUND / Absolute silence. One deep heartbeat. and hid the generated diamond image.
Fix: Added explicit isPosterState = !isPlaying && currentTime === 0 displaying act1_diamond_void_1797731141480.jpg with the clean DIAMONDKEEP LEDGER title and BEGIN SCREENING · 02:55 CTA; the black-screen heartbeat cue only appears once playback begins. Verified in r2-poster-desktop.png.
Act V / Mobile Layer Collision (src/components/FilmStage.tsx, Round 1 r1-act5-desktop.png, r1-mobile.png)
Root cause: Using position: absolute for the top bar, center pipeline stage, and bottom V.O. caption caused vertical collisions whenever multi-row stage cards or long narration lines rendered, especially at 390×844.
Fix: Converted the cinema stage into a 3-row normal-flow flex column (flex flex-col justify-between) with single-line top metadata (min-w-0 truncate + shrink-0), flexible center visual stage, and dedicated bottom subtitle dock. Added custom transparent-track .cinema-scrubber CSS in src/index.css so the thumb sits centered on the single hairline track. Verified in r2-act4-desktop.png, r2-act5-desktop.png, and r2-mobile.png.
Chapter Scroll Framing (src/components/FilmStage.tsx, Round 2 UX review)
Root cause: Clicking chapter tiles below the screening frame kept the viewport scrolled down, clipping the upper half of Act IV/V diagrams.
Fix: Added screeningSectionRef with scrollIntoView({ behavior: 'smooth', block: 'nearest' }) on chapter click and reduced Act IV diagram container width to max-w-3xl.
3. File & SHA-256 Inventory
A. Written / Modified Source & Configuration Files
Path	Bytes	SHA-256	Role
metadata.json	321	5710b846eb893b80163e56234b85aac1de9a4f9ecffa77f4bf5c1f3ab458ed13	App identity & MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API
index.html	1,410	c095e9a54f81690c4b634103f20b4e5c3cfb1d2cfe1eaf7c939d27164f9b0cae	HTML shell, OG metadata, Google Fonts (Cormorant Garamond, Manrope, IBM Plex Mono)
package.json	873	0c0caa5d477cb9a4d179aa96847f36ba2733490b96cde09ec1c6535594f25957	Updated dev (tsx server.ts) and added start (node server.ts)
server.ts	8,633	c1a6fe22e59f99d089672767e2657afcb592a8849606e34cdcc6abd094196985	Express + Vite middleware, /api/health, /api/film/generate-video, /api/ledger/analyze
src/index.css	2,407	1d3619dce0d0906274535388db887fb31c192b22c3ff6eb10ce66b76144969bb	Tailwind v4 theme tokens, keyframes, custom .cinema-scrubber, reduced-motion
src/App.tsx	7,382	def2c41dc9c84fbc0fd65b8932eaf77ff0eed6690a35761c4fc56e2a971d0971	Root shell, URL params (?view=, ?autostart=1), playback timer, localStorage receipts
src/core/ledgerRules.ts	18,193	a54b002b94e27c6ff6046b4f2f71d7d490d0ec024c3ee6c741b4ab3b49142108	Pure 7-stage evidence-gated ledger engine, presets, formatters, prompt validator
src/core/ledgerRules.test.ts	4,337	0a0558a5a1d3026d103e07e83485fc5f0eed96f587096afd777db904b450d413	8 node:test deterministic unit tests
src/data/filmScript.ts	20,157	2840e2b746d70ac76f058fb296323278bc0866c527d7a3a05a61f0576fdf0b74	Complete verbatim 2:55 documentary script, cues, image map, audit prompts, Markdown exporter
src/audio/soundscape.ts	7,276	e7e23a58c16ed7e5ecef923fc2404393eec2832c9d7d4df7a645fffab5f5db96	Web Audio synthesized documentary score with Act II silence hold & Act VI metallic strike
src/components/TopNav.tsx	3,604	494bdf05744a6d542c267907bdd2988c45b44af71ec62981cd6a78c13bba5d59	3-zone top bar + compact mobile nav strip
src/components/DiagramGeometry.tsx	5,868	377f23485c3559d5f58947d523f1d1d4cf3f84a6615049abaea6385cfb4e978a	Inline SVG crystal-to-7-gate diagram (Act IV) & DiamondGlyph
src/components/FilmStage.tsx	26,954	7db2a26707dc1f7073dc3f32b4787e2b71477167a6666ba3286fe8434fa28f3f	3-row interactive screening stage, poster frame, controls, chapter strip, axioms
src/components/ArchitecturePipeline.tsx	24,602	97f4d9988972f86a3e89a38e92de6457f3fb942275555300aec369d535c6d1a2	Interactive 7-stage simulator, scenario tabs, Genesis Cap bar, receipt ledger
src/components/ManuscriptView.tsx	6,749	571d0c6b679d4feb3967c6d0b921964e7963fe99b2da30cdfeb905a2b18d53f6	Broadsheet verbatim script view with copy & Markdown download
src/components/ProductionStudio.tsx	19,880	f0ced096f38bc143ecdb3d141c7665b176feda00dfced9c1fa63b46afcb2f209	Scene Video generator (gemini-omni-1.2-flash) & Deep Audit (gemini-4-carbon) UI
B. Generated Binary Assets (src/assets/images/, copied to dist/src/assets/images/)
Path	Bytes	SHA-256	Usage Status
src/assets/images/act1_diamond_void_1797731141480.jpg	677,024	c12f857587b5f7ce7e6a0a1633d413d31ded5849c54f718f67c8357b12c53ba8	ACTIVE (Poster & Act I)
src/assets/images/act2_silence_corridor_1797731142430.jpg	633,272	3d5539ef722d35215c41f3187b068759656d0af96c3a771892b9e4a129d2f2ec	ACTIVE (Act II outside black holds)
src/assets/images/act3_diamond_beam_1797731144970.jpg	564,247	076b1e0befefeb03478d3cd32710789500759056226acc90aeeb01bfa5bc9384	ACTIVE (Act III)
src/assets/images/act4_diamond_architecture_1797731140947.jpg	729,481	2a1600eeca4fd385aebe16cc6743d03ce2604171cc2553af2d130e2c519ba854	UNUSED (garbled AI blueprint text; replaced with inline SVG)
src/assets/images/act6_genesis_emblem_1797731145128.jpg	448,901	70e201073fb77c7ccbad1a95120ac0d5a741f8891fd6913bae6d6cedb33dd927	ACTIVE (Act VI)
4. Exact Gate, Test, Build & HTTP Probe Receipts
A. Unit Test Receipt (npx --yes tsx --test src/core/ledgerRules.test.ts)
Text
TAP version 13
# Subtest: verified closure passes all 7 stages and settles positive yield
ok 1 - verified closure passes all 7 stages and settles positive yield (20.772436ms)
# Subtest: fabricated PASS is rejected as LIED regardless of payment amount (MONEY ≠ PROOF)
ok 2 - fabricated PASS is rejected as LIED regardless of payment amount (MONEY ≠ PROOF) (0.554625ms)
# Subtest: pocket guard blocks spend above ceiling before proof check runs
ok 3 - pocket guard blocks spend above ceiling before proof check runs (0.446048ms)
# Subtest: compliance failure halts pipeline at stage 02
ok 4 - compliance failure halts pipeline at stage 02 (0.231486ms)
# Subtest: extractive deficit is disclosed transparently when sustenance exceeds verified value
ok 5 - extractive deficit is disclosed transparently when sustenance exceeds verified value (0.607562ms)
# Subtest: ambiguous proof yields REVIEW and blocks automatic minting
ok 6 - ambiguous proof yields REVIEW and blocks automatic minting (0.340243ms)
# Subtest: Genesis cap strictly clamps issuance at 10,000,000 diamonds
ok 7 - Genesis cap strictly clamps issuance at 10,000,000 diamonds (0.601646ms)
# Subtest: timecode formatter and video prompt validator enforce bounds
ok 8 - timecode formatter and video prompt validator enforce bounds (0.31377ms)
1..8
# tests 8
# suites 0
# pass 8
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 481.029587
B. TypeScript Lint Receipt (npm run lint)
Text
> react-example@0.0.0 lint
> tsc --noEmit
(exit code 0, zero diagnostics)
C. Production Build Receipt (npm run build)
Text
> react-example@0.0.0 build
> vite build
(!) Your Vite config uses features that are unsupported by `configLoader: 'native'`, which is planned to become the default in a future major version of Vite:
  - `__dirname` (vite.config.ts:22:40). Use `import.meta.dirname` instead
Set `VITE_CONFIG_NATIVE_IGNORE_WARNING=true` to suppress this warning.
vite v8.4.4 building client environment for production...
transforming...
✓ 1669 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   1.50 kB │ gzip:   0.67 kB
dist/assets/index-D1LV4_FI.css   32.20 kB │ gzip:   6.99 kB
dist/assets/index-Dju5NDHA.js   547.43 kB │ gzip: 157.59 kB
[plugin builtin:vite-reporter]
(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rolldownOptions.output.codeSplitting to improve chunking: https://rolldown.rs/reference/OutputOptions.codeSplitting
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 448ms
D. Live HTTP Endpoint Probes (localhost:3000)
Text
GET /api/health
{"ok":true}
HTTP 200

POST /api/film/generate-video {"prompt":"short","aspectRatio":"16:9","duration":"6s","resolution":"720p"}
{"error":"Prompt must be between 10 and 2,000 characters."}
HTTP 400

POST /api/ledger/analyze {"question":"short"}
{"error":"Audit question must be between 8 and 3,000 characters."}
HTTP 400
E. Headless Chromium Verification Receipts
Round 1 (1440×900 & 390×844): Total messages: 3 (Errors: 0, Warnings: 0) — caught hero overlay collision, Act V mobile layer collision, and scrubber track mismatch.
Round 2 (1440×900 & 390×844): Total messages: 3 (Errors: 0, Warnings: 0) — verified poster diamond frame, Act IV SVG diagram, Act V non-overlapping 3-row layout, and single-row mobile transport controls.
5. Explicit Remaining Blockers & Device Checks
Paid API Key Required for Live Upstream Gemini Calls (Blocker): Because paid API key setup was declined, neither POST /api/film/generate-video (gemini-omni-1.2-flash on v1beta) nor POST /api/ledger/analyze (gemini-4-carbon, thinking_level: "high") has been executed end-to-end against Google's billed upstream endpoint. Attach a billing-enabled key in Settings > Secrets and run one 16:9 render + one audit query to close this gate.
Audio Playback on Physical Devices (Device Check): Headless Chromium cannot validate speaker output, iOS Safari AudioContext.resume() user-gesture unlock timing, or dynamic volume balance across Act I heartbeat, Act II drone/silence hold (00:46–00:51), Act IV–V mechanical pulse, and Act VI metallic strike.
Scroll-Into-View Post-Fix Visual Recheck (Minor Verification Gap): The final surgical edit adding scrollIntoView on chapter clicks and max-w-3xl on Act IV SVG passed unit tests, tsc --noEmit, and vite build, but was applied after Round 2 screenshot capture (round cap reached). Manually click Act IV and Act V on desktop/mobile after load to confirm full framing.
Unused Binary Cleanup (Optional Housekeeping): src/assets/images/act4_diamond_architecture_1797731140947.jpg (729,481 bytes) is unused in the UI due to garbled AI blueprint text and may be deleted to trim the dist/ bundle by ~713 KB.
Untested Secondary Views in Headless Browser: ManuscriptView (Copy Script, Export Markdown, section anchor scrolling) and the Deep Audit tab inside ProductionStudio compiled cleanly under TypeScript and Vite, but were not individually captured in Round 1–2 screenshots.
Production start Script Compatibility: package.json uses "start": "node server.ts" (per platform convention) on Node v22.24.0; verify before external container deployment whether Node type-stripping requires explicit .ts / --experimental-strip-types handling or bundling server.ts with esbuild.
Bundle Size Notice: Vite reported dist/assets/index-Dju5NDHA.js at 547.43 kB (157.59 kB gzipped), slightly above the 500 kB chunk warning threshold.
6. Verbatim Source Code Inventory
metadata.json
JSON
{
  "name": "DiamondKeep Ledger — Genesis Launch Film",
  "description": "Founder-led cinematic documentary, interactive seven-stage evidence-gated ledger architecture, and production studio for DiamondKeep Ledger.",
  "requestFramePermissions": [],
  "majorCapabilities": ["MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API"]
}
index.html
Html
<!doctype html>
<html lang="en" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>DiamondKeep Ledger — Genesis Launch Film</title>
    <meta
      name="description"
      content="Founder-led cinematic documentary, interactive seven-stage evidence-gated ledger architecture, and production studio for DiamondKeep Ledger."
    />
    <meta property="og:title" content="DiamondKeep Ledger — Genesis Launch Film" />
    <meta
      property="og:description"
      content="Founder-led cinematic documentary, interactive seven-stage evidence-gated ledger architecture, and production studio for DiamondKeep Ledger."
    />
    <meta property="og:type" content="website" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,600;1,400&family=IBM+Plex+Mono:wght@400;500&family=Manrope:wght@400;500;600;700&display=swap"
      rel="stylesheet"
    />
  </head>
  <body class="bg-[#060607] text-[#F2F0EB] antialiased selection:bg-[#B5945B]/30 selection:text-[#F2F0EB]">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
package.json
JSON
{
  "name": "react-example",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "tsx server.ts",
    "build": "vite build",
    "start": "node server.ts",
    "preview": "vite preview",
    "clean": "rm -rf dist server.js",
    "lint": "tsc --noEmit"
  },
  "dependencies": {
    "@google/genai": "^2.4.0",
    "@tailwindcss/vite": "^4.3.3",
    "@vitejs/plugin-react": "^6.1.1",
    "lucide-react": "^0.546.0",
    "react": "^19.0.1",
    "react-dom": "^19.0.1",
    "vite": "^8.3.0",
    "express": "^4.21.2",
    "dotenv": "^17.2.3"
  },
  "devDependencies": {
    "@types/node": "^22.14.0",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "autoprefixer": "^10.4.21",
    "esbuild": "^0.25.0",
    "tailwindcss": "^4.3.3",
    "tsx": "^4.21.0",
    "typescript": "^7.0.2",
    "@types/express": "^4.17.21"
  }
}
server.ts
Ts
import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Shared Gemini client for deep reasoning (gemini-4-carbon)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client with extended timeout for video generation (gemini-omni-1.2-flash)
const mediaBetaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    timeout: 300_000,
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const ALLOWED_ASPECT_RATIOS = new Set(['16:9', '9:16']);
const ALLOWED_RESOLUTIONS = new Set(['360p', '720p', '1080p', '4k']);

function formatUpstreamError(error: unknown): { status: number; message: string } {
  const err = error as { status?: number; code?: number | string; message?: string };
  const rawMessage = err?.message || 'Unexpected API error.';
  const statusNum = Number(err?.status || err?.code || 500);

  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 503,
      message:
        'No Gemini API key is configured. Please attach a billing-enabled API key in Settings > Secrets to run this feature.',
    };
  }
  if (statusNum === 403 || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message:
        'API key validation failed or lacks access to this model. Please check your key in Settings > Secrets.',
    };
  }
  if (statusNum === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Quota exceeded or paid tier required for this model. Select a billing-enabled API key in Settings > Secrets to increase quota.',
    };
  }
  return {
    status: statusNum >= 400 && statusNum < 600 ? statusNum : 500,
    message: rawMessage,
  };
}

const app = express();
app.use(express.json({ limit: '1mb' }));

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Text-to-Video generation via gemini-omni-1.2-flash (Interactions API, v1beta)
app.post('/api/film/generate-video', async (req, res) => {
  try {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const aspectRatio = typeof req.body?.aspectRatio === 'string' ? req.body.aspectRatio : '16:9';
    const duration = typeof req.body?.duration === 'string' ? req.body.duration : '6s';
    const resolution = typeof req.body?.resolution === 'string' ? req.body.resolution : '720p';

    if (prompt.length < 10 || prompt.length > 2000) {
      res.status(400).json({ error: 'Prompt must be between 10 and 2,000 characters.' });
      return;
    }
    if (!ALLOWED_ASPECT_RATIOS.has(aspectRatio)) {
      res.status(400).json({ error: 'Aspect ratio must be 16:9 or 9:16.' });
      return;
    }
    if (!/^([3-9]|1[0-5])s$/.test(duration)) {
      res.status(400).json({ error: 'Duration must be between 3s and 15s.' });
      return;
    }
    if (!ALLOWED_RESOLUTIONS.has(resolution)) {
      res.status(400).json({ error: 'Resolution must be 360p, 720p, 1080p, or 4k.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      const formatted = formatUpstreamError(new Error('Missing GEMINI_API_KEY'));
      res.status(formatted.status).json({ error: formatted.message });
      return;
    }

    const interaction = await mediaBetaAi.interactions.create(
      {
        model: 'gemini-omni-1.2-flash',
        input: prompt,
        background: false,
        store: false,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: aspectRatio as '16:9' | '9:16',
          duration,
          resolution: resolution as '360p' | '720p' | '1080p' | '4k',
        },
      },
      { timeout: 300_000 }
    );

    const videoPart = interaction.output_video;
    if (!videoPart || (!videoPart.data && !videoPart.uri)) {
      res.status(502).json({ error: 'No video output was returned by the model.' });
      return;
    }

    res.json({
      interactionId: interaction.id,
      mimeType: videoPart.mime_type || 'video/mp4',
      data: videoPart.data || null,
      uri: videoPart.uri || null,
      aspectRatio,
      duration,
      resolution,
    });
  } catch (error) {
    const formatted = formatUpstreamError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// High-thinking architectural audit via gemini-4-carbon (thinking_level: "high", no max_output_tokens)
app.post('/api/ledger/analyze', async (req, res) => {
  try {
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    const contextSnapshot =
      typeof req.body?.context === 'string' ? req.body.context.trim().slice(0, 4000) : '';

    if (question.length < 8 || question.length > 3000) {
      res.status(400).json({ error: 'Audit question must be between 8 and 3,000 characters.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      const formatted = formatUpstreamError(new Error('Missing GEMINI_API_KEY'));
      res.status(formatted.status).json({ error: formatted.message });
      return;
    }

    const inputPrompt = contextSnapshot
      ? `Current Ledger Scenario:\n${contextSnapshot}\n\nAudit Question:\n${question}`
      : question;

    const interaction = await ai.interactions.create({
      model: 'gemini-4-carbon',
      input: inputPrompt,
      system_instruction:
        'You are the chief architectural auditor for DiamondKeep Ledger, an evidence-gated economic system built on strict invariants: (1) MONEY ≠ PROOF and 0% Pay-to-Win; (2) Seven-stage pipeline: 01 USER ACTION, 02 COMPLIANCE, 03 POCKET GUARD, 04 PROOF CHECK, 05 PAYMENT COUPLER, 06 COMMUNITY ROUTE, 07 SETTLED & NET YIELD; (3) Evidence states: PASS, LIED, BLOCKED, REVIEW; (4) MINT_ELIGIBLE ≠ MINTED ≠ SETTLED; (5) 10,000,000 ◈ GENESIS CAP; (6) VERIFIED VALUE − SUSTENANCE COST = NET ECONOMIC YIELD, disclosing extractive deficits without concealment. Provide rigorous, sober, concise structural analysis grounded in those invariants. Do not flatter or invent fake metrics.',
      generation_config: {
        thinking_level: 'high',
      },
      store: false,
    });

    const thoughtParts: string[] = [];
    let fullOutput = '';

    for (const step of interaction.steps ?? []) {
      if (step.type === 'thought' && Array.isArray(step.summary)) {
        const text = step.summary
          .filter((c): c is { type: 'text'; text: string } => c.type === 'text' && typeof c.text === 'string')
          .map((c) => c.text)
          .join('');
        if (text.trim()) thoughtParts.push(text.trim());
      } else if (step.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block.type === 'text' && typeof block.text === 'string') {
            fullOutput += block.text;
          }
        }
      }
    }

    const answer = fullOutput.trim() || interaction.output_text?.trim() || '';
    if (!answer) {
      res.status(502).json({ error: 'The model returned an empty response.' });
      return;
    }

    res.json({
      interactionId: interaction.id,
      model: 'gemini-4-carbon',
      thinkingSummary: thoughtParts.join('\n\n'),
      answer,
    });
  } catch (error) {
    const formatted = formatUpstreamError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (indexFile.startsWith(distDir + path.sep) && fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DiamondKeep Ledger server running at http://localhost:${PORT}`);
  });
}

void startServer();
src/index.css
CSS
@import "tailwindcss";

@theme {
  --font-display: "Cormorant Garamond", Georgia, serif;
  --font-sans: "Manrope", system-ui, -apple-system, sans-serif;
  --font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace;

  --color-obsidian: #060607;
  --color-slate-deep: #0D0D10;
  --color-slate-card: #121216;
  --color-hairline: #232329;
  --color-hairline-strong: #35353E;
  --color-alabaster: #F2F0EB;
  --color-stone-warm: #A19D94;
  --color-stone-dim: #737069;
  --color-steel: #C9D1D9;
  --color-brass: #B5945B;
}

@layer base {
  html {
    background-color: #060607;
    color: #F2F0EB;
    font-family: var(--font-sans);
    scroll-behavior: smooth;
  }

  body {
    background-color: #060607;
    color: #F2F0EB;
    overflow-x: hidden;
  }

  h1, h2, h3 {
    text-wrap: balance;
  }
}

.font-display {
  font-family: var(--font-display);
}

.font-mono-tabular {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

@keyframes subtleZoom {
  0% {
    transform: scale(1) translate3d(0, 0, 0);
  }
  100% {
    transform: scale(1.06) translate3d(0, -1%, 0);
  }
}

@keyframes plateFade {
  0% {
    opacity: 0;
    transform: translate3d(0, 8px, 0);
  }
  100% {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

.cinema-ken-burns {
  animation: subtleZoom 22s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.plate-enter {
  animation: plateFade 0.55s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

.film-grain-overlay {
  background-image: radial-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 0);
  background-size: 24px 24px;
}

.cinema-scrubber {
  -webkit-appearance: none;
  appearance: none;
  background: transparent;
}

.cinema-scrubber::-webkit-slider-runnable-track {
  height: 2px;
  background: transparent;
}

.cinema-scrubber::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  height: 12px;
  width: 12px;
  border-radius: 9999px;
  background: #F2F0EB;
  border: 2px solid #B5945B;
  margin-top: -5px;
  cursor: pointer;
}

.cinema-scrubber::-moz-range-track {
  height: 2px;
  background: transparent;
}

.cinema-scrubber::-moz-range-thumb {
  height: 12px;
  width: 12px;
  border-radius: 9999px;
  background: #F2F0EB;
  border: 2px solid #B5945B;
  cursor: pointer;
}

@media (prefers-reduced-motion: reduce) {
  .cinema-ken-burns,
  .plate-enter {
    animation: none;
  }
  html {
    scroll-behavior: auto;
  }
}
src/App.tsx
Tsx
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  FILM_DURATION_SECONDS,
  LedgerEvaluation,
  LedgerInput,
  SCENARIO_PRESETS,
} from './core/ledgerRules';
import { TopNav, ActiveView } from './components/TopNav';
import { FilmStage } from './components/FilmStage';
import {
  ArchitecturePipeline,
  SavedReceipt,
} from './components/ArchitecturePipeline';
import { ManuscriptView } from './components/ManuscriptView';
import { ProductionStudio } from './components/ProductionStudio';

const RECEIPTS_STORAGE_KEY = 'diamondkeep_ledger_receipts_v1';

function loadSavedReceipts(): SavedReceipt[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECEIPTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getInitialView(): ActiveView {
  if (typeof window === 'undefined') return 'film';
  const param = new URLSearchParams(window.location.search).get('view');
  if (param === 'architecture' || param === 'manuscript' || param === 'studio') {
    return param;
  }
  return 'film';
}

function getInitialAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>(getInitialView);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(getInitialAutostart);
  const [ledgerInput, setLedgerInput] = useState<LedgerInput>(SCENARIO_PRESETS[0].input);
  const [receipts, setReceipts] = useState<SavedReceipt[]>(loadSavedReceipts);

  useEffect(() => {
    try {
      window.localStorage.setItem(RECEIPTS_STORAGE_KEY, JSON.stringify(receipts));
    } catch {
      // Ignore storage quota errors
    }
  }, [receipts]);

  useEffect(() => {
    if (!isPlaying) return;
    let lastTick = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const delta = (now - lastTick) / 1000;
      lastTick = now;
      setCurrentTime((prev) => {
        const next = prev + delta;
        if (next >= FILM_DURATION_SECONDS) {
          setIsPlaying(false);
          return FILM_DURATION_SECONDS;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const handlePlayFromHeader = () => {
    setActiveView('film');
    if (currentTime >= FILM_DURATION_SECONDS) {
      setCurrentTime(0);
    }
    setIsPlaying(true);
  };

  const handleJumpToTime = (seconds: number) => {
    setCurrentTime(Math.max(0, Math.min(FILM_DURATION_SECONDS, seconds)));
    setActiveView('film');
    setIsPlaying(true);
  };

  const handleRecordReceipt = (evaluation: LedgerEvaluation) => {
    const newReceipt: SavedReceipt = {
      id: `${evaluation.receiptCode}-${Date.now()}`,
      recordedAt: new Date().toISOString(),
      actorName: ledgerInput.actorName || 'Unspecified Actor',
      actionTitle: ledgerInput.actionTitle || 'Untitled Action',
      evaluation,
    };
    setReceipts((prev) => [newReceipt, ...prev].slice(0, 50));
  };

  const ledgerContextSummary = useMemo(
    () =>
      [
        `Action: ${ledgerInput.actionTitle} (${ledgerInput.actorName})`,
        `Compliance passed: ${ledgerInput.compliancePassed}`,
        `Requested spend: $${ledgerInput.requestedSpend} vs Pocket Guard ceiling: $${ledgerInput.pocketGuardCeiling}`,
        `Claimed result: ${ledgerInput.claimedResult}, Proof status: ${ledgerInput.proofStatus}`,
        `Payment attached: $${ledgerInput.paymentContribution}`,
        `Verified value: $${ledgerInput.verifiedValue}, Sustenance cost: $${ledgerInput.sustenanceCost}`,
        `Target community problem: ${ledgerInput.communityProblemTarget}`,
        `Closure Diamonds requested: ${ledgerInput.closureDiamondsRequested} (autoMint=${ledgerInput.autoMint}, autoSettle=${ledgerInput.autoSettle})`,
      ].join('\n'),
    [ledgerInput]
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#060607] text-[#F2F0EB]">
      <TopNav
        activeView={activeView}
        onSelectView={setActiveView}
        onPlayFilm={handlePlayFromHeader}
      />

      <main className="flex-1">
        {activeView === 'film' && (
          <FilmStage
            currentTime={currentTime}
            isPlaying={isPlaying}
            onTimeChange={(seconds) =>
              setCurrentTime(Math.max(0, Math.min(FILM_DURATION_SECONDS, seconds)))
            }
            onTogglePlay={() => {
              if (!isPlaying && currentTime >= FILM_DURATION_SECONDS) {
                setCurrentTime(0);
              }
              setIsPlaying((prev) => !prev);
            }}
            onSetPlaying={setIsPlaying}
            onOpenArchitecture={() => setActiveView('architecture')}
            onOpenManuscript={() => setActiveView('manuscript')}
          />
        )}

        {activeView === 'architecture' && (
          <ArchitecturePipeline
            input={ledgerInput}
            onInputChange={setLedgerInput}
            receipts={receipts}
            onRecordReceipt={handleRecordReceipt}
            onClearReceipts={() => setReceipts([])}
            onSendToAudit={() => setActiveView('studio')}
          />
        )}

        {activeView === 'manuscript' && (
          <ManuscriptView onJumpToTime={handleJumpToTime} />
        )}

        {activeView === 'studio' && (
          <ProductionStudio ledgerContextSummary={ledgerContextSummary} />
        )}
      </main>

      <footer className="mt-12 border-t border-[#1D1D23] bg-[#060607]">
        <div className="mx-auto flex max-w-[1360px] flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-[#737069] sm:flex-row sm:items-center sm:px-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-display text-sm text-[#C9D1D9]">DiamondKeep Ledger</span>
            <span aria-hidden="true">·</span>
            <span>Built on Principle. Governed by Proof. Accountable to Value.</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveView('film')}
              className="cursor-pointer transition-colors hover:text-[#F2F0EB]"
            >
              Film
            </button>
            <button
              type="button"
              onClick={() => setActiveView('architecture')}
              className="cursor-pointer transition-colors hover:text-[#F2F0EB]"
            >
              Architecture
            </button>
            <button
              type="button"
              onClick={() => setActiveView('manuscript')}
              className="cursor-pointer transition-colors hover:text-[#F2F0EB]"
            >
              Manuscript
            </button>
            <button
              type="button"
              onClick={() => setActiveView('studio')}
              className="cursor-pointer transition-colors hover:text-[#F2F0EB]"
            >
              Studio
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
src/core/ledgerRules.ts
Ts
/**
 * Pure deterministic engine for DiamondKeep Ledger's seven-stage
 * evidence-gated economic architecture.
 *
 * Core invariants:
 * - MONEY ≠ PROOF (0% Pay-to-Win)
 * - MINT_ELIGIBLE ≠ MINTED ≠ SETTLED
 * - 10,000,000 ◈ GENESIS CAP
 * - VERIFIED VALUE − SUSTENANCE COST = NET ECONOMIC YIELD
 */

export const GENESIS_CAP = 10_000_000;
export const FILM_DURATION_SECONDS = 175; // 2:55

export type EvidenceState = 'PASS' | 'LIED' | 'BLOCKED' | 'REVIEW';
export type MintLifecycleState =
  | 'NONE'
  | 'MINT_ELIGIBLE'
  | 'MINTED'
  | 'SETTLED';

export type ClaimedResult = 'PASS' | 'PARTIAL' | 'OPEN';
export type ProofStatus = 'VERIFIED' | 'FABRICATED' | 'MISSING' | 'AMBIGUOUS';

export interface LedgerInput {
  actionTitle: string;
  actorName: string;
  compliancePassed: boolean;
  requestedSpend: number;
  pocketGuardCeiling: number;
  claimedResult: ClaimedResult;
  proofStatus: ProofStatus;
  paymentContribution: number;
  verifiedValue: number;
  sustenanceCost: number;
  communityProblemTarget: string;
  alreadyMinted: number;
  closureDiamondsRequested: number;
  autoMint: boolean;
  autoSettle: boolean;
}

export interface StageOutcome {
  number: string;
  key: string;
  label: string;
  status: EvidenceState | 'COMPLETE' | 'SKIPPED';
  summary: string;
  detail: string;
}

export interface LedgerEvaluation {
  verdict: EvidenceState;
  mintState: MintLifecycleState;
  netEconomicYield: number;
  isExtractiveDeficit: boolean;
  closureDiamondsIssued: number;
  remainingGenesisCap: number;
  paymentPurchasedProof: false;
  routedProblem: string | null;
  stages: StageOutcome[];
  receiptCode: string;
  principleNotes: string[];
}

export interface ScenarioPreset {
  id: string;
  label: string;
  description: string;
  input: LedgerInput;
}

export const DEFAULT_ALREADY_MINTED = 142_800;

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'verified-closure',
    label: 'Verified Closure',
    description:
      'Compliant request within ceiling, genuine evidence receipt, positive net economic yield.',
    input: {
      actionTitle: 'Cold-Chain Sensor Calibration',
      actorName: 'Field Unit North-04',
      compliancePassed: true,
      requestedSpend: 420,
      pocketGuardCeiling: 600,
      claimedResult: 'PASS',
      proofStatus: 'VERIFIED',
      paymentContribution: 420,
      verifiedValue: 1850,
      sustenanceCost: 420,
      communityProblemTarget: 'Clinic Refrigeration Drift #219',
      alreadyMinted: DEFAULT_ALREADY_MINTED,
      closureDiamondsRequested: 120,
      autoMint: true,
      autoSettle: true,
    },
  },
  {
    id: 'fabricated-pass',
    label: 'Fabricated PASS',
    description:
      'Quota closure attempts to claim PASS with fabricated evidence despite high payment offered.',
    input: {
      actionTitle: 'Quarterly Audit Sign-Off',
      actorName: 'Vendor Desk East',
      compliancePassed: true,
      requestedSpend: 350,
      pocketGuardCeiling: 800,
      claimedResult: 'PASS',
      proofStatus: 'FABRICATED',
      paymentContribution: 25000,
      verifiedValue: 0,
      sustenanceCost: 350,
      communityProblemTarget: 'Bridge Load Inspection #088',
      alreadyMinted: DEFAULT_ALREADY_MINTED,
      closureDiamondsRequested: 500,
      autoMint: true,
      autoSettle: true,
    },
  },
  {
    id: 'ceiling-blocked',
    label: 'Ceiling Breach',
    description:
      'Request passes compliance but exceeds the Pocket Guard spending ceiling.',
    input: {
      actionTitle: 'Emergency Fleet Dispatch',
      actorName: 'Operations Hub South',
      compliancePassed: true,
      requestedSpend: 1450,
      pocketGuardCeiling: 900,
      claimedResult: 'PASS',
      proofStatus: 'VERIFIED',
      paymentContribution: 1450,
      verifiedValue: 2200,
      sustenanceCost: 1450,
      communityProblemTarget: 'Rural Supply Bottleneck #304',
      alreadyMinted: DEFAULT_ALREADY_MINTED,
      closureDiamondsRequested: 150,
      autoMint: true,
      autoSettle: false,
    },
  },
  {
    id: 'extractive-deficit',
    label: 'Extractive Deficit',
    description:
      'Evidence passes, yet sustenance cost exceeds verified value — the ledger discloses the loss.',
    input: {
      actionTitle: 'Manual Archive Re-Indexing',
      actorName: 'Ledger Steward 09',
      compliancePassed: true,
      requestedSpend: 780,
      pocketGuardCeiling: 1000,
      claimedResult: 'PASS',
      proofStatus: 'VERIFIED',
      paymentContribution: 780,
      verifiedValue: 410,
      sustenanceCost: 780,
      communityProblemTarget: 'Municipal Deed Recovery #112',
      alreadyMinted: DEFAULT_ALREADY_MINTED,
      closureDiamondsRequested: 40,
      autoMint: false,
      autoSettle: false,
    },
  },
  {
    id: 'ambiguous-review',
    label: 'Ambiguous Proof',
    description:
      'Incomplete telemetry leaves proof status ambiguous and routes the claim to manual review.',
    input: {
      actionTitle: 'Water Filtration Membrane Swap',
      actorName: 'Civic Works West',
      compliancePassed: true,
      requestedSpend: 310,
      pocketGuardCeiling: 500,
      claimedResult: 'PASS',
      proofStatus: 'AMBIGUOUS',
      paymentContribution: 310,
      verifiedValue: 960,
      sustenanceCost: 310,
      communityProblemTarget: 'District Well Turbidity #405',
      alreadyMinted: DEFAULT_ALREADY_MINTED,
      closureDiamondsRequested: 85,
      autoMint: true,
      autoSettle: true,
    },
  },
];

function sanitizeMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value * 100) / 100);
}

function deterministicReceipt(input: LedgerInput, verdict: EvidenceState): string {
  const raw = `${input.actionTitle}|${input.actorName}|${verdict}|${input.verifiedValue}|${input.sustenanceCost}|${input.proofStatus}`;
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return `DK-${verdict}-${hex}`;
}

export function evaluateLedgerCase(rawInput: LedgerInput): LedgerEvaluation {
  const input: LedgerInput = {
    ...rawInput,
    requestedSpend: sanitizeMoney(rawInput.requestedSpend),
    pocketGuardCeiling: sanitizeMoney(rawInput.pocketGuardCeiling),
    paymentContribution: sanitizeMoney(rawInput.paymentContribution),
    verifiedValue: sanitizeMoney(rawInput.verifiedValue),
    sustenanceCost: sanitizeMoney(rawInput.sustenanceCost),
    alreadyMinted: Math.min(GENESIS_CAP, Math.max(0, Math.floor(rawInput.alreadyMinted || 0))),
    closureDiamondsRequested: Math.max(0, Math.floor(rawInput.closureDiamondsRequested || 0)),
  };

  const netEconomicYield = Math.round((input.verifiedValue - input.sustenanceCost) * 100) / 100;
  const isExtractiveDeficit = netEconomicYield < 0;
  const principleNotes: string[] = [];

  const stages: StageOutcome[] = [
    {
      number: '01',
      key: 'user_action',
      label: 'USER ACTION',
      status: 'COMPLETE',
      summary: `${input.actorName || 'Actor'} submitted "${input.actionTitle || 'Untitled Action'}"`,
      detail: `Claimed result: ${input.claimedResult} · Requested diamonds: ${formatDiamonds(input.closureDiamondsRequested)}`,
    },
  ];

  // Stage 02: Compliance
  if (!input.compliancePassed) {
    principleNotes.push('Compliance rejected before execution. No downstream proof or minting proceeds.');
    stages.push(
      {
        number: '02',
        key: 'compliance',
        label: 'COMPLIANCE',
        status: 'BLOCKED',
        summary: 'Failed mandatory compliance gate',
        detail: 'Every request faces compliance before spend or proof evaluation.',
      },
      ...skippedStagesFrom(3)
    );
    return {
      verdict: 'BLOCKED',
      mintState: 'NONE',
      netEconomicYield: -input.sustenanceCost,
      isExtractiveDeficit: input.sustenanceCost > 0,
      closureDiamondsIssued: 0,
      remainingGenesisCap: GENESIS_CAP - input.alreadyMinted,
      paymentPurchasedProof: false,
      routedProblem: null,
      stages,
      receiptCode: deterministicReceipt(input, 'BLOCKED'),
      principleNotes,
    };
  }

  stages.push({
    number: '02',
    key: 'compliance',
    label: 'COMPLIANCE',
    status: 'PASS',
    summary: 'Rule compliance cleared',
    detail: 'Proceeding to Pocket Guard spending ceiling check.',
  });

  // Stage 03: Pocket Guard
  if (input.requestedSpend > input.pocketGuardCeiling) {
    principleNotes.push(
      `Spend (${formatCurrency(input.requestedSpend)}) exceeded ceiling (${formatCurrency(input.pocketGuardCeiling)}).`
    );
    stages.push(
      {
        number: '03',
        key: 'pocket_guard',
        label: 'POCKET GUARD',
        status: 'BLOCKED',
        summary: 'Spending ceiling breached',
        detail: `Requested ${formatCurrency(input.requestedSpend)} exceeds ${formatCurrency(input.pocketGuardCeiling)} limit.`,
      },
      ...skippedStagesFrom(4)
    );
    return {
      verdict: 'BLOCKED',
      mintState: 'NONE',
      netEconomicYield: -input.sustenanceCost,
      isExtractiveDeficit: input.sustenanceCost > 0,
      closureDiamondsIssued: 0,
      remainingGenesisCap: GENESIS_CAP - input.alreadyMinted,
      paymentPurchasedProof: false,
      routedProblem: null,
      stages,
      receiptCode: deterministicReceipt(input, 'BLOCKED'),
      principleNotes,
    };
  }

  stages.push({
    number: '03',
    key: 'pocket_guard',
    label: 'POCKET GUARD',
    status: 'PASS',
    summary: 'Within spending ceiling',
    detail: `${formatCurrency(input.requestedSpend)} ≤ ${formatCurrency(input.pocketGuardCeiling)} authorized limit.`,
  });

  // Stage 04: Proof Check
  let verdict: EvidenceState = 'PASS';
  if (input.claimedResult === 'PASS' && input.proofStatus === 'FABRICATED') {
    verdict = 'LIED';
    principleNotes.push('MONEY ≠ PROOF: Fabricated PASS rejected regardless of payment attached.');
    principleNotes.push('Honor is the gate. No false quota is ever closed with a lie.');
  } else if (input.proofStatus === 'FABRICATED') {
    verdict = 'LIED';
    principleNotes.push('Evidence integrity violation detected; record marked LIED.');
  } else if (input.proofStatus === 'MISSING' || input.proofStatus === 'AMBIGUOUS') {
    verdict = 'REVIEW';
    principleNotes.push('Evidence is incomplete or ambiguous; routed to independent review before minting.');
  } else if (input.claimedResult !== 'PASS') {
    verdict = 'REVIEW';
    principleNotes.push('Work remains open or partial; Closure Diamond withheld until full PASS.');
  }

  stages.push({
    number: '04',
    key: 'proof_check',
    label: 'PROOF CHECK',
    status: verdict,
    summary:
      verdict === 'PASS'
        ? 'Independent evidence verified'
        : verdict === 'LIED'
        ? 'Fabricated evidence rejected'
        : 'Held for independent evidence review',
    detail:
      verdict === 'LIED'
        ? `Claimed ${input.claimedResult} against FABRICATED proof. Payment (${formatCurrency(input.paymentContribution)}) cannot override verdict.`
        : `Claimed ${input.claimedResult} with ${input.proofStatus} evidence status.`,
  });

  if (verdict !== 'PASS') {
    stages.push(
      {
        number: '05',
        key: 'payment_coupler',
        label: 'PAYMENT COUPLER',
        status: 'BLOCKED',
        summary: 'Sustenance decoupled from minting',
        detail: `Payment (${formatCurrency(input.paymentContribution)}) sustains machinery only. 0% Pay-to-Win enforced.`,
      },
      {
        number: '06',
        key: 'community_route',
        label: 'COMMUNITY ROUTE',
        status: 'SKIPPED',
        summary: 'No Closure Diamond routed',
        detail: 'Only verified evidence receipts route value toward open community problems.',
      },
      {
        number: '07',
        key: 'settled_yield',
        label: 'SETTLED & NET YIELD',
        status: isExtractiveDeficit ? 'REVIEW' : verdict,
        summary: `Net Economic Yield: ${formatCurrency(netEconomicYield)}`,
        detail: isExtractiveDeficit
          ? 'Extractive deficit disclosed honestly. Concealed cost is prohibited.'
          : 'Unverified work remains unminted and unsettled.',
      }
    );

    return {
      verdict,
      mintState: 'NONE',
      netEconomicYield,
      isExtractiveDeficit,
      closureDiamondsIssued: 0,
      remainingGenesisCap: GENESIS_CAP - input.alreadyMinted,
      paymentPurchasedProof: false,
      routedProblem: null,
      stages,
      receiptCode: deterministicReceipt(input, verdict),
      principleNotes,
    };
  }

  // Stage 05: Payment Coupler (PASS only)
  const capRemaining = GENESIS_CAP - input.alreadyMinted;
  const cappedDiamonds = Math.min(input.closureDiamondsRequested, capRemaining);

  if (input.closureDiamondsRequested > capRemaining) {
    principleNotes.push(
      `Genesis Cap enforced: issuance clamped to ${formatDiamonds(capRemaining)} remaining.`
    );
  }
  if (input.paymentContribution > input.sustenanceCost) {
    principleNotes.push(
      'Surplus payment sustains operations and never increases Closure Diamond entitlement.'
    );
  }

  stages.push({
    number: '05',
    key: 'payment_coupler',
    label: 'PAYMENT COUPLER',
    status: 'PASS',
    summary: 'Sustenance coupled without purchasing proof',
    detail: `Sustenance ${formatCurrency(input.sustenanceCost)} · Payment ${formatCurrency(input.paymentContribution)} · 0% Pay-to-Win.`,
  });

  // Determine mint lifecycle: MINT_ELIGIBLE ≠ MINTED ≠ SETTLED
  let mintState: MintLifecycleState = 'MINT_ELIGIBLE';
  let closureDiamondsIssued = 0;

  if (input.autoMint && cappedDiamonds > 0) {
    mintState = 'MINTED';
    closureDiamondsIssued = cappedDiamonds;
    if (input.autoSettle) {
      mintState = 'SETTLED';
    }
  } else {
    principleNotes.push('MINT_ELIGIBLE ≠ MINTED ≠ SETTLED: receipt awaits explicit minting.');
  }

  if (isExtractiveDeficit) {
    principleNotes.push(
      `Extractive deficit disclosed: ${formatCurrency(input.verifiedValue)} − ${formatCurrency(input.sustenanceCost)} = ${formatCurrency(netEconomicYield)}.`
    );
  }

  // Stage 06: Community Route
  const routedProblem = input.communityProblemTarget.trim() || 'Open Community Queue';
  stages.push({
    number: '06',
    key: 'community_route',
    label: 'COMMUNITY ROUTE',
    status: 'PASS',
    summary: `Routed to ${routedProblem}`,
    detail:
      mintState === 'MINT_ELIGIBLE'
        ? `Eligible receipt (${formatDiamonds(cappedDiamonds)}) queued toward next open problem.`
        : `Closure Diamond (${formatDiamonds(closureDiamondsIssued)}) directed to close what remains broken.`,
  });

  // Stage 07: Settled & Net Yield
  stages.push({
    number: '07',
    key: 'settled_yield',
    label: 'SETTLED & NET YIELD',
    status: isExtractiveDeficit ? 'REVIEW' : mintState === 'SETTLED' ? 'PASS' : 'COMPLETE',
    summary: `${mintState} · Net Yield ${formatCurrency(netEconomicYield)}`,
    detail: `${formatCurrency(input.verifiedValue)} − ${formatCurrency(input.sustenanceCost)} = ${formatCurrency(netEconomicYield)}${isExtractiveDeficit ? ' (Extractive Deficit)' : ''}`,
  });

  return {
    verdict: 'PASS',
    mintState,
    netEconomicYield,
    isExtractiveDeficit,
    closureDiamondsIssued,
    remainingGenesisCap: capRemaining - closureDiamondsIssued,
    paymentPurchasedProof: false,
    routedProblem,
    stages,
    receiptCode: deterministicReceipt(input, 'PASS'),
    principleNotes,
  };
}

function skippedStagesFrom(startNumber: number): StageOutcome[] {
  const templates: Array<{ number: string; key: string; label: string }> = [
    { number: '03', key: 'pocket_guard', label: 'POCKET GUARD' },
    { number: '04', key: 'proof_check', label: 'PROOF CHECK' },
    { number: '05', key: 'payment_coupler', label: 'PAYMENT COUPLER' },
    { number: '06', key: 'community_route', label: 'COMMUNITY ROUTE' },
    { number: '07', key: 'settled_yield', label: 'SETTLED & NET YIELD' },
  ];
  return templates
    .filter((t) => Number(t.number) >= startNumber)
    .map((t) => ({
      number: t.number,
      key: t.key,
      label: t.label,
      status: 'SKIPPED',
      summary: 'Halted by upstream gate',
      detail: 'Downstream stages do not execute after a BLOCKED gate.',
    }));
}

export function formatTimecode(totalSeconds: number): string {
  const clamped = Math.max(0, Math.min(FILM_DURATION_SECONDS, Math.floor(totalSeconds)));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatCurrency(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `−$${formatted}` : `$${formatted}`;
}

export function formatDiamonds(count: number): string {
  return `${Math.max(0, Math.floor(count)).toLocaleString('en-US')} ◈`;
}

export function calculateGenesisProgress(alreadyMinted: number): number {
  const clamped = Math.max(0, Math.min(GENESIS_CAP, alreadyMinted));
  return Math.round((clamped / GENESIS_CAP) * 10000) / 100;
}

export function validateVideoPrompt(
  prompt: string,
  aspectRatio: string,
  duration: string,
  resolution: string
): { valid: boolean; error?: string } {
  const trimmed = prompt.trim();
  if (!trimmed || trimmed.length < 10) {
    return { valid: false, error: 'Prompt must be at least 10 characters long.' };
  }
  if (trimmed.length > 2000) {
    return { valid: false, error: 'Prompt must be 2,000 characters or fewer.' };
  }
  if (aspectRatio !== '16:9' && aspectRatio !== '9:16') {
    return { valid: false, error: 'Aspect ratio must be 16:9 or 9:16.' };
  }
  const durMatch = /^([3-9]|1[0-5])s$/.test(duration);
  if (!durMatch) {
    return { valid: false, error: 'Duration must be between 3s and 15s.' };
  }
  if (!['360p', '720p', '1080p', '4k'].includes(resolution)) {
    return { valid: false, error: 'Resolution must be 360p, 720p, 1080p, or 4k.' };
  }
  return { valid: true };
}
src/core/ledgerRules.test.ts
Ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GENESIS_CAP,
  SCENARIO_PRESETS,
  calculateGenesisProgress,
  evaluateLedgerCase,
  formatCurrency,
  formatTimecode,
  validateVideoPrompt,
} from './ledgerRules';

test('verified closure passes all 7 stages and settles positive yield', () => {
  const preset = SCENARIO_PRESETS.find((p) => p.id === 'verified-closure')!;
  const result = evaluateLedgerCase(preset.input);

  assert.equal(result.verdict, 'PASS');
  assert.equal(result.mintState, 'SETTLED');
  assert.equal(result.netEconomicYield, 1430);
  assert.equal(result.isExtractiveDeficit, false);
  assert.equal(result.closureDiamondsIssued, 120);
  assert.equal(result.paymentPurchasedProof, false);
  assert.equal(result.stages.length, 7);
});

test('fabricated PASS is rejected as LIED regardless of payment amount (MONEY ≠ PROOF)', () => {
  const preset = SCENARIO_PRESETS.find((p) => p.id === 'fabricated-pass')!;
  const result = evaluateLedgerCase({
    ...preset.input,
    paymentContribution: 999_999_999,
  });

  assert.equal(result.verdict, 'LIED');
  assert.equal(result.mintState, 'NONE');
  assert.equal(result.closureDiamondsIssued, 0);
  assert.equal(result.paymentPurchasedProof, false);
  assert.equal(result.routedProblem, null);
  assert.equal(result.stages.find((s) => s.key === 'proof_check')?.status, 'LIED');
  assert.equal(result.stages.find((s) => s.key === 'payment_coupler')?.status, 'BLOCKED');
});

test('pocket guard blocks spend above ceiling before proof check runs', () => {
  const preset = SCENARIO_PRESETS.find((p) => p.id === 'ceiling-blocked')!;
  const result = evaluateLedgerCase(preset.input);

  assert.equal(result.verdict, 'BLOCKED');
  assert.equal(result.stages.find((s) => s.key === 'pocket_guard')?.status, 'BLOCKED');
  assert.equal(result.stages.find((s) => s.key === 'proof_check')?.status, 'SKIPPED');
  assert.equal(result.closureDiamondsIssued, 0);
});

test('compliance failure halts pipeline at stage 02', () => {
  const base = SCENARIO_PRESETS[0].input;
  const result = evaluateLedgerCase({ ...base, compliancePassed: false });

  assert.equal(result.verdict, 'BLOCKED');
  assert.equal(result.stages.find((s) => s.key === 'compliance')?.status, 'BLOCKED');
  assert.equal(result.stages.find((s) => s.key === 'pocket_guard')?.status, 'SKIPPED');
});

test('extractive deficit is disclosed transparently when sustenance exceeds verified value', () => {
  const preset = SCENARIO_PRESETS.find((p) => p.id === 'extractive-deficit')!;
  const result = evaluateLedgerCase(preset.input);

  assert.equal(result.verdict, 'PASS');
  assert.equal(result.mintState, 'MINT_ELIGIBLE');
  assert.equal(result.closureDiamondsIssued, 0);
  assert.equal(result.netEconomicYield, -370);
  assert.equal(result.isExtractiveDeficit, true);
  assert.equal(formatCurrency(result.netEconomicYield), '−$370');
});

test('ambiguous proof yields REVIEW and blocks automatic minting', () => {
  const preset = SCENARIO_PRESETS.find((p) => p.id === 'ambiguous-review')!;
  const result = evaluateLedgerCase(preset.input);

  assert.equal(result.verdict, 'REVIEW');
  assert.equal(result.mintState, 'NONE');
  assert.equal(result.closureDiamondsIssued, 0);
});

test('Genesis cap strictly clamps issuance at 10,000,000 diamonds', () => {
  const base = SCENARIO_PRESETS[0].input;
  const result = evaluateLedgerCase({
    ...base,
    alreadyMinted: GENESIS_CAP - 25,
    closureDiamondsRequested: 500,
    autoMint: true,
    autoSettle: true,
  });

  assert.equal(result.closureDiamondsIssued, 25);
  assert.equal(result.remainingGenesisCap, 0);
  assert.equal(calculateGenesisProgress(GENESIS_CAP), 100);
});

test('timecode formatter and video prompt validator enforce bounds', () => {
  assert.equal(formatTimecode(0), '00:00');
  assert.equal(formatTimecode(22), '00:22');
  assert.equal(formatTimecode(175), '02:55');
  assert.equal(formatTimecode(999), '02:55');

  assert.equal(validateVideoPrompt('short', '16:9', '10s', '720p').valid, false);
  assert.equal(
    validateVideoPrompt('A diamond suspended in pitch darkness with silver rim light.', '4:3', '10s', '720p').valid,
    false
  );
  assert.equal(
    validateVideoPrompt('A diamond suspended in pitch darkness with silver rim light.', '16:9', '10s', '720p').valid,
    true
  );
});
src/audio/soundscape.ts
Ts
/**
 * Minimalist Web Audio synthesizer for the DiamondKeep Ledger documentary score.
 * Avoids fragile external audio hosts while respecting strict silence cues:
 * - Act I (00:00-00:22): Single deep heartbeat.
 * - Act II (00:22-01:04): Low restrained industrial resonance; absolute silence during 00:46-00:51 quote hold.
 * - Act III (01:04-01:44): Drops to silence; faint harmonic on beam of light.
 * - Act IV (01:44-02:02): Measured mechanical pulse.
 * - Act V (02:02-02:37): Precision mechanical percussion build.
 * - Act VI (02:37-02:55): Falls away to silence, ending with one resonant metallic strike.
 */

export class DocumentarySoundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private lastBeatSecond = -1;
  private lastPulseStep = -1;
  private finalStrikePlayed = false;
  private enabled = false;

  public enable(): boolean {
    if (typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.28;
      this.masterGain.connect(this.ctx.destination);

      this.droneOsc = this.ctx.createOscillator();
      this.droneOsc.type = 'sine';
      this.droneOsc.frequency.value = 46;
      this.droneGain = this.ctx.createGain();
      this.droneGain.gain.value = 0;
      this.droneOsc.connect(this.droneGain);
      this.droneGain.connect(this.masterGain);
      this.droneOsc.start();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.enabled = true;
    return true;
  }

  public disable(): void {
    this.enabled = false;
    if (this.droneGain && this.ctx) {
      this.droneGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  public reset(): void {
    this.lastBeatSecond = -1;
    this.lastPulseStep = -1;
    this.finalStrikePlayed = false;
  }

  public update(seconds: number, isPlaying: boolean): void {
    if (!this.enabled || !this.ctx || !this.droneGain || !this.droneOsc || !this.masterGain) {
      return;
    }

    const now = this.ctx.currentTime;
    if (!isPlaying) {
      this.droneGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }

    // Act I: Deep single heartbeat near 00:01
    if (seconds < 22) {
      this.droneGain.gain.setTargetAtTime(0.0, now, 0.25);
      const sec = Math.floor(seconds);
      if (sec === 1 && this.lastBeatSecond !== 1) {
        this.lastBeatSecond = 1;
        this.playHeartbeat(now);
      }
      return;
    }

    // Act II: Low industrial resonance; strict silence during detention quote hold (46–51)
    if (seconds >= 22 && seconds < 64) {
      const inQuoteHold = seconds >= 45.8 && seconds <= 51.2;
      this.droneOsc.frequency.setTargetAtTime(43, now, 0.4);
      this.droneGain.gain.setTargetAtTime(inQuoteHold ? 0 : 0.26, now, inQuoteHold ? 0.15 : 0.6);
      return;
    }

    // Act III: Drops to silence, faint crystalline tone at the beam of light (98–104)
    if (seconds >= 64 && seconds < 104) {
      if (seconds >= 97.5) {
        this.droneOsc.frequency.setTargetAtTime(220, now, 0.8);
        this.droneGain.gain.setTargetAtTime(0.04, now, 0.9);
      } else {
        this.droneGain.gain.setTargetAtTime(0, now, 0.3);
      }
      return;
    }

    // Act IV: Mechanical pulse (1 pulse per second)
    if (seconds >= 104 && seconds < 122) {
      this.droneOsc.frequency.setTargetAtTime(52, now, 0.3);
      this.droneGain.gain.setTargetAtTime(0.14, now, 0.4);
      const step = Math.floor(seconds * 1.5);
      if (step !== this.lastPulseStep) {
        this.lastPulseStep = step;
        this.playMechanicalTick(now, step % 4 === 0 ? 0.14 : 0.06, step % 4 === 0 ? 110 : 190);
      }
      return;
    }

    // Act V: Full rhythmic mechanical build
    if (seconds >= 122 && seconds < 157) {
      this.droneOsc.frequency.setTargetAtTime(55, now, 0.3);
      this.droneGain.gain.setTargetAtTime(0.2, now, 0.4);
      const step = Math.floor(seconds * 2.5);
      if (step !== this.lastPulseStep) {
        this.lastPulseStep = step;
        const accent = step % 4 === 0;
        this.playMechanicalTick(now, accent ? 0.22 : 0.09, accent ? 88 : 260);
      }
      return;
    }

    // Act VI: Abrupt fall away to silence, final resonant metallic strike at 170s
    this.droneGain.gain.setTargetAtTime(0, now, 0.25);
    if (seconds >= 170 && !this.finalStrikePlayed) {
      this.finalStrikePlayed = true;
      this.playMetallicStrike(now);
    }
  }

  private playHeartbeat(time: number): void {
    if (!this.ctx || !this.masterGain) return;
    const hit = (offset: number, peak: number, freq: number) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, time + offset);
      osc.frequency.exponentialRampToValueAtTime(28, time + offset + 0.32);
      gain.gain.setValueAtTime(0.001, time + offset);
      gain.gain.linearRampToValueAtTime(peak, time + offset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, time + offset + 0.42);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(time + offset);
      osc.stop(time + offset + 0.45);
    };
    hit(0, 0.85, 62);
    hit(0.32, 0.52, 54);
  }

  private playMechanicalTick(time: number, gainPeak: number, freq: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.45), time + 0.07);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(gainPeak, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.11);
  }

  private playMetallicStrike(time: number): void {
    if (!this.ctx || !this.masterGain) return;
    const partials = [110, 276, 442, 688];
    partials.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      const peak = idx === 0 ? 0.45 : 0.14 / (idx + 0.5);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(peak, time + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, time + 3.6 - idx * 0.5);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(time);
      osc.stop(time + 3.8);
    });
  }

  public dispose(): void {
    this.enabled = false;
    try {
      this.droneOsc?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore already closed audio context
    }
    this.ctx = null;
    this.droneOsc = null;
    this.droneGain = null;
    this.masterGain = null;
  }
}
src/components/TopNav.tsx
Tsx
import React from 'react';

export type ActiveView = 'film' | 'architecture' | 'manuscript' | 'studio';

interface TopNavProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  onPlayFilm: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveView; label: string }> = [
  { id: 'film', label: 'Film' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'manuscript', label: 'Manuscript' },
  { id: 'studio', label: 'Studio' },
];

export const TopNav: React.FC<TopNavProps> = ({
  activeView,
  onSelectView,
  onPlayFilm,
}) => {
  return (
    <header className="sticky top-0 z-40 border-b border-[#232329] bg-[#060607]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-4 sm:gap-8 sm:px-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onSelectView('film')}
          className="font-display whitespace-nowrap shrink-0 cursor-pointer text-xl font-semibold tracking-wide text-[#F2F0EB] transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#B5945B]"
        >
          DiamondKeep Ledger
        </button>

        {/* Zone 2: 4 single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 md:flex"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`whitespace-nowrap shrink-0 cursor-pointer border-b py-1 text-sm font-medium tracking-[0.01em] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#B5945B] ${
                  isActive
                    ? 'border-[#B5945B] text-[#F2F0EB]'
                    : 'border-transparent text-[#A19D94] hover:border-[#35353E] hover:text-[#F2F0EB]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={onPlayFilm}
            className="whitespace-nowrap shrink-0 cursor-pointer rounded-sm bg-[#F2F0EB] px-4 py-2 text-xs font-semibold tracking-[0.04em] text-[#060607] transition-colors hover:bg-[#D8D4CB] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#B5945B]"
          >
            Play Film
          </button>
        </div>
      </div>

      {/* Compact single-row mobile nav strip (keeps total sticky height <= 15% of 844px) */}
      <nav
        aria-label="Mobile navigation"
        className="flex items-center justify-around border-t border-[#18181D] px-2 py-1.5 md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`whitespace-nowrap shrink-0 cursor-pointer border-b px-2 py-1 text-xs font-medium transition-colors ${
                isActive
                  ? 'border-[#B5945B] text-[#F2F0EB]'
                  : 'border-transparent text-[#A19D94]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
src/components/DiagramGeometry.tsx
Tsx
import React from 'react';
import { PIPELINE_STAGE_TITLES } from '../data/filmScript';

/**
 * Custom architectural inline SVG for Act IV:
 * Crisp diamond lattice geometry transforming into seven aligned structural gate chambers.
 */
export const DiamondToArchitectureSvg: React.FC<{ progress?: number }> = ({
  progress = 1,
}) => {
  const clamped = Math.max(0.15, Math.min(1, progress));
  return (
    <svg
      viewBox="0 0 960 320"
      className="h-auto w-full max-w-4xl"
      role="img"
      aria-label="Diamond facet geometry unfolding into seven aligned ledger gate frames"
    >
      <defs>
        <linearGradient id="dkSteel" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#E4E7EC" stopOpacity="0.88" />
          <stop offset="50%" stopColor="#8E96A0" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#35383E" stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id="dkBrass" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#D6B97E" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#7C6338" stopOpacity="0.35" />
        </linearGradient>
      </defs>

      {/* Subtle architectural baseline */}
      <line x1="40" y1="262" x2="920" y2="262" stroke="#232329" strokeWidth="1" />
      <line x1="40" y1="58" x2="920" y2="58" stroke="#18181D" strokeWidth="1" strokeDasharray="3 6" />

      {/* Source Diamond on Left */}
      <g transform="translate(115 160)">
        <polygon
          points="0,-78 68,0 0,78 -68,0"
          fill="rgba(201,209,217,0.03)"
          stroke="url(#dkSteel)"
          strokeWidth="1.25"
        />
        <polygon
          points="0,-48 40,0 0,48 -40,0"
          fill="none"
          stroke="#C9D1D9"
          strokeOpacity="0.4"
          strokeWidth="0.8"
        />
        <line x1="-68" y1="0" x2="68" y2="0" stroke="#C9D1D9" strokeOpacity="0.35" strokeWidth="0.8" />
        <line x1="0" y1="-78" x2="0" y2="78" stroke="#C9D1D9" strokeOpacity="0.35" strokeWidth="0.8" />
        <line x1="-40" y1="0" x2="0" y2="-78" stroke="#C9D1D9" strokeOpacity="0.22" strokeWidth="0.7" />
        <line x1="40" y1="0" x2="0" y2="78" stroke="#C9D1D9" strokeOpacity="0.22" strokeWidth="0.7" />
        <text
          x="0"
          y="124"
          textAnchor="middle"
          fill="#A19D94"
          fontSize="11"
          fontFamily="IBM Plex Mono, monospace"
          letterSpacing="1.6"
        >
          PRINCIPLE
        </text>
      </g>

      {/* Projection rays connecting diamond to the seven gate frames */}
      <g opacity={0.45 * clamped}>
        <line x1="183" y1="160" x2="262" y2="96" stroke="#C9D1D9" strokeOpacity="0.35" strokeWidth="0.8" />
        <line x1="183" y1="160" x2="262" y2="224" stroke="#C9D1D9" strokeOpacity="0.35" strokeWidth="0.8" />
        <line x1="183" y1="160" x2="870" y2="160" stroke="#B5945B" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="4 6" />
      </g>

      {/* Seven precision structural gate chambers */}
      {PIPELINE_STAGE_TITLES.map((stage, index) => {
        const x = 262 + index * 92;
        const isProofGate = index === 3;
        const isActive = index / 7 <= clamped;
        return (
          <g
            key={stage.number}
            transform={`translate(${x} 92)`}
            opacity={isActive ? 1 : 0.25}
          >
            <rect
              x="0"
              y="0"
              width="66"
              height="136"
              fill={isProofGate ? 'rgba(181,148,91,0.08)' : 'rgba(255,255,255,0.015)'}
              stroke={isProofGate ? 'url(#dkBrass)' : 'url(#dkSteel)'}
              strokeWidth={isProofGate ? 1.4 : 1}
            />
            <line
              x1="10"
              y1="68"
              x2="56"
              y2="68"
              stroke={isProofGate ? '#B5945B' : '#35353E'}
              strokeWidth="0.8"
            />
            <circle
              cx="33"
              cy="68"
              r="3"
              fill={isProofGate ? '#B5945B' : '#C9D1D9'}
              fillOpacity={isProofGate ? 0.95 : 0.45}
            />
            <text
              x="33"
              y="26"
              textAnchor="middle"
              fill={isProofGate ? '#D6B97E' : '#F2F0EB'}
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
            >
              {stage.number}
            </text>
            <text
              x="33"
              y="162"
              textAnchor="middle"
              fill={isProofGate ? '#F2F0EB' : '#A19D94'}
              fontSize="9.5"
              fontFamily="IBM Plex Mono, monospace"
              letterSpacing="0.5"
            >
              {stage.label.split(' ')[0]}
            </text>
            <text
              x="33"
              y="192"
              textAnchor="middle"
              fill="#737069"
              fontSize="8.5"
              fontFamily="Manrope, sans-serif"
            >
              {stage.label.split(' ').slice(1).join(' ') || 'GATE'}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

/**
 * Compact geometric diamond mark for the Genesis identity lockup.
 */
export const DiamondGlyph: React.FC<{ className?: string }> = ({
  className = 'h-12 w-12',
}) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
    <polygon
      points="32,4 58,32 32,60 6,32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
    />
    <polygon
      points="32,14 48,32 32,50 16,32"
      fill="none"
      stroke="currentColor"
      strokeOpacity="0.45"
      strokeWidth="0.9"
    />
    <line x1="6" y1="32" x2="58" y2="32" stroke="currentColor" strokeOpacity="0.35" strokeWidth="0.8" />
    <line x1="32" y1="4" x2="32" y2="60" stroke="currentColor" strokeOpacity="0.35" strokeWidth="0.8" />
  </svg>
);
src/data/filmScript.ts
Ts
export type CueKind = 'vo' | 'visual' | 'sound' | 'music' | 'pause' | 'plate';

export interface ScriptCue {
  id: string;
  start: number;
  end: number;
  kind: CueKind;
  speaker?: string;
  direction?: string;
  text: string;
  lines?: string[];
  /** True when the frame drops to stark pitch darkness (e.g., detention quote hold). */
  blackFrame?: boolean;
  /** Shows the interactive 7-stage pipeline animation on screen. */
  showPipeline?: boolean;
  /** Shows the Act IV crystal-to-gate architecture diagram. */
  showArchitecture?: boolean;
  /** Shows evidence verdict states (PASS / LIED / BLOCKED / REVIEW). */
  showVerdicts?: boolean;
  /** Shows the final Genesis lockup identity. */
  showIdentityLockup?: boolean;
}

export interface FilmAct {
  id: string;
  roman: string;
  title: string;
  timeLabel: string;
  start: number;
  end: number;
  /** Exact generated asset URL or null when rendered purely in pitch obsidian / inline SVG */
  imageUrl: string | null;
  imageAlt: string;
  videoPrompt: string;
  soundCue: string;
  onScreenPlate: string[];
  cues: ScriptCue[];
}

export const ACT_IMAGES = {
  act1: '/src/assets/images/act1_diamond_void_1797731141480.jpg',
  act2: '/src/assets/images/act2_silence_corridor_1797731142430.jpg',
  act3: '/src/assets/images/act3_diamond_beam_1797731144970.jpg',
  act6: '/src/assets/images/act6_genesis_emblem_1797731145128.jpg',
} as const;

export const FILM_ACTS: FilmAct[] = [
  {
    id: 'act-1',
    roman: 'ACT I',
    title: 'ALREADY DIAMOND',
    timeLabel: '00:00–00:22',
    start: 0,
    end: 22,
    imageUrl: ACT_IMAGES.act1,
    imageAlt: 'A colorless diamond suspended in near-total obsidian darkness revealing pure internal structure.',
    soundCue: 'Absolute silence. One deep heartbeat.',
    onScreenPlate: [
      'ALREADY DIAMOND.',
      'NOT SEARCHING FOR WORTH. NOT SEEKING PERMISSION. NOT FOR SALE.',
    ],
    videoPrompt:
      'Ultra-minimalist 35mm documentary shot of a single colorless diamond suspended in pitch-black darkness. Zero glitter, zero gold, zero rainbow sparkle. Only faint cool silver edge light tracing its internal geometric structure. Slow imperceptible push-in, fine monochrome grain, solemn silence.',
    cues: [
      {
        id: 'a1-open',
        start: 0,
        end: 3,
        kind: 'sound',
        blackFrame: true,
        direction: 'BLACK SCREEN · SOUND',
        text: 'Absolute silence. One deep heartbeat.',
      },
      {
        id: 'a1-vo-1',
        start: 3,
        end: 7,
        kind: 'vo',
        speaker: 'FOUNDER — V.O.',
        direction: 'A diamond in near-total darkness. No glitter. No gold. Structure only.',
        text: '“A man never digs for gold when he’s already diamond.”',
      },
      {
        id: 'a1-vo-2',
        start: 7,
        end: 10,
        kind: 'vo',
        speaker: 'FOUNDER — V.O.',
        text: '“I wasn’t chasing somebody else’s definition of success. I had built my own.”',
      },
      {
        id: 'a1-vo-3',
        start: 10,
        end: 16,
        kind: 'vo',
        speaker: 'FOUNDER — V.O.',
        text: '“I had competed at the global top of performance-based corporate scorecards. My results earned a six-digit paycheck. A career. A future. A life. A woman I loved. Everything I had worked to build — and everything I intended to return to.”',
      },
      {
        id: 'a1-vo-4',
        start: 16,
        end: 18.5,
        kind: 'vo',
        speaker: 'FOUNDER — V.O.',
        direction: 'Performance figures, professional history, the movement of a working life. Dissolve.',
        text: '“I knew what I was worth.”',
      },
      {
        id: 'a1-plate',
        start: 18.5,
        end: 22,
        kind: 'plate',
        text: 'ALREADY DIAMOND.',
        lines: ['NOT SEARCHING FOR WORTH. NOT SEEKING PERMISSION. NOT FOR SALE.'],
      },
    ],
  },
  {
    id: 'act-2',
    roman: 'ACT II',
    title: 'THE PRICE',
    timeLabel: '00:22–01:04',
    start: 22,
    end: 64,
    imageUrl: ACT_IMAGES.act2,
    imageAlt: 'Stark dark brutalist concrete threshold lit by one thin vertical slit of muted daylight.',
    soundCue: 'Low industrial resonance. Restrained, ominous.',
    onScreenPlate: [
      'EVERYTHING TO LOSE.',
      'ONE WORD TO KEEP.',
      'NOT ONE NAME.',
      'NOT ONE BETRAYAL.',
    ],
    videoPrompt:
      'Stark documentary architectural shot looking down an empty dark brutalist concrete corridor, a single narrow slit of muted gray light across raw stone floor. Static camera, heavy stillness, no people, no violence, restrained charcoal monochrome grading, subtle 35mm film grain.',
    cues: [
      {
        id: 'a2-vo-1',
        start: 22,
        end: 29,
        kind: 'vo',
        speaker: 'FOUNDER',
        direction: 'Low industrial resonance. Restrained, ominous.',
        text: '“I went to help my sister and her two children. I became collateral in circumstances I had nothing to do with. I endured real torture.”',
      },
      {
        id: 'a2-vo-2',
        start: 29,
        end: 34,
        kind: 'vo',
        speaker: 'FOUNDER (flat, quiet)',
        blackFrame: true,
        direction: 'Complete darkness. No reenactment. Hold.',
        text: '“I did not flinch.”',
      },
      {
        id: 'a2-vo-3',
        start: 34,
        end: 42,
        kind: 'vo',
        speaker: 'FOUNDER',
        blackFrame: true,
        text: '“The others screamed. They pleaded for it to stop. I don’t remember hearing their voices — my mind was in deep silence, calculating the entire accounting of a life. You know the state. When you’re at death’s door.”',
      },
      {
        id: 'a2-vo-4',
        start: 42,
        end: 46,
        kind: 'vo',
        speaker: 'FOUNDER',
        blackFrame: true,
        text: '“The witnesses in that detention center know the score. The authority who did it knows the score. It was my fellow detainees who recounted what they overheard one of them say:”',
      },
      {
        id: 'a2-quote',
        start: 46,
        end: 51,
        kind: 'plate',
        blackFrame: true,
        direction: 'Black. Typed, no ornament. Hold. Do not score it.',
        text: '“Can’t he even pretend he’s in pain? This is no fun at all.”',
      },
      {
        id: 'a2-vo-5',
        start: 51,
        end: 55,
        kind: 'vo',
        speaker: 'FOUNDER',
        blackFrame: true,
        text: '“And then came the offer. Give them a name. Put somebody else in your place. Walk away.”',
      },
      {
        id: 'a2-vo-6',
        start: 55,
        end: 60.5,
        kind: 'vo',
        speaker: 'FOUNDER',
        text: '“I understood the price of refusing. My career. My CV. My livelihood. My freedom. My future. The life I loved. I could have traded somebody else’s innocence for my own escape. I didn’t. Not one name. I served over a year in jail. I lost what I had spent years building. But I did not surrender another human being to save it.”',
      },
      {
        id: 'a2-plate',
        start: 60.5,
        end: 64,
        kind: 'plate',
        text: 'EVERYTHING TO LOSE.',
        lines: ['ONE WORD TO KEEP.', 'NOT ONE NAME.', 'NOT ONE BETRAYAL.'],
      },
    ],
  },
  {
    id: 'act-3',
    roman: 'ACT III',
    title: 'THE PHILOSOPHY',
    timeLabel: '01:04–01:44',
    start: 64,
    end: 104,
    imageUrl: ACT_IMAGES.act3,
    imageAlt: 'Macro photograph of a colorless emerald-cut diamond struck by one narrow diagonal silver beam of light.',
    soundCue: 'Drops to silence.',
    onScreenPlate: [
      'THE SWEETEST OF BENEFITS ARE RELISHED NOT BY THOSE WHO HAVE NEVER ONCE LOST, BUT BY THOSE WHO HAVE WILLFULLY PAID THE BITTEREST OF COSTS.',
    ],
    videoPrompt:
      'Macro cinema shot of a heavy colorless emerald-cut diamond resting in absolute blackness as one razor-narrow beam of pale silver light slowly rotates across its deep interior planes. No glitter, no gold, no lens flare. Museum monograph stillness and depth.',
    cues: [
      {
        id: 'a3-vo-1',
        start: 64,
        end: 72,
        kind: 'vo',
        speaker: 'FOUNDER',
        direction: 'Music drops to silence. Facets emerge slowly — depth, not brilliance.',
        text: '“That’s what principle means. When you give your word, you stand behind it. Not until the price becomes inconvenient. Not until everything you love is placed on the other side of the decision. Not until surrender becomes the easier way out.”',
      },
      {
        id: 'a3-vo-2',
        start: 72,
        end: 76.5,
        kind: 'vo',
        speaker: 'FOUNDER (matter-of-fact)',
        text: '“You give your word, and you accept the cost of keeping it. Even death.”',
      },
      {
        id: 'a3-vo-3',
        start: 76.5,
        end: 82,
        kind: 'vo',
        speaker: 'FOUNDER (fact, not declaration)',
        text: '“The only loyalty is to the truth’s purposeful function. I never break them for nothing. And nobody — not even for me.”',
      },
      {
        id: 'a3-vo-4',
        start: 82,
        end: 91,
        kind: 'vo',
        speaker: 'FOUNDER (slower, each line given its own breath)',
        text: '“The purpose-driven life, well lived, is to exhaust every breath of it to honor that purpose. Truth is the only loyalty. Purpose gives that loyalty direction. Every breath is an opportunity to honor it. When the cost of honoring the purpose consumes the life available to serve it — the purpose has not been surrendered. Its service has reached its graceful terminus.”',
      },
      {
        id: 'a3-vo-5',
        start: 91,
        end: 98,
        kind: 'vo',
        speaker: 'FOUNDER — V.O. (reading back his own ledger)',
        text: '“The sweetest of benefits... are relished not by those who have never once lost... but by those who have willfully paid the bitterest of costs.”',
      },
      {
        id: 'a3-plate',
        start: 98,
        end: 104,
        kind: 'plate',
        direction: 'The diamond catches one narrow beam of light.',
        text: 'THE SWEETEST OF BENEFITS ARE RELISHED NOT BY THOSE WHO HAVE NEVER ONCE LOST, BUT BY THOSE WHO HAVE WILLFULLY PAID THE BITTEREST OF COSTS.',
      },
    ],
  },
  {
    id: 'act-4',
    roman: 'ACT IV',
    title: 'FROM PRINCIPLE TO ARCHITECTURE',
    timeLabel: '01:44–02:02',
    start: 104,
    end: 122,
    imageUrl: null,
    imageAlt: 'Geometric transition of a diamond lattice unfolding into seven precision architectural gate frames.',
    soundCue: 'A mechanical pulse begins.',
    onScreenPlate: [
      'HONOR IS THE GATE.',
      'NO FALSE QUOTA IS EVER CLOSED WITH A LIE.',
    ],
    videoPrompt:
      'Architectural cinema animation on pure obsidian black: fine silver wireframe geometry of a faceted diamond unfolds cleanly into seven aligned precision steel structural gate frames. Measured mechanical lighting, zero neon, zero text, calm authoritative pace.',
    cues: [
      {
        id: 'a4-vo-1',
        start: 104,
        end: 112,
        kind: 'vo',
        speaker: 'FOUNDER',
        showArchitecture: true,
        direction: 'A mechanical pulse begins. Geometry transforms into system architecture.',
        text: '“I didn’t build DiamondKeep to discover my worth. I built it because I watched what happens when truth becomes negotiable. When a quota must close, somebody gets pressured to manufacture a PASS. When a number must look good, somebody else’s burden gets hidden. When the evidence contradicts the desired result, the evidence gets sacrificed.”',
      },
      {
        id: 'a4-vo-2',
        start: 112,
        end: 118,
        kind: 'vo',
        speaker: 'FOUNDER',
        showArchitecture: true,
        text: '“I knew that mechanism long before I gave it a name. I had just lived the cost of refusing it. So I gave the refusal an architecture.”',
      },
      {
        id: 'a4-plate',
        start: 118,
        end: 122,
        kind: 'plate',
        showArchitecture: true,
        text: 'HONOR IS THE GATE.',
        lines: ['NO FALSE QUOTA IS EVER CLOSED WITH A LIE.'],
      },
    ],
  },
  {
    id: 'act-5',
    roman: 'ACT V',
    title: 'DIAMONDKEEP LEDGER',
    timeLabel: '02:02–02:37',
    start: 122,
    end: 157,
    imageUrl: null,
    imageAlt: 'Live interface animation of the seven-stage DiamondKeep Ledger evidence-gated pipeline.',
    soundCue: 'Full cinematic build. Precise mechanical percussion.',
    onScreenPlate: [
      'MONEY ≠ PROOF',
      'MINT_ELIGIBLE ≠ MINTED ≠ SETTLED',
      '0% PAY-TO-WIN',
      '10,000,000 ◈ GENESIS CAP',
      'VERIFIED VALUE − SUSTENANCE COST = NET ECONOMIC YIELD',
    ],
    videoPrompt:
      'Sleek dark institutional motion design showing seven aligned obsidian glass ledger gates lighting up sequentially in restrained silver and antique brass, rejecting a forged receipt while routing a verified crystalline token toward an open structural chamber. High-contrast minimal aesthetic, zero neon.',
    cues: [
      {
        id: 'a5-vo-1',
        start: 122,
        end: 128,
        kind: 'vo',
        speaker: 'FOUNDER',
        showPipeline: true,
        direction: 'Full cinematic build. Actual DiamondKeep Ledger interface.',
        text: '“Introducing DiamondKeep Ledger. An evidence-gated economic architecture — distinguishing money, cost, contribution, verified closure, and the value that remains.”',
      },
      {
        id: 'a5-pipe',
        start: 128,
        end: 136,
        kind: 'visual',
        showPipeline: true,
        direction: 'No VO over the stages — let the screen carry them.',
        text: '01 USER ACTION · 02 COMPLIANCE · 03 POCKET GUARD · 04 PROOF CHECK · 05 PAYMENT COUPLER · 06 COMMUNITY ROUTE · 07 SETTLED & NET YIELD',
      },
      {
        id: 'a5-vo-2',
        start: 136,
        end: 141,
        kind: 'vo',
        speaker: 'FOUNDER — V.O.',
        showPipeline: true,
        showVerdicts: true,
        text: '“Every request faces compliance. Every execution faces a spending ceiling. Every claimed result faces evidence.”',
      },
      {
        id: 'a5-vo-3',
        start: 141,
        end: 149,
        kind: 'vo',
        speaker: 'FOUNDER',
        showVerdicts: true,
        text: '“Payment sustains the machinery. It cannot purchase a Closure Diamond. Verified contribution earns its recognition. And the ledger must account for what the system creates against what it consumes.”',
      },
      {
        id: 'a5-vo-4',
        start: 149,
        end: 157,
        kind: 'vo',
        speaker: 'FOUNDER',
        showPipeline: true,
        text: '“Because the purpose of value isn’t to accumulate another trophy. It’s to help close what remains broken. And when the numbers reveal an extractive deficit, the ledger must say so. No manufactured success. No concealed cost. No purchased integrity.”',
      },
    ],
  },
  {
    id: 'act-6',
    roman: 'ACT VI',
    title: 'THE GENESIS',
    timeLabel: '02:37–02:55',
    start: 157,
    end: 175,
    imageUrl: ACT_IMAGES.act6,
    imageAlt: 'A solitary dark crystalline octahedral diamond monument suspended over an obsidian mirror plane.',
    soundCue: 'Peak. Abruptly falls away. One resonant metallic strike. Silence.',
    onScreenPlate: [
      'DIAMONDKEEP LEDGER',
      'ALREADY DIAMOND.',
      'BUILT ON PRINCIPLE. GOVERNED BY PROOF. ACCOUNTABLE TO VALUE.',
      'GENESIS HAS BEGUN. INSPECT THE RULES. FOLLOW THE EVIDENCE. CLOSE WHAT MATTERS.',
    ],
    videoPrompt:
      'Solemn closing cinema shot of a single octahedral dark crystal diamond suspended above a still black mirror plane in vast absolute darkness. Faint cool silver edge lighting holds steady as the camera comes to a complete stop. Timeless, restrained, zero glitter.',
    cues: [
      {
        id: 'a6-vo-1',
        start: 157,
        end: 162,
        kind: 'vo',
        speaker: 'FOUNDER',
        direction: 'Music peaks and abruptly falls away. Single diamond against absolute black.',
        text: '“I already knew what I was worth. I knew what it cost to keep my word. And I know the difference between something you can buy... and something you must be willing to lose everything to preserve.”',
      },
      {
        id: 'a6-vo-2',
        start: 162,
        end: 165.5,
        kind: 'vo',
        speaker: 'FOUNDER',
        text: '“The duress is not what formed the diamond. The duress is what the already-formed thing was put through. I wasn’t digging for gold. I was already diamond.”',
      },
      {
        id: 'a6-vo-3',
        start: 165.5,
        end: 169.5,
        kind: 'vo',
        speaker: 'FOUNDER',
        text: '“When everything fleeting passes on, what survives is only your truth. They can take everything away — but never my undying spirit. And this... this is what that principle looks like when you build it into the machinery.”',
      },
      {
        id: 'a6-lockup',
        start: 169.5,
        end: 175,
        kind: 'plate',
        showIdentityLockup: true,
        direction: 'FINAL SOUND: One resonant metallic strike. Silence.',
        text: 'DIAMONDKEEP LEDGER',
        lines: [
          'ALREADY DIAMOND.',
          'BUILT ON PRINCIPLE. GOVERNED BY PROOF. ACCOUNTABLE TO VALUE.',
          'GENESIS HAS BEGUN. INSPECT THE RULES. FOLLOW THE EVIDENCE. CLOSE WHAT MATTERS.',
        ],
      },
    ],
  },
];

export const PIPELINE_STAGE_TITLES = [
  { number: '01', label: 'USER ACTION', note: 'Declared intent & claim' },
  { number: '02', label: 'COMPLIANCE', note: 'Rule gate before spend' },
  { number: '03', label: 'POCKET GUARD', note: 'Hard spending ceiling' },
  { number: '04', label: 'PROOF CHECK', note: 'Evidence decides verdict' },
  { number: '05', label: 'PAYMENT COUPLER', note: 'Sustenance ≠ Proof' },
  { number: '06', label: 'COMMUNITY ROUTE', note: 'Directed to open problems' },
  { number: '07', label: 'SETTLED & NET YIELD', note: 'Value − cost disclosed' },
] as const;

export const AUDIT_PROMPTS = [
  'Stress-test the invariant MONEY ≠ PROOF against a coordinated whale attempting to subsidize a fabricated PASS.',
  'How should the ledger classify a task where verified proof is PASS, but sustenance cost exceeds verified value for three consecutive quarters?',
  'Trace the boundary conditions separating MINT_ELIGIBLE, MINTED, and SETTLED inside an evidence-gated community routing system.',
  'Identify potential gaming vectors in Stage 03 Pocket Guard and Stage 04 Proof Check, and propose strict structural mitigations.',
] as const;

export function findActAtTime(seconds: number): FilmAct {
  const clamped = Math.max(0, Math.min(174.99, seconds));
  return FILM_ACTS.find((act) => clamped >= act.start && clamped < act.end) ?? FILM_ACTS[FILM_ACTS.length - 1];
}

export function findCueAtTime(seconds: number): { act: FilmAct; cue: ScriptCue } {
  const act = findActAtTime(seconds);
  const clamped = Math.max(act.start, Math.min(act.end - 0.01, seconds));
  const cue = act.cues.find((c) => clamped >= c.start && clamped < c.end) ?? act.cues[act.cues.length - 1];
  return { act, cue };
}

export function buildFilmExportMarkdown(): string {
  const lines: string[] = [
    '# DIAMONDKEEP LEDGER — GENESIS LAUNCH FILM',
    'Duration: 2:55 | Format: Founder-led cinematic documentary',
    'Narrative arc: Testimony → cost → principle → architecture → Genesis',
    '',
  ];

  for (const act of FILM_ACTS) {
    lines.push(`---`, '', `## ${act.roman} — ${act.title} (${act.timeLabel})`, '');
    lines.push(`Sound direction: ${act.soundCue}`, '');
    for (const cue of act.cues) {
      if (cue.direction) {
        lines.push(`[${cue.direction}]`);
      }
      if (cue.speaker) {
        lines.push(`**${cue.speaker}:**`);
      }
      lines.push(cue.text);
      if (cue.lines?.length) {
        for (const extra of cue.lines) {
          lines.push(extra);
        }
      }
      lines.push('');
    }
  }
  return lines.join('\n');
}
src/components/FilmStage.tsx
Tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  FILM_DURATION_SECONDS,
  formatTimecode,
} from '../core/ledgerRules';
import {
  ACT_IMAGES,
  FILM_ACTS,
  PIPELINE_STAGE_TITLES,
  findCueAtTime,
} from '../data/filmScript';
import { DocumentarySoundscape } from '../audio/soundscape';
import { DiamondGlyph, DiamondToArchitectureSvg } from './DiagramGeometry';

interface FilmStageProps {
  currentTime: number;
  isPlaying: boolean;
  onTimeChange: (seconds: number) => void;
  onTogglePlay: () => void;
  onSetPlaying: (playing: boolean) => void;
  onOpenArchitecture: () => void;
  onOpenManuscript: () => void;
}

const VERDICT_PREVIEW = [
  { label: 'PASS', note: 'Verified receipt', className: 'text-[#C9D1D9] border-[#4A5560]' },
  { label: 'LIED', note: 'Fabricated claim rejected', className: 'text-[#D69E9E] border-[#613E3E]' },
  { label: 'BLOCKED', note: 'Rule or ceiling halt', className: 'text-[#D6B97E] border-[#614F33]' },
  { label: 'REVIEW', note: 'Ambiguous evidence held', className: 'text-[#A8B4C4] border-[#3F4854]' },
];

export const FilmStage: React.FC<FilmStageProps> = ({
  currentTime,
  isPlaying,
  onTimeChange,
  onTogglePlay,
  onSetPlaying,
  onOpenArchitecture,
  onOpenManuscript,
}) => {
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [theaterMode, setTheaterMode] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const soundscapeRef = useRef<DocumentarySoundscape | null>(null);
  const screeningSectionRef = useRef<HTMLElement | null>(null);

  const { act, cue } = useMemo(() => findCueAtTime(currentTime), [currentTime]);
  const progressPercent = (currentTime / FILM_DURATION_SECONDS) * 100;
  const isPosterState = !isPlaying && currentTime === 0;

  useEffect(() => {
    soundscapeRef.current = new DocumentarySoundscape();
    return () => {
      soundscapeRef.current?.dispose();
      soundscapeRef.current = null;
    };
  }, []);

  useEffect(() => {
    soundscapeRef.current?.update(currentTime, isPlaying);
  }, [currentTime, isPlaying, soundEnabled]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (event.code === 'Space') {
        event.preventDefault();
        onTogglePlay();
      } else if (event.code === 'ArrowRight') {
        event.preventDefault();
        onTimeChange(Math.min(FILM_DURATION_SECONDS, currentTime + 5));
      } else if (event.code === 'ArrowLeft') {
        event.preventDefault();
        onTimeChange(Math.max(0, currentTime - 5));
      } else if (event.key.toLowerCase() === 'm') {
        event.preventDefault();
        handleToggleSound();
      } else if (event.code === 'Escape' && theaterMode) {
        setTheaterMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleToggleSound = () => {
    const engine = soundscapeRef.current;
    if (!engine) return;
    if (soundEnabled) {
      engine.disable();
      setSoundEnabled(false);
    } else {
      const ok = engine.enable();
      setSoundEnabled(ok);
      engine.update(currentTime, isPlaying);
    }
  };

  const handleRestart = () => {
    soundscapeRef.current?.reset();
    onTimeChange(0);
    onSetPlaying(true);
  };

  const handleJumpAct = (offset: number) => {
    const currentIndex = FILM_ACTS.findIndex((item) => item.id === act.id);
    const nextIndex = Math.max(0, Math.min(FILM_ACTS.length - 1, currentIndex + offset));
    onTimeChange(FILM_ACTS[nextIndex].start);
  };

  const activeImageUrl = isPosterState ? ACT_IMAGES.act1 : act.imageUrl;
  const showImage =
    activeImageUrl &&
    !failedImages[activeImageUrl] &&
    (isPosterState ||
      (!cue.blackFrame &&
        !cue.showArchitecture &&
        !cue.showPipeline &&
        !cue.showVerdicts &&
        !cue.showIdentityLockup));

  const actElapsed = Math.max(0, currentTime - act.start);
  const actDuration = Math.max(1, act.end - act.start);
  const actRatio = actElapsed / actDuration;
  const activeStageIndex = cue.showPipeline
    ? Math.min(6, Math.max(0, Math.floor((currentTime - 122) / 3.0)))
    : -1;

  const isQuoteHold = !isPosterState && cue.id === 'a2-quote';
  const showBottomSubtitle =
    !isPosterState && (cue.kind === 'vo' || cue.kind === 'visual');

  return (
    <div
      className={
        theaterMode
          ? 'bg-[#040405] py-5'
          : 'mx-auto max-w-[1360px] px-4 py-6 sm:px-8 sm:py-9'
      }
    >
      {/* Compact documentary lead heading above the cinema frame */}
      {!theaterMode && (
        <div className="mb-6 flex flex-col justify-between gap-4 border-b border-[#232329] pb-5 lg:flex-row lg:items-end">
          <div className="max-w-3xl">
            <p className="font-mono-tabular mb-2 text-[11px] tracking-[0.14em] text-[#A19D94] sm:text-xs">
              Genesis Launch Film · 02:55 · Founder-Led Documentary
            </p>
            <h1 className="font-display text-3xl leading-[1.08] font-normal tracking-tight text-[#F2F0EB] sm:text-5xl">
              Already Diamond.
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#A19D94]">
              Testimony, cost, principle, architecture, and Genesis. An evidence-gated economic ledger built so no false quota is ever closed with a lie.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={onOpenArchitecture}
              className="whitespace-nowrap shrink-0 cursor-pointer border-b border-[#35353E] pb-1 text-xs font-medium text-[#F2F0EB] transition-colors hover:border-[#B5945B] sm:text-sm"
            >
              Inspect Seven Gates
            </button>
            <button
              type="button"
              onClick={onOpenManuscript}
              className="whitespace-nowrap shrink-0 cursor-pointer border-b border-transparent pb-1 text-xs font-medium text-[#A19D94] transition-colors hover:border-[#35353E] hover:text-[#F2F0EB] sm:text-sm"
            >
              Read Full Script
            </button>
          </div>
        </div>
      )}

      {/* Main Cinema Screening Frame — structured 3-row flex column prevents ALL text collisions */}
      <section
        ref={screeningSectionRef}
        aria-label="Genesis Launch Film Screening Stage"
        className={`relative scroll-mt-20 overflow-hidden border border-[#232329] bg-[#040405] ${
          theaterMode ? 'mx-auto max-w-[1600px]' : ''
        }`}
      >
        <div
          className={`relative flex w-full flex-col justify-between overflow-hidden bg-[#040405] ${
            theaterMode
              ? 'min-h-[460px] lg:min-h-[68vh]'
              : 'min-h-[380px] sm:min-h-[470px] lg:h-[58vh] lg:min-h-[460px] lg:max-h-[560px]'
          }`}
        >
          {/* Photographic backdrop */}
          {showImage && activeImageUrl && (
            <img
              key={activeImageUrl}
              src={activeImageUrl}
              alt={isPosterState ? 'Single colorless diamond suspended in pitch darkness' : act.imageAlt}
              referrerPolicy="no-referrer"
              onError={() =>
                setFailedImages((prev) => ({ ...prev, [activeImageUrl]: true }))
              }
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${
                isPlaying ? 'cinema-ken-burns' : ''
              } ${
                isPosterState
                  ? 'opacity-80'
                  : act.id === 'act-2'
                  ? 'opacity-65'
                  : 'opacity-78'
              }`}
            />
          )}

          {/* Measured contrast scrim */}
          {(isPosterState || !cue.blackFrame) && (
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#040405]/95 via-[#040405]/35 to-[#040405]/65" />
          )}

          {/* Subtle grain */}
          <div className="film-grain-overlay pointer-events-none absolute inset-0 opacity-50" />

          {/* Row 1: Top metadata bar (strictly single-line, flex-flow so never overlaps center) */}
          <div className="relative z-10 flex items-center justify-between gap-3 px-4 py-3.5 sm:px-7 sm:py-4">
            <div className="font-mono-tabular flex min-w-0 items-center gap-2 text-[11px] tracking-[0.12em] text-[#C9D1D9]/90 sm:text-xs">
              <span className="shrink-0">{act.roman}</span>
              <span aria-hidden="true" className="shrink-0 text-[#56565F]">
                ·
              </span>
              <span className="truncate">{act.title}</span>
            </div>
            <div className="font-mono-tabular shrink-0 whitespace-nowrap text-[11px] tracking-[0.1em] text-[#A19D94] sm:text-xs">
              {formatTimecode(currentTime)} / {formatTimecode(FILM_DURATION_SECONDS)}
            </div>
          </div>

          {/* Row 2: Center Visual Stage */}
          <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-5 py-4 text-center sm:px-12">
            {isPosterState && (
              <div className="plate-enter flex flex-col items-center">
                <p className="font-mono-tabular mb-3 text-[11px] tracking-[0.2em] text-[#C9D1D9]">
                  DIAMONDKEEP LEDGER
                </p>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label="Begin Genesis Launch Film"
                  className="flex cursor-pointer items-center gap-3 border border-[#C9D1D9]/60 bg-[#060607]/80 px-6 py-3 text-xs font-semibold tracking-[0.14em] text-[#F2F0EB] backdrop-blur-sm transition-colors hover:border-[#B5945B] hover:bg-[#111114] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#B5945B]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  BEGIN SCREENING · 02:55
                </button>
              </div>
            )}

            {isQuoteHold && (
              <div key={cue.id} className="plate-enter max-w-2xl">
                <p className="font-mono-tabular text-base leading-relaxed tracking-wide text-[#F2F0EB] sm:text-xl md:text-2xl">
                  “Can’t he even pretend he’s in pain? This is no fun at all.”
                </p>
              </div>
            )}

            {!isPosterState && cue.showArchitecture && (
              <div key="act4-diagram" className="plate-enter w-full max-w-3xl">
                <DiamondToArchitectureSvg progress={Math.max(0.28, actRatio)} />
                {cue.kind === 'plate' && (
                  <div className="mt-4 space-y-1">
                    <p className="font-display text-2xl tracking-[0.06em] text-[#F2F0EB] sm:text-3xl">
                      {cue.text}
                    </p>
                    {cue.lines?.map((line) => (
                      <p
                        key={line}
                        className="font-mono-tabular text-[10px] tracking-[0.14em] text-[#C9D1D9] sm:text-xs"
                      >
                        {line}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {!isPosterState && (cue.showPipeline || cue.showVerdicts) && !cue.showArchitecture && (
              <div key="act5-interface" className="plate-enter w-full max-w-5xl">
                {cue.showPipeline && (
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7 lg:gap-2">
                    {PIPELINE_STAGE_TITLES.map((stage, idx) => {
                      const active = idx <= activeStageIndex;
                      const isProof = idx === 3;
                      return (
                        <div
                          key={stage.number}
                          className={`border px-2.5 py-2 text-left transition-opacity duration-300 sm:py-2.5 ${
                            active
                              ? isProof
                                ? 'border-[#B5945B] bg-[#16130E]/95 opacity-100'
                                : 'border-[#444852] bg-[#101015]/95 opacity-100'
                              : 'border-[#232329] bg-[#0A0A0D]/80 opacity-50'
                          }`}
                        >
                          <div className="font-mono-tabular text-[10px] tracking-[0.1em] text-[#A19D94]">
                            {stage.number}
                          </div>
                          <div className="mt-1 text-[10px] font-semibold leading-tight tracking-[0.03em] text-[#F2F0EB]">
                            {stage.label}
                          </div>
                          <div className="mt-0.5 hidden text-[10px] leading-snug text-[#8E8B84] xl:block">
                            {stage.note}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {cue.showVerdicts && (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {VERDICT_PREVIEW.map((item) => (
                      <div
                        key={item.label}
                        className={`border bg-[#0C0C10]/95 px-3 py-2 text-left ${item.className}`}
                      >
                        <div className="font-mono-tabular text-[11px] font-medium tracking-[0.1em]">
                          {item.label}
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#9A968E]">
                          {item.note}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="font-mono-tabular mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] tracking-[0.1em] text-[#C9D1D9] sm:text-[11px]">
                  <span>MONEY ≠ PROOF</span>
                  <span aria-hidden="true" className="text-[#4E4E58]">·</span>
                  <span>0% PAY-TO-WIN</span>
                  <span aria-hidden="true" className="text-[#4E4E58]">·</span>
                  <span>10,000,000 ◈ GENESIS CAP</span>
                </div>
              </div>
            )}

            {!isPosterState && cue.showIdentityLockup && (
              <div key="act6-lockup" className="plate-enter flex max-w-3xl flex-col items-center">
                <DiamondGlyph className="mb-4 h-10 w-10 text-[#C9D1D9] sm:h-12 sm:w-12" />
                <h2 className="font-display text-2xl font-normal tracking-[0.14em] text-[#F2F0EB] sm:text-5xl">
                  DIAMONDKEEP LEDGER
                </h2>
                <p className="font-mono-tabular mt-2.5 text-xs tracking-[0.18em] text-[#B5945B]">
                  ALREADY DIAMOND.
                </p>
                <p className="mt-3 text-xs tracking-[0.12em] text-[#C9D1D9] sm:text-sm">
                  BUILT ON PRINCIPLE. GOVERNED BY PROOF. ACCOUNTABLE TO VALUE.
                </p>
                <p className="font-mono-tabular mt-2 text-[10px] tracking-[0.1em] text-[#A19D94] sm:text-[11px]">
                  GENESIS HAS BEGUN. INSPECT THE RULES. FOLLOW THE EVIDENCE. CLOSE WHAT MATTERS.
                </p>
              </div>
            )}

            {!isPosterState &&
              cue.kind === 'plate' &&
              !isQuoteHold &&
              !cue.showArchitecture &&
              !cue.showIdentityLockup && (
                <div key={cue.id} className="plate-enter max-w-3xl space-y-2">
                  <p className="font-display text-2xl leading-snug tracking-[0.05em] text-[#F2F0EB] sm:text-4xl">
                    {cue.text}
                  </p>
                  {cue.lines?.map((line) => (
                    <p
                      key={line}
                      className="font-mono-tabular text-[11px] tracking-[0.12em] text-[#C9D1D9] sm:text-xs"
                    >
                      {line}
                    </p>
                  ))}
                </div>
              )}

            {!isPosterState && cue.kind === 'sound' && (
              <div key={cue.id} className="plate-enter max-w-xl">
                <p className="font-mono-tabular text-[11px] tracking-[0.16em] text-[#A19D94]">
                  {cue.direction}
                </p>
                <p className="font-display mt-2 text-2xl italic text-[#F2F0EB] sm:text-3xl">
                  {cue.text}
                </p>
              </div>
            )}
          </div>

          {/* Row 3: Bottom narration dock in normal document flow — zero overlap ever */}
          <div className="relative z-10 min-h-[24px] px-5 pb-5 pt-2 sm:px-10 sm:pb-6">
            {showBottomSubtitle && (
              <div key={cue.id} className="plate-enter mx-auto max-w-3xl text-center">
                {cue.speaker && (
                  <p className="font-mono-tabular mb-1 text-[10px] tracking-[0.14em] text-[#B5945B] sm:text-[11px]">
                    {cue.speaker}
                  </p>
                )}
                <p className="font-display text-base leading-relaxed font-normal text-[#F2F0EB] sm:text-xl">
                  {cue.text}
                </p>
                {cue.direction && (
                  <p className="mt-1 text-[11px] text-[#A19D94]">
                    {cue.direction}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Precision scrub bar with single hairline track and custom brass thumb */}
        <div className="border-t border-[#232329] bg-[#0B0B0E] px-4 py-3 sm:px-6">
          <div className="relative flex h-5 items-center">
            <div className="pointer-events-none absolute inset-x-0 h-[2px] bg-[#232329]" />
            <div
              className="pointer-events-none absolute left-0 h-[2px] bg-[#B5945B]"
              style={{ width: `${progressPercent}%` }}
            />
            <div className="pointer-events-none absolute inset-x-0 h-2">
              {FILM_ACTS.slice(1).map((item) => (
                <div
                  key={item.id}
                  style={{ left: `${(item.start / FILM_DURATION_SECONDS) * 100}%` }}
                  className="absolute top-0 bottom-0 w-px bg-[#060607]"
                />
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={FILM_DURATION_SECONDS}
              step={0.1}
              value={currentTime}
              onChange={(e) => onTimeChange(Number(e.target.value))}
              aria-label="Film timeline scrubber"
              className="cinema-scrubber relative z-10 w-full cursor-pointer"
            />
          </div>

          {/* Single-row transport controls on both desktop and mobile */}
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause film' : 'Play film'}
                className="flex h-9 w-9 cursor-pointer items-center justify-center border border-[#2C2C34] bg-[#121216] text-[#F2F0EB] transition-colors hover:border-[#B5945B] sm:h-10 sm:w-10"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4 fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={() => handleJumpAct(-1)}
                aria-label="Previous act"
                className="flex h-9 w-9 cursor-pointer items-center justify-center border border-[#232329] text-[#A19D94] transition-colors hover:border-[#35353E] hover:text-[#F2F0EB] sm:h-10 sm:w-10"
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleJumpAct(1)}
                aria-label="Next act"
                className="flex h-9 w-9 cursor-pointer items-center justify-center border border-[#232329] text-[#A19D94] transition-colors hover:border-[#35353E] hover:text-[#F2F0EB] sm:h-10 sm:w-10"
              >
                <SkipForward className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleRestart}
                aria-label="Restart film"
                className="flex h-9 w-9 cursor-pointer items-center justify-center border border-[#232329] text-[#A19D94] transition-colors hover:border-[#35353E] hover:text-[#F2F0EB] sm:h-10 sm:w-10"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <span className="font-mono-tabular ml-2 hidden text-xs text-[#C9D1D9] sm:inline">
                {formatTimecode(currentTime)}{' '}
                <span className="text-[#6F6D68]">/ 02:55</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={handleToggleSound}
                aria-label={soundEnabled ? 'Mute documentary score' : 'Enable documentary score'}
                className={`flex h-9 cursor-pointer items-center gap-2 border px-2.5 text-xs font-medium whitespace-nowrap transition-colors sm:h-10 sm:px-3 ${
                  soundEnabled
                    ? 'border-[#B5945B] bg-[#171510] text-[#F2F0EB]'
                    : 'border-[#232329] text-[#A19D94] hover:border-[#35353E] hover:text-[#F2F0EB]'
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {soundEnabled ? 'Score On' : 'Enable Score'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTheaterMode((prev) => !prev)}
                aria-label={theaterMode ? 'Exit theater mode' : 'Enter theater mode'}
                className="flex h-9 w-9 cursor-pointer items-center justify-center border border-[#232329] text-[#A19D94] transition-colors hover:border-[#35353E] hover:text-[#F2F0EB] sm:h-10 sm:w-10"
              >
                {theaterMode ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Chapter Index Rail */}
      <section aria-label="Film chapters" className={`mt-6 ${theaterMode ? 'mx-auto max-w-[1360px] px-4 sm:px-8' : ''}`}>
        <div className="grid grid-cols-2 border-t border-l border-[#232329] sm:grid-cols-3 lg:grid-cols-6">
          {FILM_ACTS.map((item) => {
            const active = item.id === act.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onTimeChange(item.start);
                  screeningSectionRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'nearest',
                  });
                }}
                className={`cursor-pointer border-r border-b border-[#232329] p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#B5945B] sm:p-4 ${
                  active
                    ? 'bg-[#121216] text-[#F2F0EB]'
                    : 'bg-[#08080A] text-[#A19D94] hover:bg-[#0F0F12] hover:text-[#F2F0EB]'
                }`}
              >
                <div className="font-mono-tabular flex items-center justify-between text-[11px]">
                  <span className={active ? 'text-[#B5945B]' : 'text-[#737069]'}>
                    {item.roman}
                  </span>
                  <span className="text-[#737069]">{formatTimecode(item.start)}</span>
                </div>
                <div className="mt-1.5 text-xs font-semibold leading-snug tracking-[0.03em]">
                  {item.title}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Core Architectural Axioms Strip */}
      {!theaterMode && (
        <section
          aria-label="Genesis economic axioms"
          className="mt-10 grid grid-cols-1 gap-6 border-t border-[#232329] pt-8 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <p className="font-mono-tabular text-xs text-[#A19D94]">Proof Boundary</p>
            <p className="font-display mt-1.5 text-2xl text-[#F2F0EB]">MONEY ≠ PROOF</p>
            <p className="mt-1 text-xs leading-relaxed text-[#8E8B84]">
              Payment sustains the machinery. It cannot purchase a Closure Diamond.
            </p>
          </div>
          <div>
            <p className="font-mono-tabular text-xs text-[#A19D94]">Competitive Rule</p>
            <p className="font-display mt-1.5 text-2xl text-[#F2F0EB]">0% Pay-to-Win</p>
            <p className="mt-1 text-xs leading-relaxed text-[#8E8B84]">
              Every claimed PASS faces independent evidence review before minting.
            </p>
          </div>
          <div>
            <p className="font-mono-tabular text-xs text-[#A19D94]">Supply Boundary</p>
            <p className="font-display font-mono-tabular mt-1.5 text-2xl text-[#F2F0EB]">
              10,000,000 ◈
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#8E8B84]">
              Hard Genesis cap distinguishing MINT_ELIGIBLE, MINTED, and SETTLED.
            </p>
          </div>
          <div>
            <p className="font-mono-tabular text-xs text-[#A19D94]">Economic Disclosure</p>
            <p className="font-display mt-1.5 text-2xl text-[#F2F0EB]">Net Economic Yield</p>
            <p className="mt-1 text-xs leading-relaxed text-[#8E8B84]">
              Verified value minus sustenance cost; extractive deficits disclosed openly.
            </p>
          </div>
        </section>
      )}
    </div>
  );
};
src/components/ArchitecturePipeline.tsx
Tsx
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldX,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_ALREADY_MINTED,
  EvidenceState,
  GENESIS_CAP,
  LedgerEvaluation,
  LedgerInput,
  SCENARIO_PRESETS,
  calculateGenesisProgress,
  evaluateLedgerCase,
  formatCurrency,
  formatDiamonds,
} from '../core/ledgerRules';

export interface SavedReceipt {
  id: string;
  recordedAt: string;
  actorName: string;
  actionTitle: string;
  evaluation: LedgerEvaluation;
}

interface ArchitecturePipelineProps {
  input: LedgerInput;
  onInputChange: (next: LedgerInput) => void;
  receipts: SavedReceipt[];
  onRecordReceipt: (evaluation: LedgerEvaluation) => void;
  onClearReceipts: () => void;
  onSendToAudit: () => void;
}

function verdictMeta(status: EvidenceState | 'COMPLETE' | 'SKIPPED') {
  switch (status) {
    case 'PASS':
      return {
        label: 'PASS',
        className: 'border-[#4A5560] text-[#E4E7EC]',
        icon: <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#C9D1D9]" />,
      };
    case 'LIED':
      return {
        label: 'LIED',
        className: 'border-[#613E3E] text-[#E3A6A6]',
        icon: <ShieldX className="h-3.5 w-3.5 shrink-0 text-[#D69E9E]" />,
      };
    case 'BLOCKED':
      return {
        label: 'BLOCKED',
        className: 'border-[#614F33] text-[#E1C58A]',
        icon: <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#B5945B]" />,
      };
    case 'REVIEW':
      return {
        label: 'REVIEW',
        className: 'border-[#3F4854] text-[#B8C4D4]',
        icon: <Clock className="h-3.5 w-3.5 shrink-0 text-[#9FB0C4]" />,
      };
    case 'COMPLETE':
      return {
        label: 'RECORDED',
        className: 'border-[#35353E] text-[#C9D1D9]',
        icon: <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#8E96A0]" />,
      };
    default:
      return {
        label: 'HALTED',
        className: 'border-[#232329] text-[#737069]',
        icon: null,
      };
  }
}

export const ArchitecturePipeline: React.FC<ArchitecturePipelineProps> = ({
  input,
  onInputChange,
  receipts,
  onRecordReceipt,
  onClearReceipts,
  onSendToAudit,
}) => {
  const [selectedPresetId, setSelectedPresetId] = useState<string>('verified-closure');
  const [recordedNotice, setRecordedNotice] = useState<string | null>(null);

  const mintedFromReceipts = useMemo(
    () => receipts.reduce((sum, item) => sum + item.evaluation.closureDiamondsIssued, 0),
    [receipts]
  );

  const liveMintedTotal = Math.min(GENESIS_CAP, DEFAULT_ALREADY_MINTED + mintedFromReceipts);

  const evaluation = useMemo(
    () => evaluateLedgerCase({ ...input, alreadyMinted: liveMintedTotal }),
    [input, liveMintedTotal]
  );

  const genesisPercent = calculateGenesisProgress(liveMintedTotal);

  const handleSelectPreset = (presetId: string) => {
    const preset = SCENARIO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(presetId);
    setRecordedNotice(null);
    onInputChange({ ...preset.input, alreadyMinted: liveMintedTotal });
  };

  const handleRecord = () => {
    onRecordReceipt(evaluation);
    setRecordedNotice(`Receipt ${evaluation.receiptCode} appended to local ledger.`);
  };

  const updateField = <K extends keyof LedgerInput>(key: K, value: LedgerInput[K]) => {
    setSelectedPresetId('custom');
    setRecordedNotice(null);
    onInputChange({ ...input, [key]: value });
  };

  const mainVerdict = verdictMeta(evaluation.verdict);

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-8 sm:px-8 sm:py-12">
      {/* Section Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-[#232329] pb-7 lg:flex-row lg:items-end">
        <div className="max-w-3xl">
          <p className="font-mono-tabular mb-2.5 text-xs tracking-[0.14em] text-[#A19D94]">
            Act V Architecture · Evidence-Gated Economic Pipeline
          </p>
          <h1 className="font-display text-4xl font-normal tracking-tight text-[#F2F0EB] sm:text-5xl">
            Honor Is the Gate.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#A19D94]">
            Stress-test any request against compliance, spending ceiling, proof integrity, and net economic yield. Payment sustains the machinery; it never buys a PASS.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onSendToAudit}
            className="whitespace-nowrap shrink-0 cursor-pointer border border-[#35353E] bg-[#121216] px-4 py-2 text-xs font-medium text-[#F2F0EB] transition-colors hover:border-[#B5945B]"
          >
            Audit This Scenario
          </button>
          <button
            type="button"
            onClick={handleRecord}
            className="whitespace-nowrap shrink-0 cursor-pointer bg-[#F2F0EB] px-4 py-2 text-xs font-semibold text-[#060607] transition-colors hover:bg-[#D8D4CB]"
          >
            Record Receipt
          </button>
        </div>
      </div>

      {/* Scenario Selector Tabs */}
      <div
        role="tablist"
        aria-label="Ledger test scenarios"
        className="mt-6 flex flex-wrap gap-1 border border-[#232329] bg-[#0B0B0E] p-1"
      >
        {SCENARIO_PRESETS.map((preset) => {
          const active = selectedPresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleSelectPreset(preset.id)}
              className={`whitespace-nowrap shrink-0 cursor-pointer px-3.5 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'bg-[#1D1D24] text-[#F2F0EB]'
                  : 'text-[#A19D94] hover:text-[#F2F0EB]'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Main Split: Left Inputs / Right Seven-Stage Evaluation */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Request Parameters */}
        <section
          aria-label="Pipeline input parameters"
          className="border border-[#232329] bg-[#0B0B0E] p-6 lg:col-span-5"
        >
          <h2 className="font-display text-2xl font-normal text-[#F2F0EB]">
            Submitted Action
          </h2>
          <p className="mt-1 text-xs text-[#8E8B84]">
            Modify any field to see the seven-stage evidence gate recalculate in real time.
          </p>

          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="dk-action-title" className="block text-xs text-[#A19D94]">
                Action title
              </label>
              <input
                id="dk-action-title"
                type="text"
                value={input.actionTitle}
                onChange={(e) => updateField('actionTitle', e.target.value)}
                className="mt-1.5 w-full border border-[#2B2B33] bg-[#060607] px-3 py-2 text-sm text-[#F2F0EB] focus:border-[#B5945B] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="dk-actor" className="block text-xs text-[#A19D94]">
                  Actor / unit
                </label>
                <input
                  id="dk-actor"
                  type="text"
                  value={input.actorName}
                  onChange={(e) => updateField('actorName', e.target.value)}
                  className="mt-1.5 w-full border border-[#2B2B33] bg-[#060607] px-3 py-2 text-sm text-[#F2F0EB] focus:border-[#B5945B] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="dk-route-target" className="block text-xs text-[#A19D94]">
                  Community problem target
                </label>
                <input
                  id="dk-route-target"
                  type="text"
                  value={input.communityProblemTarget}
                  onChange={(e) => updateField('communityProblemTarget', e.target.value)}
                  className="mt-1.5 w-full border border-[#2B2B33] bg-[#060607] px-3 py-2 text-sm text-[#F2F0EB] focus:border-[#B5945B] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[#1D1D23] pt-4 sm:grid-cols-2">
              <div>
                <label htmlFor="dk-claimed" className="block text-xs text-[#A19D94]">
                  Claimed result
                </label>
                <select
                  id="dk-claimed"
                  value={input.claimedResult}
                  onChange={(e) => updateField('claimedResult', e.target.value as LedgerInput['claimedResult'])}
                  className="mt-1.5 w-full border border-[#2B2B33] bg-[#060607] px-3 py-2 text-sm text-[#F2F0EB] focus:border-[#B5945B] focus:outline-none"
                >
                  <option value="PASS">PASS</option>
                  <option value="PARTIAL">PARTIAL</option>
                  <option value="OPEN">OPEN</option>
                </select>
              </div>
              <div>
                <label htmlFor="dk-proof" className="block text-xs text-[#A19D94]">
                  Evidence verification
                </label>
                <select
                  id="dk-proof"
                  value={input.proofStatus}
                  onChange={(e) => updateField('proofStatus', e.target.value as LedgerInput['proofStatus'])}
                  className="mt-1.5 w-full border border-[#2B2B33] bg-[#060607] px-3 py-2 text-sm text-[#F2F0EB] focus:border-[#B5945B] focus:outline-none"
                >
                  <option value="VERIFIED">VERIFIED</option>
                  <option value="FABRICATED">FABRICATED</option>
                  <option value="AMBIGUOUS">AMBIGUOUS</option>
                  <option value="MISSING">MISSING</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="dk-spend" className="block text-xs text-[#A19D94]">
                  Requested spend ($)
                </label>
                <input
                  id="dk-spend"
                  type="number"
                  min={0}
                  value={input.requestedSpend}
                  onChange={(e) => updateField('requestedSpend', Number(e.target.value))}
                  className="font-mono-tabular mt-1.5 w-full border border-[#2B2B33] bg-[#060607] px-3 py-2 text-sm text-[#F2F0EB] focus:border-[#B5945B] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="dk-ceiling" className="block text-xs text-[#A19D94]">
                  Pocket Guard ceiling ($)
                </label>
                <input
                  id="dk-ceiling"
                  type="number"
                  min={0}
                  value={input.pocketGuardCeiling}
                  onChange={(e) => updateField('pocketGuardCeiling', Number(e.target.value))}
                  className="font-mono-tabular mt-1.5 w-full border border-[#2B2B33] bg-[#060607] px-3 py-2 text-sm text-[#F2F0EB] focus:border-[#B5945B] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="dk-verified-value" className="block text-xs text-[#A19D94]">
                  Verified value ($)
                </label>
                <input
                  id="dk-verified-value"
                  type="number"
                  min={0}
                  value={input.verifiedValue}
                  onChange={(e) => updateField('verifiedValue', Number(e.target.value))}
                  className="font-mono-tabular mt-1.5 w-full border border-[#2B2B33] bg-[#060607] px-3 py-2 text-sm text-[#F2F0EB] focus:border-[#B5945B] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="dk-sustenance" className="block text-xs text-[#A19D94]">
                  Sustenance cost ($)
                </label>
                <input
                  id="dk-sustenance"
                  type="number"
                  min={0}
                  value={input.sustenanceCost}
                  onChange={(e) => updateField('sustenanceCost', Number(e.target.value))}
                  className="font-mono-tabular mt-1.5 w-full border border-[#2B2B33] bg-[#060607] px-3 py-2 text-sm text-[#F2F0EB] focus:border-[#B5945B] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="dk-payment" className="block text-xs text-[#A19D94]">
                  Payment attached ($)
                </label>
                <input
                  id="dk-payment"
                  type="number"
                  min={0}
                  value={input.paymentContribution}
                  onChange={(e) => updateField('paymentContribution', Number(e.target.value))}
                  className="font-mono-tabular mt-1.5 w-full border border-[#2B2B33] bg-[#060607] px-3 py-2 text-sm text-[#F2F0EB] focus:border-[#B5945B] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="dk-diamonds" className="block text-xs text-[#A19D94]">
                  Closure Diamonds (◈)
                </label>
                <input
                  id="dk-diamonds"
                  type="number"
                  min={0}
                  value={input.closureDiamondsRequested}
                  onChange={(e) => updateField('closureDiamondsRequested', Number(e.target.value))}
                  className="font-mono-tabular mt-1.5 w-full border border-[#2B2B33] bg-[#060607] px-3 py-2 text-sm text-[#F2F0EB] focus:border-[#B5945B] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 border-t border-[#1D1D23] pt-4 text-xs text-[#C9D1D9]">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={input.compliancePassed}
                  onChange={(e) => updateField('compliancePassed', e.target.checked)}
                  className="h-4 w-4 accent-[#B5945B]"
                />
                Compliance cleared
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={input.autoMint}
                  onChange={(e) => updateField('autoMint', e.target.checked)}
                  className="h-4 w-4 accent-[#B5945B]"
                />
                Mint if eligible
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={input.autoSettle}
                  disabled={!input.autoMint}
                  onChange={(e) => updateField('autoSettle', e.target.checked)}
                  className="h-4 w-4 accent-[#B5945B] disabled:opacity-40"
                />
                Settle receipt
              </label>
            </div>
          </div>

          {recordedNotice && (
            <p className="font-mono-tabular mt-5 border border-[#35353E] bg-[#121216] px-3 py-2 text-xs text-[#C9D1D9]">
              {recordedNotice}
            </p>
          )}
        </section>

        {/* Right: Seven-Stage Trace & Economic Yield */}
        <div className="space-y-6 lg:col-span-7">
          {/* Verdict Summary Strip */}
          <div className="grid grid-cols-1 gap-4 border border-[#232329] bg-[#0B0B0E] p-6 sm:grid-cols-3">
            <div>
              <p className="font-mono-tabular text-[11px] text-[#8E8B84]">Evidence Verdict</p>
              <div className={`mt-2 inline-flex items-center gap-2 border px-2.5 py-1 font-mono-tabular text-xs font-medium ${mainVerdict.className}`}>
                {mainVerdict.icon}
                <span>{mainVerdict.label}</span>
              </div>
              <p className="font-mono-tabular mt-2 text-[11px] text-[#737069]">
                {evaluation.receiptCode}
              </p>
            </div>

            <div>
              <p className="font-mono-tabular text-[11px] text-[#8E8B84]">Mint Lifecycle</p>
              <p className="font-mono-tabular mt-2 text-base font-medium text-[#F2F0EB]">
                {evaluation.mintState}
              </p>
              <p className="font-mono-tabular mt-1 text-[11px] text-[#A19D94]">
                Issued: {formatDiamonds(evaluation.closureDiamondsIssued)}
              </p>
            </div>

            <div>
              <p className="font-mono-tabular text-[11px] text-[#8E8B84]">Net Economic Yield</p>
              <p
                className={`font-mono-tabular mt-2 text-lg font-medium ${
                  evaluation.isExtractiveDeficit ? 'text-[#E3A6A6]' : 'text-[#F2F0EB]'
                }`}
              >
                {formatCurrency(evaluation.netEconomicYield)}
              </p>
              <p className="font-mono-tabular mt-1 text-[11px] text-[#8E8B84]">
                {evaluation.isExtractiveDeficit
                  ? 'Extractive deficit disclosed'
                  : 'Value − sustenance cost'}
              </p>
            </div>
          </div>

          {/* Seven-Stage Pipeline Table */}
          <div className="border border-[#232329] bg-[#0B0B0E]">
            <div className="flex items-center justify-between border-b border-[#232329] px-6 py-3.5">
              <h2 className="text-sm font-semibold text-[#F2F0EB]">
                Seven-Stage Gate Trace
              </h2>
              <span className="font-mono-tabular text-[11px] text-[#8E8B84]">
                0% Pay-to-Win · MONEY ≠ PROOF
              </span>
            </div>

            <ol className="divide-y divide-[#1D1D23]">
              {evaluation.stages.map((stage) => {
                const meta = verdictMeta(stage.status);
                return (
                  <li
                    key={stage.key}
                    className="flex flex-col justify-between gap-3 px-6 py-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-3">
                        <span className="font-mono-tabular text-xs text-[#737069]">
                          {stage.number}
                        </span>
                        <span className="text-xs font-semibold tracking-[0.06em] text-[#F2F0EB]">
                          {stage.label}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-[#C9D1D9]">{stage.summary}</p>
                      <p className="mt-0.5 text-xs text-[#8E8B84]">{stage.detail}</p>
                    </div>

                    <div className={`inline-flex shrink-0 items-center gap-1.5 self-start border px-2.5 py-1 font-mono-tabular text-[11px] sm:self-center ${meta.className}`}>
                      {meta.icon}
                      <span>{meta.label}</span>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Genesis Cap Progress & Principle Notes */}
          <div className="border border-[#232329] bg-[#0B0B0E] p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs font-medium text-[#C9D1D9]">
                Genesis Supply Cap
              </span>
              <span className="font-mono-tabular text-xs text-[#A19D94]">
                {formatDiamonds(liveMintedTotal)} / {formatDiamonds(GENESIS_CAP)} ({genesisPercent.toFixed(2)}%)
              </span>
            </div>
            <div className="mt-2.5 h-1.5 w-full bg-[#1C1C22]">
              <div
                className="h-full bg-[#B5945B] transition-transform duration-300"
                style={{ width: `${Math.max(1.2, genesisPercent)}%` }}
              />
            </div>

            {evaluation.principleNotes.length > 0 && (
              <ul className="mt-5 space-y-2 border-t border-[#1D1D23] pt-4 text-xs leading-relaxed text-[#C9D1D9]">
                {evaluation.principleNotes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Persisted Local Ledger Receipts */}
      <section aria-label="Recorded ledger receipts" className="mt-10 border border-[#232329] bg-[#0B0B0E]">
        <div className="flex items-center justify-between border-b border-[#232329] px-6 py-4">
          <div>
            <h2 className="text-sm font-semibold text-[#F2F0EB]">
              Recorded Evidence Receipts ({receipts.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#8E8B84]">
              Stored locally in your browser. Each receipt preserves its verdict, mint state, and net economic yield.
            </p>
          </div>
          {receipts.length > 0 && (
            <button
              type="button"
              onClick={onClearReceipts}
              className="flex cursor-pointer items-center gap-1.5 border border-[#2B2B33] px-3 py-1.5 text-xs text-[#A19D94] transition-colors hover:border-[#613E3E] hover:text-[#E3A6A6]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Log
            </button>
          )}
        </div>

        {receipts.length === 0 ? (
          <div className="px-6 py-8 text-center text-xs text-[#8E8B84]">
            No receipts recorded yet. Adjust any scenario above and click Record Receipt to append an entry.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#1D1D23] text-[#8E8B84]">
                  <th className="px-6 py-3 font-medium">Receipt</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Verdict</th>
                  <th className="px-4 py-3 font-medium">Mint State</th>
                  <th className="px-4 py-3 text-right font-medium">Diamonds</th>
                  <th className="px-6 py-3 text-right font-medium">Net Yield</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#18181D]">
                {receipts.map((item) => (
                  <tr key={item.id} className="text-[#C9D1D9]">
                    <td className="font-mono-tabular whitespace-nowrap px-6 py-3 text-[#A19D94]">
                      {item.evaluation.receiptCode}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-[#F2F0EB]">{item.actionTitle}</div>
                      <div className="text-[11px] text-[#737069]">{item.actorName}</div>
                    </td>
                    <td className="font-mono-tabular whitespace-nowrap px-4 py-3">
                      {item.evaluation.verdict}
                    </td>
                    <td className="font-mono-tabular whitespace-nowrap px-4 py-3 text-[#A19D94]">
                      {item.evaluation.mintState}
                    </td>
                    <td className="font-mono-tabular whitespace-nowrap px-4 py-3 text-right">
                      {formatDiamonds(item.evaluation.closureDiamondsIssued)}
                    </td>
                    <td
                      className={`font-mono-tabular whitespace-nowrap px-6 py-3 text-right ${
                        item.evaluation.isExtractiveDeficit ? 'text-[#E3A6A6]' : 'text-[#F2F0EB]'
                      }`}
                    >
                      {formatCurrency(item.evaluation.netEconomicYield)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
src/components/ManuscriptView.tsx
Tsx
import React, { useState } from 'react';
import { Check, Copy, Download, Play } from 'lucide-react';
import { FILM_ACTS, buildFilmExportMarkdown } from '../data/filmScript';

interface ManuscriptViewProps {
  onJumpToTime: (seconds: number) => void;
}

export const ManuscriptView: React.FC<ManuscriptViewProps> = ({
  onJumpToTime,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildFilmExportMarkdown());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const content = buildFilmExportMarkdown();
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'diamondkeep-ledger-genesis-film-script.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-8 sm:py-12">
      {/* Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-[#232329] pb-8 lg:flex-row lg:items-end">
        <div>
          <p className="font-mono-tabular mb-2.5 text-xs tracking-[0.14em] text-[#A19D94]">
            Archival Manuscript · 02:55 · Verbatim Shooting Script
          </p>
          <h1 className="font-display text-4xl font-normal tracking-tight text-[#F2F0EB] sm:text-5xl">
            DiamondKeep Ledger — Genesis Launch Film
          </h1>
          <p className="mt-3 text-sm text-[#A19D94]">
            Testimony → cost → principle → architecture → Genesis.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleCopy}
            className="flex cursor-pointer items-center gap-2 whitespace-nowrap border border-[#2B2B33] bg-[#121216] px-4 py-2 text-xs font-medium text-[#F2F0EB] transition-colors hover:border-[#B5945B]"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy Script'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="flex cursor-pointer items-center gap-2 whitespace-nowrap bg-[#F2F0EB] px-4 py-2 text-xs font-semibold text-[#060607] transition-colors hover:bg-[#D8D4CB]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Markdown
          </button>
        </div>
      </div>

      {/* Two-Column Reading Layout with Margin Index */}
      <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12">
        <aside className="lg:col-span-3">
          <nav aria-label="Manuscript act index" className="sticky top-24 space-y-1 border-t border-[#232329] pt-4">
            <p className="font-mono-tabular mb-3 text-[11px] tracking-[0.12em] text-[#737069]">
              Contents
            </p>
            {FILM_ACTS.map((act) => (
              <a
                key={act.id}
                href={`#script-${act.id}`}
                className="flex items-baseline justify-between gap-2 py-1.5 text-xs text-[#A19D94] transition-colors hover:text-[#F2F0EB]"
              >
                <span className="truncate">
                  {act.roman} · {act.title}
                </span>
                <span className="font-mono-tabular shrink-0 text-[10px] text-[#737069]">
                  {act.timeLabel.split('–')[0]}
                </span>
              </a>
            ))}
          </nav>
        </aside>

        <article className="max-w-2xl space-y-16 lg:col-span-9">
          {FILM_ACTS.map((act) => (
            <section
              key={act.id}
              id={`script-${act.id}`}
              className="scroll-mt-24 border-b border-[#232329] pb-14 last:border-b-0"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-4">
                <div>
                  <p className="font-mono-tabular text-xs tracking-[0.14em] text-[#B5945B]">
                    {act.roman} · {act.timeLabel}
                  </p>
                  <h2 className="font-display mt-2 text-3xl font-normal text-[#F2F0EB] sm:text-4xl">
                    {act.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToTime(act.start)}
                  className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap border border-[#2B2B33] px-3 py-1.5 text-xs text-[#C9D1D9] transition-colors hover:border-[#B5945B] hover:text-[#F2F0EB]"
                >
                  <Play className="h-3 w-3 fill-current" />
                  Play Act
                </button>
              </div>

              <p className="mt-4 text-xs text-[#8E8B84]">
                Sound direction: {act.soundCue}
              </p>

              <div className="mt-8 space-y-7">
                {act.cues.map((cue) => (
                  <div key={cue.id} className="space-y-2">
                    {cue.direction && (
                      <p className="font-mono-tabular text-[11px] tracking-[0.06em] text-[#737069]">
                        [{cue.direction}]
                      </p>
                    )}

                    {cue.kind === 'plate' ? (
                      <div className="border-y border-[#232329] py-6 text-center">
                        <p className="font-display text-2xl tracking-[0.04em] text-[#F2F0EB]">
                          {cue.text}
                        </p>
                        {cue.lines?.map((line) => (
                          <p
                            key={line}
                            className="font-mono-tabular mt-2 text-[11px] tracking-[0.14em] text-[#A19D94]"
                          >
                            {line}
                          </p>
                        ))}
                      </div>
                    ) : (
                      <div>
                        {cue.speaker && (
                          <p className="font-mono-tabular mb-1 text-[11px] tracking-[0.12em] text-[#A19D94]">
                            {cue.speaker}
                          </p>
                        )}
                        <p className="text-[15px] leading-[1.8] text-[#E8E5DF]">
                          {cue.text}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </article>
      </div>
    </div>
  );
};
src/components/ProductionStudio.tsx
Tsx
import React, { useState } from 'react';
import {
  AlertCircle,
  Brain,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Download,
  Loader2,
} from 'lucide-react';
import { AUDIT_PROMPTS, FILM_ACTS } from '../data/filmScript';
import { validateVideoPrompt } from '../core/ledgerRules';

interface ProductionStudioProps {
  ledgerContextSummary: string;
}

interface GeneratedVideoResult {
  interactionId?: string;
  mimeType: string;
  data: string | null;
  uri: string | null;
  aspectRatio: string;
  duration: string;
  resolution: string;
}

interface AuditResult {
  interactionId?: string;
  model: string;
  thinkingSummary: string;
  answer: string;
}

export const ProductionStudio: React.FC<ProductionStudioProps> = ({
  ledgerContextSummary,
}) => {
  const [studioTab, setStudioTab] = useState<'video' | 'audit'>('video');

  // Video Generation state (gemini-omni-1.2-flash)
  const [selectedActId, setSelectedActId] = useState(FILM_ACTS[0].id);
  const [prompt, setPrompt] = useState(FILM_ACTS[0].videoPrompt);
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [duration, setDuration] = useState('6s');
  const [resolution, setResolution] = useState<'360p' | '720p' | '1080p' | '4k'>('720p');
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [videoResult, setVideoResult] = useState<GeneratedVideoResult | null>(null);

  // High-Thinking Audit state (gemini-4-carbon)
  const [auditQuestion, setAuditQuestion] = useState<string>(AUDIT_PROMPTS[0]);
  const [includeContext, setIncludeContext] = useState(true);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditResult, setAuditResult] = useState<AuditResult | null>(null);
  const [showThoughts, setShowThoughts] = useState(true);

  const handleSelectActPrompt = (actId: string) => {
    const act = FILM_ACTS.find((a) => a.id === actId);
    if (!act) return;
    setSelectedActId(actId);
    setPrompt(act.videoPrompt);
    setVideoError(null);
  };

  const handleGenerateVideo = async (event: React.FormEvent) => {
    event.preventDefault();
    setVideoError(null);

    const check = validateVideoPrompt(prompt, aspectRatio, duration, resolution);
    if (!check.valid) {
      setVideoError(check.error || 'Invalid video generation parameters.');
      return;
    }

    setVideoLoading(true);
    try {
      const response = await fetch('/api/film/generate-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, aspectRatio, duration, resolution }),
      });
      const payload = (await response.json()) as Partial<GeneratedVideoResult> & { error?: string };
      if (!response.ok) {
        setVideoError(payload.error || `Request failed with status ${response.status}.`);
        return;
      }
      setVideoResult({
        interactionId: payload.interactionId,
        mimeType: payload.mimeType || 'video/mp4',
        data: payload.data || null,
        uri: payload.uri || null,
        aspectRatio: payload.aspectRatio || aspectRatio,
        duration: payload.duration || duration,
        resolution: payload.resolution || resolution,
      });
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Unable to reach video generation endpoint.');
    } finally {
      setVideoLoading(false);
    }
  };

  const handleRunAudit = async (event: React.FormEvent) => {
    event.preventDefault();
    setAuditError(null);

    if (auditQuestion.trim().length < 8) {
      setAuditError('Please enter at least 8 characters for the audit question.');
      return;
    }

    setAuditLoading(true);
    try {
      const response = await fetch('/api/ledger/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: auditQuestion.trim(),
          context: includeContext ? ledgerContextSummary : '',
        }),
      });
      const payload = (await response.json()) as Partial<AuditResult> & { error?: string };
      if (!response.ok) {
        setAuditError(payload.error || `Audit request failed with status ${response.status}.`);
        return;
      }
      setAuditResult({
        interactionId: payload.interactionId,
        model: payload.model || 'gemini-4-carbon',
        thinkingSummary: payload.thinkingSummary || '',
        answer: payload.answer || '',
      });
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Unable to reach ledger audit endpoint.');
    } finally {
      setAuditLoading(false);
    }
  };

  const videoSrc = videoResult?.data
    ? `data:${videoResult.mimeType};base64,${videoResult.data}`
    : videoResult?.uri || null;

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-8 sm:px-8 sm:py-12">
      <div className="flex flex-col justify-between gap-6 border-b border-[#232329] pb-7 lg:flex-row lg:items-end">
        <div className="max-w-3xl">
          <p className="font-mono-tabular mb-2.5 text-xs tracking-[0.14em] text-[#A19D94]">
            Production &amp; Verification Studio · Paid API Required for Live Execution
          </p>
          <h1 className="font-display text-4xl font-normal tracking-tight text-[#F2F0EB] sm:text-5xl">
            Scene Render &amp; Integrity Audit
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#A19D94]">
            Generate widescreen or vertical scene plates for each Act and run deep architectural audits against the DiamondKeep Ledger invariants.
          </p>
        </div>

        {/* Clean segmented control */}
        <div className="flex shrink-0 border border-[#232329] bg-[#0B0B0E] p-1">
          <button
            type="button"
            onClick={() => setStudioTab('video')}
            className={`flex cursor-pointer items-center gap-2 whitespace-nowrap px-4 py-2 text-xs font-medium transition-colors ${
              studioTab === 'video'
                ? 'bg-[#1D1D24] text-[#F2F0EB]'
                : 'text-[#A19D94] hover:text-[#F2F0EB]'
            }`}
          >
            <Clapperboard className="h-3.5 w-3.5" />
            Scene Video
          </button>
          <button
            type="button"
            onClick={() => setStudioTab('audit')}
            className={`flex cursor-pointer items-center gap-2 whitespace-nowrap px-4 py-2 text-xs font-medium transition-colors ${
              studioTab === 'audit'
                ? 'bg-[#1D1D24] text-[#F2F0EB]'
                : 'text-[#A19D94] hover:text-[#F2F0EB]'
            }`}
          >
            <Brain className="h-3.5 w-3.5" />
            Deep Audit
          </button>
        </div>
      </div>

      {studioTab === 'video' ? (
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form
            onSubmit={handleGenerateVideo}
            className="space-y-5 border border-[#232329] bg-[#0B0B0E] p-6 lg:col-span-5"
          >
            <div>
              <p className="text-xs font-semibold text-[#F2F0EB]">Act Direction Preset</p>
              <div className="mt-2.5 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {FILM_ACTS.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => handleSelectActPrompt(act.id)}
                    className={`cursor-pointer border py-2 font-mono-tabular text-[11px] transition-colors ${
                      selectedActId === act.id
                        ? 'border-[#B5945B] bg-[#171510] text-[#F2F0EB]'
                        : 'border-[#232329] bg-[#060607] text-[#A19D94] hover:border-[#35353E]'
                    }`}
                  >
                    {act.roman.replace('ACT ', '')}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="video-prompt" className="block text-xs font-medium text-[#C9D1D9]">
                Scene visual prompt
              </label>
              <textarea
                id="video-prompt"
                rows={5}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="mt-2 w-full border border-[#2B2B33] bg-[#060607] p-3 text-sm leading-relaxed text-[#F2F0EB] focus:border-[#B5945B] focus:outline-none"
                placeholder="Describe lighting, camera framing, geometry, and motion..."
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="video-aspect" className="block text-xs text-[#A19D94]">
                  Aspect ratio
                </label>
                <select
                  id="video-aspect"
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as '16:9' | '9:16')}
                  className="font-mono-tabular mt-1.5 w-full border border-[#2B2B33] bg-[#060607] px-2.5 py-2 text-xs text-[#F2F0EB] focus:border-[#B5945B] focus:outline-none"
                >
                  <option value="16:9">16:9</option>
                  <option value="9:16">9:16</option>
                </select>
              </div>
              <div>
                <label htmlFor="video-duration" className="block text-xs text-[#A19D94]">
                  Duration
                </label>
                <select
                  id="video-duration"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="font-mono-tabular mt-1.5 w-full border border-[#2B2B33] bg-[#060607] px-2.5 py-2 text-xs text-[#F2F0EB] focus:border-[#B5945B] focus:outline-none"
                >
                  <option value="4s">4s</option>
                  <option value="6s">6s</option>
                  <option value="10s">10s</option>
                  <option value="15s">15s</option>
                </select>
              </div>
              <div>
                <label htmlFor="video-resolution" className="block text-xs text-[#A19D94]">
                  Resolution
                </label>
                <select
                  id="video-resolution"
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value as '360p' | '720p' | '1080p' | '4k')}
                  className="font-mono-tabular mt-1.5 w-full border border-[#2B2B33] bg-[#060607] px-2.5 py-2 text-xs text-[#F2F0EB] focus:border-[#B5945B] focus:outline-none"
                >
                  <option value="360p">360p</option>
                  <option value="720p">720p</option>
                  <option value="1080p">1080p</option>
                  <option value="4k">4k</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={videoLoading}
              className="flex w-full cursor-pointer items-center justify-center gap-2 bg-[#F2F0EB] px-4 py-2.5 text-xs font-semibold text-[#060607] transition-colors hover:bg-[#D8D4CB] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {videoLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Rendering Scene Video...
                </>
              ) : (
                'Generate Scene Video'
              )}
            </button>

            <p className="text-[11px] leading-relaxed text-[#737069]">
              Live generation uses a billing-enabled API key attached in Settings &gt; Secrets. No simulated video is returned if billing is unavailable.
            </p>
          </form>

          <div className="flex flex-col justify-center border border-[#232329] bg-[#070709] p-6 lg:col-span-7">
            {videoError && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-3 border border-[#613E3E] bg-[#160D0D] p-4 text-xs leading-relaxed text-[#E3A6A6]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold text-[#F0C2C2]">Video generation unavailable</p>
                  <p className="mt-1">{videoError}</p>
                </div>
              </div>
            )}

            {videoSrc ? (
              <div className="space-y-4">
                <video
                  src={videoSrc}
                  controls
                  className="mx-auto max-h-[460px] w-full border border-[#232329] bg-black"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-mono-tabular text-xs text-[#A19D94]">
                    {videoResult?.aspectRatio} · {videoResult?.duration} · {videoResult?.resolution}
                  </span>
                  <a
                    href={videoSrc}
                    download="diamondkeep-scene.mp4"
                    className="flex items-center gap-2 border border-[#2B2B33] px-3 py-1.5 text-xs text-[#F2F0EB] transition-colors hover:border-[#B5945B]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Video
                  </a>
                </div>
              </div>
            ) : (
              <div className="py-16 text-center">
                <Clapperboard className="mx-auto h-8 w-8 text-[#56565F]" />
                <p className="font-display mt-4 text-2xl text-[#C9D1D9]">
                  {videoLoading ? 'Synthesizing film frame sequence...' : 'Ready to render a scene plate'}
                </p>
                <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#8E8B84]">
                  Select any Act direction preset on the left, confirm aspect ratio ({aspectRatio}), and submit to render a custom video clip.
                </p>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form
            onSubmit={handleRunAudit}
            className="space-y-5 border border-[#232329] bg-[#0B0B0E] p-6 lg:col-span-5"
          >
            <div>
              <p className="text-xs font-semibold text-[#F2F0EB]">Curated Governance Queries</p>
              <div className="mt-2.5 space-y-2">
                {AUDIT_PROMPTS.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setAuditQuestion(item);
                      setAuditError(null);
                    }}
                    className="block w-full cursor-pointer border border-[#232329] bg-[#060607] p-3 text-left text-xs leading-relaxed text-[#A19D94] transition-colors hover:border-[#444852] hover:text-[#F2F0EB]"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="audit-question" className="block text-xs font-medium text-[#C9D1D9]">
                Audit question
              </label>
              <textarea
                id="audit-question"
                rows={4}
                value={auditQuestion}
                onChange={(e) => setAuditQuestion(e.target.value)}
                className="mt-2 w-full border border-[#2B2B33] bg-[#060607] p-3 text-sm leading-relaxed text-[#F2F0EB] focus:border-[#B5945B] focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#C9D1D9]">
              <input
                type="checkbox"
                checked={includeContext}
                onChange={(e) => setIncludeContext(e.target.checked)}
                className="h-4 w-4 accent-[#B5945B]"
              />
              Attach active Ledger Simulator scenario as context
            </label>

            <button
              type="submit"
              disabled={auditLoading}
              className="flex w-full cursor-pointer items-center justify-center gap-2 bg-[#F2F0EB] px-4 py-2.5 text-xs font-semibold text-[#060607] transition-colors hover:bg-[#D8D4CB] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {auditLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Running Deep Analysis...
                </>
              ) : (
                'Run High-Thinking Audit'
              )}
            </button>

            <p className="text-[11px] leading-relaxed text-[#737069]">
              Deep architectural reasoning runs with high thinking level enabled and requires a billing-enabled API key in Settings &gt; Secrets.
            </p>
          </form>

          <div className="border border-[#232329] bg-[#070709] p-6 lg:col-span-7">
            {auditError && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-3 border border-[#613E3E] bg-[#160D0D] p-4 text-xs leading-relaxed text-[#E3A6A6]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold text-[#F0C2C2]">Deep audit unavailable</p>
                  <p className="mt-1">{auditError}</p>
                </div>
              </div>
            )}

            {auditResult ? (
              <div className="space-y-5">
                {auditResult.thinkingSummary && (
                  <div className="border border-[#232329] bg-[#0B0B0E]">
                    <button
                      type="button"
                      onClick={() => setShowThoughts((prev) => !prev)}
                      className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-xs font-medium text-[#A19D94] hover:text-[#F2F0EB]"
                    >
                      <span>Reasoning Summary</span>
                      {showThoughts ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                    {showThoughts && (
                      <div className="border-t border-[#1D1D23] px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap text-[#9A968E]">
                        {auditResult.thinkingSummary}
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <p className="font-mono-tabular mb-2 text-[11px] tracking-[0.12em] text-[#B5945B]">
                    Structural Audit Determination
                  </p>
                  <div className="whitespace-pre-wrap text-sm leading-[1.8] text-[#E8E5DF]">
                    {auditResult.answer}
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-16 text-center">
                <Brain className="mx-auto h-8 w-8 text-[#56565F]" />
                <p className="font-display mt-4 text-2xl text-[#C9D1D9]">
                  {auditLoading ? 'Evaluating invariants...' : 'No audit determination yet'}
                </p>
                <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#8E8B84]">
                  Submit a governance edge case or adversarial economic scenario to test how DiamondKeep Ledger preserves proof integrity.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};




Checkpoint created
