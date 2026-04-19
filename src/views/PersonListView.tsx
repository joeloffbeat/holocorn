import { useState, useEffect, useCallback } from 'react';
import type { Person, CreatePersonInput } from '../types';
import { formatDateShort } from '../utils/dates';
import { colors } from '../theme/tokens';
import {
  getAllPersons, searchPersons, createPerson,
  updatePerson, deletePerson, getRelationshipCount,
} from '../db/PersonRepository';
import PersonFormModal from '../components/PersonFormModal';
import PersonDetailPanel from '../components/PersonDetailPanel';
import DeleteConfirmModal from '../components/DeleteConfirmModal';

type PersonTypeFilter = 'all' | 'living' | 'historical' | 'unknown';

const TYPE_COLOR: Record<Person['type'], string> = {
  living: colors.nodeLiving,
  historical: colors.nodeHistorical,
  unknown: 'rgba(240,224,196,0.3)',
};

function initials(name: string) {
  return name.split(' ').slice(0, 2).map(n => n[0]?.toUpperCase() ?? '').join('');
}

export default function PersonListView() {
  const [persons, setPersons] = useState<Person[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<PersonTypeFilter>('all');
  const [selected, setSelected] = useState<Person | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editTarget, setEditTarget] = useState<Person | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ person: Person; relCount: number } | null>(null);

  const load = useCallback(async () => {
    const results = search ? await searchPersons(search) : await getAllPersons();
    setPersons(results);
  }, [search]);

  useEffect(() => { load(); }, [load]);

  async function handleCreate(data: CreatePersonInput) {
    const p = await createPerson(data);
    await load();
    setSelected(p);
    setShowForm(false);
  }

  async function handleUpdate(data: CreatePersonInput) {
    if (!editTarget) return;
    const p = await updatePerson(editTarget.id, data);
    await load();
    setSelected(p);
    setEditTarget(null);
    setShowForm(false);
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

  const filtered = filter === 'all' ? persons : persons.filter(p => p.type === filter);

  return (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
      {/* List panel */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Header */}
        <div style={{
          padding: '14px 20px',
          borderBottom: `1px solid ${colors.sidebarBorder}`,
          display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0,
        }}>
          <span style={{ fontSize: 11, color: colors.greenDim, letterSpacing: 1.5 }}>
            // FAMILY FOREST · PERSON NODES
          </span>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ fontSize: 9, color: colors.textFaint }}>{filtered.length} nodes</span>
            <button
              onClick={() => { setEditTarget(null); setShowForm(true); }}
              style={{
                background: 'rgba(200,160,32,0.08)',
                border: `1px solid rgba(200,160,32,0.3)`,
                color: colors.gold,
                padding: '5px 14px',
                fontSize: 9, letterSpacing: 1.5,
                cursor: 'pointer',
              }}
            >
              + ADD NODE
            </button>
          </div>
        </div>

        {/* Search + filter */}
        <div style={{ padding: '10px 20px', borderBottom: `1px solid ${colors.sidebarBorder}`, display: 'flex', gap: 8, flexShrink: 0 }}>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="// search nodes..."
            style={{
              flex: 1,
              background: '#120D06',
              border: `1px solid rgba(200,160,32,0.15)`,
              color: colors.text,
              padding: '6px 10px',
              fontSize: 11,
              outline: 'none',
              fontFamily: 'inherit',
            }}
          />
          {(['all', 'living', 'historical', 'unknown'] as PersonTypeFilter[]).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              style={{
                background: filter === f ? 'rgba(60,179,113,0.1)' : 'transparent',
                border: `1px solid ${filter === f ? colors.greenBorder : 'rgba(240,224,196,0.1)'}`,
                color: filter === f ? colors.green : colors.textFaint,
                padding: '5px 10px', fontSize: 8, letterSpacing: 1, cursor: 'pointer',
                textTransform: 'uppercase',
              }}
            >
              {f}
            </button>
          ))}
        </div>

        {/* Person list */}
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {filtered.length === 0 && (
            <div style={{ padding: 40, textAlign: 'center', color: 'rgba(240,224,196,0.2)', fontSize: 11, fontStyle: 'italic' }}>
              {search ? 'No nodes match your search.' : 'The archive is empty.\nAdd the first node to begin.'}
            </div>
          )}
          {filtered.map(person => (
            <div
              key={person.id}
              onClick={() => setSelected(person)}
              style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '10px 20px',
                borderBottom: `1px solid rgba(200,160,32,0.06)`,
                background: selected?.id === person.id ? 'rgba(60,179,113,0.05)' : 'transparent',
                cursor: 'pointer',
                borderLeft: selected?.id === person.id ? `2px solid ${colors.greenBorder}` : '2px solid transparent',
                transition: 'all 0.1s',
              }}
            >
              {/* Avatar */}
              <div style={{
                width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
                background: `rgba(${person.type === 'living' ? '60,179,113' : person.type === 'historical' ? '200,160,32' : '240,224,196'},0.1)`,
                border: `1px solid ${TYPE_COLOR[person.type]}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 11, fontWeight: 'bold', color: TYPE_COLOR[person.type],
              }}>
                {initials(person.name)}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, color: colors.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {person.name}
                </div>
                <div style={{ fontSize: 9, color: colors.textFaint, marginTop: 2, display: 'flex', gap: 8 }}>
                  <span style={{ color: TYPE_COLOR[person.type] }}>{person.type}</span>
                  {person.birthDate && <span>b. {formatDateShort(person.birthDate)}</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Detail panel */}
      {selected && (
        <PersonDetailPanel
          person={selected}
          onEdit={() => { setEditTarget(selected); setShowForm(true); }}
          onDelete={() => handleDeleteInit(selected)}
          onPersonChanged={load}
        />
      )}

      {/* Modals */}
      {showForm && (
        <PersonFormModal
          person={editTarget}
          onSave={editTarget ? handleUpdate : handleCreate}
          onClose={() => { setShowForm(false); setEditTarget(null); }}
        />
      )}
      {deleteTarget && (
        <DeleteConfirmModal
          personName={deleteTarget.person.name}
          relationshipCount={deleteTarget.relCount}
          onConfirm={handleDeleteConfirm}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
