import { useState, useEffect } from 'react';
import type { Person, Relationship } from '../types';
import { colors } from '../theme/tokens';
import { getAllPersons } from '../db/PersonRepository';
import { getAllRelationships } from '../db/RelationshipRepository';
import { getNextBirthday, getNextAnniversary } from '../utils/dates';
import PersonDetailPanel from '../components/PersonDetailPanel';
import PersonFormModal from '../components/PersonFormModal';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import { updatePerson, deletePerson, getRelationshipCount } from '../db/PersonRepository';
import type { CreatePersonInput } from '../types';

interface BirthdayEntry {
  person: Person;
  daysUntil: number;
  displayDate: string;
  turningAge: number | null;
}

interface AnniversaryEntry {
  rel: Relationship;
  person1: Person;
  person2: Person;
  daysUntil: number;
  displayDate: string;
  years: number;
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
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [selected, setSelected] = useState<Person | null>(null);
  const [editTarget, setEditTarget] = useState<Person | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ person: Person; relCount: number } | null>(null);

  useEffect(() => {
    getAllPersons().then(setPersons);
    getAllRelationships().then(setRelationships);
  }, []);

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

  const personMap = new Map(persons.map(p => [p.id, p]));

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

  const anniversaryEntries: AnniversaryEntry[] = relationships
    .filter(r => r.type === 'spouse' && r.anniversaryDate)
    .map(r => {
      const ann = getNextAnniversary(r.anniversaryDate!);
      if (!ann) return null;
      const p1 = personMap.get(r.fromId);
      const p2 = personMap.get(r.toId);
      if (!p1 || !p2) return null;
      return { rel: r, person1: p1, person2: p2, ...ann };
    })
    .filter(Boolean) as AnniversaryEntry[];

  anniversaryEntries.sort((a, b) => a.daysUntil - b.daysUntil);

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
          fontSize: 12, fontWeight: 'bold', color: TYPE_COLOR[p.type],
        }}>
          {initials(p.name)}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, color: colors.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {p.name}
          </div>
          <div style={{ fontSize: 11, color: colors.textFaint, marginTop: 2 }}>
            {entry.displayDate}
            {entry.turningAge !== null && (
              <span style={{ color: colors.goldDim, marginLeft: 6 }}>turns {entry.turningAge}</span>
            )}
          </div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontSize: 13, color: entry.daysUntil <= 7 ? colors.green : colors.gold }}>
            {entry.daysUntil === 0 ? 'TODAY' : `in ${entry.daysUntil}d`}
          </div>
        </div>
      </div>
    );
  }

  function AnniversaryRow({ entry }: { entry: AnniversaryEntry }) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '10px 20px',
        borderBottom: `1px solid rgba(200,160,32,0.06)`,
      }}>
        <div style={{
          width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
          background: 'rgba(200,160,32,0.08)',
          border: `1px solid rgba(200,160,32,0.4)`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 14, color: colors.gold,
        }}>♡</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, color: colors.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {entry.person1.name.split(' ')[0]} & {entry.person2.name.split(' ')[0]}
          </div>
          <div style={{ fontSize: 11, color: colors.textFaint, marginTop: 2 }}>
            {entry.displayDate}
            <span style={{ color: colors.goldDim, marginLeft: 6 }}>{entry.years} yr{entry.years !== 1 ? 's' : ''}</span>
          </div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontSize: 13, color: entry.daysUntil <= 7 ? colors.green : colors.gold }}>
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
        <div style={{ padding: '8px 20px 4px', fontSize: 10, color: colors.textFaint, letterSpacing: 2, textTransform: 'uppercase' as const }}>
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
          <span style={{ fontSize: 13, color: colors.greenDim, letterSpacing: 1.5 }}>
            // TRANSMISSIONS · UPCOMING BIRTHDAYS
          </span>
          <span style={{ marginLeft: 'auto', fontSize: 11, color: colors.textFaint }}>
            {entries.length} birthdays · {anniversaryEntries.length} anniversaries
          </span>
        </div>

        {entries.length === 0 && anniversaryEntries.length === 0 ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(240,224,196,0.2)', fontSize: 13, fontStyle: 'italic', textAlign: 'center', padding: 40 }}>
            Add birthdates to person nodes<br />to see upcoming transmissions.
          </div>
        ) : (
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {entries.length > 0 && (
              <>
                <div style={{ padding: '10px 20px 4px', fontSize: 10, color: colors.textFaint, letterSpacing: 2, textTransform: 'uppercase' as const }}>
                  BIRTHDAYS
                </div>
                <Group label="This Week" entries={thisWeek} />
                <Group label="This Month" entries={thisMonth} />
                <Group label="Coming Up" entries={comingUp} />
              </>
            )}
            {anniversaryEntries.length > 0 && (
              <>
                <div style={{ padding: '10px 20px 4px', fontSize: 10, color: colors.textFaint, letterSpacing: 2, textTransform: 'uppercase' as const, marginTop: entries.length > 0 ? 8 : 0 }}>
                  ANNIVERSARIES
                </div>
                {anniversaryEntries.map(e => <AnniversaryRow key={e.rel.id} entry={e} />)}
              </>
            )}
          </div>
        )}
      </div>

      {selected && (
        <PersonDetailPanel
          person={selected}
          onEdit={() => { setEditTarget(selected); setShowForm(true); }}
          onDelete={() => handleDeleteInit(selected)}
          onPersonChanged={() => getAllPersons().then(setPersons)}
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
