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
import { getPrimaryPersonId } from './SettingsView';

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

  const primaryId = getPrimaryPersonId();

  // Sort: always-in-sync pinned to top (days=0), never-contacted last, otherwise most dormant first
  const sorted = [...persons].filter(p => p.id !== primaryId)
    .map(p => ({
      p,
      days: p.alwaysInSync ? 0 : daysSince(latestMap.get(p.id)?.date ?? ''),
    }))
    .sort((a, b) => {
      if (a.p.alwaysInSync && !b.p.alwaysInSync) return -1;
      if (!a.p.alwaysInSync && b.p.alwaysInSync) return 1;
      if (a.days === null && b.days === null) return 0;
      if (a.days === null) return 1;
      if (b.days === null) return -1;
      return b.days - a.days;
    });

  const filtered = sorted.filter(({ p }) =>
    !search || p.name.toLowerCase().includes(search.toLowerCase()),
  );

  const active = sorted.filter(({ p, days }) => p.alwaysInSync || (days !== null && days <= 30)).length;
  const fading = sorted.filter(({ p, days }) => !p.alwaysInSync && days !== null && days > 30 && days <= 90).length;
  const dormant = sorted.filter(({ p, days }) => !p.alwaysInSync && days !== null && days > 90).length;
  const untracked = sorted.filter(({ p, days }) => !p.alwaysInSync && days === null).length;

  return (
    <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Header */}
        <div style={{ padding: '14px 20px', borderBottom: `1px solid ${colors.sidebarBorder}`, flexShrink: 0 }}>
          <div style={{ fontSize: 13, color: colors.greenDim, letterSpacing: 1.5, marginBottom: 8 }}>// PULSE MONITOR · RELATIONSHIP HEALTH</div>
          <div style={{ display: 'flex', gap: 16, fontSize: 11, color: colors.textFaint }}>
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
              color: colors.text, padding: '6px 10px', fontSize: 13,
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
                background: selected?.id === p.id ? 'rgba(60,179,113,0.05)' : p.alwaysInSync ? 'rgba(60,179,113,0.02)' : 'transparent',
                cursor: 'pointer',
                borderLeft: selected?.id === p.id ? `2px solid ${colors.greenBorder}` : p.alwaysInSync ? `2px solid rgba(60,179,113,0.3)` : '2px solid transparent',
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
                fontSize: 12, fontWeight: 'bold', color: TYPE_COLOR[p.type],
              }}>
                {initials(p.name)}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ fontSize: 14, color: colors.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</span>
                  {p.alwaysInSync && (
                    <span style={{ fontSize: 11, color: colors.green, letterSpacing: 1, flexShrink: 0, padding: '1px 5px', border: `1px solid rgba(60,179,113,0.3)`, background: 'rgba(60,179,113,0.08)' }}>⟳ SYNC</span>
                  )}
                </div>
                <div style={{ fontSize: 11, color: colors.textFaint, marginTop: 2 }}>
                  Last contact: <span style={{ color: pulseColor(days) }}>{p.alwaysInSync ? 'Today · always in sync' : pulseLabel(days)}</span>
                </div>
              </div>
              <button
                onClick={e => { e.stopPropagation(); setLogTarget(p); }}
                style={{
                  background: 'rgba(60,179,113,0.06)', border: `1px solid rgba(60,179,113,0.25)`,
                  color: colors.greenDim, padding: '4px 10px', fontSize: 11, letterSpacing: 1,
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
        <PersonDetailPanel person={selected} onEdit={() => { setEditTarget(selected); setShowForm(true); }} onDelete={() => handleDeleteInit(selected)} onPersonChanged={load} />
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
