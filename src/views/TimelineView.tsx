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
          <span style={{ fontSize: 13, color: colors.greenDim, letterSpacing: 1.5 }}>// TIMELINE</span>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
            {(['birth', 'death', 'interaction'] as EventKind[]).map(k => (
              <button key={k} onClick={() => setFilter(f => ({ ...f, [k]: !f[k] }))} style={{
                background: filter[k] ? `rgba(${k === 'birth' ? '60,179,113' : k === 'death' ? '200,160,32' : '240,224,196'},0.08)` : 'transparent',
                border: `1px solid ${filter[k] ? KIND_COLOR[k] : 'rgba(240,224,196,0.1)'}`,
                color: filter[k] ? KIND_COLOR[k] : colors.textFaint,
                padding: '4px 8px', fontSize: 11, letterSpacing: 1, cursor: 'pointer', textTransform: 'uppercase',
              }}>
                {k}s
              </button>
            ))}
          </div>
        </div>

        {events.length === 0 ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(240,224,196,0.2)', fontSize: 13, fontStyle: 'italic' }}>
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
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 16, flexShrink: 0, paddingTop: 4 }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: KIND_COLOR[ev.kind], flexShrink: 0 }} />
                    <div style={{ width: 1, flex: 1, background: 'rgba(200,160,32,0.1)', marginTop: 4, minHeight: 20 }} />
                  </div>
                  <div style={{ flex: 1, paddingBottom: 4 }}>
                    <div style={{ fontSize: 11, color: KIND_COLOR[ev.kind], letterSpacing: 1, textTransform: 'uppercase', marginBottom: 2 }}>
                      {KIND_LABEL[ev.kind]}
                    </div>
                    <div style={{ fontSize: 14, color: colors.text }}>{ev.label}</div>
                    <div style={{ fontSize: 11, color: colors.textFaint, marginTop: 2 }}>{formatDateShort(ev.date)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {selected && (
        <PersonDetailPanel person={selected} onEdit={() => { setEditTarget(selected); setShowForm(true); }} onDelete={() => handleDeleteInit(selected)} onPersonChanged={() => getAllPersons().then(setPersons)} />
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
