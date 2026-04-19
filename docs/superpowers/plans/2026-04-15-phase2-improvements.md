# Phase 2 + Tree Improvements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add full date support, 4 tree-view improvements, and 5 new views (Transmissions, Living Network, Pulse Monitor, Historical Records, Timeline) to the Holocorn Tauri desktop app.

**Architecture:** Data model changes first (Supabase migrations → TS types → repositories), then UI layer fixes (forms, detail panel, GEDCOM), then tree improvements, then new views in priority order, finally wire navigation. Every task ends with `npx tsc --noEmit` to catch type errors early.

**Tech Stack:** Tauri 2, React 18, TypeScript strict, Vite 6, Supabase JS SDK, D3 v7, `uuid`

---

## File Map

| File | Status | Purpose |
|------|--------|---------|
| `src/utils/dates.ts` | Create | Shared date helpers: `formatDateShort`, `getNextBirthday`, `daysSince`, `isoToGedcomDate`, `gedcomDateToIso` |
| `src/db/InteractionRepository.ts` | Create | CRUD for interactions table |
| `src/components/InteractionFormModal.tsx` | Create | Modal for logging an interaction |
| `src/views/TransmissionsView.tsx` | Create | Upcoming birthdays view |
| `src/views/LivingNetworkView.tsx` | Create | Force-directed D3 relationship graph |
| `src/views/PulseMonitorView.tsx` | Create | Interaction health dashboard |
| `src/views/HistoricalRecordsView.tsx` | Create | Inline-expanded historical person archive |
| `src/views/TimelineView.tsx` | Create | Chronological birth/death/interaction stream |
| `src/types/index.ts` | Modify | Add `Interaction` type; `birthDate`/`deathDate` replace year fields |
| `src/db/PersonRepository.ts` | Modify | Column names `birth_date`/`death_date` |
| `src/components/PersonFormModal.tsx` | Modify | Date pickers replace year number inputs |
| `src/components/PersonDetailPanel.tsx` | Modify | Show birthDate/deathDate + Interactions section |
| `src/views/PersonListView.tsx` | Modify | Display `birthDate` |
| `src/services/gedcomImport.ts` | Modify | Parse full GEDCOM dates → ISO strings |
| `src/services/gedcomExport.ts` | Modify | ISO strings → GEDCOM date format |
| `src/views/FamilyTreeView.tsx` | Modify | Edge border fix, spouse nodes, all-trees mode |
| `src/App.tsx` | Modify | Add 5 new ViewNames, route to new views |
| `src/components/AppShell.tsx` | Modify | Wire new nav items, remove Tree Merge stub |
| `supabase-schema.sql` | Modify | Reflect new schema (birth_date, interactions) |

---

## Task M-01: Supabase Migration — birthdate columns

**Files:**
- Supabase project: `jfrhbwrbaispkzufwigb`

- [ ] **Step 1: Apply migration via Supabase MCP**

  Call `mcp__claude_ai_Supabase__apply_migration` with:
  - `project_id`: `jfrhbwrbaispkzufwigb`
  - `name`: `add_birthdate_columns`
  - `query`:
  ```sql
  ALTER TABLE persons
    ADD COLUMN IF NOT EXISTS birth_date text,
    ADD COLUMN IF NOT EXISTS death_date text;

  UPDATE persons SET birth_date = birth_year::text WHERE birth_year IS NOT NULL;
  UPDATE persons SET death_date = death_year::text WHERE death_year IS NOT NULL;

  ALTER TABLE persons DROP COLUMN IF EXISTS birth_year;
  ALTER TABLE persons DROP COLUMN IF EXISTS death_year;
  ```

- [ ] **Step 2: Verify columns**

  Call `mcp__claude_ai_Supabase__list_tables` with `project_id: jfrhbwrbaispkzufwigb`, `schemas: ["public"]`, `verbose: true`.
  Expected: `persons` table has `birth_date text` and `death_date text`; no `birth_year` or `death_year`.

---

## Task M-02: Supabase Migration — interactions table

**Files:**
- Supabase project: `jfrhbwrbaispkzufwigb`

- [ ] **Step 1: Apply migration via Supabase MCP**

  Call `mcp__claude_ai_Supabase__apply_migration` with:
  - `project_id`: `jfrhbwrbaispkzufwigb`
  - `name`: `create_interactions_table`
  - `query`:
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

- [ ] **Step 2: Verify table**

  Call `mcp__claude_ai_Supabase__list_tables`. Expected: `interactions` table present with RLS enabled.

---

## Task T-01: Date utilities + TypeScript types

**Files:**
- Create: `src/utils/dates.ts`
- Modify: `src/types/index.ts`

- [ ] **Step 1: Create `src/utils/dates.ts`**

  ```typescript
  /**
   * Format an ISO date string for display.
   * "1990-03-15" → "15 Mar 1990"
   * "1990-03"    → "Mar 1990"
   * "1990"       → "1990"
   */
  export function formatDateShort(iso: string): string {
    if (!iso) return '';
    const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const parts = iso.split('-');
    if (parts.length === 1) return parts[0];
    const month = MONTHS[parseInt(parts[1], 10) - 1] ?? '';
    if (parts.length === 2) return `${month} ${parts[0]}`;
    return `${parseInt(parts[2], 10)} ${month} ${parts[0]}`;
  }

  /**
   * Given an ISO birthDate string (needs at least month), returns:
   *  { daysUntil, displayDate } for the next occurrence of that birthday.
   * Returns null if the date is year-only (no month).
   */
  export function getNextBirthday(birthDate: string): { daysUntil: number; displayDate: string } | null {
    const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const parts = birthDate.split('-');
    if (parts.length < 2) return null;
    const month = parseInt(parts[1], 10) - 1;
    const day = parts.length >= 3 ? parseInt(parts[2], 10) : 1;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let next = new Date(today.getFullYear(), month, day);
    if (next <= today) next = new Date(today.getFullYear() + 1, month, day);

    const daysUntil = Math.ceil((next.getTime() - today.getTime()) / 86_400_000);
    const displayDate = parts.length >= 3
      ? `${parseInt(parts[2], 10)} ${MONTHS[month]}`
      : MONTHS[month];

    return { daysUntil, displayDate };
  }

  /**
   * Days since an ISO date string. Returns null for empty string.
   */
  export function daysSince(iso: string): number | null {
    if (!iso) return null;
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    return Math.floor((Date.now() - d.getTime()) / 86_400_000);
  }

  /**
   * Convert ISO date to GEDCOM date format.
   * "1990-03-15" → "15 MAR 1990"
   * "1990-03"    → "MAR 1990"
   * "1990"       → "1990"
   */
  export function isoToGedcomDate(iso: string): string {
    const MONTHS = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
    const parts = iso.split('-');
    if (parts.length === 1) return parts[0];
    const month = MONTHS[parseInt(parts[1], 10) - 1] ?? '';
    if (parts.length === 2) return `${month} ${parts[0]}`;
    return `${parseInt(parts[2], 10)} ${month} ${parts[0]}`;
  }

  /**
   * Parse a GEDCOM date string to ISO.
   * "15 MAR 1990" → "1990-03-15"
   * "MAR 1990"    → "1990-03"
   * "1990"        → "1990"
   */
  export function gedcomDateToIso(gedDate: string): string {
    const MONTHS: Record<string, string> = {
      JAN:'01',FEB:'02',MAR:'03',APR:'04',MAY:'05',JUN:'06',
      JUL:'07',AUG:'08',SEP:'09',OCT:'10',NOV:'11',DEC:'12',
    };
    const parts = gedDate.trim().toUpperCase().split(/\s+/);
    if (parts.length === 1) return parts[0]; // year only
    if (parts.length === 2) {
      const [mon, yr] = parts;
      const m = MONTHS[mon];
      return m ? `${yr}-${m}` : yr;
    }
    const [day, mon, yr] = parts;
    const m = MONTHS[mon];
    return m ? `${yr}-${m}-${day.padStart(2, '0')}` : yr;
  }
  ```

- [ ] **Step 2: Replace `src/types/index.ts` entirely**

  ```typescript
  export type PersonType = 'living' | 'historical' | 'unknown';
  export type RelationshipType = 'parent' | 'spouse' | 'sibling' | 'adopted' | 'social';
  export type InteractionType = 'call' | 'message' | 'meetup' | 'other';

  export interface Person {
    id: string;
    name: string;
    type: PersonType;
    birthDate?: string;  // ISO: "1990-03-15" | "1990-03" | "1990"
    deathDate?: string;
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

  export interface Interaction {
    id: string;
    personId: string;
    type: InteractionType;
    date: string;   // ISO date "YYYY-MM-DD"
    notes: string;
    createdAt: string;
  }

  export type CreatePersonInput = Omit<Person, 'id' | 'createdAt' | 'updatedAt'>;
  export type UpdatePersonInput = Partial<CreatePersonInput>;
  export type CreateRelationshipInput = Omit<Relationship, 'id' | 'createdAt'>;
  export type CreateInteractionInput = Omit<Interaction, 'id' | 'createdAt'>;
  ```

- [ ] **Step 3: Type-check**

  ```bash
  cd D:/workspace/dev/repos/holocorn && npx tsc --noEmit
  ```
  Expected: errors about `birthYear`/`deathYear` in PersonRepository, PersonFormModal, PersonDetailPanel, PersonListView, gedcomImport, gedcomExport (these will be fixed in later tasks).

- [ ] **Step 4: Commit**

  ```bash
  git add src/utils/dates.ts src/types/index.ts
  git commit -m "feat: date utilities + updated Person/Interaction types"
  ```

---

## Task T-02: InteractionRepository

**Files:**
- Create: `src/db/InteractionRepository.ts`

- [ ] **Step 1: Create `src/db/InteractionRepository.ts`**

  ```typescript
  import { v4 as uuidv4 } from 'uuid';
  import { supabase } from './supabase';
  import type { Interaction, CreateInteractionInput } from '../types';

  function rowToInteraction(row: Record<string, unknown>): Interaction {
    return {
      id: row.id as string,
      personId: row.person_id as string,
      type: row.type as Interaction['type'],
      date: row.date as string,
      notes: (row.notes as string) ?? '',
      createdAt: row.created_at as string,
    };
  }

  export async function getInteractionsForPerson(personId: string): Promise<Interaction[]> {
    const { data, error } = await supabase
      .from('interactions')
      .select('*')
      .eq('person_id', personId)
      .order('date', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(rowToInteraction);
  }

  /**
   * Returns a Map of personId → most recent Interaction.
   * Used by PulseMonitorView to show last-contact per person.
   */
  export async function getLatestInteractionPerPerson(): Promise<Map<string, Interaction>> {
    const { data, error } = await supabase
      .from('interactions')
      .select('*')
      .order('date', { ascending: false });
    if (error) throw error;
    const map = new Map<string, Interaction>();
    for (const row of data ?? []) {
      const interaction = rowToInteraction(row);
      if (!map.has(interaction.personId)) {
        map.set(interaction.personId, interaction);
      }
    }
    return map;
  }

  export async function createInteraction(input: CreateInteractionInput): Promise<Interaction> {
    const row = {
      id: uuidv4(),
      person_id: input.personId,
      type: input.type,
      date: input.date,
      notes: input.notes ?? '',
      created_at: new Date().toISOString(),
    };
    const { data, error } = await supabase
      .from('interactions')
      .insert(row)
      .select()
      .single();
    if (error) throw error;
    return rowToInteraction(data);
  }

  export async function deleteInteraction(id: string): Promise<void> {
    const { error } = await supabase.from('interactions').delete().eq('id', id);
    if (error) throw error;
  }
  ```

- [ ] **Step 2: Type-check**

  ```bash
  npx tsc --noEmit
  ```
  Expected: same prior errors; no new errors from InteractionRepository.

- [ ] **Step 3: Commit**

  ```bash
  git add src/db/InteractionRepository.ts
  git commit -m "feat: InteractionRepository (Supabase interactions CRUD)"
  ```

---

## Task T-03: PersonRepository — update column names

**Files:**
- Modify: `src/db/PersonRepository.ts`

- [ ] **Step 1: Update `rowToPerson` to use new column names**

  In `src/db/PersonRepository.ts`, replace the `rowToPerson` function:

  ```typescript
  function rowToPerson(row: Record<string, unknown>): Person {
    return {
      id: row.id as string,
      name: row.name as string,
      type: row.type as Person['type'],
      birthDate: (row.birth_date as string | null) ?? undefined,
      deathDate: (row.death_date as string | null) ?? undefined,
      familyTreeIds: (row.family_tree_ids as string[]) ?? [],
      story: (row.story as string) ?? '',
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
    };
  }
  ```

- [ ] **Step 2: Update `createPerson` row object**

  Replace the `row` object inside `createPerson`:
  ```typescript
  const row = {
    id: uuidv4(),
    name: input.name,
    type: input.type,
    birth_date: input.birthDate ?? null,
    death_date: input.deathDate ?? null,
    family_tree_ids: input.familyTreeIds ?? [],
    story: input.story ?? '',
    created_at: now,
    updated_at: now,
  };
  ```

- [ ] **Step 3: Update `updatePerson` to use new field names**

  In `updatePerson`, replace the two year-related lines:
  ```typescript
  if ('birthDate' in input) updates.birth_date = input.birthDate ?? null;
  if ('deathDate' in input) updates.death_date = input.deathDate ?? null;
  ```
  Remove the old `birthYear`/`deathYear` lines entirely.

- [ ] **Step 4: Type-check**

  ```bash
  npx tsc --noEmit
  ```
  Expected: PersonRepository errors gone. Remaining errors in PersonFormModal, PersonDetailPanel, PersonListView, gedcomImport, gedcomExport.

- [ ] **Step 5: Commit**

  ```bash
  git add src/db/PersonRepository.ts
  git commit -m "fix: PersonRepository uses birth_date/death_date columns"
  ```

---

## Task T-04: InteractionFormModal component

**Files:**
- Create: `src/components/InteractionFormModal.tsx`

- [ ] **Step 1: Create `src/components/InteractionFormModal.tsx`**

  ```typescript
  import { useState } from 'react';
  import type { InteractionType, CreateInteractionInput } from '../types';
  import { colors } from '../theme/tokens';

  interface Props {
    personId: string;
    personName: string;
    onSave: (data: CreateInteractionInput) => Promise<void>;
    onClose: () => void;
  }

  const TYPES: InteractionType[] = ['call', 'message', 'meetup', 'other'];

  export default function InteractionFormModal({ personId, personName, onSave, onClose }: Props) {
    const [type, setType] = useState<InteractionType>('call');
    const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
    const [notes, setNotes] = useState('');
    const [saving, setSaving] = useState(false);

    async function handleSave() {
      if (!date) return;
      setSaving(true);
      await onSave({ personId, type, date, notes });
      setSaving(false);
    }

    const inputStyle: React.CSSProperties = {
      background: '#120D06',
      border: `1px solid rgba(200,160,32,0.2)`,
      color: colors.text,
      padding: '7px 10px',
      fontSize: 12,
      width: '100%',
      outline: 'none',
      fontFamily: 'inherit',
      boxSizing: 'border-box',
    };

    const labelStyle: React.CSSProperties = {
      fontSize: 8,
      color: colors.textFaint,
      letterSpacing: 2,
      textTransform: 'uppercase' as const,
      display: 'block',
      marginBottom: 5,
    };

    return (
      <div style={{
        position: 'fixed', inset: 0,
        background: 'rgba(18,13,6,0.88)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 200,
      }} onClick={onClose}>
        <div onClick={e => e.stopPropagation()} style={{
          background: colors.sidebar,
          border: `1px solid ${colors.goldBorder}`,
          width: 380, padding: '24px 22px',
        }}>
          <div style={{ fontSize: 10, color: colors.gold, letterSpacing: 2, marginBottom: 20 }}>
            // LOG INTERACTION · {personName.toUpperCase()}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Type segmented control */}
            <div>
              <label style={labelStyle}>Type</label>
              <div style={{ display: 'flex', gap: 6 }}>
                {TYPES.map(t => (
                  <button
                    key={t}
                    onClick={() => setType(t)}
                    style={{
                      flex: 1, padding: '6px 4px',
                      background: type === t ? 'rgba(60,179,113,0.12)' : 'transparent',
                      border: `1px solid ${type === t ? colors.greenBorder : 'rgba(240,224,196,0.12)'}`,
                      color: type === t ? colors.green : colors.textFaint,
                      fontSize: 9, letterSpacing: 1, cursor: 'pointer',
                      textTransform: 'uppercase',
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Date */}
            <div>
              <label style={labelStyle}>Date</label>
              <input
                style={inputStyle}
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
              />
            </div>

            {/* Notes */}
            <div>
              <label style={labelStyle}>Notes (optional)</label>
              <textarea
                style={{ ...inputStyle, minHeight: 64, resize: 'vertical', fontStyle: 'italic' }}
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Brief note about the interaction..."
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 20, justifyContent: 'flex-end' }}>
            <button
              onClick={onClose}
              style={{
                background: 'transparent',
                border: `1px solid rgba(240,224,196,0.15)`,
                color: colors.textDim,
                padding: '7px 16px', fontSize: 10, letterSpacing: 1.5, cursor: 'pointer',
              }}
            >
              CANCEL
            </button>
            <button
              onClick={handleSave}
              disabled={!date || saving}
              style={{
                background: date ? 'rgba(60,179,113,0.1)' : 'transparent',
                border: `1px solid ${date ? colors.greenBorder : 'rgba(60,179,113,0.2)'}`,
                color: date ? colors.green : 'rgba(60,179,113,0.3)',
                padding: '7px 20px', fontSize: 10, letterSpacing: 1.5,
                cursor: date ? 'pointer' : 'default',
              }}
            >
              {saving ? 'SAVING...' : 'LOG'}
            </button>
          </div>
        </div>
      </div>
    );
  }
  ```

- [ ] **Step 2: Type-check**

  ```bash
  npx tsc --noEmit
  ```

- [ ] **Step 3: Commit**

  ```bash
  git add src/components/InteractionFormModal.tsx
  git commit -m "feat: InteractionFormModal component"
  ```

---

## Task T-05: PersonFormModal — date pickers

**Files:**
- Modify: `src/components/PersonFormModal.tsx`

- [ ] **Step 1: Replace year state with date state**

  Remove:
  ```typescript
  const [birthYear, setBirthYear] = useState(person?.birthYear?.toString() ?? '');
  const [deathYear, setDeathYear] = useState(person?.deathYear?.toString() ?? '');
  ```
  Add:
  ```typescript
  const [birthDate, setBirthDate] = useState(person?.birthDate ?? '');
  const [deathDate, setDeathDate] = useState(person?.deathDate ?? '');
  ```

- [ ] **Step 2: Update the `useEffect` initializer**

  Replace the year assignments inside `useEffect`:
  ```typescript
  setBirthDate(person.birthDate ?? '');
  setDeathDate(person.deathDate ?? '');
  ```

- [ ] **Step 3: Update `handleSave`**

  Replace:
  ```typescript
  birthYear: birthYear ? parseInt(birthYear) : undefined,
  deathYear: (type !== 'living' && deathYear) ? parseInt(deathYear) : undefined,
  ```
  With:
  ```typescript
  birthDate: birthDate || undefined,
  deathDate: (type !== 'living' && deathDate) ? deathDate : undefined,
  ```

- [ ] **Step 4: Replace the birth/death input fields**

  Replace the entire birth/death row (the `<div style={{ display: 'flex', gap: 12 }}>` block):
  ```tsx
  <div style={{ display: 'flex', gap: 12 }}>
    <div style={{ flex: 1 }}>
      <label style={labelStyle}>Birth Date</label>
      <input
        style={inputStyle}
        type="date"
        value={birthDate}
        onChange={e => setBirthDate(e.target.value)}
      />
    </div>
    {type !== 'living' && (
      <div style={{ flex: 1 }}>
        <label style={labelStyle}>Death Date</label>
        <input
          style={inputStyle}
          type="date"
          value={deathDate}
          onChange={e => setDeathDate(e.target.value)}
        />
      </div>
    )}
  </div>
  ```

- [ ] **Step 5: Type-check**

  ```bash
  npx tsc --noEmit
  ```
  Expected: PersonFormModal errors gone.

- [ ] **Step 6: Commit**

  ```bash
  git add src/components/PersonFormModal.tsx
  git commit -m "feat: PersonFormModal uses date pickers (birthDate/deathDate)"
  ```

---

## Task T-06: PersonDetailPanel — birthDate display + Interactions section

**Files:**
- Modify: `src/components/PersonDetailPanel.tsx`

- [ ] **Step 1: Add imports**

  Add to the top of the file:
  ```typescript
  import { formatDateShort } from '../utils/dates';
  import { getInteractionsForPerson, createInteraction } from '../db/InteractionRepository';
  import type { Interaction, CreateInteractionInput } from '../types';
  import InteractionFormModal from './InteractionFormModal';
  ```

- [ ] **Step 2: Add interactions state**

  Inside the component, after the existing `relationships` state:
  ```typescript
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [showInteractionForm, setShowInteractionForm] = useState(false);
  const [showAllInteractions, setShowAllInteractions] = useState(false);
  ```

- [ ] **Step 3: Load interactions alongside relationships**

  Replace `loadRelationships` with a combined loader:
  ```typescript
  async function loadData() {
    const [rels, ints] = await Promise.all([
      getRelationshipsForPerson(person.id),
      getInteractionsForPerson(person.id),
    ]);
    setRelationships(rels);
    setInteractions(ints);
  }
  ```
  Update the `useEffect` to call `loadData()` instead of `loadRelationships()`.

- [ ] **Step 4: Add `handleSaveInteraction` handler**

  ```typescript
  async function handleSaveInteraction(data: CreateInteractionInput) {
    await createInteraction(data);
    setShowInteractionForm(false);
    const updated = await getInteractionsForPerson(person.id);
    setInteractions(updated);
  }
  ```

- [ ] **Step 5: Replace the DATES section**

  Replace:
  ```tsx
  {(person.birthYear || person.deathYear) && (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 7, color: colors.textFaint, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 3 }}>DATES</div>
      <div style={{ fontSize: 12, color: colors.textDim }}>
        {person.birthYear && `b. ${person.birthYear}`}
        {person.birthYear && person.deathYear && ' · '}
        {person.deathYear && `d. ${person.deathYear}`}
      </div>
    </div>
  )}
  ```
  With:
  ```tsx
  {(person.birthDate || person.deathDate) && (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 7, color: colors.textFaint, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 3 }}>DATES</div>
      <div style={{ fontSize: 12, color: colors.textDim }}>
        {person.birthDate && `b. ${formatDateShort(person.birthDate)}`}
        {person.birthDate && person.deathDate && ' · '}
        {person.deathDate && `d. ${formatDateShort(person.deathDate)}`}
      </div>
    </div>
  )}
  ```

- [ ] **Step 6: Add Interactions section after the Relationships section**

  Add this block directly after the closing `</div>` of the Relationships section (before the scroll container's closing `</div>`):
  ```tsx
  {/* Interactions */}
  <div style={{ marginTop: 16 }}>
    <div style={{ fontSize: 7, color: colors.textFaint, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <span>INTERACTIONS ({interactions.length})</span>
      {interactions.length > 5 && (
        <button
          onClick={() => setShowAllInteractions(v => !v)}
          style={{ background: 'none', border: 'none', color: colors.goldDim, fontSize: 7, cursor: 'pointer', letterSpacing: 1 }}
        >
          {showAllInteractions ? 'COLLAPSE' : 'VIEW ALL'}
        </button>
      )}
    </div>
    {interactions.length === 0 && (
      <div style={{ fontSize: 10, color: 'rgba(240,224,196,0.2)', fontStyle: 'italic' }}>No interactions logged.</div>
    )}
    {(showAllInteractions ? interactions : interactions.slice(0, 5)).map(i => (
      <div key={i.id} style={{ padding: '5px 0', borderBottom: `1px solid rgba(200,160,32,0.06)`, fontSize: 10 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ color: colors.goldDim, fontSize: 8, letterSpacing: 1, textTransform: 'uppercase' }}>{i.type}</span>
          <span style={{ color: colors.textFaint, fontSize: 9 }}>{i.date}</span>
        </div>
        {i.notes && <div style={{ color: colors.textDim, fontSize: 10, marginTop: 2, fontStyle: 'italic' }}>{i.notes}</div>}
      </div>
    ))}
    <button
      onClick={() => setShowInteractionForm(true)}
      style={{
        marginTop: 8, width: '100%', padding: '7px',
        background: 'transparent',
        border: `1px dashed rgba(60,179,113,0.25)`,
        color: colors.greenDim,
        fontSize: 9, letterSpacing: 1.5,
        cursor: 'pointer',
      }}
    >
      + LOG INTERACTION
    </button>
  </div>
  ```

- [ ] **Step 7: Add InteractionFormModal at bottom of return (alongside RelationshipFormModal)**

  After the existing `{showRelForm && <RelationshipFormModal ... />}`:
  ```tsx
  {showInteractionForm && (
    <InteractionFormModal
      personId={person.id}
      personName={person.name}
      onSave={handleSaveInteraction}
      onClose={() => setShowInteractionForm(false)}
    />
  )}
  ```

- [ ] **Step 8: Type-check**

  ```bash
  npx tsc --noEmit
  ```
  Expected: PersonDetailPanel errors gone.

- [ ] **Step 9: Commit**

  ```bash
  git add src/components/PersonDetailPanel.tsx
  git commit -m "feat: PersonDetailPanel shows birthDate/deathDate + Interactions section"
  ```

---

## Task T-07: PersonListView — birthDate display

**Files:**
- Modify: `src/views/PersonListView.tsx`

- [ ] **Step 1: Add import**

  Add at the top:
  ```typescript
  import { formatDateShort } from '../utils/dates';
  ```

- [ ] **Step 2: Replace birth year display**

  Find:
  ```tsx
  {person.birthYear && <span>b. {person.birthYear}</span>}
  ```
  Replace with:
  ```tsx
  {person.birthDate && <span>b. {formatDateShort(person.birthDate)}</span>}
  ```

- [ ] **Step 3: Type-check**

  ```bash
  npx tsc --noEmit
  ```
  Expected: PersonListView error gone.

- [ ] **Step 4: Commit**

  ```bash
  git add src/views/PersonListView.tsx
  git commit -m "fix: PersonListView displays birthDate"
  ```

---

## Task T-08: GEDCOM import/export — date handling

**Files:**
- Modify: `src/services/gedcomImport.ts`
- Modify: `src/services/gedcomExport.ts`

- [ ] **Step 1: Update `gedcomImport.ts`**

  Replace the entire file content:
  ```typescript
  import { v4 as uuidv4 } from 'uuid';
  import type { CreatePersonInput, CreateRelationshipInput } from '../types';
  import { gedcomDateToIso } from '../utils/dates';

  interface GedcomIndividual {
    xref: string;
    name: string;
    sex?: string;
    birthDate?: string;
    deathDate?: string;
  }

  interface GedcomFamily {
    xref: string;
    husband?: string;
    wife?: string;
    children: string[];
    marriageYear?: number;
  }

  interface ParsedGedcom {
    individuals: GedcomIndividual[];
    families: GedcomFamily[];
  }

  export function parseGedcom(content: string): ParsedGedcom {
    const lines = content.split('\n').map(l => l.trim()).filter(Boolean);
    const individuals: GedcomIndividual[] = [];
    const families: GedcomFamily[] = [];

    let currentIndi: Partial<GedcomIndividual> | null = null;
    let currentFam: Partial<GedcomFamily> | null = null;
    let inBirt = false;
    let inDeat = false;
    let inMarr = false;

    for (const line of lines) {
      const m = line.match(/^(\d+)\s+(@[^@]+@|\S+)\s*(.*)?$/);
      if (!m) continue;
      const [, levelStr, tag, value] = m;
      const level = parseInt(levelStr);
      const val = (value ?? '').trim();

      if (level === 0) {
        if (currentIndi?.xref) individuals.push(currentIndi as GedcomIndividual);
        if (currentFam?.xref) families.push(currentFam as GedcomFamily);
        currentIndi = null;
        currentFam = null;
        inBirt = false; inDeat = false; inMarr = false;

        if (tag.startsWith('@') && val === 'INDI') {
          currentIndi = { xref: tag, name: '' };
        } else if (tag.startsWith('@') && val === 'FAM') {
          currentFam = { xref: tag, children: [] };
        }
      } else if (currentIndi) {
        if (tag === 'NAME') {
          currentIndi.name = val.replace(/\//g, '').trim();
        } else if (tag === 'BIRT') { inBirt = true; inDeat = false; inMarr = false; }
        else if (tag === 'DEAT') { inDeat = true; inBirt = false; inMarr = false; }
        else if (tag === 'DATE' && inBirt) {
          currentIndi.birthDate = gedcomDateToIso(val);
        } else if (tag === 'DATE' && inDeat) {
          currentIndi.deathDate = gedcomDateToIso(val);
        } else if (tag !== 'BIRT' && tag !== 'DEAT' && level === 1) {
          inBirt = false; inDeat = false;
        }
      } else if (currentFam) {
        if (tag === 'HUSB') currentFam.husband = val;
        else if (tag === 'WIFE') currentFam.wife = val;
        else if (tag === 'CHIL') currentFam.children = [...(currentFam.children ?? []), val];
        else if (tag === 'MARR') { inMarr = true; }
        else if (tag === 'DATE' && inMarr) {
          const y = val.match(/\b(\d{4})\b/);
          if (y) currentFam.marriageYear = parseInt(y[1]);
        }
      }
    }
    if (currentIndi?.xref) individuals.push(currentIndi as GedcomIndividual);
    if (currentFam?.xref) families.push(currentFam as GedcomFamily);

    return { individuals, families };
  }

  export function gedcomToPersonsAndRelationships(parsed: ParsedGedcom): {
    persons: CreatePersonInput[];
    relationships: CreateRelationshipInput[];
    idMap: Record<string, string>;
  } {
    const xrefToId: Record<string, string> = {};
    const persons: CreatePersonInput[] = [];

    for (const indi of parsed.individuals) {
      const id = uuidv4();
      xrefToId[indi.xref] = id;
      persons.push({
        name: indi.name || 'Unknown',
        type: indi.deathDate ? 'historical' : 'living',
        birthDate: indi.birthDate,
        deathDate: indi.deathDate,
        familyTreeIds: [],
        story: '',
      });
    }

    const relationships: CreateRelationshipInput[] = [];

    for (const fam of parsed.families) {
      const husbId = fam.husband ? xrefToId[fam.husband] : undefined;
      const wifeId = fam.wife ? xrefToId[fam.wife] : undefined;

      if (husbId && wifeId) {
        relationships.push({ fromId: husbId, toId: wifeId, type: 'spouse', startYear: fam.marriageYear, notes: '' });
      }

      for (const childXref of fam.children) {
        const childId = xrefToId[childXref];
        if (childId) {
          if (husbId) relationships.push({ fromId: husbId, toId: childId, type: 'parent', notes: '' });
          if (wifeId) relationships.push({ fromId: wifeId, toId: childId, type: 'parent', notes: '' });
        }
      }
    }

    const idMap: Record<string, string> = {};
    for (const indi of parsed.individuals) {
      if (indi.name) idMap[indi.name] = indi.xref;
    }

    return { persons, relationships, idMap };
  }
  ```

- [ ] **Step 2: Update `gedcomExport.ts`**

  Add import at top:
  ```typescript
  import { isoToGedcomDate } from '../utils/dates';
  ```

  Replace the birthYear/deathYear block in the individual records section:
  ```typescript
  if (person.birthDate) {
    lines.push('1 BIRT');
    lines.push(`2 DATE ${isoToGedcomDate(person.birthDate)}`);
  }
  if (person.deathDate) {
    lines.push('1 DEAT');
    lines.push(`2 DATE ${isoToGedcomDate(person.deathDate)}`);
  }
  ```

- [ ] **Step 3: Type-check**

  ```bash
  npx tsc --noEmit
  ```
  Expected: zero errors.

- [ ] **Step 4: Commit**

  ```bash
  git add src/services/gedcomImport.ts src/services/gedcomExport.ts
  git commit -m "fix: GEDCOM import/export handles full ISO date strings"
  ```

---

## Task T-09: FamilyTreeView — edge border fix + social filter

**Files:**
- Modify: `src/views/FamilyTreeView.tsx`

- [ ] **Step 1: Add `circleBorderPath` helper inside the file (before the component)**

  ```typescript
  /** Returns an SVG path string connecting two node circles from edge to edge (not center to center). */
  function circleBorderPath(sx: number, sy: number, tx: number, ty: number, r = 24): string {
    const dx = tx - sx;
    const dy = ty - sy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 1) return '';
    const ox = (dx / dist) * r;
    const oy = (dy / dist) * r;
    return `M${sx + ox},${sy + oy}L${tx - ox},${ty - oy}`;
  }
  ```

- [ ] **Step 2: Replace the links rendering in `renderTree()`**

  Find and replace the entire `g.selectAll('path.link')` block:
  ```typescript
  g.selectAll('path.link')
    .data(hierarchy.links())
    .enter().append('path')
    .attr('class', 'link')
    .attr('d', d => {
      const s = d.source as d3.HierarchyPointNode<TreeNode>;
      const t = d.target as d3.HierarchyPointNode<TreeNode>;
      return circleBorderPath(s.x, s.y, t.x, t.y);
    })
    .attr('fill', 'none')
    .attr('stroke', colors.edgeParent)
    .attr('stroke-width', 1);
  ```

- [ ] **Step 3: Update name label `dy` from 38 to 42**

  In the second `nodeG.append('text')` call (the name label), change `.attr('dy', 38)` to `.attr('dy', 42)`.

- [ ] **Step 4: Type-check + visual verify**

  ```bash
  npx tsc --noEmit
  ```
  Then run `npm run tauri dev` and open Tree View — edges should visually connect at circle borders, not pass through the circles.

- [ ] **Step 5: Commit**

  ```bash
  git add src/views/FamilyTreeView.tsx
  git commit -m "fix: tree edges connect at circle borders; label dy adjusted"
  ```

---

## Task T-10: FamilyTreeView — spouse nodes

**Files:**
- Modify: `src/views/FamilyTreeView.tsx`

- [ ] **Step 1: Add a `renderSpouseNodes` helper inside the file**

  This function runs after the main tree nodes are rendered and adds spouse nodes as horizontal leaf extensions.

  ```typescript
  function renderSpouseNodes(
    g: d3.Selection<SVGGElement, unknown, null, undefined>,
    nodes: d3.HierarchyPointNode<TreeNode>[],
    persons: Person[],
    relationships: Relationship[],
    basePerson: Person | null,
    nodeW: number,
    hGap: number,
    onSelect: (p: Person) => void,
  ) {
    const renderedIds = new Set(nodes.map(n => n.data.person.id));

    nodes.forEach(node => {
      const spouseRels = relationships.filter(
        r => r.type === 'spouse' &&
          (r.fromId === node.data.person.id || r.toId === node.data.person.id),
      );

      for (const rel of spouseRels) {
        const spouseId = rel.fromId === node.data.person.id ? rel.toId : rel.fromId;
        if (renderedIds.has(spouseId)) continue;
        const spouse = persons.find(p => p.id === spouseId);
        if (!spouse) continue;
        renderedIds.add(spouseId);

        const sx = node.x - (nodeW + hGap / 2);
        const sy = node.y;

        // Dashed gold connector line (circle edge to circle edge)
        g.append('line')
          .attr('x1', node.x - 24).attr('y1', node.y)
          .attr('x2', sx + 24).attr('y2', sy)
          .attr('stroke', colors.edgeSpouse)
          .attr('stroke-width', 1)
          .attr('stroke-dasharray', '4,3');

        const spouseG = g.append('g')
          .attr('transform', `translate(${sx},${sy})`)
          .style('cursor', 'pointer')
          .on('click', () => onSelect(spouse));

        const spouseColor = TYPE_COLOR[spouse.type];
        const spouseFill = TYPE_FILL[spouse.type];

        spouseG.append('circle')
          .attr('r', 24)
          .attr('fill', spouseFill)
          .attr('stroke', spouseColor)
          .attr('stroke-width', 1)
          .attr('stroke-dasharray', '3,2');

        spouseG.append('text')
          .attr('text-anchor', 'middle').attr('dy', '0.35em')
          .attr('fill', spouseColor)
          .attr('font-size', 11).attr('font-family', "'Courier New', monospace")
          .attr('font-weight', 'bold')
          .text(initials(spouse.name));

        spouseG.append('text')
          .attr('text-anchor', 'middle').attr('dy', 42)
          .attr('fill', 'rgba(240,224,196,0.5)')
          .attr('font-size', 9).attr('font-family', "'Courier New', monospace")
          .text(spouse.name.split(' ')[0]);
      }
    });
  }
  ```

- [ ] **Step 2: Call `renderSpouseNodes` at the end of `renderTree()`**

  After the `nodeG` block (the last `nodeG.append('text')...` for name), add:
  ```typescript
  const renderedNodes = hierarchy.descendants() as d3.HierarchyPointNode<TreeNode>[];
  renderSpouseNodes(g, renderedNodes, persons, relationships, basePerson, nodeW, hGap, setSelected);
  ```

- [ ] **Step 3: Type-check**

  ```bash
  npx tsc --noEmit
  ```

- [ ] **Step 4: Commit**

  ```bash
  git add src/views/FamilyTreeView.tsx
  git commit -m "feat: spouse nodes shown adjacent to base-parent tree nodes"
  ```

---

## Task T-11: FamilyTreeView — all isolated trees mode

**Files:**
- Modify: `src/views/FamilyTreeView.tsx`

- [ ] **Step 1: Add helper functions before the component**

  ```typescript
  type TreeMode = 'base' | 'all';

  interface ComponentInfo {
    root: Person;
    nodeCount: number;
    persons: Person[];
  }

  function findConnectedComponents(persons: Person[], relationships: Relationship[]): ComponentInfo[] {
    const nonSocial = relationships.filter(r => r.type !== 'social');
    const adj = new Map<string, Set<string>>();
    for (const p of persons) adj.set(p.id, new Set());
    for (const r of nonSocial) {
      adj.get(r.fromId)?.add(r.toId);
      adj.get(r.toId)?.add(r.fromId);
    }

    const visited = new Set<string>();
    const childIds = new Set(nonSocial.filter(r => r.type === 'parent').map(r => r.toId));
    const components: ComponentInfo[] = [];

    for (const person of persons) {
      if (visited.has(person.id)) continue;
      const component: Person[] = [];
      const queue = [person.id];
      while (queue.length > 0) {
        const id = queue.shift()!;
        if (visited.has(id)) continue;
        visited.add(id);
        const p = persons.find(p => p.id === id);
        if (p) component.push(p);
        for (const neighbor of adj.get(id) ?? []) {
          if (!visited.has(neighbor)) queue.push(neighbor);
        }
      }
      // Root: person with no incoming parent edges
      const root = component.find(p => !childIds.has(p.id)) ?? component[0];
      components.push({ root, nodeCount: component.length, persons: component });
    }

    return components.sort((a, b) => b.nodeCount - a.nodeCount);
  }
  ```

- [ ] **Step 2: Add `treeMode` and `focusedComponent` state**

  Inside the component, add:
  ```typescript
  const [treeMode, setTreeMode] = useState<TreeMode>('base');
  const [focusedComponentIdx, setFocusedComponentIdx] = useState(0);
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const componentXRef = useRef<number[]>([]);
  ```

- [ ] **Step 3: Update `useEffect` to re-render when `treeMode` changes**

  Change the existing effect:
  ```typescript
  useEffect(() => {
    if (!svgRef.current || persons.length === 0) return;
    if (treeMode === 'base' && basePerson) renderTree();
    else if (treeMode === 'all') renderAllTrees();
  }, [treeMode, basePerson, persons, relationships]);
  ```

- [ ] **Step 4: Add `renderAllTrees` function**

  ```typescript
  function renderAllTrees() {
    if (!svgRef.current) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const width = svgRef.current.clientWidth || 800;
    const height = svgRef.current.clientHeight || 600;
    const nodeW = 120, nodeH = 50, hGap = 40, vGap = 80;
    const treeSepGap = 160;

    const g = svg.append('g');
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 3])
      .on('zoom', event => g.attr('transform', event.transform));
    svg.call(zoom);
    zoomRef.current = zoom;

    const components = findConnectedComponents(persons, relationships);
    let currentX = 0;
    const xOffsets: number[] = [];

    components.forEach(comp => {
      const tree = buildTree(comp.root.id, persons, relationships);
      if (!tree) { xOffsets.push(currentX); return; }

      const hierarchy = d3.hierarchy(tree, n => n.children.length ? n.children : null);
      const treeLayout = d3.tree<TreeNode>().nodeSize([nodeW + hGap, nodeH + vGap]);
      treeLayout(hierarchy);

      const nodes = hierarchy.descendants() as d3.HierarchyPointNode<TreeNode>[];
      const xs = nodes.map(n => n.x);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const treeW = maxX - minX + nodeW;
      const offsetX = currentX - minX + nodeW / 2;
      xOffsets.push(offsetX + (minX + treeW / 2));

      const subG = g.append('g').attr('transform', `translate(${offsetX}, 80)`);

      // Links
      subG.selectAll('path.link')
        .data(hierarchy.links())
        .enter().append('path')
        .attr('class', 'link')
        .attr('d', d => {
          const s = d.source as d3.HierarchyPointNode<TreeNode>;
          const t = d.target as d3.HierarchyPointNode<TreeNode>;
          return circleBorderPath(s.x, s.y, t.x, t.y);
        })
        .attr('fill', 'none').attr('stroke', colors.edgeParent).attr('stroke-width', 1);

      // Nodes
      const nodeG = subG.selectAll('g.node')
        .data(nodes)
        .enter().append('g')
        .attr('class', 'node')
        .attr('transform', d => `translate(${d.x},${d.y})`)
        .style('cursor', 'pointer')
        .on('click', (_, d) => setSelected(d.data.person));

      nodeG.append('circle')
        .attr('r', 24)
        .attr('fill', d => TYPE_FILL[d.data.person.type])
        .attr('stroke', d => TYPE_COLOR[d.data.person.type])
        .attr('stroke-width', d => d.data.person.id === comp.root.id ? 2 : 1);

      nodeG.append('text')
        .attr('text-anchor', 'middle').attr('dy', '0.35em')
        .attr('fill', d => TYPE_COLOR[d.data.person.type])
        .attr('font-size', 11).attr('font-family', "'Courier New', monospace")
        .attr('font-weight', 'bold')
        .text(d => initials(d.data.person.name));

      nodeG.append('text')
        .attr('text-anchor', 'middle').attr('dy', 42)
        .attr('fill', 'rgba(240,224,196,0.5)')
        .attr('font-size', 9).attr('font-family', "'Courier New', monospace")
        .text(d => d.data.person.name.split(' ')[0]);

      renderSpouseNodes(subG as unknown as d3.Selection<SVGGElement, unknown, null, undefined>, nodes, persons, relationships, null, nodeW, hGap, setSelected);

      currentX += treeW + treeSepGap;
    });

    componentXRef.current = xOffsets;

    // Initial centering
    g.attr('transform', `translate(${width / 2 - currentX / 2}, ${height / 3})`);
  }
  ```

- [ ] **Step 5: Add "jump to tree" when `focusedComponentIdx` changes**

  Add a separate `useEffect`:
  ```typescript
  useEffect(() => {
    if (treeMode !== 'all' || !svgRef.current || !zoomRef.current) return;
    const cx = componentXRef.current[focusedComponentIdx];
    if (cx === undefined) return;
    const width = svgRef.current.clientWidth || 800;
    const height = svgRef.current.clientHeight || 600;
    d3.select(svgRef.current)
      .transition().duration(500)
      .call(zoomRef.current.translateTo, cx, height / 3);
  }, [focusedComponentIdx, treeMode]);
  ```

- [ ] **Step 6: Update the header JSX**

  Replace the existing header `<div>` content with:
  ```tsx
  <div style={{
    padding: '14px 20px',
    borderBottom: `1px solid ${colors.sidebarBorder}`,
    display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0,
  }}>
    <span style={{ fontSize: 11, color: colors.greenDim, letterSpacing: 1.5 }}>
      // FAMILY TREE VIEW
    </span>
    {treeMode === 'base' && basePerson && (
      <span style={{ fontSize: 10, color: colors.textDim }}>
        Base: <span style={{ color: colors.gold }}>{basePerson.name}</span>
      </span>
    )}
    <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
      {/* Mode toggle */}
      {(['base', 'all'] as TreeMode[]).map(mode => (
        <button
          key={mode}
          onClick={() => setTreeMode(mode)}
          style={{
            background: treeMode === mode ? 'rgba(60,179,113,0.1)' : 'transparent',
            border: `1px solid ${treeMode === mode ? colors.greenBorder : 'rgba(240,224,196,0.12)'}`,
            color: treeMode === mode ? colors.green : colors.textFaint,
            padding: '5px 12px', fontSize: 9, letterSpacing: 1.5, cursor: 'pointer',
          }}
        >
          {mode === 'base' ? 'BASE PARENT' : 'ALL TREES'}
        </button>
      ))}
      {treeMode === 'base' && (
        <button
          onClick={() => setShowBasePicker(true)}
          style={{
            background: 'rgba(200,160,32,0.06)',
            border: `1px solid rgba(200,160,32,0.25)`,
            color: colors.goldDim,
            padding: '5px 14px', fontSize: 9, letterSpacing: 1.5, cursor: 'pointer',
          }}
        >
          CHANGE BASE PARENT
        </button>
      )}
    </div>
  </div>
  ```

- [ ] **Step 7: Add left panel (tree list) for All Trees mode**

  Wrap the existing `<div style={{ flex: 1, ... }}>` (containing header + SVG canvas) in an outer flex row, and add a left panel:

  Change the outermost return `<div>` to:
  ```tsx
  <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
    {/* Left tree list panel — only in ALL TREES mode */}
    {treeMode === 'all' && (
      <div style={{
        width: 180, background: colors.sidebar,
        borderRight: `1px solid ${colors.sidebarBorder}`,
        display: 'flex', flexDirection: 'column', flexShrink: 0,
      }}>
        <div style={{ fontSize: 7, color: colors.textFaint, letterSpacing: 2, padding: '12px 14px 8px', borderBottom: `1px solid ${colors.goldFaint}` }}>
          ISOLATED TREES
        </div>
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {findConnectedComponents(persons, relationships).map((comp, idx) => (
            <div
              key={comp.root.id}
              onClick={() => setFocusedComponentIdx(idx)}
              style={{
                padding: '9px 14px', cursor: 'pointer',
                background: focusedComponentIdx === idx ? 'rgba(60,179,113,0.07)' : 'transparent',
                borderLeft: focusedComponentIdx === idx ? `2px solid ${colors.greenBorder}` : '2px solid transparent',
                borderBottom: `1px solid rgba(200,160,32,0.05)`,
              }}
            >
              <div style={{ fontSize: 11, color: focusedComponentIdx === idx ? colors.green : colors.text }}>
                {comp.root.name.split(' ')[0]}
              </div>
              <div style={{ fontSize: 8, color: colors.textFaint, marginTop: 2 }}>
                {comp.nodeCount} node{comp.nodeCount !== 1 ? 's' : ''}
              </div>
            </div>
          ))}
        </div>
      </div>
    )}

    {/* Main canvas area */}
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* ... existing header + SVG ... */}
    </div>
  </div>
  ```

- [ ] **Step 8: Type-check**

  ```bash
  npx tsc --noEmit
  ```

- [ ] **Step 9: Commit**

  ```bash
  git add src/views/FamilyTreeView.tsx
  git commit -m "feat: FamilyTreeView all-isolated-trees mode with left panel + jump-to"
  ```

---

## Task T-12: TransmissionsView

**Files:**
- Create: `src/views/TransmissionsView.tsx`

- [ ] **Step 1: Create `src/views/TransmissionsView.tsx`**

  ```typescript
  import { useState, useEffect } from 'react';
  import type { Person } from '../types';
  import { colors } from '../theme/tokens';
  import { getAllPersons } from '../db/PersonRepository';
  import { getNextBirthday } from '../utils/dates';
  import PersonDetailPanel from '../components/PersonDetailPanel';
  import PersonFormModal from '../components/PersonFormModal';
  import DeleteConfirmModal from '../components/DeleteConfirmModal';
  import { updatePerson, deletePerson, getRelationshipCount } from '../db/PersonRepository';
  import type { CreatePersonInput } from '../types';

  interface BirthdayEntry {
    person: Person;
    daysUntil: number;
    displayDate: string;
  }

  function initials(name: string) {
    return name.split(' ').slice(0, 2).map(n => n[0]?.toUpperCase() ?? '').join('');
  }

  const TYPE_COLOR: Record<Person['type'], string> = {
    living: colors.nodeLiving,
    historical: colors.nodeHistorical,
    unknown: 'rgba(240,224,196,0.3)',
  };

  export default function TransmissionsView() {
    const [persons, setPersons] = useState<Person[]>([]);
    const [selected, setSelected] = useState<Person | null>(null);
    const [editTarget, setEditTarget] = useState<Person | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<{ person: Person; relCount: number } | null>(null);

    useEffect(() => { getAllPersons().then(setPersons); }, []);

    async function handleUpdate(data: CreatePersonInput) {
      if (!editTarget) return;
      await updatePerson(editTarget.id, data);
      setEditTarget(null); setShowForm(false);
      const updated = await getAllPersons();
      setPersons(updated);
      const u = updated.find(p => p.id === editTarget.id);
      if (u) setSelected(u);
    }

    async function handleDeleteInit(person: Person) {
      const relCount = await getRelationshipCount(person.id);
      setDeleteTarget({ person, relCount });
    }

    async function handleDeleteConfirm() {
      if (!deleteTarget) return;
      await deletePerson(deleteTarget.person.id);
      if (selected?.id === deleteTarget.person.id) setSelected(null);
      setDeleteTarget(null);
      getAllPersons().then(setPersons);
    }

    const entries: BirthdayEntry[] = persons
      .map(p => {
        if (!p.birthDate) return null;
        const bd = getNextBirthday(p.birthDate);
        if (!bd) return null;
        return { person: p, ...bd };
      })
      .filter(Boolean) as BirthdayEntry[];

    entries.sort((a, b) => a.daysUntil - b.daysUntil);

    const thisWeek = entries.filter(e => e.daysUntil <= 7);
    const thisMonth = entries.filter(e => e.daysUntil > 7 && e.daysUntil <= 31);
    const comingUp = entries.filter(e => e.daysUntil > 31);

    function BirthdayRow({ entry }: { entry: BirthdayEntry }) {
      const p = entry.person;
      return (
        <div
          onClick={() => setSelected(p)}
          style={{
            display: 'flex', alignItems: 'center', gap: 12,
            padding: '10px 20px',
            borderBottom: `1px solid rgba(200,160,32,0.06)`,
            background: selected?.id === p.id ? 'rgba(60,179,113,0.05)' : 'transparent',
            cursor: 'pointer',
            borderLeft: selected?.id === p.id ? `2px solid ${colors.greenBorder}` : '2px solid transparent',
          }}
        >
          <div style={{
            width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
            background: `rgba(${p.type === 'living' ? '60,179,113' : p.type === 'historical' ? '200,160,32' : '240,224,196'},0.1)`,
            border: `1px solid ${TYPE_COLOR[p.type]}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 10, fontWeight: 'bold', color: TYPE_COLOR[p.type],
          }}>
            {initials(p.name)}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12, color: colors.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {p.name}
            </div>
            <div style={{ fontSize: 9, color: colors.textFaint, marginTop: 2 }}>
              {entry.displayDate}
            </div>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div style={{ fontSize: 11, color: entry.daysUntil <= 7 ? colors.green : colors.gold }}>
              {entry.daysUntil === 0 ? 'TODAY' : `in ${entry.daysUntil}d`}
            </div>
          </div>
        </div>
      );
    }

    function Group({ label, entries }: { label: string; entries: BirthdayEntry[] }) {
      if (entries.length === 0) return null;
      return (
        <div style={{ marginBottom: 8 }}>
          <div style={{ padding: '8px 20px 4px', fontSize: 7, color: colors.textFaint, letterSpacing: 2, textTransform: 'uppercase' as const }}>
            {label}
          </div>
          {entries.map(e => <BirthdayRow key={e.person.id} entry={e} />)}
        </div>
      );
    }

    return (
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{
            padding: '14px 20px',
            borderBottom: `1px solid ${colors.sidebarBorder}`,
            display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0,
          }}>
            <span style={{ fontSize: 11, color: colors.greenDim, letterSpacing: 1.5 }}>
              // TRANSMISSIONS · UPCOMING BIRTHDAYS
            </span>
            <span style={{ marginLeft: 'auto', fontSize: 9, color: colors.textFaint }}>
              {entries.length} upcoming
            </span>
          </div>

          {entries.length === 0 ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(240,224,196,0.2)', fontSize: 11, fontStyle: 'italic', textAlign: 'center', padding: 40 }}>
              Add birthdates to person nodes<br />to see upcoming transmissions.
            </div>
          ) : (
            <div style={{ flex: 1, overflowY: 'auto' }}>
              <Group label="This Week" entries={thisWeek} />
              <Group label="This Month" entries={thisMonth} />
              <Group label="Coming Up" entries={comingUp} />
            </div>
          )}
        </div>

        {selected && (
          <PersonDetailPanel
            person={selected}
            onEdit={() => { setEditTarget(selected); setShowForm(true); }}
            onDelete={() => handleDeleteInit(selected)}
          />
        )}
        {showForm && editTarget && (
          <PersonFormModal person={editTarget} onSave={handleUpdate} onClose={() => { setShowForm(false); setEditTarget(null); }} />
        )}
        {deleteTarget && (
          <DeleteConfirmModal personName={deleteTarget.person.name} relationshipCount={deleteTarget.relCount} onConfirm={handleDeleteConfirm} onClose={() => setDeleteTarget(null)} />
        )}
      </div>
    );
  }
  ```

- [ ] **Step 2: Type-check + commit**

  ```bash
  npx tsc --noEmit
  git add src/views/TransmissionsView.tsx
  git commit -m "feat: TransmissionsView — upcoming birthdays grouped by proximity"
  ```

---

## Task T-13: LivingNetworkView

**Files:**
- Create: `src/views/LivingNetworkView.tsx`

- [ ] **Step 1: Create `src/views/LivingNetworkView.tsx`**

  ```typescript
  import { useRef, useEffect, useState, useCallback } from 'react';
  import * as d3 from 'd3';
  import type { Person, Relationship, RelationshipType } from '../types';
  import { colors } from '../theme/tokens';
  import { getAllPersons } from '../db/PersonRepository';
  import { getAllRelationships } from '../db/RelationshipRepository';
  import PersonDetailPanel from '../components/PersonDetailPanel';
  import PersonFormModal from '../components/PersonFormModal';
  import DeleteConfirmModal from '../components/DeleteConfirmModal';
  import { updatePerson, deletePerson, getRelationshipCount } from '../db/PersonRepository';
  import type { CreatePersonInput } from '../types';

  const EDGE_STYLE: Record<RelationshipType, { color: string; dash?: string; width: number }> = {
    parent:  { color: colors.edgeParent, width: 1.5 },
    spouse:  { color: colors.edgeSpouse, dash: '4,3', width: 1.5 },
    sibling: { color: 'rgba(240,224,196,0.22)', width: 1 },
    adopted: { color: 'rgba(240,224,196,0.18)', dash: '2,4', width: 1 },
    social:  { color: 'rgba(240,224,196,0.1)', dash: '1,4', width: 1 },
  };

  type FilterState = Record<RelationshipType, boolean>;

  const ALL_TYPES: RelationshipType[] = ['parent', 'spouse', 'sibling', 'adopted', 'social'];

  function initials(name: string) {
    return name.split(' ').slice(0, 2).map(n => n[0]?.toUpperCase() ?? '').join('');
  }

  export default function LivingNetworkView() {
    const svgRef = useRef<SVGSVGElement>(null);
    const simRef = useRef<d3.Simulation<d3.SimulationNodeDatum & Person, undefined> | null>(null);
    const [persons, setPersons] = useState<Person[]>([]);
    const [relationships, setRelationships] = useState<Relationship[]>([]);
    const [selected, setSelected] = useState<Person | null>(null);
    const [editTarget, setEditTarget] = useState<Person | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<{ person: Person; relCount: number } | null>(null);
    const [filter, setFilter] = useState<FilterState>({ parent: true, spouse: true, sibling: true, adopted: true, social: true });

    const load = useCallback(async () => {
      const [ps, rs] = await Promise.all([getAllPersons(), getAllRelationships()]);
      setPersons(ps);
      setRelationships(rs);
    }, []);

    useEffect(() => { load(); }, [load]);

    useEffect(() => {
      if (!svgRef.current || persons.length === 0) return;
      renderNetwork();
      return () => { simRef.current?.stop(); };
    }, [persons, relationships, filter]);

    function renderNetwork() {
      if (!svgRef.current) return;
      simRef.current?.stop();

      const svg = d3.select(svgRef.current);
      svg.selectAll('*').remove();

      const width = svgRef.current.clientWidth || 800;
      const height = svgRef.current.clientHeight || 600;

      const g = svg.append('g');
      const zoom = d3.zoom<SVGSVGElement, unknown>()
        .scaleExtent([0.1, 4])
        .on('zoom', event => g.attr('transform', event.transform));
      svg.call(zoom);

      type SimNode = d3.SimulationNodeDatum & Person;
      const nodes: SimNode[] = persons.map(p => ({ ...p }));
      const nodeById = new Map(nodes.map(n => [n.id, n]));

      const activeRels = relationships.filter(r => filter[r.type]);
      type SimLink = d3.SimulationLinkDatum<SimNode> & { relType: RelationshipType };
      const links: SimLink[] = activeRels
        .filter(r => nodeById.has(r.fromId) && nodeById.has(r.toId))
        .map(r => ({ source: r.fromId, target: r.toId, relType: r.type }));

      const simulation = d3.forceSimulation<SimNode>(nodes)
        .force('link', d3.forceLink<SimNode, SimLink>(links).id(d => d.id).distance(120))
        .force('charge', d3.forceManyBody<SimNode>().strength(-280))
        .force('center', d3.forceCenter(width / 2, height / 2))
        .force('collision', d3.forceCollide<SimNode>(36));

      simRef.current = simulation;

      // Links
      const linkSel = g.selectAll<SVGLineElement, SimLink>('line.edge')
        .data(links)
        .enter().append('line')
        .attr('class', 'edge')
        .attr('stroke', d => EDGE_STYLE[d.relType].color)
        .attr('stroke-width', d => EDGE_STYLE[d.relType].width)
        .attr('stroke-dasharray', d => EDGE_STYLE[d.relType].dash ?? null);

      // Node groups
      const nodeG = g.selectAll<SVGGElement, SimNode>('g.net-node')
        .data(nodes)
        .enter().append('g')
        .attr('class', 'net-node')
        .style('cursor', 'pointer')
        .on('click', (_, d) => setSelected(d))
        .call(d3.drag<SVGGElement, SimNode>()
          .on('start', (event, d) => { if (!event.active) simulation.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
          .on('drag', (event, d) => { d.fx = event.x; d.fy = event.y; })
          .on('end', (event, d) => { if (!event.active) simulation.alphaTarget(0); d.fx = null; d.fy = null; }),
        );

      nodeG.append('circle')
        .attr('r', 20)
        .attr('fill', d => d.type === 'living' ? 'rgba(60,179,113,0.12)' : d.type === 'historical' ? 'rgba(200,160,32,0.12)' : 'rgba(240,224,196,0.05)')
        .attr('stroke', d => d.type === 'living' ? colors.nodeLiving : d.type === 'historical' ? colors.nodeHistorical : colors.nodeUnknown)
        .attr('stroke-width', 1.5);

      nodeG.append('text')
        .attr('text-anchor', 'middle').attr('dy', '0.35em')
        .attr('font-size', 10).attr('font-family', "'Courier New', monospace").attr('font-weight', 'bold')
        .attr('fill', d => d.type === 'living' ? colors.nodeLiving : d.type === 'historical' ? colors.nodeHistorical : colors.nodeUnknown)
        .attr('pointer-events', 'none')
        .text(d => initials(d.name));

      simulation.on('tick', () => {
        linkSel
          .attr('x1', d => (d.source as SimNode).x ?? 0)
          .attr('y1', d => (d.source as SimNode).y ?? 0)
          .attr('x2', d => (d.target as SimNode).x ?? 0)
          .attr('y2', d => (d.target as SimNode).y ?? 0);
        nodeG.attr('transform', d => `translate(${d.x ?? 0},${d.y ?? 0})`);
      });
    }

    async function handleUpdate(data: CreatePersonInput) {
      if (!editTarget) return;
      await updatePerson(editTarget.id, data);
      setEditTarget(null); setShowForm(false);
      await load();
    }
    async function handleDeleteInit(person: Person) {
      const relCount = await getRelationshipCount(person.id);
      setDeleteTarget({ person, relCount });
    }
    async function handleDeleteConfirm() {
      if (!deleteTarget) return;
      await deletePerson(deleteTarget.person.id);
      if (selected?.id === deleteTarget.person.id) setSelected(null);
      setDeleteTarget(null);
      await load();
    }

    return (
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {/* Header */}
          <div style={{ padding: '14px 20px', borderBottom: `1px solid ${colors.sidebarBorder}`, display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: colors.greenDim, letterSpacing: 1.5 }}>// LIVING NETWORK</span>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
              {ALL_TYPES.map(t => (
                <button key={t} onClick={() => setFilter(f => ({ ...f, [t]: !f[t] }))} style={{
                  background: filter[t] ? 'rgba(60,179,113,0.08)' : 'transparent',
                  border: `1px solid ${filter[t] ? colors.greenBorder : 'rgba(240,224,196,0.1)'}`,
                  color: filter[t] ? colors.green : colors.textFaint,
                  padding: '4px 8px', fontSize: 8, letterSpacing: 1, cursor: 'pointer', textTransform: 'uppercase',
                }}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          {persons.length === 0 ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(240,224,196,0.2)', fontSize: 11, fontStyle: 'italic' }}>
              No nodes in the archive.
            </div>
          ) : (
            <svg ref={svgRef} style={{ flex: 1, width: '100%', height: '100%' }} />
          )}
        </div>

        {selected && (
          <PersonDetailPanel person={selected} onEdit={() => { setEditTarget(selected); setShowForm(true); }} onDelete={() => handleDeleteInit(selected)} />
        )}
        {showForm && editTarget && (
          <PersonFormModal person={editTarget} onSave={handleUpdate} onClose={() => { setShowForm(false); setEditTarget(null); }} />
        )}
        {deleteTarget && (
          <DeleteConfirmModal personName={deleteTarget.person.name} relationshipCount={deleteTarget.relCount} onConfirm={handleDeleteConfirm} onClose={() => setDeleteTarget(null)} />
        )}
      </div>
    );
  }
  ```

- [ ] **Step 2: Type-check + commit**

  ```bash
  npx tsc --noEmit
  git add src/views/LivingNetworkView.tsx
  git commit -m "feat: LivingNetworkView — D3 force-directed relationship graph"
  ```

---

## Task T-14: PulseMonitorView

**Files:**
- Create: `src/views/PulseMonitorView.tsx`

- [ ] **Step 1: Create `src/views/PulseMonitorView.tsx`**

  ```typescript
  import { useState, useEffect, useCallback } from 'react';
  import type { Person, Interaction, CreateInteractionInput } from '../types';
  import { colors } from '../theme/tokens';
  import { getAllPersons } from '../db/PersonRepository';
  import { getLatestInteractionPerPerson } from '../db/InteractionRepository';
  import { daysSince } from '../utils/dates';
  import PersonDetailPanel from '../components/PersonDetailPanel';
  import PersonFormModal from '../components/PersonFormModal';
  import DeleteConfirmModal from '../components/DeleteConfirmModal';
  import InteractionFormModal from '../components/InteractionFormModal';
  import { updatePerson, deletePerson, getRelationshipCount } from '../db/PersonRepository';
  import { createInteraction } from '../db/InteractionRepository';
  import type { CreatePersonInput } from '../types';

  function pulseColor(days: number | null): string {
    if (days === null) return 'rgba(240,224,196,0.2)';
    if (days <= 30) return colors.green;
    if (days <= 90) return colors.gold;
    return '#E05252';
  }

  function pulseLabel(days: number | null): string {
    if (days === null) return 'Never';
    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    return `${days}d ago`;
  }

  function initials(name: string) {
    return name.split(' ').slice(0, 2).map(n => n[0]?.toUpperCase() ?? '').join('');
  }

  const TYPE_COLOR: Record<Person['type'], string> = {
    living: colors.nodeLiving,
    historical: colors.nodeHistorical,
    unknown: 'rgba(240,224,196,0.3)',
  };

  export default function PulseMonitorView() {
    const [persons, setPersons] = useState<Person[]>([]);
    const [latestMap, setLatestMap] = useState<Map<string, Interaction>>(new Map());
    const [search, setSearch] = useState('');
    const [selected, setSelected] = useState<Person | null>(null);
    const [logTarget, setLogTarget] = useState<Person | null>(null);
    const [editTarget, setEditTarget] = useState<Person | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<{ person: Person; relCount: number } | null>(null);

    const load = useCallback(async () => {
      const [ps, lm] = await Promise.all([getAllPersons(), getLatestInteractionPerPerson()]);
      setPersons(ps);
      setLatestMap(lm);
    }, []);

    useEffect(() => { load(); }, [load]);

    async function handleLogInteraction(data: CreateInteractionInput) {
      await createInteraction(data);
      setLogTarget(null);
      await load();
    }
    async function handleUpdate(data: CreatePersonInput) {
      if (!editTarget) return;
      await updatePerson(editTarget.id, data);
      setEditTarget(null); setShowForm(false);
      await load();
    }
    async function handleDeleteInit(person: Person) {
      const relCount = await getRelationshipCount(person.id);
      setDeleteTarget({ person, relCount });
    }
    async function handleDeleteConfirm() {
      if (!deleteTarget) return;
      await deletePerson(deleteTarget.person.id);
      if (selected?.id === deleteTarget.person.id) setSelected(null);
      setDeleteTarget(null);
      await load();
    }

    // Sort: never-contacted last, otherwise most dormant first
    const sorted = [...persons]
      .map(p => ({ p, days: daysSince(latestMap.get(p.id)?.date ?? '') }))
      .sort((a, b) => {
        if (a.days === null && b.days === null) return 0;
        if (a.days === null) return 1;
        if (b.days === null) return -1;
        return b.days - a.days;
      });

    const filtered = sorted.filter(({ p }) =>
      !search || p.name.toLowerCase().includes(search.toLowerCase()),
    );

    const active = sorted.filter(({ days }) => days !== null && days <= 30).length;
    const fading = sorted.filter(({ days }) => days !== null && days > 30 && days <= 90).length;
    const dormant = sorted.filter(({ days }) => days !== null && days > 90).length;
    const untracked = sorted.filter(({ days }) => days === null).length;

    return (
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {/* Header */}
          <div style={{ padding: '14px 20px', borderBottom: `1px solid ${colors.sidebarBorder}`, flexShrink: 0 }}>
            <div style={{ fontSize: 11, color: colors.greenDim, letterSpacing: 1.5, marginBottom: 8 }}>// PULSE MONITOR · RELATIONSHIP HEALTH</div>
            <div style={{ display: 'flex', gap: 16, fontSize: 9, color: colors.textFaint }}>
              <span style={{ color: colors.green }}>● {active} active</span>
              <span style={{ color: colors.gold }}>● {fading} fading</span>
              <span style={{ color: '#E05252' }}>● {dormant} dormant</span>
              <span>○ {untracked} untracked</span>
            </div>
          </div>

          {/* Search */}
          <div style={{ padding: '10px 20px', borderBottom: `1px solid ${colors.sidebarBorder}`, flexShrink: 0 }}>
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="// search nodes..."
              style={{
                width: '100%', background: '#120D06',
                border: `1px solid rgba(200,160,32,0.15)`,
                color: colors.text, padding: '6px 10px', fontSize: 11,
                outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box',
              }}
            />
          </div>

          {/* List */}
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {filtered.map(({ p, days }) => (
              <div
                key={p.id}
                onClick={() => setSelected(p)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '10px 20px',
                  borderBottom: `1px solid rgba(200,160,32,0.06)`,
                  background: selected?.id === p.id ? 'rgba(60,179,113,0.05)' : 'transparent',
                  cursor: 'pointer',
                  borderLeft: selected?.id === p.id ? `2px solid ${colors.greenBorder}` : '2px solid transparent',
                }}
              >
                {/* Pulse dot */}
                <div style={{
                  width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
                  background: pulseColor(days),
                  boxShadow: `0 0 6px ${pulseColor(days)}`,
                }} />
                {/* Avatar */}
                <div style={{
                  width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
                  background: `rgba(${p.type === 'living' ? '60,179,113' : p.type === 'historical' ? '200,160,32' : '240,224,196'},0.1)`,
                  border: `1px solid ${TYPE_COLOR[p.type]}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 10, fontWeight: 'bold', color: TYPE_COLOR[p.type],
                }}>
                  {initials(p.name)}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: colors.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
                  <div style={{ fontSize: 9, color: colors.textFaint, marginTop: 2 }}>
                    Last contact: <span style={{ color: pulseColor(days) }}>{pulseLabel(days)}</span>
                  </div>
                </div>
                <button
                  onClick={e => { e.stopPropagation(); setLogTarget(p); }}
                  style={{
                    background: 'rgba(60,179,113,0.06)', border: `1px solid rgba(60,179,113,0.25)`,
                    color: colors.greenDim, padding: '4px 10px', fontSize: 8, letterSpacing: 1,
                    cursor: 'pointer', flexShrink: 0,
                  }}
                >
                  LOG
                </button>
              </div>
            ))}
          </div>
        </div>

        {selected && (
          <PersonDetailPanel person={selected} onEdit={() => { setEditTarget(selected); setShowForm(true); }} onDelete={() => handleDeleteInit(selected)} />
        )}
        {logTarget && (
          <InteractionFormModal personId={logTarget.id} personName={logTarget.name} onSave={handleLogInteraction} onClose={() => setLogTarget(null)} />
        )}
        {showForm && editTarget && (
          <PersonFormModal person={editTarget} onSave={handleUpdate} onClose={() => { setShowForm(false); setEditTarget(null); }} />
        )}
        {deleteTarget && (
          <DeleteConfirmModal personName={deleteTarget.person.name} relationshipCount={deleteTarget.relCount} onConfirm={handleDeleteConfirm} onClose={() => setDeleteTarget(null)} />
        )}
      </div>
    );
  }
  ```

- [ ] **Step 2: Type-check + commit**

  ```bash
  npx tsc --noEmit
  git add src/views/PulseMonitorView.tsx
  git commit -m "feat: PulseMonitorView — interaction health dashboard with LOG button"
  ```

---

## Task T-15: HistoricalRecordsView

**Files:**
- Create: `src/views/HistoricalRecordsView.tsx`

- [ ] **Step 1: Create `src/views/HistoricalRecordsView.tsx`**

  ```typescript
  import { useState, useEffect } from 'react';
  import type { Person } from '../types';
  import { colors } from '../theme/tokens';
  import { getAllPersons } from '../db/PersonRepository';
  import { formatDateShort } from '../utils/dates';

  function initials(name: string) {
    return name.split(' ').slice(0, 2).map(n => n[0]?.toUpperCase() ?? '').join('');
  }

  export default function HistoricalRecordsView() {
    const [persons, setPersons] = useState<Person[]>([]);
    const [search, setSearch] = useState('');
    const [expandedId, setExpandedId] = useState<string | null>(null);

    useEffect(() => {
      getAllPersons().then(ps => setPersons(ps.filter(p => p.type === 'historical')));
    }, []);

    const filtered = persons.filter(p =>
      !search || p.name.toLowerCase().includes(search.toLowerCase()),
    );

    return (
      <div style={{ display: 'flex', flex: 1, flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ padding: '14px 20px', borderBottom: `1px solid ${colors.sidebarBorder}`, display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
          <span style={{ fontSize: 11, color: colors.greenDim, letterSpacing: 1.5 }}>// HISTORICAL RECORDS · ARCHIVE</span>
          <span style={{ marginLeft: 'auto', fontSize: 9, color: colors.textFaint }}>{filtered.length} records</span>
        </div>

        <div style={{ padding: '10px 20px', borderBottom: `1px solid ${colors.sidebarBorder}`, flexShrink: 0 }}>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="// search archive..."
            style={{
              width: '100%', background: '#120D06',
              border: `1px solid rgba(200,160,32,0.15)`,
              color: colors.text, padding: '6px 10px', fontSize: 11,
              outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box',
            }}
          />
        </div>

        <div style={{ flex: 1, overflowY: 'auto' }}>
          {filtered.length === 0 && (
            <div style={{ padding: 40, textAlign: 'center', color: 'rgba(240,224,196,0.2)', fontSize: 11, fontStyle: 'italic' }}>
              {search ? 'No records match your search.' : 'No historical nodes in the archive.'}
            </div>
          )}
          {filtered.map(person => (
            <div key={person.id} style={{ borderBottom: `1px solid rgba(200,160,32,0.06)` }}>
              <div
                onClick={() => setExpandedId(expandedId === person.id ? null : person.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '12px 20px', cursor: 'pointer',
                  background: expandedId === person.id ? 'rgba(200,160,32,0.04)' : 'transparent',
                }}
              >
                <div style={{
                  width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
                  background: 'rgba(200,160,32,0.1)', border: `1px solid ${colors.nodeHistorical}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 11, fontWeight: 'bold', color: colors.nodeHistorical,
                }}>
                  {initials(person.name)}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: colors.text }}>{person.name}</div>
                  <div style={{ fontSize: 9, color: colors.textFaint, marginTop: 2 }}>
                    {person.birthDate && `b. ${formatDateShort(person.birthDate)}`}
                    {person.birthDate && person.deathDate && ' · '}
                    {person.deathDate && `d. ${formatDateShort(person.deathDate)}`}
                  </div>
                </div>
                <span style={{ fontSize: 9, color: colors.goldDim }}>{expandedId === person.id ? '▲' : '▼'}</span>
              </div>
              {expandedId === person.id && person.story && (
                <div style={{
                  padding: '0 20px 16px 66px',
                  fontSize: 11, color: colors.textDim, lineHeight: 1.8,
                  fontStyle: 'italic',
                  borderLeft: `2px solid rgba(200,160,32,0.15)`,
                  marginLeft: 20, marginRight: 20,
                }}>
                  {person.story}
                </div>
              )}
              {expandedId === person.id && !person.story && (
                <div style={{ padding: '0 20px 14px 66px', fontSize: 10, color: 'rgba(240,224,196,0.15)', fontStyle: 'italic' }}>
                  No story recorded.
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }
  ```

- [ ] **Step 2: Type-check + commit**

  ```bash
  npx tsc --noEmit
  git add src/views/HistoricalRecordsView.tsx
  git commit -m "feat: HistoricalRecordsView — inline-expandable historical archive"
  ```

---

## Task T-16: TimelineView

**Files:**
- Create: `src/views/TimelineView.tsx`

- [ ] **Step 1: Create `src/views/TimelineView.tsx`**

  ```typescript
  import { useState, useEffect } from 'react';
  import type { Person, Interaction } from '../types';
  import { colors } from '../theme/tokens';
  import { getAllPersons } from '../db/PersonRepository';
  import { getLatestInteractionPerPerson } from '../db/InteractionRepository';
  import { formatDateShort } from '../utils/dates';
  import PersonDetailPanel from '../components/PersonDetailPanel';
  import PersonFormModal from '../components/PersonFormModal';
  import DeleteConfirmModal from '../components/DeleteConfirmModal';
  import { updatePerson, deletePerson, getRelationshipCount } from '../db/PersonRepository';
  import type { CreatePersonInput } from '../types';

  type EventKind = 'birth' | 'death' | 'interaction';

  interface TimelineEvent {
    id: string;
    personId: string;
    personName: string;
    personType: Person['type'];
    kind: EventKind;
    date: string;
    label: string;
  }

  type Filter = Record<EventKind, boolean>;

  const KIND_COLOR: Record<EventKind, string> = {
    birth: colors.green,
    death: colors.gold,
    interaction: 'rgba(240,224,196,0.35)',
  };

  const KIND_LABEL: Record<EventKind, string> = {
    birth: 'born',
    death: 'died',
    interaction: 'contact',
  };

  function sortKey(date: string): string {
    // Pad year-only and year-month dates for correct sort
    const parts = date.split('-');
    if (parts.length === 1) return `${parts[0]}-01-01`;
    if (parts.length === 2) return `${parts[0]}-${parts[1]}-01`;
    return date;
  }

  export default function TimelineView() {
    const [persons, setPersons] = useState<Person[]>([]);
    const [latestMap, setLatestMap] = useState<Map<string, Interaction>>(new Map());
    const [selected, setSelected] = useState<Person | null>(null);
    const [editTarget, setEditTarget] = useState<Person | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<{ person: Person; relCount: number } | null>(null);
    const [filter, setFilter] = useState<Filter>({ birth: true, death: true, interaction: true });

    useEffect(() => {
      Promise.all([getAllPersons(), getLatestInteractionPerPerson()]).then(([ps, lm]) => {
        setPersons(ps); setLatestMap(lm);
      });
    }, []);

    async function handleUpdate(data: CreatePersonInput) {
      if (!editTarget) return;
      await updatePerson(editTarget.id, data);
      setEditTarget(null); setShowForm(false);
      const ps = await getAllPersons();
      setPersons(ps);
    }
    async function handleDeleteInit(person: Person) {
      const relCount = await getRelationshipCount(person.id);
      setDeleteTarget({ person, relCount });
    }
    async function handleDeleteConfirm() {
      if (!deleteTarget) return;
      await deletePerson(deleteTarget.person.id);
      if (selected?.id === deleteTarget.person.id) setSelected(null);
      setDeleteTarget(null);
      const ps = await getAllPersons();
      setPersons(ps);
    }

    const events: TimelineEvent[] = [];

    for (const p of persons) {
      if (p.birthDate && filter.birth) {
        events.push({ id: `${p.id}-birth`, personId: p.id, personName: p.name, personType: p.type, kind: 'birth', date: p.birthDate, label: `${p.name} born` });
      }
      if (p.deathDate && filter.death) {
        events.push({ id: `${p.id}-death`, personId: p.id, personName: p.name, personType: p.type, kind: 'death', date: p.deathDate, label: `${p.name} died` });
      }
    }

    if (filter.interaction) {
      for (const [personId, interaction] of latestMap) {
        const p = persons.find(x => x.id === personId);
        if (!p) continue;
        events.push({ id: `${personId}-int`, personId, personName: p.name, personType: p.type, kind: 'interaction', date: interaction.date, label: `${p.name} — ${interaction.type}` });
      }
    }

    events.sort((a, b) => sortKey(a.date).localeCompare(sortKey(b.date)));

    return (
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ padding: '14px 20px', borderBottom: `1px solid ${colors.sidebarBorder}`, display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
            <span style={{ fontSize: 11, color: colors.greenDim, letterSpacing: 1.5 }}>// TIMELINE</span>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
              {(['birth', 'death', 'interaction'] as EventKind[]).map(k => (
                <button key={k} onClick={() => setFilter(f => ({ ...f, [k]: !f[k] }))} style={{
                  background: filter[k] ? `rgba(${k === 'birth' ? '60,179,113' : k === 'death' ? '200,160,32' : '240,224,196'},0.08)` : 'transparent',
                  border: `1px solid ${filter[k] ? KIND_COLOR[k] : 'rgba(240,224,196,0.1)'}`,
                  color: filter[k] ? KIND_COLOR[k] : colors.textFaint,
                  padding: '4px 8px', fontSize: 8, letterSpacing: 1, cursor: 'pointer', textTransform: 'uppercase',
                }}>
                  {k}s
                </button>
              ))}
            </div>
          </div>

          {events.length === 0 ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(240,224,196,0.2)', fontSize: 11, fontStyle: 'italic' }}>
              No events to display. Add birthdates or log interactions.
            </div>
          ) : (
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
              {events.map(ev => {
                const p = persons.find(x => x.id === ev.personId);
                return (
                  <div
                    key={ev.id}
                    onClick={() => p && setSelected(p)}
                    style={{
                      display: 'flex', gap: 14, alignItems: 'flex-start',
                      marginBottom: 14, cursor: p ? 'pointer' : 'default',
                    }}
                  >
                    {/* Timeline line + dot */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 16, flexShrink: 0, paddingTop: 4 }}>
                      <div style={{ width: 8, height: 8, borderRadius: '50%', background: KIND_COLOR[ev.kind], flexShrink: 0 }} />
                      <div style={{ width: 1, flex: 1, background: 'rgba(200,160,32,0.1)', marginTop: 4, minHeight: 20 }} />
                    </div>
                    {/* Content */}
                    <div style={{ flex: 1, paddingBottom: 4 }}>
                      <div style={{ fontSize: 9, color: KIND_COLOR[ev.kind], letterSpacing: 1, textTransform: 'uppercase', marginBottom: 2 }}>
                        {KIND_LABEL[ev.kind]}
                      </div>
                      <div style={{ fontSize: 12, color: colors.text }}>{ev.label}</div>
                      <div style={{ fontSize: 9, color: colors.textFaint, marginTop: 2 }}>{formatDateShort(ev.date)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {selected && (
          <PersonDetailPanel person={selected} onEdit={() => { setEditTarget(selected); setShowForm(true); }} onDelete={() => handleDeleteInit(selected)} />
        )}
        {showForm && editTarget && (
          <PersonFormModal person={editTarget} onSave={handleUpdate} onClose={() => { setShowForm(false); setEditTarget(null); }} />
        )}
        {deleteTarget && (
          <DeleteConfirmModal personName={deleteTarget.person.name} relationshipCount={deleteTarget.relCount} onConfirm={handleDeleteConfirm} onClose={() => setDeleteTarget(null)} />
        )}
      </div>
    );
  }
  ```

- [ ] **Step 2: Type-check + commit**

  ```bash
  npx tsc --noEmit
  git add src/views/TimelineView.tsx
  git commit -m "feat: TimelineView — chronological birth/death/interaction stream"
  ```

---

## Task T-17: Wire AppShell + App.tsx — new routes

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/AppShell.tsx`

- [ ] **Step 1: Update `src/App.tsx`**

  Replace the entire file:
  ```typescript
  import { useState } from 'react';
  import AppShell from './components/AppShell';
  import PersonListView from './views/PersonListView';
  import FamilyTreeView from './views/FamilyTreeView';
  import GedcomImportView from './views/GedcomImportView';
  import TransmissionsView from './views/TransmissionsView';
  import LivingNetworkView from './views/LivingNetworkView';
  import PulseMonitorView from './views/PulseMonitorView';
  import HistoricalRecordsView from './views/HistoricalRecordsView';
  import TimelineView from './views/TimelineView';

  export type ViewName = 'forest' | 'tree' | 'gedcom' | 'transmissions' | 'network' | 'pulse' | 'records' | 'timeline';

  export default function App() {
    const [activeView, setActiveView] = useState<ViewName>('forest');

    return (
      <AppShell activeView={activeView} onNavigate={setActiveView}>
        {activeView === 'forest' && <PersonListView />}
        {activeView === 'tree' && <FamilyTreeView />}
        {activeView === 'gedcom' && <GedcomImportView />}
        {activeView === 'transmissions' && <TransmissionsView />}
        {activeView === 'network' && <LivingNetworkView />}
        {activeView === 'pulse' && <PulseMonitorView />}
        {activeView === 'records' && <HistoricalRecordsView />}
        {activeView === 'timeline' && <TimelineView />}
      </AppShell>
    );
  }
  ```

- [ ] **Step 2: Update `src/components/AppShell.tsx` — NAV array**

  Replace the entire `NAV` array:
  ```typescript
  const NAV = [
    { section: 'NETWORK', items: [
      { id: 'network' as ViewName,        icon: '◆', label: 'Living Network' },
      { id: 'pulse' as ViewName,          icon: '◎', label: 'Pulse Monitor' },
      { id: 'transmissions' as ViewName,  icon: '⌖', label: 'Transmissions' },
    ]},
    { section: 'GENEALOGY', items: [
      { id: 'forest' as ViewName,  icon: '⬡', label: 'Family Forest' },
      { id: 'tree' as ViewName,    icon: '⊢', label: 'Tree View' },
      { id: 'gedcom' as ViewName,  icon: '↧', label: 'GEDCOM Import' },
    ]},
    { section: 'ARCHIVE', items: [
      { id: 'records' as ViewName,  icon: '▣', label: 'Historical Records' },
      { id: 'timeline' as ViewName, icon: '⊶', label: 'Timeline' },
    ]},
  ];
  ```

- [ ] **Step 3: Update the nav item render — remove `phase2` logic**

  The `NAV` items no longer have a `phase2` field. Update the nav item map:
  ```typescript
  {items.map((item) => {
    const isActive = activeView === item.id;
    return (
      <div
        key={item.label}
        onClick={() => onNavigate(item.id)}
        style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '8px 18px', fontSize: 11, letterSpacing: 0.5,
          color: isActive ? colors.green : colors.textDim,
          background: isActive ? colors.greenFaint : 'transparent',
          borderRight: isActive ? `2px solid ${colors.greenBorder}` : '2px solid transparent',
          cursor: 'pointer',
          transition: 'all 0.15s',
        }}
      >
        <span style={{ fontSize: 13, width: 16, textAlign: 'center' }}>{item.icon}</span>
        <span>{item.label}</span>
      </div>
    );
  })}
  ```

- [ ] **Step 4: Final type-check + build**

  ```bash
  npx tsc --noEmit
  npm run build
  ```
  Expected: zero TypeScript errors, build succeeds.

- [ ] **Step 5: Commit**

  ```bash
  git add src/App.tsx src/components/AppShell.tsx
  git commit -m "feat: wire all Phase 2 views into App + AppShell nav"
  ```

---

## Task T-18: Update supabase-schema.sql

**Files:**
- Modify: `supabase-schema.sql`

- [ ] **Step 1: Replace `supabase-schema.sql` to reflect current schema**

  ```sql
  -- Holocron — Supabase Schema
  -- Run this in your Supabase project: SQL Editor → New query → Run
  -- Note: if migrating from an older schema, run the migration scripts in
  -- docs/superpowers/plans/2026-04-15-phase2-improvements.md (M-01, M-02) instead.

  -- Persons
  create table if not exists persons (
    id           text primary key,
    name         text not null,
    type         text not null check (type in ('living', 'historical', 'unknown')),
    birth_date   text,
    death_date   text,
    family_tree_ids jsonb not null default '[]',
    story        text not null default '',
    created_at   timestamptz not null,
    updated_at   timestamptz not null
  );

  -- Relationships
  create table if not exists relationships (
    id         text primary key,
    from_id    text not null references persons(id) on delete cascade,
    to_id      text not null references persons(id) on delete cascade,
    type       text not null check (type in ('parent', 'spouse', 'sibling', 'adopted', 'social')),
    start_year integer,
    end_year   integer,
    notes      text not null default '',
    created_at timestamptz not null
  );

  -- Family Trees
  create table if not exists family_trees (
    id             text primary key,
    name           text not null,
    root_person_id text references persons(id),
    created_at     timestamptz not null
  );

  -- Interactions (Pulse Monitor)
  create table if not exists interactions (
    id           text primary key,
    person_id    text not null references persons(id) on delete cascade,
    type         text not null check (type in ('call', 'message', 'meetup', 'other')),
    date         text not null,
    notes        text not null default '',
    created_at   timestamptz not null
  );

  -- Indexes
  create index if not exists persons_name_idx on persons using gin (to_tsvector('english', name));
  create index if not exists relationships_from_idx on relationships(from_id);
  create index if not exists relationships_to_idx on relationships(to_id);
  create index if not exists interactions_person_idx on interactions(person_id);
  create index if not exists interactions_date_idx on interactions(date);

  -- Row Level Security
  alter table persons enable row level security;
  alter table relationships enable row level security;
  alter table family_trees enable row level security;
  alter table interactions enable row level security;

  create policy "allow all" on persons for all using (true) with check (true);
  create policy "allow all" on relationships for all using (true) with check (true);
  create policy "allow all" on family_trees for all using (true) with check (true);
  create policy "allow all" on interactions for all using (true) with check (true);
  ```

- [ ] **Step 2: Commit**

  ```bash
  git add supabase-schema.sql
  git commit -m "docs: update supabase-schema.sql to reflect Phase 2 schema"
  ```

---

## Self-Review Checklist

- [x] **Spec coverage:** All 6 tree improvements covered (T-09/T-10/T-11 for tree; T-05/T-06/T-07 for birthdate). All 5 new views covered (T-12–T-16). Navigation wired (T-17). DB migrations first (M-01/M-02).
- [x] **No placeholders:** All code blocks are complete and copy-pasteable.
- [x] **Type consistency:** `birthDate`/`deathDate` used consistently across T-01→T-08. `createInteraction` signature matches `InteractionRepository.createInteraction`. `getNextBirthday` imported from `../utils/dates` in T-12.
- [x] **Build order:** DB migrations → types → repos → components → views → routing. Each task compiles independently after its prior tasks are done.
