# Holocorn — Jedi HUD Vibe & Animations Design

**Date:** 2026-03-28
**Status:** Approved
**Scope:** Visual theme overhaul + animation layer across all screens

---

## Summary

Amplify the existing holographic cyberpunk aesthetic with a Jedi Order tactical-HUD direction. The primary accent shifts from cyan to Jedi green. Star Wars atmosphere is evoked through geometry and motion — not IP iconography — so the app feels like a Jedi Archives terminal without being a licensed product.

---

## Color System

| Key (unchanged) | Old value | New value | Usage |
|-----------------|-----------|-----------|-------|
| `Colors.cyan` | `#00ffff` | `#00e676` | All primary accents, borders, text |
| `Colors.cyanDim` | `rgba(0,255,255,0.5)` | `rgba(0,230,118,0.5)` | Dimmed accents |
| `Colors.cyanFaint` | `rgba(0,255,255,0.18)` | `rgba(0,230,118,0.18)` | Card borders, subtle UI |
| `Colors.cyanGhost` | `rgba(0,255,255,0.08)` | `rgba(0,230,118,0.08)` | Card backgrounds |
| `Colors.selfNode` (new) | — | `#ffd700` | "Me" self-node only — Force Gold |
| Background | `#07111a` | unchanged | Keep deep navy |

**Key names are not renamed** — only values change. All existing `Colors.cyan*` usages across the codebase automatically pick up the new green values with no find-replace needed. `Colors.selfNode` is added as a new key. The existing `RELATIONSHIP_COLORS` map is unchanged — each relationship type retains its own color (friend=green, sibling=yellow, partner=pink, etc.).

---

## Graph Screen — `graph.tsx` + `graph.web.tsx`

### Edges
- **Plain colored lines**, no glow, no blur.
- Color sourced from `RELATIONSHIP_COLORS[rel.type]`.
- Line width: `1.8px`, opacity `0.75`.
- **Endpoints are offset by node radius**: each line terminus is computed as `center ± r * unitVector` so lines stop at the node circumference, never entering the circle.
  - Formula: `rimPoint(cx1,cy1,r1, cx2,cy2) → [cx1 + r1*(cx2-cx1)/dist, cy1 + r1*(cy2-cy1)/dist]`
  - Applied to both endpoints of every edge after each D3 tick.

### Self "Me" Node
- Color: Force Gold `#ffd700`, radius `22px`, shadow `0 0 20px rgba(255,215,0,0.55)`.

### Contact Nodes
- Background/border retain `RELATIONSHIP_COLORS`-derived coloring from tag map (existing logic).
- Default (no tag): border `rgba(0,230,118,0.65)`, background `rgba(0,230,118,0.22)`.

### Radar Sweep (new — native Skia + web SVG)
- A rotating line originating from the "Me" node center, length = 55px, fading to transparent.
- Full rotation every 4 seconds, driven by Reanimated `useSharedValue` + `withRepeat(withTiming(...))`.
- On native: Skia `Line` inside the canvas, color `rgba(0,220,100,0.8)`.
- On web: SVG `<line>` element with CSS `animation: sweep 4s linear infinite`.
- A faint circle ring (`r=55px`, `rgba(0,220,100,0.18)`) marks the sweep boundary.

### HUD Overlay (new)
- Corner brackets on the canvas container — four `<View>` elements at absolute corners, each with two borders forming an L-shape, color `rgba(0,220,100,0.5)`, `12×12px`.
- Top-left label: `// JEDI ARCHIVES`, top-right: `FORCE · ACTIVE`.
- Bottom-left: `NODES: N`, bottom-right: `LINKS: N` (derived from data).

### Tactical Grid (new — web only, optional native)
- Very faint green grid: `rgba(0,200,80,0.055)` lines every `28px`.
- On web: CSS `background-image` with two `linear-gradient` layers.
- On native (Skia): skip — too many draw calls for mobile perf.

### Force Ripple on Node Tap (new)
- Tapping a node emits 2 concentric rings that expand and fade out over 600ms.
- Driven by Reanimated `useSharedValue` sequences with `withTiming`.
- On native: Skia animated `Circle` with `style="stroke"`.
- On web: absolutely positioned `<View>` with `border-radius:50%` animated via RN Animated.

---

## HoloCard Component — `src/components/HoloCard.tsx`

### Scan Line Upgrade
- Change scan line color: `rgba(0,230,118,0.4)` (green).
- Keep existing 4000ms loop.

### Glitch Effect (new)
- Randomly (avg every 8–12s) trigger a brief glitch: rapid double-scan + `opacity` drop to `0.82` for 80ms.
- Implemented as a second `Animated.Value` for opacity, fired by a `setTimeout` with jittered delay that resets after each trigger.
- No visual change to layout — just opacity flicker.

### Corner Brackets (new)
- Four small L-shaped bracket overlays at the card corners, identical in geometry to the graph HUD brackets but `10×10px`.
- Color `rgba(0,220,100,0.3)`.
- Rendered as `position: absolute` `<View>` elements inside the card.

---

## Tab Bar — `app/(tabs)/_layout.tsx`

### Lightsaber Active Indicator (new)
- Active tab shows a `20×2px` glowing bar below the icon.
- Color `#00e676`, shadow glow: `0 0 6px #00e676, 0 0 14px rgba(0,230,118,0.5)` (web via `boxShadow`; native via `shadowColor`/`shadowRadius`).
- Implemented as a `<View>` rendered conditionally in `TabIcon` when `active === true`.
- No entry animation — the bar appears/disappears instantly. Reanimated inside `tabBarIcon` is avoided because expo-router's tab bar wraps the icon in a native pressable that can clip transforms unpredictably.

### Colors
- `tabBarActiveTintColor`: `#00e676`.
- `tabBarInactiveTintColor`: `rgba(0,230,118,0.3)`.
- Border top: `rgba(0,200,80,0.14)`.

---

## Avatar Pulse Ring

Applied to:
- **People list** (`app/(tabs)/people.tsx`) — each contact avatar.
- **Contact detail** (`app/contact/[id].tsx`) — the large identity card avatar.

### Behavior
- A single ring expands from avatar radius to ~1.6× radius and fades out over 2.5s, then repeats with a 0.8s delay.
- On native: `Animated.loop` on `scale` + `opacity`.
- On web: CSS `animation` on an absolutely-positioned `<View>` sibling of the avatar circle.
- Color matches the node's tag color if available, otherwise `rgba(0,220,100,0.35)`.

---

## Starfield Background

A shared component `StarfieldBackground` rendered behind all tab screens.

### Implementation
- Array of ~80 star objects with randomized `x`, `y`, `size` (0.5–2px), `opacity`, and `twinkle duration`.
- On native: Skia `Canvas` with `Circle` primitives, driven by a single Reanimated `useSharedValue` clock that modulates each star's opacity via a sine offset.
- On web: absolutely-positioned `<View>` elements with CSS `animation: twinkle`.
- Rendered in `app/(tabs)/_layout.tsx` — the tabs layout is wrapped in a `<View style={{flex:1}}>` and `StarfieldBackground` is placed as a sibling before `<Tabs>` with `StyleSheet.absoluteFill` + `pointerEvents: 'none'`. This confines stars to tab screens only (not modals or detail screens).
- Stars are static (no parallax) to keep perf impact negligible.

---

## Transmission Overlay — `src/components/TransmissionOverlay.tsx`

### Updates
- Border: `rgba(0,220,100,0.4)` (green, was blue).
- Corner brackets: slide in from outside on mount — each bracket animates `translateX`/`translateY` from ±20px to 0 over 400ms with `withSpring`.
- Pulse ring: green `rgba(0,220,100,0.4)`.
- Label: `// FORCE MESSAGE //` (was `// INCOMING TRANSMISSION //`).
- Avatar border: `rgba(0,220,100,0.6)`.
- Avatar glow: `shadowColor: rgba(0,220,100,1)`.

---

## FAB Hyperspace Ripple

Applied to the "+ NEW COMM" FAB (`app/(tabs)/comms.tsx`) and "+ NEW" button (`app/(tabs)/people.tsx`).

### Behavior
- On press: 3 speed-line streaks radiate outward from the button center, each at a random angle, expanding over 300ms and fading.
- Implemented as Reanimated `useSharedValue` arrays, rendered as thin rotated `<View>` strips via `useAnimatedStyle`.
- Navigation fires after the animation completes (300ms delay).
- On web: CSS keyframe equivalent using `@keyframes`.

---

## Screen Labels

Minor copy updates to reinforce the Jedi Archives theme:

| Screen | Old label | New label |
|--------|-----------|-----------|
| Graph | `// LATTICE · GRAPH` | `// JEDI ARCHIVES · LATTICE` |
| People | `// PEOPLE · N NODES` | `// JEDI ARCHIVES · N NODES` |
| Drift | `// STELLAR DRIFT` | unchanged |
| Comms | `// COMMS · TRANSMISSIONS` | unchanged |

---

## Implementation Order

1. **Theme tokens** — update `src/theme/colors.ts` (change values of `cyan*` keys to green, add `selfNode` gold key).
2. **StarfieldBackground component** — new `src/components/StarfieldBackground.tsx`.
3. **HoloCard upgrades** — green scan line, corner brackets, glitch flicker.
4. **Tab bar** — lightsaber indicator, updated colors.
5. **Graph edges** — rim-to-rim offset, plain colors; radar sweep + HUD overlay.
6. **Avatar pulse ring** — People list + Contact detail.
7. **TransmissionOverlay** — green palette, sliding corner brackets.
8. **FAB hyperspace ripple** — Comms + People.
9. **Force ripple on graph node tap**.

---

## Out of Scope

- No Lottie files or external animation assets.
- No changes to data model, routing, or repository layer.
- No new screens.
- Tactical grid on native graph is skipped (perf).
- No lightsaber handle rendering or explicit Star Wars iconography/IP.
