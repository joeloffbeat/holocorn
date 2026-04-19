# Jedi HUD Vibe & Animations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Overhaul Holocorn's visual theme from cyan holographic to Jedi-green tactical HUD, adding starfield, radar sweep, lightsaber tab indicator, avatar pulse rings, HoloCard glitch, force ripple on graph tap, and hyperspace FAB ripple.

**Architecture:** Change the `Colors.cyan*` token values in-place (no key renames, zero downstream refactoring needed). New animation components (`StarfieldBackground`, `AvatarPulseRing`, `HyperspaceFAB`) are isolated — screens consume them without knowing animation internals. Graph changes happen in both `graph.tsx` (native Skia) and `graph.web.tsx` (React Native Web SVG) in parallel.

**Tech Stack:** React Native + Expo SDK 54, `react-native-reanimated` 4.1, `@shopify/react-native-skia` 2.2, `react-native-gesture-handler`, Jest + jest-expo

---

## File Map

| File | Change |
|------|--------|
| `src/theme/colors.ts` | Change cyan→green values; add `selfNode` gold |
| `src/components/StarfieldBackground.tsx` | **New** — 70-star backdrop, static native / CSS-animated web |
| `src/components/HoloCard.tsx` | Green scan line, corner brackets, glitch flicker |
| `src/components/AvatarPulseRing.tsx` | **New** — expanding ring animation around avatars |
| `src/components/HyperspaceFAB.tsx` | **New** — FAB wrapper with streak-ripple on press |
| `src/components/TransmissionOverlay.tsx` | Green palette, sliding corner brackets, new label |
| `app/(tabs)/_layout.tsx` | Add `StarfieldBackground`; lightsaber tab indicator |
| `app/(tabs)/graph.tsx` | Rim edges, plain colors, radar sweep, HUD, force ripple |
| `app/(tabs)/graph.web.tsx` | Same as graph.tsx but web SVG/CSS paths |
| `app/(tabs)/people.tsx` | Avatar pulse ring; swap FAB to `HyperspaceFAB` |
| `app/(tabs)/comms.tsx` | Swap FAB to `HyperspaceFAB` |
| `app/contact/[id].tsx` | Avatar pulse ring on identity card |
| `src/domain/services/rimPoint.ts` | **New** — pure math helper, unit-tested |
| `src/domain/services/rimPoint.test.ts` | **New** — unit tests for rimPoint |

---

## Task 1: Theme Tokens

**Files:**
- Modify: `src/theme/colors.ts`

- [ ] **Update color values in `src/theme/colors.ts`**

Replace the entire file with:

```typescript
export const Colors = {
  background: '#07111a',
  backgroundCard: 'rgba(0,230,118,0.04)',
  backgroundOverlay: 'rgba(0,5,20,0.92)',

  cyan: '#00e676',
  cyanDim: 'rgba(0,230,118,0.5)',
  cyanFaint: 'rgba(0,230,118,0.18)',
  cyanGhost: 'rgba(0,230,118,0.08)',

  selfNode: '#ffd700',

  green: '#00e676',
  pink: '#ff4081',
  yellow: '#ffea00',
  violet: '#9c27b0',
  blue: '#90caf9',

  textPrimary: '#e0f7fa',
  textSecondary: 'rgba(224,247,250,0.6)',
  textMuted: 'rgba(0,230,118,0.4)',

  border: 'rgba(0,230,118,0.18)',
  borderActive: 'rgba(0,230,118,0.6)',

  categoryBirthday: '#00e676',
  categoryAnniversary: '#ff4081',
  categoryReminder: '#00e676',

  nodeDefault: 'rgba(0,230,118,0.25)',
  nodeSelf: '#ffd700',
  edgeDefault: 'rgba(0,230,118,0.2)',
} as const;

export const RELATIONSHIP_COLORS: Record<string, string> = {
  friend:       '#00e676',
  sibling:      '#ffea00',
  spouse:       '#ff4081',
  partner:      '#ff4081',
  parent:       '#90caf9',
  child:        '#80cbc4',
  acquaintance: '#9c27b0',
  mentor:       '#ff6d00',
  mentee:       '#ff6d00',
  colleague:    '#ce93d8',
  other:        'rgba(0,230,118,0.5)',
};

export type ColorKey = keyof typeof Colors;
```

- [ ] **Commit**

```bash
git add src/theme/colors.ts
git commit -m "feat: shift primary accent to Jedi green, add selfNode gold"
```

---

## Task 2: rimPoint Utility

**Files:**
- Create: `src/domain/services/rimPoint.ts`
- Create: `src/domain/services/rimPoint.test.ts`

- [ ] **Write the failing tests**

Create `src/domain/services/rimPoint.test.ts`:

```typescript
import { rimPoint } from './rimPoint';

describe('rimPoint', () => {
  it('returns a point on the circumference of the source circle toward target', () => {
    // Source at (0,0) r=10, target at (100,0)
    const [x, y] = rimPoint(0, 0, 10, 100, 0);
    expect(x).toBeCloseTo(10);
    expect(y).toBeCloseTo(0);
  });

  it('returns a point on the circumference of the target circle toward source', () => {
    // Target at (100,0) r=10, aimed back toward (0,0)
    const [x, y] = rimPoint(100, 0, 10, 0, 0);
    expect(x).toBeCloseTo(90);
    expect(y).toBeCloseTo(0);
  });

  it('works for diagonal directions', () => {
    // Source at (0,0) r=10, target at (30,40) — dist=50
    // unit vector = (0.6, 0.8), rim = (6, 8)
    const [x, y] = rimPoint(0, 0, 10, 30, 40);
    expect(x).toBeCloseTo(6);
    expect(y).toBeCloseTo(8);
  });

  it('does not divide by zero when source equals target', () => {
    // Degenerate: same point → returns source unchanged
    expect(() => rimPoint(50, 50, 10, 50, 50)).not.toThrow();
  });
});
```

- [ ] **Run test to verify failure**

```bash
npx jest src/domain/services/rimPoint.test.ts --no-coverage
```

Expected: FAIL with "Cannot find module './rimPoint'"

- [ ] **Implement rimPoint**

Create `src/domain/services/rimPoint.ts`:

```typescript
/**
 * Returns the point on the circumference of a circle centered at (cx1,cy1)
 * with radius r1, in the direction of (cx2,cy2).
 *
 * Use for both endpoints of a graph edge to produce lines that stop at
 * node boundaries rather than passing through node centers.
 */
export function rimPoint(
  cx1: number, cy1: number, r1: number,
  cx2: number, cy2: number,
): [number, number] {
  const dx = cx2 - cx1;
  const dy = cy2 - cy1;
  const dist = Math.sqrt(dx * dx + dy * dy) || 1;
  return [cx1 + r1 * (dx / dist), cy1 + r1 * (dy / dist)];
}
```

- [ ] **Run test to verify pass**

```bash
npx jest src/domain/services/rimPoint.test.ts --no-coverage
```

Expected: PASS — 4 tests

- [ ] **Commit**

```bash
git add src/domain/services/rimPoint.ts src/domain/services/rimPoint.test.ts
git commit -m "feat: add rimPoint utility for graph edge clipping"
```

---

## Task 3: StarfieldBackground Component

**Files:**
- Create: `src/components/StarfieldBackground.tsx`
- Modify: `app/(tabs)/_layout.tsx`

- [ ] **Create `src/components/StarfieldBackground.tsx`**

```typescript
import React, { useEffect, useMemo } from 'react';
import { View, StyleSheet, Platform } from 'react-native';

interface StarConfig {
  left: number;   // 0–100 (percent of width)
  top: number;    // 0–100 (percent of height)
  size: number;   // px
  opacity: number;
  duration: number; // ms — web twinkling only
  delay: number;    // ms — web twinkling only
}

// Deterministic star positions (avoids Math.random() on every render).
const STARS: StarConfig[] = Array.from({ length: 70 }, (_, i) => ({
  left:     (i * 137.508) % 100,
  top:      (i * 97.301)  % 100,
  size:     ((i * 31) % 15) / 10 + 0.5,
  opacity:  ((i * 17) % 6)  / 10 + 0.08,
  duration: 2000 + ((i * 73) % 3000),
  delay:    (i * 53) % 4000,
}));

export function StarfieldBackground() {
  // Inject CSS keyframe once on web
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    if (document.getElementById('sf-twinkle-style')) return;
    const style = document.createElement('style');
    style.id = 'sf-twinkle-style';
    style.textContent = `@keyframes sf-twinkle { from { opacity: 0.04; } to { opacity: 0.75; } }`;
    document.head.appendChild(style);
  }, []);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {STARS.map((star, i) => (
        <View
          key={i}
          style={[
            styles.star,
            {
              left: `${star.left}%` as any,
              top: `${star.top}%` as any,
              width: star.size,
              height: star.size,
              borderRadius: star.size / 2,
              opacity: star.opacity,
              // Web-only: CSS twinkling animation
              ...(Platform.OS === 'web' ? {
                // @ts-ignore — RNW accepts animationName etc.
                animationName: 'sf-twinkle',
                animationDuration: `${star.duration}ms`,
                animationDelay: `${star.delay}ms`,
                animationTimingFunction: 'ease-in-out',
                animationIterationCount: 'infinite',
                animationDirection: 'alternate',
              } : {}),
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  star: {
    position: 'absolute',
    backgroundColor: '#ffffff',
  },
});
```

- [ ] **Integrate into `app/(tabs)/_layout.tsx`**

The existing file exports a `TabsLayout` function that returns `<Tabs>`. Wrap it so the starfield sits behind the tabs. Replace the entire file:

```typescript
import { Tabs } from 'expo-router';
import { Text, StyleSheet, Platform, Dimensions, View } from 'react-native';
import { Colors, Typography } from '@/theme';
import { StarfieldBackground } from '@/components/StarfieldBackground';

const isDesktopWeb = Platform.OS === 'web' && Dimensions.get('window').width >= 768;

function TabIcon({ label, active }: { label: string; active: boolean }) {
  return (
    <View style={styles.iconWrapper}>
      <Text style={[styles.icon, active && styles.iconActive]}>{label}</Text>
      {active && <View style={styles.saberBar} />}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <View style={styles.root}>
      <StarfieldBackground />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: styles.tabBar,
          tabBarActiveTintColor: Colors.cyan,
          tabBarInactiveTintColor: 'rgba(0,230,118,0.3)',
          tabBarLabelStyle: styles.tabLabel,
        }}
      >
        <Tabs.Screen
          name="graph"
          options={{
            title: 'Graph',
            tabBarIcon: ({ focused }) => <TabIcon label="⬡" active={focused} />,
          }}
        />
        <Tabs.Screen
          name="people"
          options={{
            title: 'People',
            tabBarIcon: ({ focused }) => <TabIcon label="◈" active={focused} />,
          }}
        />
        <Tabs.Screen
          name="drift"
          options={{
            title: 'Drift',
            tabBarIcon: ({ focused }) => <TabIcon label="◷" active={focused} />,
          }}
        />
        <Tabs.Screen
          name="comms"
          options={{
            title: 'Comms',
            tabBarIcon: ({ focused }) => <TabIcon label="📡" active={focused} />,
          }}
        />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabBar: {
    backgroundColor: 'rgba(5,10,8,0.97)',
    borderTopColor: 'rgba(0,200,80,0.14)',
    borderTopWidth: 1,
    height: isDesktopWeb ? 64 : 60,
    paddingBottom: isDesktopWeb ? 10 : 8,
  },
  tabLabel: {
    fontFamily: Typography.fontMono,
    fontSize: isDesktopWeb ? 11 : 8,
    textTransform: 'uppercase',
    letterSpacing: 0.08,
  },
  iconWrapper: {
    alignItems: 'center',
    gap: 3,
  },
  icon: {
    fontSize: isDesktopWeb ? 22 : 18,
    color: 'rgba(0,230,118,0.3)',
  },
  iconActive: {
    color: Colors.cyan,
  },
  saberBar: {
    width: 20,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#00e676',
    // Native shadow
    shadowColor: '#00e676',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 5,
    elevation: 4,
  },
});
```

- [ ] **Commit**

```bash
git add src/components/StarfieldBackground.tsx app/(tabs)/_layout.tsx
git commit -m "feat: add StarfieldBackground and lightsaber tab indicator"
```

---

## Task 4: HoloCard Upgrades

**Files:**
- Modify: `src/components/HoloCard.tsx`

- [ ] **Replace `src/components/HoloCard.tsx`**

```typescript
import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, ViewStyle, Animated } from 'react-native';
import { Colors, Spacing } from '@/theme';

interface HoloCardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  scanLine?: boolean;
}

export function HoloCard({ children, style, scanLine = true }: HoloCardProps) {
  const scanAnim  = useRef(new Animated.Value(0)).current;
  const glitchAnim = useRef(new Animated.Value(1)).current;

  // Scan line loop
  useEffect(() => {
    if (!scanLine) return;
    const loop = Animated.loop(
      Animated.timing(scanAnim, { toValue: 1, duration: 4000, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [scanLine, scanAnim]);

  // Glitch: random opacity flicker every 8–12 s
  useEffect(() => {
    let cancelled = false;
    function scheduleGlitch() {
      const delay = 8000 + Math.random() * 4000;
      setTimeout(() => {
        if (cancelled) return;
        Animated.sequence([
          Animated.timing(glitchAnim, { toValue: 0.82, duration: 40, useNativeDriver: true }),
          Animated.timing(glitchAnim, { toValue: 1,    duration: 40, useNativeDriver: true }),
          Animated.timing(glitchAnim, { toValue: 0.88, duration: 30, useNativeDriver: true }),
          Animated.timing(glitchAnim, { toValue: 1,    duration: 50, useNativeDriver: true }),
        ]).start(() => { if (!cancelled) scheduleGlitch(); });
      }, delay);
    }
    scheduleGlitch();
    return () => { cancelled = true; };
  }, [glitchAnim]);

  return (
    <Animated.View style={[styles.card, style, { opacity: glitchAnim }]}>
      {/* Corner brackets */}
      <View style={[styles.bracket, styles.bracketTL]} pointerEvents="none" />
      <View style={[styles.bracket, styles.bracketTR]} pointerEvents="none" />
      <View style={[styles.bracket, styles.bracketBL]} pointerEvents="none" />
      <View style={[styles.bracket, styles.bracketBR]} pointerEvents="none" />

      {/* Scan line */}
      {scanLine && (
        <Animated.View
          style={[
            styles.scanLine,
            {
              transform: [{
                translateY: scanAnim.interpolate({ inputRange: [0, 1], outputRange: [-2, 300] }),
              }],
              opacity: scanAnim.interpolate({ inputRange: [0, 0.8, 1], outputRange: [0.7, 0.4, 0] }),
            },
          ]}
          pointerEvents="none"
        />
      )}
      <View style={styles.texture} pointerEvents="none" />
      {children}
    </Animated.View>
  );
}

const BRACKET = 10;
const BC = 'rgba(0,220,100,0.3)';

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.backgroundCard,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Spacing.cardRadius,
    padding: Spacing.cardPadding,
    overflow: 'hidden',
    position: 'relative',
  },
  scanLine: {
    position: 'absolute', left: 0, right: 0, height: 2,
    backgroundColor: 'rgba(0,230,118,0.4)', zIndex: 10,
  },
  texture: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.025, backgroundColor: Colors.cyan, zIndex: 1,
  },
  // Corner brackets — each is an L-shape via two bordered sides
  bracket: {
    position: 'absolute', width: BRACKET, height: BRACKET, zIndex: 20,
  },
  bracketTL: { top: 5, left: 5, borderTopWidth: 1, borderLeftWidth: 1,  borderColor: BC },
  bracketTR: { top: 5, right: 5, borderTopWidth: 1, borderRightWidth: 1, borderColor: BC },
  bracketBL: { bottom: 5, left: 5, borderBottomWidth: 1, borderLeftWidth: 1, borderColor: BC },
  bracketBR: { bottom: 5, right: 5, borderBottomWidth: 1, borderRightWidth: 1, borderColor: BC },
});
```

- [ ] **Commit**

```bash
git add src/components/HoloCard.tsx
git commit -m "feat: HoloCard — green scan line, corner brackets, glitch flicker"
```

---

## Task 5: Graph Edges — Rim-to-Rim, Plain Colors

**Files:**
- Modify: `app/(tabs)/graph.tsx`
- Modify: `app/(tabs)/graph.web.tsx`

Both files share the same D3 tick logic that builds `renderedLinks`. The change is in that tick callback.

- [ ] **Update `app/(tabs)/graph.tsx` — tick callback + edge rendering**

Add the import at the top of the file:
```typescript
import { rimPoint } from '@/domain/services/rimPoint';
```

In the `useEffect` that builds the D3 simulation, find the `'tick'` handler and replace the `lks` computation:

```typescript
// BEFORE:
const lks = linkData.map((l) => {
  const s = l.source as NodeDatum;
  const t = l.target as NodeDatum;
  return { x1: s.x ?? W / 2, y1: s.y ?? GRAPH_H / 2, x2: t.x ?? W / 2, y2: t.y ?? GRAPH_H / 2, type: l.label };
});

// AFTER:
const nodeR = (id: string) => id === '__you__' ? 26 : 20;
const lks = linkData.map((l) => {
  const s = l.source as NodeDatum;
  const t = l.target as NodeDatum;
  const sx = s.x ?? W / 2, sy = s.y ?? GRAPH_H / 2;
  const tx = t.x ?? W / 2, ty = t.y ?? GRAPH_H / 2;
  const [x1, y1] = rimPoint(sx, sy, nodeR(s.id), tx, ty);
  const [x2, y2] = rimPoint(tx, ty, nodeR(t.id), sx, sy);
  return { x1, y1, x2, y2, type: l.label };
});
```

In the Skia `Canvas` section, update the `<Line>` color to use `Colors.cyanFaint` as fallback:

```typescript
// BEFORE:
color={RELATIONSHIP_COLORS[link.type] ?? 'rgba(0,255,255,0.18)'}
// AFTER:
color={RELATIONSHIP_COLORS[link.type] ?? Colors.cyanFaint}
strokeWidth={1.8}
```

Also add `import { Colors } from '@/theme';` if not already present (it already is).

Also update the self-node circle color from `'rgba(0,255,255,0.85)'` to `Colors.selfNode`:

```typescript
// In the node Circle rendering:
const color = node.isSelf
  ? Colors.selfNode                                              // Force Gold
  : isSelected
  ? (tagHex ? hexToRgba(tagHex, 0.75) : 'rgba(0,230,118,0.65)')
  : (tagHex ? hexToRgba(tagHex, 0.45) : 'rgba(0,230,118,0.28)');
const strokeColor = node.isSelf
  ? Colors.selfNode
  : tagHex ? hexToRgba(tagHex, 0.7) : 'rgba(0,230,118,0.55)';
```

- [ ] **Update `app/(tabs)/graph.web.tsx` — same tick + color changes**

Add import:
```typescript
import { rimPoint } from '@/domain/services/rimPoint';
import { Colors } from '@/theme';
```

Same `lks` replacement in the tick callback (identical to native above).

Update node colors in the render section:
```typescript
// BEFORE:
const bgColor = node.isSelf
  ? 'rgba(0,255,255,0.85)'
  : ...
  : (tagHex ? hexToRgba(tagHex, 0.45) : 'rgba(0,255,255,0.28)');
const borderColor = node.isSelf
  ? 'rgba(0,255,255,0.85)'
  : tagHex ? hexToRgba(tagHex, 0.7) : 'rgba(0,255,255,0.55)';

// AFTER:
const bgColor = node.isSelf
  ? Colors.selfNode
  : isSelected
  ? (tagHex ? hexToRgba(tagHex, 0.75) : 'rgba(0,230,118,0.65)')
  : (tagHex ? hexToRgba(tagHex, 0.45) : 'rgba(0,230,118,0.28)');
const borderColor = node.isSelf
  ? Colors.selfNode
  : tagHex ? hexToRgba(tagHex, 0.7) : 'rgba(0,230,118,0.55)';
```

Update `EdgeLine` color fallback in the render:
```typescript
// BEFORE:
color={RELATIONSHIP_COLORS[link.type] ?? 'rgba(0,255,255,0.28)'}
// AFTER:
color={RELATIONSHIP_COLORS[link.type] ?? Colors.cyanFaint}
```

- [ ] **Commit**

```bash
git add app/\(tabs\)/graph.tsx app/\(tabs\)/graph.web.tsx
git commit -m "feat: graph edges clip to node rims, plain relationship colors"
```

---

## Task 6: Graph Radar Sweep + HUD Overlay

**Files:**
- Modify: `app/(tabs)/graph.tsx`
- Modify: `app/(tabs)/graph.web.tsx`

- [ ] **Update `app/(tabs)/graph.tsx` — radar + HUD**

Add Reanimated imports at the top (they're already imported — verify `withRepeat`, `withTiming`, `Easing` are present; add if missing):

```typescript
import Animated, {
  useSharedValue, useAnimatedStyle,
  withRepeat, withTiming, Easing,
} from 'react-native-reanimated';
```

After the existing shared values block (translateX, translateY, scale, etc.), add:

```typescript
// Radar rotation
const radarAngle = useSharedValue(0);

useEffect(() => {
  radarAngle.value = withRepeat(
    withTiming(360, { duration: 4000, easing: Easing.linear }),
    -1,
    false,
  );
}, [radarAngle]);

const radarStyle = useAnimatedStyle(() => ({
  transform: [{ rotate: `${radarAngle.value}deg` }],
}));
```

In the JSX, inside the `<Animated.View style={[StyleSheet.absoluteFill, transformStyle]}>` block, after the `<Canvas>` block and before the tap target nodes, add the radar and HUD overlay:

```typescript
{/* Radar sweep around Me node */}
{(() => {
  const mePos = positions.get('__you__');
  if (!mePos) return null;
  return (
    <>
      {/* Ring boundary */}
      <View
        style={{
          position: 'absolute',
          width: 110, height: 110,
          left: mePos.x - 55, top: mePos.y - 55,
          borderRadius: 55,
          borderWidth: 1,
          borderColor: 'rgba(0,220,100,0.18)',
        }}
        pointerEvents="none"
      />
      {/* Rotating arm */}
      <Animated.View
        style={[
          {
            position: 'absolute',
            width: 110, height: 110,
            left: mePos.x - 55, top: mePos.y - 55,
          },
          radarStyle,
        ]}
        pointerEvents="none"
      >
        <View
          style={{
            position: 'absolute',
            left: 55, top: 53,
            width: 55, height: 2,
            borderRadius: 1,
            backgroundColor: 'transparent',
            // Gradient-like fade via a thin overlay
          }}
        >
          {/* Arm: bright at origin, fades to transparent */}
          <View style={{
            position: 'absolute', inset: 0,
            backgroundColor: 'rgba(0,220,100,0.85)',
            borderRadius: 1,
            // Web shadow for glow; native shadow
            shadowColor: '#00e676',
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 0.9,
            shadowRadius: 4,
          }} />
        </View>
      </Animated.View>
    </>
  );
})()}

{/* HUD corner brackets — on the canvas container, not inside transform */}
```

After the closing `</Animated.View>` of the `transformStyle` block, add HUD brackets and labels inside the `<View style={styles.canvasContainer}>`:

```typescript
{/* HUD overlay — fixed to canvas container, not affected by pan/zoom */}
<View style={styles.hudOverlay} pointerEvents="none">
  {/* Top-left bracket */}
  <View style={[styles.hudBracket, styles.hudBracketTL]} />
  {/* Top-right bracket */}
  <View style={[styles.hudBracket, styles.hudBracketTR]} />
  {/* Bottom-left bracket */}
  <View style={[styles.hudBracket, styles.hudBracketBL]} />
  {/* Bottom-right bracket */}
  <View style={[styles.hudBracket, styles.hudBracketBR]} />
  {/* HUD labels */}
  <Text style={styles.hudLabelTL}>// JEDI ARCHIVES</Text>
  <Text style={styles.hudLabelTR}>FORCE · ACTIVE</Text>
  <Text style={styles.hudLabelBL}>NODES: {contacts.length}</Text>
  <Text style={styles.hudLabelBR}>LINKS: {allRels.filter(r => !r.isSuggestion).length}</Text>
</View>
```

Add to the `styles` StyleSheet:

```typescript
hudOverlay: {
  ...StyleSheet.absoluteFillObject,
},
hudBracket: {
  position: 'absolute',
  width: 14, height: 14,
},
hudBracketTL: { top: 10, left: 10, borderTopWidth: 1.5, borderLeftWidth: 1.5,  borderColor: 'rgba(0,220,100,0.5)' },
hudBracketTR: { top: 10, right: 10, borderTopWidth: 1.5, borderRightWidth: 1.5, borderColor: 'rgba(0,220,100,0.5)' },
hudBracketBL: { bottom: 10, left: 10, borderBottomWidth: 1.5, borderLeftWidth: 1.5, borderColor: 'rgba(0,220,100,0.5)' },
hudBracketBR: { bottom: 10, right: 10, borderBottomWidth: 1.5, borderRightWidth: 1.5, borderColor: 'rgba(0,220,100,0.5)' },
hudLabelTL: {
  position: 'absolute', top: 12, left: 32,
  fontFamily: Typography.fontMono, fontSize: 7,
  color: 'rgba(0,220,100,0.38)', letterSpacing: 0.14,
},
hudLabelTR: {
  position: 'absolute', top: 12, right: 32,
  fontFamily: Typography.fontMono, fontSize: 7,
  color: 'rgba(0,220,100,0.38)', letterSpacing: 0.14,
},
hudLabelBL: {
  position: 'absolute', bottom: 12, left: 32,
  fontFamily: Typography.fontMono, fontSize: 7,
  color: 'rgba(0,220,100,0.28)', letterSpacing: 0.1,
},
hudLabelBR: {
  position: 'absolute', bottom: 12, right: 32,
  fontFamily: Typography.fontMono, fontSize: 7,
  color: 'rgba(0,220,100,0.28)', letterSpacing: 0.1,
},
```

Make sure `Typography` is imported: `import { Colors, Typography, Spacing } from '@/theme';` (already present).

- [ ] **Update `app/(tabs)/graph.web.tsx` — radar + HUD (CSS approach)**

Web version doesn't use Reanimated. Add the radar as a CSS-animated `<View>`.

Inject the keyframe once (add after the existing `useEffect` for wheel zoom):

```typescript
useEffect(() => {
  if (typeof document === 'undefined') return;
  if (document.getElementById('radar-sweep-style')) return;
  const style = document.createElement('style');
  style.id = 'radar-sweep-style';
  style.textContent = `@keyframes radar-sweep { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`;
  document.head.appendChild(style);
}, []);
```

Inside the transformed inner `<View>` (the one that has `transform: [translateX, translateY, scale]`), after `renderedLinks` and nodes, add:

```typescript
{/* Radar sweep */}
{(() => {
  const mePos = positions.get('__you__');
  if (!mePos) return null;
  return (
    <>
      {/* Ring */}
      <View style={{
        position: 'absolute',
        width: 110, height: 110,
        left: mePos.x - 55, top: mePos.y - 55,
        borderRadius: 55,
        borderWidth: 1,
        borderColor: 'rgba(0,220,100,0.18)',
      }} />
      {/* Rotating arm container */}
      <View style={{
        position: 'absolute',
        width: 110, height: 110,
        left: mePos.x - 55, top: mePos.y - 55,
        // @ts-ignore
        animation: 'radar-sweep 4s linear infinite',
      }}>
        <View style={{
          position: 'absolute',
          left: 55, top: 53.5,
          width: 55, height: 1.5,
          borderRadius: 1,
          backgroundColor: 'rgba(0,220,100,0.8)',
        }} />
      </View>
    </>
  );
})()}
```

After the closing `</View>` of the transformed container, add HUD overlay inside `containerRef` View (same placement as native):

```typescript
{/* HUD overlay */}
<View style={StyleSheet.absoluteFill} pointerEvents="none">
  <View style={[styles.hudBracket, styles.hudBracketTL]} />
  <View style={[styles.hudBracket, styles.hudBracketTR]} />
  <View style={[styles.hudBracket, styles.hudBracketBL]} />
  <View style={[styles.hudBracket, styles.hudBracketBR]} />
  <Text style={styles.hudLabelTL}>// JEDI ARCHIVES</Text>
  <Text style={styles.hudLabelTR}>FORCE · ACTIVE</Text>
  <Text style={styles.hudLabelBL}>NODES: {contacts.filter(c => c.id !== '__you__').length}</Text>
  <Text style={styles.hudLabelBR}>LINKS: {allRels.filter(r => !r.isSuggestion).length}</Text>
</View>
```

Add the same `hud*` styles to `graph.web.tsx`'s `StyleSheet.create` (identical to native styles above).

- [ ] **Commit**

```bash
git add app/\(tabs\)/graph.tsx app/\(tabs\)/graph.web.tsx
git commit -m "feat: graph radar sweep + Jedi Archives HUD overlay"
```

---

## Task 7: Force Ripple on Graph Node Tap

**Files:**
- Modify: `app/(tabs)/graph.tsx`
- Modify: `app/(tabs)/graph.web.tsx`

- [ ] **Update `app/(tabs)/graph.tsx` — force ripple**

Add ripple state after the existing `useState` declarations:

```typescript
const [ripple, setRipple] = useState<{ x: number; y: number; key: number } | null>(null);
const rippleScale  = useRef(new Animated.Value(0.3)).current;
const rippleScale2 = useRef(new Animated.Value(0.3)).current;
const rippleOpacity  = useRef(new Animated.Value(0.8)).current;
const rippleOpacity2 = useRef(new Animated.Value(0.8)).current;
```

Note: using RN `Animated` (not Reanimated) here since these are per-event animations, not continuous loops.

Update `handleNodePress` to trigger the ripple:

```typescript
function handleNodePress(id: string) {
  // Fire ripple at the tapped node's current position
  const pos = positions.get(id);
  if (pos) {
    const key = Date.now();
    setRipple({ x: pos.x, y: pos.y, key });
    rippleScale.setValue(0.3);
    rippleScale2.setValue(0.3);
    rippleOpacity.setValue(0.75);
    rippleOpacity2.setValue(0.6);
    Animated.parallel([
      Animated.timing(rippleScale,   { toValue: 2.0, duration: 600, useNativeDriver: true }),
      Animated.timing(rippleOpacity, { toValue: 0,   duration: 600, useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(120),
        Animated.parallel([
          Animated.timing(rippleScale2,   { toValue: 2.2, duration: 550, useNativeDriver: true }),
          Animated.timing(rippleOpacity2, { toValue: 0,   duration: 550, useNativeDriver: true }),
        ]),
      ]),
    ]).start(() => setRipple(null));
  }
  selectNode(id);
  if (id !== '__you__') router.push(`/contact/${id}` as never);
}
```

Add `import { Animated } from 'react-native';` if not already imported (it already is in this file via the existing `useRef(new Animated.Value...)`).

In the JSX, inside the transformed `<Animated.View>`, after the `<Canvas>` block, add the ripple rings:

```typescript
{/* Force ripple rings */}
{ripple && (
  <>
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: 44, height: 44,
        borderRadius: 22,
        borderWidth: 1.5,
        borderColor: 'rgba(0,220,100,0.65)',
        left: ripple.x - 22,
        top: ripple.y - 22,
        transform: [{ scale: rippleScale }],
        opacity: rippleOpacity,
      }}
    />
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: 44, height: 44,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: 'rgba(0,220,100,0.4)',
        left: ripple.x - 22,
        top: ripple.y - 22,
        transform: [{ scale: rippleScale2 }],
        opacity: rippleOpacity2,
      }}
    />
  </>
)}
```

- [ ] **Update `app/(tabs)/graph.web.tsx` — force ripple (CSS)**

Inject keyframe once (add to the existing style-injection `useEffect` or create a new one):

```typescript
useEffect(() => {
  if (typeof document === 'undefined') return;
  if (document.getElementById('force-ripple-style')) return;
  const style = document.createElement('style');
  style.id = 'force-ripple-style';
  style.textContent = `
    @keyframes force-ripple {
      from { transform: scale(0.3); opacity: 0.75; }
      to   { transform: scale(2.0); opacity: 0; }
    }
    @keyframes force-ripple2 {
      0%   { transform: scale(0.3); opacity: 0.6; }
      20%  { transform: scale(0.3); opacity: 0.6; }
      100% { transform: scale(2.2); opacity: 0; }
    }
  `;
  document.head.appendChild(style);
}, []);
```

Add ripple state after existing `useState` declarations:

```typescript
const [ripple, setRipple] = useState<{ x: number; y: number; key: number } | null>(null);
```

Update `handleNodePress`:

```typescript
function handleNodePress(id: string) {
  const pos = positions.get(id);
  if (pos) {
    setRipple({ x: pos.x, y: pos.y, key: Date.now() });
    setTimeout(() => setRipple(null), 700);
  }
  selectNode(id);
  if (id !== '__you__') router.push(`/contact/${id}` as never);
}
```

In the inner transformed `<View>`, before the closing tag, add:

```typescript
{ripple && (
  <>
    <View
      key={`r1-${ripple.key}`}
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: 44, height: 44,
        borderRadius: 22,
        borderWidth: 1.5,
        borderColor: 'rgba(0,220,100,0.65)',
        left: ripple.x - 22, top: ripple.y - 22,
        // @ts-ignore
        animation: 'force-ripple 0.6s ease-out forwards',
      }}
    />
    <View
      key={`r2-${ripple.key}`}
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: 44, height: 44,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: 'rgba(0,220,100,0.4)',
        left: ripple.x - 22, top: ripple.y - 22,
        // @ts-ignore
        animation: 'force-ripple2 0.65s ease-out forwards',
      }}
    />
  </>
)}
```

- [ ] **Commit**

```bash
git add app/\(tabs\)/graph.tsx app/\(tabs\)/graph.web.tsx
git commit -m "feat: force ripple animation on graph node tap"
```

---

## Task 8: Avatar Pulse Ring

**Files:**
- Create: `src/components/AvatarPulseRing.tsx`
- Modify: `app/(tabs)/people.tsx`
- Modify: `app/contact/[id].tsx`

- [ ] **Create `src/components/AvatarPulseRing.tsx`**

```typescript
import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Platform } from 'react-native';

interface AvatarPulseRingProps {
  /** Diameter of the avatar this ring wraps. Ring starts at this size. */
  size: number;
  color?: string;
}

export function AvatarPulseRing({ size, color = 'rgba(0,220,100,0.4)' }: AvatarPulseRingProps) {
  const scale   = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(0.7)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.parallel([
        Animated.timing(scale,   { toValue: 1.65, duration: 2500, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0,    duration: 2500, useNativeDriver: true }),
      ]),
    );
    scale.setValue(1);
    opacity.setValue(0.7);
    loop.start();
    return () => loop.stop();
  }, [scale, opacity]);

  if (Platform.OS === 'web') {
    // Inject keyframe once
    if (typeof document !== 'undefined' && !document.getElementById('pulse-ring-style')) {
      const style = document.createElement('style');
      style.id = 'pulse-ring-style';
      style.textContent = `
        @keyframes pulse-ring {
          0%   { transform: scale(1);    opacity: 0.7; }
          100% { transform: scale(1.65); opacity: 0; }
        }
      `;
      document.head.appendChild(style);
    }
    return (
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ring,
          {
            width: size, height: size, borderRadius: size / 2,
            borderColor: color,
            // @ts-ignore
            animation: 'pulse-ring 2.5s ease-out infinite',
          },
        ]}
      />
    );
  }

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.ring,
        {
          width: size, height: size, borderRadius: size / 2,
          borderColor: color,
          transform: [{ scale }],
          opacity,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    borderWidth: 1.5,
  },
});
```

- [ ] **Add pulse ring to People list avatars in `app/(tabs)/people.tsx`**

Add import:
```typescript
import { AvatarPulseRing } from '@/components/AvatarPulseRing';
```

In `renderItem`, wrap the avatar `<View>` in a relative container that includes the ring. Replace:

```typescript
<View style={styles.avatar}>
  <Text style={styles.avatarInitials}>
    {item.firstName[0]}{item.lastName[0]}
  </Text>
</View>
```

With:

```typescript
<View style={styles.avatarWrapper}>
  <AvatarPulseRing size={44} />
  <View style={styles.avatar}>
    <Text style={styles.avatarInitials}>
      {item.firstName[0]}{item.lastName[0]}
    </Text>
  </View>
</View>
```

Add to StyleSheet:
```typescript
avatarWrapper: {
  width: 44, height: 44,
  alignItems: 'center', justifyContent: 'center',
},
```

The existing `styles.avatar` is already `width:44, height:44` so it fills the wrapper.

- [ ] **Add pulse ring to Contact detail avatar in `app/contact/[id].tsx`**

Add import:
```typescript
import { AvatarPulseRing } from '@/components/AvatarPulseRing';
```

In the identity card section, find the initials avatar `<View style={styles.avatar}>` and wrap:

```typescript
{/* Initials avatar with pulse ring */}
{!contact.avatarUri && (
  <View style={styles.avatarWrapper}>
    <AvatarPulseRing size={64} />
    <View style={styles.avatar}>
      <Text style={styles.avatarInitials}>{initials}</Text>
    </View>
  </View>
)}
```

(The `<img>` avatar path for web doesn't get the ring — keep as-is.)

Add to StyleSheet:
```typescript
avatarWrapper: {
  width: 64, height: 64,
  alignItems: 'center', justifyContent: 'center',
  marginBottom: Spacing.md,
},
```

Remove `marginBottom: Spacing.md` from the existing `avatar` style (it moves to `avatarWrapper`).

- [ ] **Commit**

```bash
git add src/components/AvatarPulseRing.tsx app/\(tabs\)/people.tsx app/contact/\[id\].tsx
git commit -m "feat: avatar pulse ring on People list and Contact detail"
```

---

## Task 9: TransmissionOverlay Green + Sliding Brackets

**Files:**
- Modify: `src/components/TransmissionOverlay.tsx`

- [ ] **Replace `src/components/TransmissionOverlay.tsx`**

```typescript
import React, { useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  Animated, Modal, Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUIStore } from '@/stores/uiStore';
import { Colors, Typography, Spacing } from '@/theme';

export function TransmissionOverlay() {
  const transmission = useUIStore((s) => s.transmission);
  const dismiss      = useUIStore((s) => s.dismissTransmission);
  const insets       = useSafeAreaInsets();

  const pulseAnim   = useRef(new Animated.Value(0.8)).current;
  const flickerAnim = useRef(new Animated.Value(1)).current;

  // Sliding corner brackets
  const bracketTL = useRef(new Animated.Value(-20)).current;
  const bracketTR = useRef(new Animated.Value(20)).current;
  const bracketBL = useRef(new Animated.Value(-20)).current;
  const bracketBR = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    if (!transmission) return;

    // Slide brackets in
    Animated.spring(bracketTL, { toValue: 0, useNativeDriver: true, tension: 80, friction: 8 }).start();
    Animated.spring(bracketTR, { toValue: 0, useNativeDriver: true, tension: 80, friction: 8 }).start();
    Animated.spring(bracketBL, { toValue: 0, useNativeDriver: true, tension: 80, friction: 8 }).start();
    Animated.spring(bracketBR, { toValue: 0, useNativeDriver: true, tension: 80, friction: 8 }).start();

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.5, duration: 900, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0.8, duration: 900, useNativeDriver: true }),
      ]),
    );

    const flicker = Animated.loop(
      Animated.sequence([
        Animated.timing(flickerAnim, { toValue: 1,    duration: 2800, useNativeDriver: true }),
        Animated.timing(flickerAnim, { toValue: 0.75, duration: 80,   useNativeDriver: true }),
        Animated.timing(flickerAnim, { toValue: 1,    duration: 80,   useNativeDriver: true }),
        Animated.timing(flickerAnim, { toValue: 0.88, duration: 60,   useNativeDriver: true }),
        Animated.timing(flickerAnim, { toValue: 1,    duration: 60,   useNativeDriver: true }),
      ]),
    );

    pulse.start();
    flicker.start();
    return () => {
      pulse.stop();
      flicker.stop();
      // Reset brackets for next show
      bracketTL.setValue(-20); bracketTR.setValue(20);
      bracketBL.setValue(-20); bracketBR.setValue(20);
    };
  }, [transmission, pulseAnim, flickerAnim, bracketTL, bracketTR, bracketBL, bracketBR]);

  if (!transmission) return null;

  const contact = transmission.contact;
  const initials = `${contact.firstName[0]}${contact.lastName[0]}`.toUpperCase();

  return (
    <Modal transparent animationType="fade" visible>
      <Animated.View style={[styles.container, { opacity: flickerAnim }]}>
        <Animated.View style={[styles.border, { opacity: flickerAnim }]} />

        {/* Sliding corner brackets */}
        <Animated.View style={[styles.bracketTL, { transform: [{ translateX: bracketTL }, { translateY: bracketTL }] }]} />
        <Animated.View style={[styles.bracketTR, { transform: [{ translateX: bracketTR }, { translateY: bracketTL }] }]} />
        <Animated.View style={[styles.bracketBL, { transform: [{ translateX: bracketTL }, { translateY: bracketBR }] }]} />
        <Animated.View style={[styles.bracketBR, { transform: [{ translateX: bracketTR }, { translateY: bracketBR }] }]} />

        {/* Pulse ring */}
        <Animated.View
          style={[
            styles.pulseRing,
            {
              transform: [{ scale: pulseAnim }],
              opacity: pulseAnim.interpolate({ inputRange: [0.8, 1.5], outputRange: [0.7, 0] }),
            },
          ]}
        />

        <View style={[styles.content, { paddingTop: insets.top + 40 }]}>
          {contact.avatarUri ? (
            <Image source={{ uri: contact.avatarUri }} style={styles.avatar} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.initials}>{initials}</Text>
            </View>
          )}

          <Text style={styles.transmissionLabel}>// FORCE MESSAGE //</Text>
          <Text style={styles.name}>{contact.firstName} {contact.lastName}</Text>
          <Text style={styles.eventTitle}>{transmission.eventTitle}</Text>

          <View style={styles.actions}>
            <TouchableOpacity style={[styles.btn, styles.btnPrimary]} onPress={dismiss}>
              <Text style={styles.btnPrimaryText}>◈ VIEW NODE</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, styles.btnDismiss]} onPress={dismiss}>
              <Text style={styles.btnDismissText}>DISMISS</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Animated.View>
    </Modal>
  );
}

const BRACKET_SIZE = 18;
const BC = 'rgba(0,220,100,0.6)';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'rgba(0,12,6,0.92)',
    alignItems: 'center',
  },
  border: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 2,
    borderColor: 'rgba(0,200,80,0.35)',
  },
  // Sliding corner bracket views
  bracketTL: {
    position: 'absolute', top: 12, left: 12,
    width: BRACKET_SIZE, height: BRACKET_SIZE,
    borderTopWidth: 1.5, borderLeftWidth: 1.5, borderColor: BC,
  },
  bracketTR: {
    position: 'absolute', top: 12, right: 12,
    width: BRACKET_SIZE, height: BRACKET_SIZE,
    borderTopWidth: 1.5, borderRightWidth: 1.5, borderColor: BC,
  },
  bracketBL: {
    position: 'absolute', bottom: 12, left: 12,
    width: BRACKET_SIZE, height: BRACKET_SIZE,
    borderBottomWidth: 1.5, borderLeftWidth: 1.5, borderColor: BC,
  },
  bracketBR: {
    position: 'absolute', bottom: 12, right: 12,
    width: BRACKET_SIZE, height: BRACKET_SIZE,
    borderBottomWidth: 1.5, borderRightWidth: 1.5, borderColor: BC,
  },
  pulseRing: {
    position: 'absolute',
    top: '30%',
    width: 100, height: 100,
    borderRadius: 50,
    borderWidth: 1,
    borderColor: 'rgba(0,200,80,0.5)',
    marginTop: -50,
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    flex: 1,
    justifyContent: 'center',
  },
  avatar: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: 'rgba(0,80,40,0.3)',
    borderWidth: 2, borderColor: 'rgba(0,200,80,0.6)',
    alignItems: 'center', justifyContent: 'center',
    marginBottom: Spacing.lg,
    shadowColor: Colors.cyan,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 20,
    elevation: 10,
  },
  initials: {
    fontFamily: Typography.fontDisplay,
    fontSize: Typography.sizeXl,
    fontWeight: Typography.weightBold,
    color: Colors.cyan,
  },
  transmissionLabel: {
    fontFamily: Typography.fontMono,
    fontSize: Typography.sizeXs,
    color: 'rgba(0,200,80,0.6)',
    letterSpacing: Typography.letterSpacingWide,
    textTransform: 'uppercase',
    marginBottom: Spacing.sm,
  },
  name: {
    fontFamily: Typography.fontDisplay,
    fontSize: Typography.size2xl,
    fontWeight: Typography.weightBold,
    color: Colors.textPrimary,
    textAlign: 'center',
    marginBottom: Spacing.xs,
  },
  eventTitle: {
    fontFamily: Typography.fontMono,
    fontSize: Typography.sizeMd,
    color: 'rgba(0,200,80,0.7)',
    textAlign: 'center',
    marginBottom: Spacing.xl,
  },
  actions: { flexDirection: 'row', gap: Spacing.md },
  btn: {
    paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm,
    borderRadius: 20, borderWidth: 1,
  },
  btnPrimary: {
    backgroundColor: 'rgba(0,200,80,0.15)',
    borderColor: 'rgba(0,200,80,0.4)',
  },
  btnPrimaryText: {
    fontFamily: Typography.fontMono, fontSize: Typography.sizeXs,
    color: Colors.cyan, letterSpacing: Typography.letterSpacingLabel,
  },
  btnDismiss: {
    backgroundColor: 'transparent',
    borderColor: 'rgba(255,255,255,0.1)',
  },
  btnDismissText: {
    fontFamily: Typography.fontMono, fontSize: Typography.sizeXs,
    color: 'rgba(255,255,255,0.3)', letterSpacing: Typography.letterSpacingLabel,
  },
});
```

- [ ] **Commit**

```bash
git add src/components/TransmissionOverlay.tsx
git commit -m "feat: TransmissionOverlay — Jedi green palette + sliding corner brackets"
```

---

## Task 10: Hyperspace FAB Ripple

**Files:**
- Create: `src/components/HyperspaceFAB.tsx`
- Modify: `app/(tabs)/comms.tsx`
- Modify: `app/(tabs)/people.tsx`

- [ ] **Create `src/components/HyperspaceFAB.tsx`**

```typescript
import React, { useRef } from 'react';
import {
  View, TouchableOpacity, StyleSheet,
  Animated, ViewStyle, Platform,
} from 'react-native';

interface HyperspaceFABProps {
  onPress: () => void;
  style?: ViewStyle;
  children: React.ReactNode;
}

// Three streaks at fixed angles (60°, 180°, 300°) for symmetry
const STREAK_ANGLES = [60, 180, 300];

export function HyperspaceFAB({ onPress, style, children }: HyperspaceFABProps) {
  const streakScales   = useRef(STREAK_ANGLES.map(() => new Animated.Value(0))).current;
  const streakOpacities = useRef(STREAK_ANGLES.map(() => new Animated.Value(0))).current;

  function fireAndNavigate() {
    // Reset
    streakScales.forEach(v => v.setValue(0));
    streakOpacities.forEach(v => v.setValue(0.85));

    // Animate all streaks simultaneously
    Animated.parallel(
      STREAK_ANGLES.flatMap((_, i) => [
        Animated.timing(streakScales[i],    { toValue: 1, duration: 280, useNativeDriver: true }),
        Animated.timing(streakOpacities[i], { toValue: 0, duration: 280, useNativeDriver: true }),
      ]),
    ).start();

    // Navigate after streak peak
    setTimeout(onPress, 300);
  }

  return (
    <View style={[styles.wrapper, style]}>
      {/* Streak layer (behind button) */}
      {STREAK_ANGLES.map((angle, i) => (
        <Animated.View
          key={angle}
          pointerEvents="none"
          style={[
            styles.streak,
            {
              transform: [
                { rotate: `${angle}deg` },
                { scaleX: streakScales[i] },
              ],
              opacity: streakOpacities[i],
            },
          ]}
        />
      ))}

      <TouchableOpacity onPress={fireAndNavigate} style={styles.btn} activeOpacity={0.85}>
        {children}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  btn: {
    // inherits fab styling from parent — no extra styles here
  },
  streak: {
    position: 'absolute',
    width: 60,
    height: 1.5,
    borderRadius: 1,
    backgroundColor: 'rgba(0,230,118,0.7)',
    transformOrigin: 'left center' as any, // web only — ignored on native
    left: '50%',
    top: '50%',
    marginTop: -0.75,
  },
});
```

- [ ] **Use `HyperspaceFAB` in `app/(tabs)/comms.tsx`**

Add import:
```typescript
import { HyperspaceFAB } from '@/components/HyperspaceFAB';
```

Replace the FAB at the bottom of the screen. Find:

```typescript
<TouchableOpacity style={styles.fab} onPress={() => router.push('/reminder/new' as never)}>
  <Text style={styles.fabText}>+ NEW COMM</Text>
</TouchableOpacity>
```

Replace with:

```typescript
<HyperspaceFAB
  onPress={() => router.push('/reminder/new' as never)}
  style={styles.fab}
>
  <Text style={styles.fabText}>+ NEW COMM</Text>
</HyperspaceFAB>
```

Remove `onPress` from `styles.fab` (it's on the `HyperspaceFAB` now, not the View).

- [ ] **Use `HyperspaceFAB` in `app/(tabs)/people.tsx`**

Add import:
```typescript
import { HyperspaceFAB } from '@/components/HyperspaceFAB';
```

The People screen uses a header button (not a FAB) for `+ NEW`. Instead of replacing the header button, add a proper FAB at the bottom of the screen for a consistent pattern. Add after `</FlatList>` (before the closing `</SafeAreaView>`):

```typescript
<HyperspaceFAB
  onPress={() => router.push('/contact/new')}
  style={styles.fab}
>
  <Text style={styles.fabText}>+ NEW NODE</Text>
</HyperspaceFAB>
```

Add to StyleSheet:
```typescript
fab: {
  position: 'absolute',
  bottom: 80,
  right: Spacing.screenPadding,
  backgroundColor: Colors.cyanGhost,
  borderWidth: 1,
  borderColor: Colors.cyanFaint,
  borderRadius: 24,
  paddingHorizontal: Spacing.lg,
  paddingVertical: Spacing.sm,
},
fabText: {
  fontFamily: Typography.fontMono,
  fontSize: Typography.sizeXs,
  color: Colors.cyan,
  letterSpacing: Typography.letterSpacingLabel,
},
```

- [ ] **Commit**

```bash
git add src/components/HyperspaceFAB.tsx app/\(tabs\)/comms.tsx app/\(tabs\)/people.tsx
git commit -m "feat: hyperspace streak ripple on FAB press"
```

---

## Self-Review Checklist

- [x] **Theme tokens**: Task 1 — all cyan* values updated, selfNode added ✓
- [x] **StarfieldBackground**: Task 3 — created + integrated into tabs layout ✓
- [x] **HoloCard upgrades**: Task 4 — green scan line, brackets, glitch ✓
- [x] **Tab bar saber**: Task 3 — `saberBar` View in `TabIcon` ✓
- [x] **Graph edges rim-to-rim**: Task 5 — `rimPoint` applied in both graph files ✓
- [x] **Graph plain colors**: Task 5 — fallback updated to `Colors.cyanFaint` ✓
- [x] **Radar sweep**: Task 6 — native Reanimated + web CSS ✓
- [x] **HUD overlay**: Task 6 — corner brackets + labels in both graph files ✓
- [x] **Force ripple**: Task 7 — native Animated + web CSS ✓
- [x] **Avatar pulse ring**: Task 8 — `AvatarPulseRing` component + People + Contact detail ✓
- [x] **TransmissionOverlay**: Task 9 — full green + sliding brackets ✓
- [x] **FAB hyperspace**: Task 10 — `HyperspaceFAB` + Comms + People ✓
- [x] **Screen labels**: Covered in Task 6 (graph HUD label `// JEDI ARCHIVES`). People screen label change (`// JEDI ARCHIVES · N NODES`) — add to Task 3 above when modifying `_layout.tsx`, or handle inline in `people.tsx` during Task 8. Actually: the `screenLabel` text in `people.tsx` is `// PEOPLE · {contacts.length} NODES`. Update it to `// JEDI ARCHIVES · {contacts.length} NODES` in **Task 8** when touching that file.
- [x] **`rimPoint` types match across tasks**: `rimPoint(cx1,cy1,r1,cx2,cy2)` returns `[number,number]` — used as `[x1,y1]`/`[x2,y2]` ✓
