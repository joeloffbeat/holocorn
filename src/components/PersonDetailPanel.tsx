import { useState, useEffect } from 'react';
import type { Person, RelationshipWithPerson, CreateRelationshipInput, Interaction, CreateInteractionInput } from '../types';
import { colors, spacing } from '../theme/tokens';
import { getRelationshipsForPerson } from '../db/RelationshipRepository';
import { createRelationship } from '../db/RelationshipRepository';
import RelationshipFormModal from './RelationshipFormModal';
import { formatDateShort } from '../utils/dates';
import { getInteractionsForPerson, createInteraction, deleteInteraction } from '../db/InteractionRepository';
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

export default function PersonDetailPanel({ person, onEdit, onDelete, onPersonChanged }: Props) {
  const [relationships, setRelationships] = useState<RelationshipWithPerson[]>([]);
  const [showRelForm, setShowRelForm] = useState(false);
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [showInteractionForm, setShowInteractionForm] = useState(false);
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

  async function handleSaveRel(data: CreateRelationshipInput) {
    await createRelationship(data);
    setShowRelForm(false);
    loadData();
  }

  async function handleSaveInteraction(data: CreateInteractionInput) {
    await createInteraction(data);
    setShowInteractionForm(false);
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
        fontSize: 8, color: colors.textFaint, letterSpacing: 2, textTransform: 'uppercase',
        borderBottom: `1px solid ${colors.sidebarBorder}`,
      }}>
        ◆ PERSON NODE
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px' }}>
        {/* Avatar + name */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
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
          <div>
            <div style={{ fontSize: 15, fontWeight: 'bold', color: colors.text, lineHeight: 1.2 }}>{person.name}</div>
            <div style={{ fontSize: 8, marginTop: 4, display: 'flex', gap: 6, alignItems: 'center' }}>
              <span style={{
                padding: '2px 6px',
                background: `rgba(${person.type === 'living' ? '60,179,113' : person.type === 'historical' ? '200,160,32' : '240,224,196'},0.1)`,
                border: `1px solid ${avatarColor}`,
                color: avatarColor,
                letterSpacing: 1,
                fontSize: 8,
                textTransform: 'uppercase',
              }}>
                {person.type}
              </span>
              {person.type === 'living' && (
                <span style={{ padding: '2px 6px', background: 'rgba(60,179,113,0.08)', border: `1px solid rgba(60,179,113,0.3)`, color: colors.greenDim, fontSize: 7, letterSpacing: 1 }}>
                  ● OXYGENATED
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Years */}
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

        {/* Story */}
        {person.story && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 7, color: colors.textFaint, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 6 }}>STORY</div>
            <div style={{
              fontSize: 11, color: colors.textDim, lineHeight: 1.7,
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
          <div style={{ fontSize: 7, color: colors.textFaint, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 8 }}>
            RELATIONSHIPS ({relationships.length})
          </div>
          {relationships.length === 0 && (
            <div style={{ fontSize: 10, color: 'rgba(240,224,196,0.2)', fontStyle: 'italic' }}>No connections recorded.</div>
          )}
          {relationships.map(rel => (
            <div key={rel.id} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '6px 0',
              borderBottom: `1px solid rgba(200,160,32,0.06)`,
              fontSize: 11,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{
                  width: 6, height: 6, borderRadius: '50%',
                  background: rel.person.type === 'living' ? colors.nodeLiving : rel.person.type === 'historical' ? colors.nodeHistorical : 'rgba(240,224,196,0.3)',
                  flexShrink: 0,
                }} />
                <span style={{ color: colors.text }}>{rel.person.name}</span>
              </div>
              <span style={{ fontSize: 9, color: colors.goldDim, letterSpacing: 0.5 }}>
                {REL_TYPE_LABEL[rel.type]}
              </span>
            </div>
          ))}

          <button
            onClick={() => setShowRelForm(true)}
            style={{
              marginTop: 10, width: '100%', padding: '7px',
              background: 'transparent',
              border: `1px dashed rgba(60,179,113,0.25)`,
              color: colors.greenDim,
              fontSize: 9, letterSpacing: 1.5,
              cursor: 'pointer',
            }}
          >
            + ADD RELATIONSHIP
          </button>
        </div>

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
          {(showAllInteractions ? interactions : interactions.slice(0, 5)).map(i => {
            // All people present: primary person (if not the current panel's person) + participants
            const otherIds = [
              ...(i.personId !== person.id ? [i.personId] : []),
              ...i.participantIds.filter(id => id !== person.id),
            ];
            const others = otherIds.map(id => personMap.get(id)).filter(Boolean) as Person[];
            return (
              <div key={i.id} style={{ padding: '5px 0', borderBottom: `1px solid rgba(200,160,32,0.06)`, fontSize: 10 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ color: colors.goldDim, fontSize: 8, letterSpacing: 1, textTransform: 'uppercase' }}>{i.type}</span>
                  <span style={{ color: colors.textFaint, fontSize: 9 }}>{i.date}</span>
                  <button
                    onClick={() => handleDeleteInteraction(i.id)}
                    title="Delete interaction"
                    style={{
                      marginLeft: 'auto', background: 'none', border: 'none',
                      color: 'rgba(200,80,80,0.4)', fontSize: 11, cursor: 'pointer',
                      padding: '0 2px', lineHeight: 1,
                    }}
                  >×</button>
                </div>
                {others.length > 0 && (
                  <div style={{ color: colors.textFaint, fontSize: 9, marginTop: 2 }}>
                    with {others.map(p => p.name.split(' ')[0]).join(', ')}
                  </div>
                )}
                {i.notes && <div style={{ color: colors.textDim, fontSize: 10, marginTop: 2, fontStyle: 'italic' }}>{i.notes}</div>}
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
              fontSize: 9, letterSpacing: 1.5,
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
            fontSize: 9, letterSpacing: 1.5, cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
          }}
        >
          <span style={{ fontSize: 12 }}>⟳</span>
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
              fontSize: 9, letterSpacing: 1.5,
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
              fontSize: 9, letterSpacing: 1.5,
              cursor: 'pointer',
            }}
          >
            DELETE
          </button>
        </div>
      </div>

      {showRelForm && (
        <RelationshipFormModal
          fromPerson={person}
          onSave={handleSaveRel}
          onClose={() => setShowRelForm(false)}
        />
      )}
      {showInteractionForm && (
        <InteractionFormModal
          personId={person.id}
          personName={person.name}
          onSave={handleSaveInteraction}
          onClose={() => setShowInteractionForm(false)}
        />
      )}
    </div>
  );
}
