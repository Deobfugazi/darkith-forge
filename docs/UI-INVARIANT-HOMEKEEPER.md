THE INTERACTIVE UI INVARIANT (HOMEKEEPER EDITION)

Status: FROZEN — Canonical Law Corpus.
Enforcement: tools/nt_gate.py, savf.py, tools/bridge_contract_audit.py.
Inscription Mandate: This document is the source of truth for LLM code generation. It is not a suggestion. Any generated code that fails these gates is rejected.

---

PART I — AXIOMATIC INVARIANTS (The Homekeeper Four-Core Applied to UI)

1. Behavior > Visuals. Classification by focus containment, dismissal behavior, and async state. CSS is never the source of truth.
2. Semantic Supremacy. If it is not in the Accessibility Object Model (AOM), it does not exist. Visual presence without semantic presence is a failed gate.
3. Zero-Trust DOM. Every insertion is an execution vector. Every URL is malicious until validated by the Trusted Types sink.
4. Deterministic State. The UI is a Finite State Machine (FSM). Booleans are forbidden because they cannot represent (suspended), submitting, or opening. Union states or die.
5. Physio-Ergonomic Coupling. Physical dimensions adapt to input modality, viewport, and human anatomy (safe areas, target sizes).
6. Routing Physics. Native bytecode (keydown scancodes, touch vectors) is deterministic. The browser engine (specifically WebKit) is a decoupled daemon that frequently fails to route these vectors across the DOM boundary. The UI must manually enforce the physical routing.

---

PART II — THE ARCHITECTURAL STACK (Darkith Native)

· Native Primitive: <dialog> + showModal(). Top-layer, ::backdrop, browser-level inertness.
· Headless FSM Orchestrator: Framework-agnostic. Owns async states, focus return, and the Stack Coordinator.
· Hardware & Ergonomics Adapter: Reads matchMedia, visualViewport, env(). Publishes to CSS custom properties and the runtime state slice.
· Composable UI Components: <Dialog.Root/Trigger/Content/Title/Description/Close>. Contains the Trusted Types sink.
· Product Patterns: Consume components only. Forbidden: custom <div> modals, direct dangerouslySetInnerHTML.

---

PART III — HARDWARE-COUPLED AUTO-ADAPTING MECHANISM

· Modality Listener: pointer: coarse + no hover = touch primary; pointer: fine + hover = mouse primary. Global pointerdown/keydown shift active modality live. :focus-visible renders on keyboard only.
· Physio-Ergonomic Contract:
  · Touch: Bottom sheet anchored to bottom 40%; min target 48px (Material) / 44px (Apple); swipe-down dismiss; env(safe-area-inset-bottom) respected.
  · Mouse: Centered modal; min target 32px; no swipe.
  · Virtual Keyboard: visualViewport listener caps modal height; active input scrolled into view. Height uses dvh with vh fallback.
  · Motion: Respects prefers-reduced-motion. Haptics on destructive confirm (touch only).
· Mount Point (Gap 1 Closed): All <dialog> elements mount as direct children of <body>, siblings of #root. showModal() makes top-layer inertness authoritative. The inert attribute on #root is never set manually. CI asserts behavior (attempting focus on #root fails), not attributes.

III.A — THE ENGINE BOUNDARY DEFECT COMPENSATOR (WebKit Routing Override)

The browser engine receives perfect native bytecode from the kernel but frequently fails to route these signals correctly across the DOM boundary when crossing into the top-layer <dialog>.

· LLM Implementation Mandate: The AI must not rely on the engine's default focus trap or scroll-lock routing. It must generate manual event interceptors.
· Focus Leak Patch (VoiceOver/iOS): Manually query all focusable elements inside the <dialog> on open. Inject a focusin event listener on document that checks if the active target is outside the dialog. If it is, force event.preventDefault() and bounce focus back to the first focusable element inside.
· Scroll Hijack Patch (iOS): Do not rely on overscroll-behavior: contain. On modal open (touch modality), capture document.body.style.position = 'fixed', top = -currentScrollY, and on close restore the exact scroll position.
· Render Patch (iOS): Force a 1px outline or transform: translateZ(0) wrapper on the dialog to prevent WebKit from misrendering text when position: fixed and transform are used for centering.

---

PART IV — BEHAVIORAL TAXONOMY & FSM

Class Modal Focus Trap Dismissal Role Presentation
Tooltip No No Hover-out / long-press tooltip Anchored
Popover No No (light) Click-out / Esc dialog (non-modal) Anchored
Menu No Roving tabindex Click-out / Esc menu Anchored / bottom sheet (touch)
Toast No No Auto / action status Top (touch) / bottom-right (mouse); aria-live from toastUrgency
Modal dialog Yes Yes Esc / backdrop / action dialog + aria-modal Bottom sheet (touch) / centered (mouse)
Alert dialog Yes Yes Explicit button only alertdialog Centered on all devices

· FSM: closed → opening → open → (suspended) → submitting → (suspended) → success|error → closing → closed
· suspended is entered when a child overlay opens atop this one and exited when the child closes. Owned by the Stack Coordinator. An underlying submitting continues resolving during suspension; its result is applied on resume.
· Toast Queue Policy: Toasts do not enter the stack; they are owned by a separate FIFO queue with a max-3 visible rule; overflow drops oldest with an evidence-record note, never blocks the stack.

---

PART V — THE STACK COORDINATOR

· Data Structure: Ordered stack S = [d₀, d₁, …, dₙ], dₙ top. Entry: { id, presentationMode, isDeepLinked, triggerRef, priorFocusRef, status }.
· Invariants:
  · Exactly one entry has status open or submitting and receives input. All others are suspended.
  · Only the top entry is showModal()-active. Prior dialogs remain in the DOM; on resume their showModal() is re-invoked only if the engine dropped them from the top layer. Closing and re-opening on suspend/resume is forbidden (destroys scroll position and async state).
  · Focus return on child close is the child's triggerRef; on last-close it is d₀.triggerRef.
  · WeakRef Lifetime Rule: triggerRef/priorFocusRef are WeakRef. The coordinator holds a strong Set of live trigger elements only for the duration of the overlay's open lifecycle and clears it in cleanup. A dereferenced-dead trigger on close falls back to document.body focus and records focusReturn: 'fallback-body' in the evidence record.
· popstate + Deep-Link Algorithm (Gap 2):
  · onPushState(entry): if entry.isDeepLinked: history.pushState({ overlayId: entry.id }, '', entry.url) entry.historyIndex = history.length - 1
  · onPopState(event): if S is empty: return (guard). top = S.top(). if top.isDeepLinked AND event.state?.overlayId === top.id: return (no-op). if top.isDeepLinked AND event.state?.overlayId !== top.id: coordinator.dismiss(top, 'back'). elif NOT top.isDeepLinked AND event.state?.overlayId: coordinator.dismiss(top, 'back').
  · History Restoration Contract: On last-close of a deep-linked overlay the coordinator calls history.back() exactly once when historyIndex matches history.length - 1; if the index has drifted, it calls history.replaceState(null, '', d₀.url) and records historyRestore: 'replace'. One restore per overlay, guarded by a restoring flag to swallow the self-generated popstate.

---

PART VI — THE SCHEMA (Provenance-Split)

```typescript
// 1. CALLER-SUPPLIED. Serializable. Persisted to telemetry.
interface OverlayRequest {
  id: string;
  variant: 'modal' | 'alertdialog' | 'popover' | 'toast';
  ariaLabelledBy: string;
  ariaDescribedBy: string;
  dismissible: boolean;
  isDeepLinked: boolean;
  deepLinkUrl?: string; 
  content: string; // RAW. Untrusted. Sanitized at sink.
  toastUrgency?: 'polite' | 'assertive'; 
  hapticFeedbackEnabled: boolean;
  analyticsMeta: { entryPoint: string };
}

// 2. ADAPTER-COMPUTED. Populated on mount. Never caller-supplied.
interface OverlayRuntimeState {
  status: 'closed' | 'opening' | 'open' | 'suspended' | 'submitting' | 'success' | 'error' | 'closing';
  asyncState: 'idle' | 'pending' | 'success' | 'error';
  presentationMode: 'centered' | 'bottom_sheet' | 'full_screen';
  inputModality: 'touch' | 'mouse' | 'keyboard';
  minTargetSizePx: number;
  safeAreaInsets: { top: number; bottom: number; left: number; right: number };
  keyboardOffsetPx: number;
  networkStatus: 'online' | 'offline';
}

// 3. STACK COORDINATOR STATE. Internal. Never leaves Layer 2. Never serialized.
interface StackEntry {
  request: OverlayRequest;
  runtime: OverlayRuntimeState;
  triggerRef: WeakRef<HTMLElement>;
  priorFocusRef: WeakRef<HTMLElement>;
  historyIndex: number | null;
}

// 4. RENDER-TIME SINK. Created fresh. Never stored.
type SafeHTML = TrustedHTML; 
```

· Serialization Contract: OverlayRequest and analyticsMeta are JSON-serializable. OverlayRuntimeState and StackEntry are never persisted. TrustedHTML never appears in any persisted or telemetry-logged type. WeakRef makes StackEntry non-serializable by type; the type-level grep enforces it.

---

PART VII — UNBREAKABLE CONTRACTS

· VII.1 Accessibility (AOM): Focus entry to first interactive element. Focus trap is manually enforced by the Engine Boundary Defect Compensator (III.A). Screen readers announce title on open; toasts use toastUrgency.
· VII.2 Zero-Trust Security: Sink rule: content: string → Trusted Types policy → TrustedHTML → innerHTML. CSP: require-trusted-types-for 'script'; trusted-types overlay-sink;. dangerouslySetInnerHTML forbidden outside SafeContent; CI greps the call site. URL validation via new URL(); reject javascript:, data:, vbscript:.
· VII.3 Internationalization: Logical properties only. Buttons flex to 130% content width without breaking minTargetSizePx.
· VII.4 Forced Colors: @media (forced-colors: active): borders/focus rings use border-color: CanvasText; outline-color: Highlight;; ::backdrop Canvas at 0.8 opacity.

---

PART VIII — GOVERNANCE & CI/CD (The Homekeeper Gates)

Ownership: The LLM inscribes the code. The CI/CD pipeline enforces the rules. A gate that cannot run prints SKIP and is counted separately — SKIP is not PASS.

· Gate 1 — Axe-Core (Playwright): Missing aria-labelledby, broken focus trap, missing role → fail.
· Gate 2 — Hardware Emulation: pointer: coarse emulated; targets < 44px → fail; env(safe-area-inset-bottom) unapplied → fail.
· Gate 3 — Security Fuzzing: dangerouslySetInnerHTML outside SafeContent → fail; javascript: URL bypass → fail; TrustedHTML in a persisted type → fail (type-level grep).
· Gate 4 — Stack Coordinator Tests: Open modal → open alert → close alert → focus returns to modal trigger, modal status open not closed. Deep-linked modal + Back → closes, URL restored. Deep-linked modal + non-deep-linked child + Back → child closes, parent remains. Back with empty stack → no-op.
· Gate 5 — Forced Colors: emulateMedia({ forcedColors: 'active' }) → border and focus ring non-zero contrast against Canvas.
· Gate 6 — Serialization: JSON.stringify(OverlayRequest) must not throw; TrustedHTML in payload → fail.
· Gate 7 — WebKit Matrix: All Playwright tests must execute across Chromium AND WebKit. A pass in Chromium does not excuse a failure in WebKit.
· Gate 8 — Bundle Analysis: Hardware adapter ≤ 5 kb gzipped.

---

PART IX — EXECUTION LIFECYCLE

· Trigger: coordinator.open(request, triggerRef); validate (URL, urgency-if-toast); push to S.
· Adapt & Mount: Adapter reads modality; computes OverlayRuntimeState; injects CSS vars; <dialog> mounts to body sibling of #root; showModal() fires; prior top entry → suspended.
· Focus & Keyboard: Focus to primary action; visualViewport listener active; Phase III.A interceptors injected.
· Interaction: Async → submitting, aria-busy="true", buttons disabled, haptic pulse. Child opens → suspended.
· Resolution: Success → closing; error → focus to error message (role="alert").
· Cleanup: Close current <dialog>; resume parent if suspended; on last-close unmount, focus to original triggerRef (with WeakRef fallback), restore history per Phase V contract, log telemetry.
· Offline Behavior: If networkStatus === 'offline' and request is async → FSM to error, no auto-dismiss. If already submitting when offline fires → abort in-flight request, state → error. Caller may register a retry handler re-invoked on online.

---

CLOSURE TABLE (Prior Gaps)

Prior Gap Closed By
Mount point unspecified Phase III — body sibling of #root; inert never set manually
Stack coordinator had no algorithm Phase V — data structure, invariants, popstate algorithm
Entity conflated caller/adapter/runtime Phase VI — four types, provenance-split
Serialization unspecified Phase VI contract + Gate 6
aria-live urgency not in schema Phase IV toastUrgency; Phase VI schema
Forced colors uncovered Phase VII.4 + Gate 5
Stacking/focus-return untested Gate 4
Offline behavior unspecified Phase IX
Toast queue unowned Phase IV toast queue policy
WeakRef lifetime undefined Phase V lifetime rule + fallback record
History restoration undefined Phase V restoration contract
dvh support gap Phase III fallback chain
WebKit input routing failure Phase III.A Defect Compensator + Gate 7

Still retracted (do not resurrect): the stacked-dialog inert breakage claim (fabricated); the TrustedHTML "type-level lie" claim (overstated); the aria-live "contradiction" (false).
