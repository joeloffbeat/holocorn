# Holocorn — Phase 2 + Tree Improvements Design Spec
**Date:** 2026-04-15
**Status:** Approved
**Scope:** 6 tree/data improvements + Phase 2 feature completion (Living Network, Pulse Monitor, Transmissions, Historical Records, Timeline)

---

## 1. Overview

This spec covers two parallel workstreams combined into one plan:

1. **Improvements** to existing Phase 1 features (tree view, data model, edge rendering)
2. **Phase 2 features** — all sidebar stubs replaced with real views, prioritised as:
   - P0: Living Network, Pulse Monitor, Transmissions
   - P1: Historical Records, Timeline

Tree Merge stub is **removed** — relationship addition naturally merges disconnected trees.

Plugin system (zodiac clustering, etc.) is noted as a future improvement and will live in `src/plugins/`. Not in scope here.

---

## 2. Data Model Changes

### 2A. Birthdate — full ISO date

Replace integer year columns with ISO date strings in both DB and TypeScript.

**Supabase migration:**
```sql
ALTER TABLE persons
  ADD COLUMN birth_date text,
  ADD COLUMN death_date text;

-- Migrate existing data: cast year integers to year-only strings
UPDATE persons SET birth_date = birth_year::text WHERE birth_year IS NOT NULL;
UPDATE persons SET death_date = death_year::text WHERE death_year IS NOT NULL;

ALTER TABLE persons DROP COLUMN birth_year;
ALTER TABLE persons DROP COLUMN death_year;
```

**TypeScript types (`src/types/index.ts`):**
```typescript
// Before
birthYear?: number;
deathYear?: number;

// After
birthDate?: string;  // ISO: "1990-03-15" or "1990" (year-only)
deathDate?: string;
```

**Format:** Full date picker in the form (day/month/year). Day and month are optional — user may enter year only. Stored as ISO string: `"1990-03-15"` or `"1990-03"` or `"1990"`. Parsing uses string prefix matching for display.

**Affected files:**
- `src/types/index.ts`
- `src/db/PersonRepository.ts` (column names: `birth_date`, `death_date`)
- `src/components/PersonFormModal.tsx` (date input replaces number inputs)
- `src/components/PersonDetailPanel.tsx` (display birthDate/deathDate)
- `src/views/PersonListView.tsx` (display)
- `src/services/gedcomImport.ts` (GEDCOM DATE → ISO string)
- `src/services/gedcomExport.ts` (ISO string → GEDCOM DATE)

### 2B. Interactions table

New table for Pulse Monitor interaction logging.

**Supabase migration:**
```sql
CREATE TABLE IF NOT EXISTS interactions (
  id           text primary key,
  person_id    text not null references persons(id) on delete cascade,
  type         text not null check (type in ('call', 'message', 'meetup', 'other')),
  date         text not null,
  notes        text not null default '',
  created_at   timestamptz not null
);

CREATE INDEX IF NOT EXISTS interactions_person_idx ON interactions(person_id);
CREATE INDEX IF NOT EXISTS interactions_date_idx ON interactions(date);

ALTER TABLE interactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allow all" ON interactions FOR ALL USING (true) WITH CHECK (true);
```

**TypeScript types:**
```typescript
export type InteractionType = 'call' | 'message' | 'meetup' | 'other';

export interface Interaction {
  id: string;
  personId: string;
  type: InteractionType;
  date: string;       // ISO date
  notes: string;
  createdAt: string;
}

export type CreateInteractionInput = Omit<Interaction, 'id' | 'createdAt'>;
```

**New file:** `src/db/InteractionRepository.ts`
- `getForPerson(personId): Promise<Interaction[]>` — ordered by date desc
- `getLatestForAllPersons(): Promise<Map<string, Interaction>>` — one query, latest per person
- `create(input): Promise<Interaction>`
- `delete(id): Promise<void>`

---

## 3. Tree View Improvements

### 3A. All isolated trees mode

**Header toggle:** `BY BASE PARENT` ↔ `ALL TREES`

**All Trees mode:**
- Compute connected components via BFS over all non-social edges
- Each component = one isolated tree; root = person with no incoming `parent` edges (or oldest person if no clear root)
- Left panel (180px) lists all trees: root name + node count, clickable to focus
- Canvas renders all sub-trees with horizontal spacing (gap = 120px between bounding boxes)
- Zoom/pan still works across the full canvas
- Empty trees (single isolated node with no relationships) appear as lone nodes

**Base Parent mode (existing, with improvements):**
- Header shows current base person name
- "CHANGE BASE PARENT" button retained

### 3B. Spouse visibility in base-parent mode

When building the tree, after placing each node, find all `spouse` relationships for that node. Render the spouse as a sibling-level node connected by a **horizontal dashed gold line** (`stroke-dasharray: 4,3`, color: `colors.edgeSpouse`). Spouses are not traversed for children — they render as leaf extensions only, preventing duplicate subtrees.

### 3C. Edges from circle border

D3 `linkVertical` currently draws lines center-to-center. Override with a custom path generator:

```typescript
function edgePath(source: Point, target: Point, r = 24): string {
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist === 0) return '';
  const sx = source.x + (dx / dist) * r;
  const sy = source.y + (dy / dist) * r;
  const tx = target.x - (dx / dist) * r;
  const ty = target.y - (dy / dist) * r;
  return `M${sx},${sy}L${tx},${ty}`;
}
```

Name label `dy` updated to `42` to clear the circle bottom cleanly.

### 3D. Social edges hidden from tree

`buildTree()` already filters `type === 'parent'`. Component discovery in All Trees mode also skips `social` edges when building the adjacency map.

---

## 4. Transmissions View

**Route:** `'transmissions'` — replaces the sidebar stub

**Layout:**
```
Header: // TRANSMISSIONS · UPCOMING BIRTHDAYS
[empty state if no birthdates set]

Group: THIS WEEK
  [person avatar] Name        15 Apr    in 3 days
  ...

Group: THIS MONTH
  [person avatar] Name        28 Apr    in 16 days

Group: COMING UP
  [person avatar] Name        12 Jun    in 60 days
```

**Birthday calculation:**
- Parse `birthDate` to extract month + day
- Compute next occurrence of that month/day (this year if not yet passed, next year if passed)
- Sort ascending by days-until
- Skip persons with no `birthDate` or year-only dates

**Grouping thresholds:** ≤7 days = THIS WEEK · ≤31 days = THIS MONTH · >31 days = COMING UP

**Click a row** → opens PersonDetailPanel

---

## 5. Living Network View

**Route:** `'network'` — replaces the Living Network sidebar stub

**Implementation:**
- D3 force simulation: `forceLink` (edge attraction) + `forceManyBody` (node repulsion) + `forceCenter`
- All persons shown (not just living — name "Living Network" refers to the active relationship web, not person type)
- All relationship types shown **including social** (appropriate here — social connections are meaningful in a network graph)
- Edge styles by type: parent=solid green · spouse=dashed gold · sibling/adopted=dim solid · social=dotted dim
- Node radius = 20; color by type (same tokens as tree view)
- Filter chips along top: toggle each relationship type on/off; toggling re-runs simulation with filtered edges
- Click node → opens PersonDetailPanel
- Zoom/pan via `d3.zoom`
- On mount: simulation runs for 300 ticks then freezes; nodes can be dragged to reposition

**Performance:** For large graphs (>200 nodes), reduce tick count and increase alpha decay.

---

## 6. Pulse Monitor View

**Route:** `'pulse'` — replaces the Pulse Monitor sidebar stub

**Layout:**
```
Header: // PULSE MONITOR · RELATIONSHIP HEALTH
Summary: [X active ·  Y fading · Z dormant · W untracked]

[Search input]

Sorted list:
  ● [green|gold|red|grey dot] Name    Last contact: 3 days ago / Never
  ...
```

**Pulse thresholds:**
| Colour | Label | Days since last interaction |
|--------|-------|----------------------------|
| Green | Active | ≤ 30 |
| Gold | Fading | 31–90 |
| Red | Dormant | > 90 |
| Grey | Untracked | Never logged |

**Log Interaction modal:**
- Type: call / message / meetup / other (segmented control)
- Date: date input, defaults to today
- Notes: optional textarea
- Triggered from `LOG` button on each row, and from PersonDetailPanel

**PersonDetailPanel addition:**
New "INTERACTIONS" section at the bottom shows the last 5 interactions (date · type · notes), with a `+ LOG` button. Full history via a "VIEW ALL" link (inline expand).

**Sorting:** Default = least recently contacted first (dormant at top). Toggle to sort by name.

---

## 7. Historical Records View

**Route:** `'records'` — replaces Historical Records sidebar stub

**Layout:** Filtered list of all `type === 'historical'` persons. Each row is expandable inline — click to reveal the full `story` text below the name row (no separate panel needed). Header: `// HISTORICAL RECORDS · ARCHIVE`. Search by name. Empty state: "No historical nodes in the archive."

---

## 8. Timeline View

**Route:** `'timeline'` — replaces Timeline sidebar stub

**Data sources:**
- Birth events: persons with `birthDate`
- Death events: persons with `deathDate`
- Interaction events: all logged interactions

**Layout:** Vertical centre line, events as chips. Each chip: person avatar + event label + date. Color: green=birth · gold=death · dim=interaction. Filter toggles: births / deaths / interactions. Years with no events are collapsed. Clicking a chip opens PersonDetailPanel.

**Sorting:** Oldest first (ascending by date). Unknown/year-only dates sort to their year start.

---

## 9. Navigation Changes

**AppShell updates:**
- `'transmissions'` → new ViewName, wired to TransmissionsView
- `'network'` → new ViewName, wired to LivingNetworkView
- `'pulse'` → new ViewName, wired to PulseMonitorView
- `'records'` → new ViewName, wired to HistoricalRecordsView
- `'timeline'` → new ViewName, wired to TimelineView
- Remove Tree Merge stub from sidebar nav
- All previously-stubbed items lose their `phase2: true` flag and `P2` badge

---

## 10. Sidebar supabase-schema.sql Update

Add interactions table + birth_date/death_date migration to `supabase-schema.sql`.

---

## 11. Execution Order

```
M-01 · DB migration: birth_date/death_date columns (Supabase apply_migration)
M-02 · DB migration: interactions table (Supabase apply_migration)
T-01 · Types: update Person (birthDate/deathDate), add Interaction type
T-02 · InteractionRepository
T-03 · PersonRepository: update column names
T-04 · PersonFormModal: date inputs
T-05 · PersonDetailPanel: show birthDate/deathDate + Interactions section
T-06 · PersonListView: display birthDate
T-07 · GEDCOM import/export: date handling
T-08 · FamilyTreeView improvements (all isolated trees, spouse, edge border, no social)
T-09 · TransmissionsView
T-10 · LivingNetworkView
T-11 · PulseMonitorView
T-12 · HistoricalRecordsView
T-13 · TimelineView
T-14 · AppShell: wire new routes, remove Tree Merge stub
T-15 · supabase-schema.sql: update with new migrations
```
