import { useState, useEffect } from 'react';
import type { Person, RelationshipWithPerson, CreateRelationshipInput, Interaction, CreateInteractionInput } from '../types';
import { colors, spacing } from '../theme/tokens';
import { getRelationshipsForPerson, createRelationship, updateRelationship, deleteRelationship } from '../db/RelationshipRepository';
import RelationshipFormModal from './RelationshipFormModal';
import { formatDateShort } from '../utils/dates';
import { SIGN_GLYPH, SIGN_LABEL } from '../utils/astrology';
import type { ZodiacSign } from '../utils/astrology';
import { getInteractionsForPerson, createInteraction, updateInteraction, deleteInteraction } from '../db/InteractionRepository';
import InteractionFormModal from './InteractionFormModal';
import { getAllPersons, updatePerson } from '../db/PersonRepository';

interface Props {
  person: Person;
  onEdit: () => void;
  onDelete: () => void;
  onPersonChanged?: () => void;
}

const TYPE_COLOR: Record<Person['type'], string> = {
  living: colors.nodeLiving,
  historical: colors.nodeHistorical,
  unknown: 'rgba(240,224,196,0.3)',
};

const REL_TYPE_LABEL: Record<string, string> = {
  parent: 'parent/child',
  spouse: 'spouse',
  sibling: 'sibling',
  adopted: 'adopted',
  social: 'social',
};

function initials(name: string) {
  return name.split(' ').slice(0, 2).map(n => n[0]?.toUpperCase() ?? '').join('');
}

function InteractionHeatmap({ interactions }: { interactions: Interaction[] }) {
  const dates = new Set(interactions.map(i => i.date));
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Build 52 weeks × 7 days (oldest week left, day 0=oldest in week)
  const weeks: { date: string; active: boolean }[][] = [];
  for (let w = 51; w >= 0; w--) {
    const week: { date: string; active: boolean }[] = [];
    for (let d = 6; d >= 0; d--) {
      const dt = new Date(today);
      dt.setDate(today.getDate() - (w * 7 + d));
      const iso = dt.toISOString().slice(0, 10);
      week.push({ date: iso, active: dates.has(iso) });
    }
    weeks.push(week);
  }

  return (
    <div style={{ display: 'flex', gap: 1, overflowX: 'hidden' }}>
      {weeks.map((week, wi) => (
        <div key={wi} style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {week.map((cell, di) => (
            <div
              key={di}
              title={cell.date}
              style={{
                width: 4, height: 4,
                background: cell.active ? 'rgba(200,160,32,0.65)' : 'rgba(200,160,32,0.07)',
                borderRadius: 1,
              }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export default function PersonDetailPanel({ person, onEdit, onDelete, onPersonChanged }: Props) {
  const [relationships, setRelationships] = useState<RelationshipWithPerson[]>([]);
  const [showRelForm, setShowRelForm] = useState(false);
  const [editRelationship, setEditRelationship] = useState<RelationshipWithPerson | null>(null);
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [showInteractionForm, setShowInteractionForm] = useState(false);
  const [editInteraction, setEditInteraction] = useState<Interaction | null>(null);
  const [showAllInteractions, setShowAllInteractions] = useState(false);
  const [personMap, setPersonMap] = useState<Map<string, Person>>(new Map());

  useEffect(() => {
    loadData();
  }, [person.id]);

  async function loadData() {
    const [rels, ints, allPersons] = await Promise.all([
      getRelationshipsForPerson(person.id).catch(e => { console.error('loadRels error:', e); return [] as RelationshipWithPerson[]; }),
      getInteractionsForPerson(person.id).catch(e => { console.error('loadInts error:', e); return [] as Interaction[]; }),
      getAllPersons().catch(e => { console.error('loadPersons error:', e); return [] as Person[]; }),
    ]);
    setRelationships(rels);
    setInteractions(ints);
    setPersonMap(new Map(allPersons.map(p => [p.id, p])));
  }

  async function handleSaveRel(data: CreateRelationshipInput, existingId?: string) {
    if (existingId) {
      await updateRelationship(existingId, data);
    } else {
      await createRelationship(data);
    }
    setShowRelForm(false);
    setEditRelationship(null);
    loadData();
  }

  async function handleDeleteRel(id: string) {
    await deleteRelationship(id);
    loadData();
  }

  async function handleSaveInteraction(data: CreateInteractionInput, existingId?: string) {
    if (existingId) {
      await updateInteraction(existingId, data);
    } else {
      await createInteraction(data);
    }
    setShowInteractionForm(false);
    setEditInteraction(null);
    const updated = await getInteractionsForPerson(person.id);
    setInteractions(updated);
  }

  async function handleDeleteInteraction(id: string) {
    await deleteInteraction(id);
    const updated = await getInteractionsForPerson(person.id);
    setInteractions(updated);
  }

  async function handleSyncToggle() {
    await updatePerson(person.id, { alwaysInSync: !person.alwaysInSync });
    onPersonChanged?.();
  }

  const avatarColor = TYPE_COLOR[person.type];

  return (
    <div style={{
      width: spacing.detailPanelWidth,
      background: '#150E06',
      borderLeft: `1px solid ${colors.sidebarBorder}`,
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      flexShrink: 0,
    }}>
      {/* Header label */}
      <div style={{
        padding: '12px 16px 8px',
        fontSize: 11, color: colors.textFaint, letterSpacing: 2, textTransform: 'uppercase',
        borderBottom: `1px solid ${colors.sidebarBorder}`,
      }}>
        ◆ PERSON NODE
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px' }}>
        {/* Avatar + name */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          {person.avatarUrl ? (
            <img
              src={person.avatarUrl}
              alt={person.name}
              style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover', border: `1px solid ${avatarColor}`, flexShrink: 0 }}
            />
          ) : (
            <div style={{
              width: 48, height: 48, borderRadius: '50%',
              background: `rgba(${avatarColor === colors.nodeLiving ? '60,179,113' : avatarColor === colors.nodeHistorical ? '200,160,32' : '240,224,196'},0.12)`,
              border: `1px solid ${avatarColor}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 14, fontWeight: 'bold', color: avatarColor,
              flexShrink: 0,
            }}>
              {initials(person.name)}
            </div>
          )}
          <div>
            <div style={{ fontSize: 15, fontWeight: 'bold', color: colors.text, lineHeight: 1.2 }}>{person.name}</div>
            <div style={{ fontSize: 11, marginTop: 4, display: 'flex', gap: 6, alignItems: 'center' }}>
              <span style={{
                padding: '2px 6px',
                background: `rgba(${person.type === 'living' ? '60,179,113' : person.type === 'historical' ? '200,160,32' : '240,224,196'},0.1)`,
                border: `1px solid ${avatarColor}`,
                color: avatarColor,
                letterSpacing: 1,
                fontSize: 11,
                textTransform: 'uppercase',
              }}>
                {person.type}
              </span>
              {person.type === 'living' && (
                <span style={{ padding: '2px 6px', background: 'rgba(60,179,113,0.08)', border: `1px solid rgba(60,179,113,0.3)`, color: colors.greenDim, fontSize: 10, letterSpacing: 1 }}>
                  ● OXYGENATED
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Years */}
        {(person.birthDate || person.deathDate) && (
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 10, color: colors.textFaint, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 3 }}>DATES</div>
            <div style={{ fontSize: 14, color: colors.textDim }}>
              {person.birthDate && `b. ${formatDateShort(person.birthDate)}`}
              {person.birthDate && person.deathDate && ' · '}
              {person.deathDate && `d. ${formatDateShort(person.deathDate)}`}
            </div>
          </div>
        )}

        {/* Astrology */}
        {(person.sunSign || person.moonSign || person.risingSign || person.birthPlace) && (
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 10, color: colors.textFaint, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 6 }}>ASTROLOGY</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {person.sunSign && (
                <span style={{ fontSize: 12, color: colors.gold, display: 'flex', alignItems: 'center', gap: 3 }}>
                  <span style={{ fontSize: 11, opacity: 0.6 }}>☉</span>
                  {SIGN_GLYPH[person.sunSign as ZodiacSign] ?? ''} {SIGN_LABEL[person.sunSign as ZodiacSign] ?? person.sunSign}
                </span>
              )}
              {person.moonSign && (
                <span style={{ fontSize: 12, color: colors.gold, display: 'flex', alignItems: 'center', gap: 3 }}>
                  <span style={{ fontSize: 11, opacity: 0.6 }}>☽</span>
                  {SIGN_GLYPH[person.moonSign as ZodiacSign] ?? ''} {SIGN_LABEL[person.moonSign as ZodiacSign] ?? person.moonSign}
                </span>
              )}
              {person.risingSign && (
                <span style={{ fontSize: 12, color: colors.gold, display: 'flex', alignItems: 'center', gap: 3 }}>
                  <span style={{ fontSize: 11, opacity: 0.6 }}>↑</span>
                  {SIGN_GLYPH[person.risingSign as ZodiacSign] ?? ''} {SIGN_LABEL[person.risingSign as ZodiacSign] ?? person.risingSign}
                </span>
              )}
            </div>
            {person.birthPlace && (
              <div style={{ fontSize: 12, color: colors.textFaint, marginTop: 4 }}>
                📍 {person.birthPlace}
              </div>
            )}
          </div>
        )}

        {/* Story */}
        {person.story && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 10, color: colors.textFaint, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 6 }}>STORY</div>
            <div style={{
              fontSize: 13, color: colors.textDim, lineHeight: 1.7,
              fontStyle: 'italic',
              borderLeft: `2px solid rgba(200,160,32,0.2)`,
              paddingLeft: 10,
            }}>
              {person.story}
            </div>
          </div>
        )}

        {/* Relationships */}
        <div>
          <div style={{ fontSize: 10, color: colors.textFaint, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 8 }}>
            RELATIONSHIPS ({relationships.length})
          </div>
          {relationships.length === 0 && (
            <div style={{ fontSize: 12, color: 'rgba(240,224,196,0.2)', fontStyle: 'italic' }}>No connections recorded.</div>
          )}
          {relationships.map(rel => (
            <div key={rel.id} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '6px 0',
              borderBottom: `1px solid rgba(200,160,32,0.06)`,
              fontSize: 13,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{
                  width: 6, height: 6, borderRadius: '50%',
                  background: rel.person.type === 'living' ? colors.nodeLiving : rel.person.type === 'historical' ? colors.nodeHistorical : 'rgba(240,224,196,0.3)',
                  flexShrink: 0,
                }} />
                <span style={{ color: colors.text }}>{rel.person.name}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 11, color: colors.goldDim, letterSpacing: 0.5 }}>
                  {REL_TYPE_LABEL[rel.type]}
                </span>
                <button
                  onClick={() => { setEditRelationship(rel); setShowRelForm(true); }}
                  title="Edit relationship"
                  style={{ background: 'none', border: 'none', color: 'rgba(200,160,32,0.4)', fontSize: 12, cursor: 'pointer', padding: '0 2px', lineHeight: 1 }}
                >✎</button>
                <button
                  onClick={() => handleDeleteRel(rel.id)}
                  title="Delete relationship"
                  style={{ background: 'none', border: 'none', color: 'rgba(200,80,80,0.4)', fontSize: 13, cursor: 'pointer', padding: '0 2px', lineHeight: 1 }}
                >×</button>
              </div>
            </div>
          ))}

          <button
            onClick={() => setShowRelForm(true)}
            style={{
              marginTop: 10, width: '100%', padding: '7px',
              background: 'transparent',
              border: `1px dashed rgba(60,179,113,0.25)`,
              color: colors.greenDim,
              fontSize: 11, letterSpacing: 1.5,
              cursor: 'pointer',
            }}
          >
            + ADD RELATIONSHIP
          </button>
        </div>

        {/* Interactions */}
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: 10, color: colors.textFaint, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>INTERACTIONS ({interactions.length})</span>
            {interactions.length > 5 && (
              <button
                onClick={() => setShowAllInteractions(v => !v)}
                style={{ background: 'none', border: 'none', color: colors.goldDim, fontSize: 10, cursor: 'pointer', letterSpacing: 1 }}
              >
                {showAllInteractions ? 'COLLAPSE' : 'VIEW ALL'}
              </button>
            )}
          </div>

          {/* Activity heatmap — past 52 weeks */}
          {interactions.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <InteractionHeatmap interactions={interactions} />
            </div>
          )}

          {interactions.length === 0 && (
            <div style={{ fontSize: 12, color: 'rgba(240,224,196,0.2)', fontStyle: 'italic' }}>No interactions logged.</div>
          )}
          {(showAllInteractions ? interactions : interactions.slice(0, 5)).map(i => {
            const otherIds = [
              ...(i.personId !== person.id ? [i.personId] : []),
              ...i.participantIds.filter(id => id !== person.id),
            ];
            const others = otherIds.map(id => personMap.get(id)).filter(Boolean) as Person[];
            return (
              <div key={i.id} style={{ padding: '5px 0', borderBottom: `1px solid rgba(200,160,32,0.06)`, fontSize: 12 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ color: colors.goldDim, fontSize: 11, letterSpacing: 1, textTransform: 'uppercase' }}>{i.type}</span>
                  <span style={{ color: colors.textFaint, fontSize: 11 }}>{i.date}</span>
                  <button
                    onClick={() => { setEditInteraction(i); setShowInteractionForm(true); }}
                    title="Edit interaction"
                    style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'rgba(200,160,32,0.4)', fontSize: 12, cursor: 'pointer', padding: '0 2px', lineHeight: 1 }}
                  >✎</button>
                  <button
                    onClick={() => handleDeleteInteraction(i.id)}
                    title="Delete interaction"
                    style={{ background: 'none', border: 'none', color: 'rgba(200,80,80,0.4)', fontSize: 13, cursor: 'pointer', padding: '0 2px', lineHeight: 1 }}
                  >×</button>
                </div>
                {others.length > 0 && (
                  <div style={{ color: colors.textFaint, fontSize: 11, marginTop: 2 }}>
                    with {others.map(p => p.name.split(' ')[0]).join(', ')}
                  </div>
                )}
                {i.notes && <div style={{ color: colors.textDim, fontSize: 12, marginTop: 2, fontStyle: 'italic' }}>{i.notes}</div>}
              </div>
            );
          })}
          <button
            onClick={() => setShowInteractionForm(true)}
            style={{
              marginTop: 8, width: '100%', padding: '7px',
              background: 'transparent',
              border: `1px dashed rgba(60,179,113,0.25)`,
              color: colors.greenDim,
              fontSize: 11, letterSpacing: 1.5,
              cursor: 'pointer',
            }}
          >
            + LOG INTERACTION
          </button>
        </div>
      </div>

      {/* Actions */}
      <div style={{ padding: '12px 16px', borderTop: `1px solid ${colors.sidebarBorder}`, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {/* Sync toggle */}
        <button
          onClick={handleSyncToggle}
          title={person.alwaysInSync ? 'Remove from always-in-sync (resets to actual last contact)' : 'Mark as always in sync — last contact always shows as today'}
          style={{
            width: '100%', padding: '7px',
            background: person.alwaysInSync ? 'rgba(60,179,113,0.12)' : 'transparent',
            border: `1px solid ${person.alwaysInSync ? colors.greenBorder : 'rgba(60,179,113,0.2)'}`,
            color: person.alwaysInSync ? colors.green : colors.greenDim,
            fontSize: 11, letterSpacing: 1.5, cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
          }}
        >
          <span style={{ fontSize: 14 }}>⟳</span>
          {person.alwaysInSync ? 'ALWAYS IN SYNC · RESET' : 'MARK AS ALWAYS IN SYNC'}
        </button>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={onEdit}
            style={{
              flex: 1, padding: '7px',
              background: 'rgba(60,179,113,0.06)',
              border: `1px solid rgba(60,179,113,0.3)`,
              color: colors.green,
              fontSize: 11, letterSpacing: 1.5,
              cursor: 'pointer',
            }}
          >
            EDIT NODE
          </button>
          <button
            onClick={onDelete}
            style={{
              flex: 1, padding: '7px',
              background: 'rgba(200,60,60,0.06)',
              border: `1px solid rgba(200,60,60,0.25)`,
              color: 'rgba(200,80,80,0.7)',
              fontSize: 11, letterSpacing: 1.5,
              cursor: 'pointer',
            }}
          >
            DELETE
          </button>
        </div>
      </div>

      {showRelForm && (
        <RelationshipFormModal
          fromPerson={editRelationship ? null : person}
          relationship={editRelationship}
          onSave={handleSaveRel}
          onClose={() => { setShowRelForm(false); setEditRelationship(null); }}
        />
      )}
      {showInteractionForm && (
        <InteractionFormModal
          personId={person.id}
          personName={person.name}
          interaction={editInteraction ?? undefined}
          onSave={handleSaveInteraction}
          onClose={() => { setShowInteractionForm(false); setEditInteraction(null); }}
        />
      )}
    </div>
  );
}
