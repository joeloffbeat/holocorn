# Holocron — Tauri Desktop Rebuild: Phase 1

**Date:** 2026-04-14
**Design:** Direction B — Ancient Codex
**Stack:** Tauri + React + TypeScript + Vite + SQLite + D3.js

---

## Design Tokens (Direction B)

| Token | Value |
|---|---|
| bg | `#1C1208` |
| sidebar | `#150E06` |
| green | `#3CB371` |
| gold | `#C8A020` |
| text | `#F0E0C4` |
| textDim | `rgba(240,224,196,0.4)` |
| border | `rgba(60,179,113,0.12)` |
| borderGold | `rgba(200,160,32,0.15)` |
| font | `'Courier New', monospace` |

---

## Tasks

### T-01 · Scaffold: Delete old RN files, init Tauri + React + Vite

**Deliverable:** Clean repo with Tauri + Vite + React + TypeScript scaffolded and building.

- Delete: `app/`, `src/`, `assets/`, `babel.config.js`, `expo.json`, `app.json`, `metro.config.js`, existing `package.json`, `tsconfig.json`
- Keep: `docs/`, `.superpowers/`, `Holocron FRD.docx`, `.git/`
- Run `npm create tauri-app@latest . -- --template react-ts --manager npm` (or manually scaffold)
- Alternatively scaffold manually:
  - `package.json` with deps: `@tauri-apps/api`, `@tauri-apps/plugin-sql`, `react`, `react-dom`, `d3`
  - devDeps: `@tauri-apps/cli`, `vite`, `@vitejs/plugin-react`, `typescript`
  - `vite.config.ts` with `@vitejs/plugin-react` and Tauri port `1420`
  - `index.html` — minimal shell
  - `src/main.tsx`, `src/App.tsx`
  - `tsconfig.json` — strict mode
  - `src-tauri/Cargo.toml` with `tauri`, `tauri-plugin-sql` (sqlite feature)
  - `src-tauri/tauri.conf.json` — app name "Holocron", identifier "com.holocron.app"
  - `src-tauri/src/main.rs` — minimal Tauri setup with plugin-sql registered

**FRD:** Foundational
**Note:** Assume Rust + Tauri CLI already installed. Run `npm run tauri dev` to verify.

---

### T-02 · Theme: tokens + global CSS

**Deliverable:** `src/theme/tokens.ts` + `src/index.css` with Direction B colors, typography, scrollbar styling.

- `tokens.ts` exports typed const object with all color/spacing/font tokens
- `index.css` sets `html,body` to `background: #1C1208; color: #F0E0C4; font-family: 'Courier New', monospace`
- Custom scrollbar (webkit): thin, dark track, gold thumb
- Remove default margins/paddings

---

### T-03 · Database: SQLite schema + migration

**Deliverable:** `src/db/schema.ts` — SQL strings for 3 tables. `src/db/migrate.ts` — runs CREATE TABLE IF NOT EXISTS on app start.

**Schema:**

```sql
CREATE TABLE IF NOT EXISTS persons (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('living','historical','unknown')),
  birth_year INTEGER,
  death_year INTEGER,
  family_tree_ids TEXT NOT NULL DEFAULT '[]',
  story TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS relationships (
  id TEXT PRIMARY KEY,
  from_id TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  to_id TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK(type IN ('parent','spouse','sibling','adopted','social')),
  start_year INTEGER,
  end_year INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS family_trees (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  root_person_id TEXT REFERENCES persons(id),
  created_at TEXT NOT NULL
);
```

**FRD:** FR-CM-001, FR-RM-001, FR-FF-001

---

### T-04 · Database service layer

**Deliverable:** `src/db/PersonRepository.ts`, `src/db/RelationshipRepository.ts`, `src/db/FamilyTreeRepository.ts`

Each wraps `@tauri-apps/plugin-sql` Database instance.

**PersonRepository methods:**
- `getAll(): Promise<Person[]>`
- `getById(id: string): Promise<Person | null>`
- `search(query: string): Promise<Person[]>` — LIKE on name
- `create(data: CreatePersonInput): Promise<Person>`
- `update(id: string, data: Partial<Person>): Promise<Person>`
- `delete(id: string): Promise<void>`
- `getRelationshipCount(id: string): Promise<number>` — for deletion impact display

**RelationshipRepository methods:**
- `getForPerson(personId: string): Promise<RelationshipWithPerson[]>` — joins persons table
- `create(data: CreateRelationshipInput): Promise<Relationship>`
- `delete(id: string): Promise<void>`
- `getAll(): Promise<Relationship[]>` — for tree BFS

**FamilyTreeRepository methods:**
- `getAll(): Promise<FamilyTree[]>`
- `create(data: CreateFamilyTreeInput): Promise<FamilyTree>`

**FRD:** FR-CM-001/002/003/004, FR-RM-001/005

---

### T-05 · TypeScript types

**Deliverable:** `src/types/index.ts`

```typescript
export type PersonType = 'living' | 'historical' | 'unknown';
export type RelationshipType = 'parent' | 'spouse' | 'sibling' | 'adopted' | 'social';

export interface Person {
  id: string;
  name: string;
  type: PersonType;
  birthYear?: number;
  deathYear?: number;
  familyTreeIds: string[];
  story: string;
  createdAt: string;
  updatedAt: string;
}

export interface Relationship {
  id: string;
  fromId: string;
  toId: string;
  type: RelationshipType;
  startYear?: number;
  endYear?: number;
  notes: string;
  createdAt: string;
}

export interface RelationshipWithPerson extends Relationship {
  person: Person;
  direction: 'from' | 'to';
}

export interface FamilyTree {
  id: string;
  name: string;
  rootPersonId?: string;
  createdAt: string;
}
```

---

### T-06 · App shell: titlebar + sidebar + layout

**Deliverable:** `src/components/AppShell.tsx` — the full desktop frame.

**Structure:**
```
AppShell
├── TitleBar (32px, macOS-style traffic lights + centered "HOLOCRON · JEDI ARCHIVES")
├── Body (flex row, fill remaining height)
│   ├── Sidebar (220px, fixed)
│   │   ├── LogoArea (HOLOCRON name in gold, tagline italic)
│   │   ├── Nav (sections: NETWORK, GENEALOGY, ARCHIVE)
│   │   │   ├── Living Network (icon ◆, Phase 2 stub)
│   │   │   ├── Pulse Monitor (Phase 2 stub)
│   │   │   ├── Transmissions (Phase 2 stub)
│   │   │   ├── Family Forest ← Phase 1 main view
│   │   │   ├── Tree Merge (Phase 2 stub)
│   │   │   ├── GEDCOM Import ← Phase 1
│   │   │   ├── Historical Records (stub)
│   │   │   └── Timeline (stub)
│   │   └── SidebarFooter (node count + force status)
│   └── MainContent (flex:1)
```

**Styling:** All Direction B tokens. Active nav item has `border-right: 2px solid rgba(60,179,113,0.6)`, green text. Inactive items are `rgba(240,224,196,0.4)`.

**FRD:** Layout foundation

---

### T-07 · Person Node list + search (Family Forest default view)

**Deliverable:** `src/views/PersonListView.tsx`

- Header: `// FAMILY FOREST · PERSON NODES` with `+ ADD NODE` button (gold border)
- Search input: monospace, `#150E06` bg, green border on focus, searches by name
- Person list: each row shows name, type badge (living=green, historical=gold, unknown=dim), birth year
- Click a row → opens PersonDetailPanel (right panel)
- FAB or `+ ADD NODE` → opens PersonFormModal

**FRD:** FR-CM-004, FR-CM-008

---

### T-08 · Person Node create/edit form

**Deliverable:** `src/components/PersonFormModal.tsx` — modal overlay

**Fields:**
- Name (text, required)
- Type (select: living / historical / unknown)
- Birth Year (number, optional)
- Death Year (number, optional, only shown if type ≠ living)
- Story (textarea, optional)

**Styling:** Modal bg `#150E06`, gold border, monospace labels. Save button green, Cancel dim.

On create: generates UUID, calls `PersonRepository.create()`, closes modal, refreshes list.
On edit: pre-fills fields, calls `PersonRepository.update()`.

**FRD:** FR-CM-001, FR-CM-002

---

### T-09 · Person Node delete with confirmation

**Deliverable:** `src/components/DeleteConfirmModal.tsx`

- Shows person name + relationship count: "This will also remove N relationships."
- Confirm (red/crimson) + Cancel buttons
- On confirm: calls `PersonRepository.delete()`, refreshes list, clears detail panel if deleted person was selected

**FRD:** FR-CM-003

---

### T-10 · Person detail panel

**Deliverable:** `src/components/PersonDetailPanel.tsx` — right panel (280px)

**Sections:**
- Avatar circle (initials, gold for historical, green for living, dim for unknown)
- Name + type badge + Oxygenated/Dormant pill (Phase 2 — show placeholder)
- Born / Died years
- Story text (italic, gold border-left)
- Relationships list: each shows other person's name + relationship type
  - `+ ADD RELATIONSHIP` button at bottom of relationships section
- Action buttons: `LOG INTERACTION` (Phase 2 stub) + `EDIT NODE`

**FRD:** FR-CM-008, FR-RM-001

---

### T-11 · Relationship Edge create form

**Deliverable:** `src/components/RelationshipFormModal.tsx`

**Fields:**
- From Person (pre-filled if opened from a person's panel)
- To Person (searchable dropdown/combobox of all persons)
- Type (select: parent / spouse / sibling / adopted / social)
- Start Year (optional)
- End Year (optional)
- Notes (optional textarea)

On save: calls `RelationshipRepository.create()`, refreshes detail panel relationships.

**FRD:** FR-RM-001/002/003/004/006

---

### T-12 · Family Tree View (D3 hierarchical, BFS)

**Deliverable:** `src/views/FamilyTreeView.tsx`

**Implementation:**
1. Load all persons + relationships from DB
2. Build adjacency map from relationships (parent/spouse/sibling/adopted edges)
3. BFS from selected base parent → produces hierarchy for D3
4. Render with `d3.tree()` layout (horizontal, left-to-right)
5. Nodes: circles with initials, color by type (gold=historical, green=living, grey=unknown)
6. Edges: lines styled by relationship type (solid=parent/child, dashed=spouse, dotted=social)
7. Zoom/pan: `d3.zoom()` on SVG container
8. Click node → set as selected person in PersonDetailPanel
9. "Change Base Parent" button → opens person picker to re-root the tree

**FRD:** FR-FF-001/002/003/004/006, FR-VZ-001/002/003/004

---

### T-13 · GEDCOM import

**Deliverable:** `src/services/gedcomImport.ts` + `src/views/GedcomImportView.tsx`

**Import view:**
- File picker (`.ged` files)
- Preview: shows count of individuals + families found
- Import button → runs import, shows success/error

**Parser:**
- Parse GEDCOM 5.5 format (line-by-line: level tag value)
- Extract: `0 @I1@ INDI` blocks → persons (NAME, SEX, BIRT/DATE, DEAT/DATE)
- Extract: `0 @F1@ FAM` blocks → families (HUSB, WIFE, CHIL) → relationships
- Map to Person + Relationship DB records
- Use UUIDs for all new IDs; store GEDCOM xref in notes for traceability
- Insert via PersonRepository + RelationshipRepository in a transaction

**FRD:** FR-GEDCOM (implied Phase 1)

---

### T-14 · GEDCOM export

**Deliverable:** `src/services/gedcomExport.ts` + export button in sidebar/settings

**Export:**
- Load all persons + relationships
- Generate valid GEDCOM 5.5.1 file
- `0 HEAD`, person `INDI` records, `FAM` records for parent/spouse relationships
- Download via Tauri `save` dialog → writes `.ged` file to user-chosen path

**FRD:** FR-GEDCOM (implied Phase 1)

---

## Execution Order

```
T-01 → T-02 → T-03 → T-04 → T-05 → T-06
                                      ↓
                              T-07 → T-08 → T-09 → T-10 → T-11
                                                           ↓
                                                    T-12 → T-13 → T-14
```

T-01 through T-06 are foundational and must be done in order.
T-07 through T-11 are the CRUD layer, sequential.
T-12 through T-14 build on the CRUD layer.
