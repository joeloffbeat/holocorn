# Holocron — Design Specification
**Date:** 2026-03-25
**Status:** Approved
**Project:** Project Holocron — Galactic Archive & Lattice
*"The relational fabric of your universe, mapped in a single interface."*

---

## 1. Overview

Holocron is a personal CRM mobile app (iOS + Android) that replaces flat contact lists with a **Relational Graph**. Every contact is a Node; every relationship is a directed Edge. A smart inference engine (the Lattice Engine) traverses the graph to suggest undiscovered relationships. A scheduling system (the Transmission System) fires prioritised alerts for life events.

The visual design mimics a Star Wars holographic data-pad: dark backgrounds, cyan glow, scanning-line overlays, and monospace typography.

---

## 2. Tech Stack

| Layer | Technology |
|---|---|
| Framework | React Native + Expo SDK 52 |
| Language | TypeScript (strict) |
| Navigation | Expo Router v3 (file-based) |
| UI Animations | React Native Reanimated 3 + React Native Skia |
| State — client | Zustand |
| State — async | React Query |
| Database | WatermelonDB (SQLite adapter, sync-protocol ready) |
| Notifications | Expo Notifications + Expo Task Manager |
| Contact import | Expo Contacts |
| Testing | Jest + React Native Testing Library |
| Build | EAS Build (Expo Application Services) |

---

## 3. Architecture — Clean + Repository (Option B)

Four strict layers. Dependencies flow downward only.

```
┌─────────────────────────────────────────┐
│         Expo Router Screens             │  ← UI only, no business logic
├─────────────────────────────────────────┤
│     Zustand stores + React Query        │  ← client state, async cache
├─────────────────────────────────────────┤
│       Domain Services (Lattice)         │  ← pure TypeScript, zero RN imports
├─────────────────────────────────────────┤
│         Repository Layer                │  ← interfaces + WatermelonDB impl
│        WatermelonDB (SQLite)            │  ← swap adapter for cloud migration
└─────────────────────────────────────────┘
```

### Folder Structure

```
src/
  app/                    ← Expo Router screens & layouts
  components/             ← UI components (hologram cards, graph canvas, etc.)
  domain/
    services/             ← RelationshipInferenceService, EventPropagationService,
    │                        TransmissionSchedulerService
    models/               ← TypeScript interfaces (Contact, Relationship, SharedEvent…)
  repositories/           ← IContactRepository, IRelationshipRepository… (interfaces)
    watermelon/           ← WatermelonDB implementations
  database/               ← WatermelonDB schema, migrations, model classes
  stores/                 ← Zustand stores
  hooks/                  ← React hooks bridging domain → UI
  theme/                  ← design tokens, fonts, colors
```

The `domain/` folder has **zero React Native imports**. It is pure TypeScript and fully testable in Node. This is also the seam cut for future cloud migration — swap the WatermelonDB adapter for a Supabase adapter without touching any screen.

### Cloud Migration Path

WatermelonDB ships a built-in sync protocol. Migration steps when needed:
1. Stand up Supabase (Postgres + Auth)
2. Write a Supabase sync adapter implementing the WatermelonDB sync interface
3. Plug in the adapter — zero UI or domain changes required

---

## 4. Data Schema

Nine tables in WatermelonDB.

### `contacts`
```
id, first_name, last_name, nickname, gender (male | female | other)
phone[]       — JSON array
email[]       — JSON array
avatar_uri
birthday      — ISO date string, nullable
notes
source        — manual | imported
created_at, updated_at
```

### `relationships`
```
id
from_contact_id  → contacts
to_contact_id    → contacts
type             — parent | child | sibling | spouse | mentor | mentee | friend | colleague | other
label            — custom override (e.g. "Uncle"), nullable
is_suggestion    — bool (pending Lattice suggestion, not yet accepted)
created_at
```
Directed edges — one row per direction. Reciprocal rows are managed by the Lattice Engine.

### `shared_events`
```
id
type          — wedding | anniversary | graduation | memorial | custom
title
date          — ISO date string
is_recurring  — bool
category_id   → event_categories, nullable
created_at
```

### `shared_event_participants`
```
id
event_id    → shared_events
contact_id  → contacts
role        — nullable string (e.g. "bride", "honoree")
```

### `reminders`
```
id
title
body
due_at        — ISO datetime
priority      — 0 (critical) | 1 (standard)
contact_id    → contacts, nullable (@mention foreign key)
category_id   → event_categories, nullable
is_completed  — bool
created_at
```

### `event_categories`
```
id
name          — e.g. "Retirement", "Health", "Work"
color_hex     — e.g. "#9c27b0"
icon          — emoji, nullable
is_system     — bool (system defaults cannot be deleted)
created_at
```

**Default system categories (locked):**
- 🟢 Birthday · `#00e676`
- 🔴 Anniversary · `#ff4081`
- 🔵 Reminder · `#00ffff`

Users can create unlimited custom categories with a name, color picker, and optional emoji.

### `tags`
```
id
name          — e.g. "friends", "family", "work"
color_hex     — nullable, user-picked
created_at
```

### `contact_tags`
```
id
contact_id  → contacts
tag_id      → tags
```

### `user_preferences`
```
id          — single row, always id = "default"
advance_notice_days   — int, default 3 (options: 1 | 3 | 7)
theme                 — "dark" (only option in v1)
haptic_enabled        — bool, default true
created_at, updated_at
```

Persisted in WatermelonDB (single row). Accessed via a `usePreferences()` hook.

Tags are hashtag-style (`#friends`, `#family`). They appear on contact cards and power filtering across:
- **People list** — filter to one or more tags
- **Graph canvas** — isolate a subgraph by tag
- **Drift timeline** — show events for tagged contacts only

Deleting a tag removes it from all contacts (confirmation required).

---

## 5. Lattice Engine (Domain Services)

### `RelationshipInferenceService`

Pure function: accepts current graph state, returns an array of suggested `Relationship` rows with `is_suggestion: true`.

**Reciprocity table:**

| Primary | Inverse (male) | Inverse (female) |
|---|---|---|
| parent | son | daughter |
| child | father | mother |
| sibling | brother | sister |
| spouse | husband | wife |
| mentor | padawan | padawan |
| mentee | master | master |
| friend | friend | friend |
| colleague | colleague | colleague |

The `type` column always uses the canonical enum values above. "Padawan", "Uncle", "Grandmother", etc. are stored in the `label` (custom override) column — they are display names, not type values.

**Reciprocal creation:** When the user saves "A is brother of B", the engine auto-creates the inverse row "B is sibling of A" (applying gender from B's contact record for the label).

**Transitive inference:** The engine performs a breadth-first traversal up to depth 3. Example:
```
User → brother → A
A → son → C
∴ engine suggests: User → uncle → C
```

Suggestions land in a dedicated **Suggestions feed** on the Node screen. User accepts (row `is_suggestion` set to `false`) or dismisses (row deleted).

### `EventPropagationService`

Handles shared event lifecycle:
- Creating a `SharedEvent` auto-creates participant rows for all linked contacts
- The event appears on every participant's Node timeline
- Deleting from one participant's view → prompt: *"Remove for all participants, or just unlink from this contact?"*
- Recurring events (`is_recurring: true`) auto-generate the next occurrence on the day the event passes

---

## 6. UI System

### Design Language

| Token | Value |
|---|---|
| Background | `#07111a` |
| Primary accent | `#00ffff` (cyan) |
| Danger / anniversary | `#ff4081` |
| Success / birthday | `#00e676` |
| Warning | `#ffea00` |
| Data font | JetBrains Mono |
| Display font | Inter |
| Card background | `rgba(0,255,255,0.04)` |
| Card border | `rgba(0,255,255,0.18)` |
| Scan line overlay | `repeating-linear-gradient` at 15% opacity, 4px pitch |

All interactive elements carry a cyan glow: `box-shadow: 0 0 16px rgba(0,255,255,0.2)`.

### Navigation — 4 Tabs (Bottom Bar) + Modal Stack

| Icon | Tab name | Screen |
|---|---|---|
| ⬡ | Graph | Interactive Lattice canvas (Skia + D3 force layout) |
| ◈ | People | Searchable / filterable contact list |
| ◷ | Drift | Stellar Timeline — upcoming events, color-coded by category |
| 📡 | Comms | Reminders feed, @mention comms |

**Node (Contact Detail)** is a modal/stack screen pushed from Graph (tap a node) or People (tap a contact row). It is not a persistent tab — it always requires a contact to be in context.

### Key Screens

**Graph (Lattice Canvas)**
- Force-directed graph rendered with React Native Skia + D3 force simulation
- Nodes are contact avatars; edges are labeled with relationship type
- Tap a node → navigate to Node detail
- Long-press → quick-edit relationship label
- Tag filter chip row at top to isolate subgraphs

**Node (Contact Detail)**
- Hologram card with avatar, name, relationship label, tags
- Sections: Relationships, Shared Events, Reminders, Lattice Suggestions
- Suggestions section shows pending inference proposals (Accept / Dismiss)

**Drift (Stellar Timeline)**
- Vertical list of upcoming events sorted by date, floating toward the user
- Each event row uses its category color for left-border accent and background tint
- Filter by tag or category

**Incoming Transmission Overlay (Priority 0)**
- Full-screen dark takeover (`rgba(0,5,20,0.92)`)
- Flickering cyan border animation
- Pulsing ring behind contact avatar
- Contact name + event title
- Actions: "View Node" or "Dismiss"
- Triggered on-device via Expo Notifications full-screen intent (Android) / critical alert (iOS)

---

## 7. Transmission System (Alert Engine)

### `TransmissionSchedulerService`

Runs as a background task via `expo-task-manager`. Executes on app launch and daily at midnight.

1. Query all contacts with birthdays / recurring shared events within 7 days
2. Query all reminders with approaching `due_at`
3. Cancel stale scheduled notifications for the same events (deduplication)
4. Schedule fresh local push notifications via `expo-notifications`

### Priority Levels

| Priority | Trigger | Notification | In-app |
|---|---|---|---|
| 0 — Critical | Birthday or anniversary (day-of) | Full-screen intent / critical alert | Full-screen Transmission overlay + haptic pulse |
| 1 — Standard | @mention reminder, 3-day advance warning | Standard push banner | "Comm from [Contact]" — tapping opens Comms tab |

### Advance Notices

P0 events fire a P1 advance warning at configurable intervals: 1 / 3 / 7 days (user setting, default 3 days).

### @Mention Resolution

- Reminder body parsed for `@FirstName` at save time
- Matched against contacts, stored as `reminder.contact_id`
- Notification banner shows contact avatar as the "sender"

### Shared Event Deletion

Removing a participant from a shared event prompts:
> *"Remove for all participants, or just unlink from this contact?"*

Selecting "all" deletes the `SharedEvent` row and all participant rows. Selecting "just this contact" deletes only the `shared_event_participants` row for that contact.

---

## 8. Contact Import

- **Manual creation:** Full form — name, gender, phone, email, birthday, avatar, tags, notes
- **Import from device:** Expo Contacts API — user grants permission, selects contacts from native picker, Holocron maps fields and creates `contact` rows with `source: imported`
- Duplicate detection: match on `(first_name + last_name + phone[0])` — prompt user to merge or skip
- Contacts with no phone number use `(first_name + last_name + email[0])` as the duplicate key. If both phone and email are absent, the contact is always imported without duplicate checking (user can merge manually).

---

## 9. Out of Scope (v1)

- Cloud sync / multi-device (architecture is ready; not implemented)
- Social graph import (LinkedIn, Instagram)
- AI-generated relationship summaries
- Web / desktop app
- Shared Holocrons (multi-user)
