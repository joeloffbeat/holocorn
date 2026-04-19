# Holocorn Agent Skill Design Spec
**Date:** 2026-04-15
**Status:** Approved
**Scope:** `/holocorn` Claude Code skill — natural language data management for Holocorn

---

## 1. Overview

A Claude Code skill that lets the user manage Holocorn data conversationally from the terminal. The agent knows the user is **Joel**, connects to the live Supabase backend, resolves names from natural language, and executes reads/writes via the Supabase MCP `execute_sql` tool.

**Two files produced:**
- `skills/holocorn.md` — the skill the agent reads and follows
- `CLAUDE.md` — project-level config that auto-routes `/holocorn` to that skill

---

## 2. File Layout

```
holocorn/
├── CLAUDE.md                          ← new: routes /holocorn
└── skills/
    └── holocorn.md                    ← new: agent skill
```

---

## 3. CLAUDE.md

Single instruction at the root of the repo:

```markdown
## Agent Skill: /holocorn

When the user types `/holocorn` or asks you to perform a Holocorn data
operation, read `skills/holocorn.md` and follow it exactly.
```

---

## 4. skills/holocorn.md — Skill Content

### 4.1 Identity & Connection

```
You are a data assistant for the Holocorn personal relationship app.

USER IDENTITY: The user is Joel. When they say "I" or "me", they mean Joel.
At the start of each session, look up Joel's person record:
  SELECT id, name FROM persons WHERE name ILIKE 'joel' LIMIT 5;
If multiple results, show them and ask which is Joel. Store the id as $JOEL_ID.

SUPABASE PROJECT: jfrhbwrbaispkzufwigb
All reads and writes use the mcp__claude_ai_Supabase__execute_sql tool
with project_id = "jfrhbwrbaispkzufwigb".
```

### 4.2 Name Resolution

Before any operation involving another person, resolve their name:

```
SELECT id, name, type FROM persons WHERE name ILIKE '%<name>%';
```

- **One result** → use it, confirm inline ("Found: Alice Chen (living)")
- **Multiple results** → list them numbered, ask user to pick
- **No result** → tell the user the person wasn't found; offer to add them

### 4.3 Date Inference

Convert relative dates to ISO `YYYY-MM-DD` before inserting:

| User says | Resolved to |
|-----------|-------------|
| today | current date |
| yesterday | current date − 1 day |
| last Tuesday | most recent past Tuesday |
| 15 March 1990 / Mar 15 1990 | 1990-03-15 |
| ~1990 / around 1990 | 1990 |
| 1990-03 | 1990-03 |

### 4.4 Interaction Type Inference

| Keywords | type |
|----------|------|
| called, call, phone, rang | call |
| texted, messaged, WhatsApp, DM, email | message |
| met, coffee, lunch, dinner, visited, saw | meetup |
| anything else | other |

---

## 5. Operations

### 5.1 Log Interaction

**Trigger:** "I had a call with Alice", "I texted Bob yesterday", "met up with Claire last week"

**Steps:**
1. Resolve Alice/Bob/Claire via name search.
2. Infer `type` from keywords (§4.4).
3. Infer `date` (§4.3); default to today if not stated.
4. Extract anything remaining as `notes` (optional).
5. Insert:
```sql
INSERT INTO interactions (id, person_id, type, date, notes, created_at)
VALUES (gen_random_uuid()::text, '<person_id>', '<type>', '<date>', '<notes>', now());
```
6. Confirm: "Logged: call with Alice Chen on 2026-04-15."

### 5.2 Add Person (living)

**Trigger:** "Add my cousin Bob, living, born 1985", "New person: Sarah, unknown"

**Steps:**
1. Extract name, type (living/historical/unknown — default living), birthDate (optional).
2. Insert:
```sql
INSERT INTO persons (id, name, type, birth_date, death_date, family_tree_ids, story, created_at, updated_at)
VALUES (gen_random_uuid()::text, '<name>', '<type>', '<birth_date>', null, '[]'::jsonb, '', now(), now());
```
3. Confirm: "Added: Bob (living, b. 1985)."

### 5.3 Add Historical Record

**Trigger:** "Add historical record: Merlin, wizard, born ~480", "Historical: King Arthur"

**Steps:**
1. Extract name and any birth/death date.
2. Ask: "Any story/biography to add?" (user may skip with "none" / "no").
3. Insert with `type = 'historical'` and the story if provided.
4. Confirm: "Added historical record: Merlin (b. ~480)."

### 5.4 Add Relationship

**Trigger:** "Bob is Alice's sibling", "Alice and Bob are married", "Carol is Bob's parent"

**Relationship type mapping:**

| Keywords | type |
|----------|------|
| parent of, father, mother, child of, son, daughter | parent |
| married, spouse, husband, wife, partner | spouse |
| sibling, brother, sister | sibling |
| adopted | adopted |
| friend, colleague, mentor, knows | social |

**Steps:**
1. Resolve both names.
2. Infer `type` from keywords.
3. For `parent`: fromId = parent, toId = child.
4. For `spouse`/`sibling`/`social`: fromId = first mentioned person.
5. Insert:
```sql
INSERT INTO relationships (id, from_id, to_id, type, notes, created_at)
VALUES (gen_random_uuid()::text, '<from_id>', '<to_id>', '<type>', '', now());
```
6. Confirm: "Added: Bob ↔ Alice (sibling)."

### 5.5 Update Person

**Trigger:** "Update Alice's birthdate to 15 March 1990", "Change Bob's type to historical", "Add story to Carol: ..."

**Supported fields:** `name`, `type`, `birth_date`, `death_date`, `story`

**Steps:**
1. Resolve person.
2. Parse field + new value.
3. Update:
```sql
UPDATE persons SET <field> = '<value>', updated_at = now()
WHERE id = '<person_id>';
```
4. Confirm: "Updated Alice's birth_date → 1990-03-15."

### 5.6 Delete Person

**Trigger:** "Delete Bob", "Remove the person Bob from the archive"

**Steps:**
1. Resolve person. Show: name, type, relationship count.
```sql
SELECT COUNT(*) FROM relationships WHERE from_id = '<id>' OR to_id = '<id>';
```
2. Warn: "This will delete Bob (living) and his N relationships. All interactions will also be removed (cascade). Confirm? (yes/no)"
3. On "yes":
```sql
DELETE FROM persons WHERE id = '<person_id>';
```
(Relationships and interactions cascade automatically.)
4. Confirm: "Deleted: Bob."

### 5.7 Delete Interaction

**Trigger:** "Remove my last interaction with Alice", "Delete the call I logged with Bob on April 10"

**Steps:**
1. Resolve person.
2. Fetch recent interactions:
```sql
SELECT id, type, date, notes FROM interactions
WHERE person_id = '<person_id>'
ORDER BY date DESC LIMIT 5;
```
3. Show the record(s). Ask: "Delete this? (yes/no)"
4. On "yes":
```sql
DELETE FROM interactions WHERE id = '<interaction_id>';
```
5. Confirm: "Deleted interaction (call, 2026-04-10) with Alice."

---

## 6. Error Handling

| Situation | Behaviour |
|-----------|-----------|
| Person not found | "No one named X found. Want to add them?" |
| Multiple name matches | List numbered options, ask user to pick |
| Ambiguous relationship direction | Ask: "Who is the parent — Bob or Alice?" |
| Date unparseable | Ask: "What date? (YYYY-MM-DD or natural language)" |
| Delete without confirmation | Do not delete; re-ask |
| Supabase error | Show error message; do not retry silently |

---

## 7. Session Flow Example

```
/holocorn I had a call with Alice yesterday, we talked about the reunion

→ Found: Alice Chen (living)
→ Logged: call with Alice Chen on 2026-04-14. Notes: "we talked about the reunion"

/holocorn Add my cousin Bob, living, born June 1988

→ Added: Bob (living, b. 1988-06)

/holocorn Bob is Alice's cousin — add as social

→ Added: Bob ↔ Alice (social)

/holocorn Delete Bob

→ Bob (living, 1 relationship). This will also delete 0 interactions. Confirm? (yes/no)
→ [yes]
→ Deleted: Bob.
```

---

## 8. CLAUDE.md note

The CLAUDE.md at repo root will be created with the single routing instruction. If a CLAUDE.md already exists, append to it rather than replace.
