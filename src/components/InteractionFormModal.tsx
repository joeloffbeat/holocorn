import { useState, useEffect } from 'react';
import type { InteractionType, CreateInteractionInput, Person, Interaction } from '../types';
import { colors } from '../theme/tokens';
import { getAllPersons } from '../db/PersonRepository';

interface Props {
  personId: string;
  personName: string;
  interaction?: Interaction; // pre-fill for edit mode
  onSave: (data: CreateInteractionInput, existingId?: string) => Promise<void>;
  onClose: () => void;
}

const TYPES: InteractionType[] = ['call', 'message', 'meetup', 'other'];

function initials(name: string) {
  return name.split(' ').slice(0, 2).map(n => n[0]?.toUpperCase() ?? '').join('');
}

export default function InteractionFormModal({ personId, personName, interaction, onSave, onClose }: Props) {
  const isEdit = !!interaction;
  const [type, setType] = useState<InteractionType>(interaction?.type ?? 'call');
  const [date, setDate] = useState(interaction?.date ?? new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState(interaction?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [allPersons, setAllPersons] = useState<Person[]>([]);
  const [participantIds, setParticipantIds] = useState<string[]>(interaction?.participantIds ?? []);
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    getAllPersons().then(ps => setAllPersons(ps.filter(p => p.id !== personId)));
  }, [personId]);

  function toggleParticipant(id: string) {
    setParticipantIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id],
    );
  }

  async function handleSave() {
    if (!date) return;
    setSaving(true);
    await onSave({ personId, participantIds, type, date, notes }, interaction?.id);
    setSaving(false);
  }

  const inputStyle: React.CSSProperties = {
    background: '#120D06',
    border: `1px solid rgba(200,160,32,0.2)`,
    color: colors.text,
    padding: '7px 10px',
    fontSize: 14,
    width: '100%',
    outline: 'none',
    fontFamily: 'inherit',
    boxSizing: 'border-box',
  };

  const labelStyle: React.CSSProperties = {
    fontSize: 11,
    color: colors.textFaint,
    letterSpacing: 2,
    textTransform: 'uppercase' as const,
    display: 'block',
    marginBottom: 5,
  };

  const selectedParticipants = allPersons.filter(p => participantIds.includes(p.id));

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
        width: 400, maxHeight: '80vh',
        display: 'flex', flexDirection: 'column',
      }}>
        <div style={{ padding: '18px 20px 14px', fontSize: 12, color: colors.gold, letterSpacing: 2, borderBottom: `1px solid rgba(200,160,32,0.12)` }}>
          // {isEdit ? 'EDIT' : 'LOG'} INTERACTION · {personName.toUpperCase()}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* Type */}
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
                    fontSize: 11, letterSpacing: 1, cursor: 'pointer',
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

          {/* Additional participants */}
          <div>
            <label style={labelStyle}>Also present</label>

            {/* Selected chips */}
            {selectedParticipants.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 7 }}>
                {selectedParticipants.map(p => (
                  <span
                    key={p.id}
                    onClick={() => toggleParticipant(p.id)}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 5,
                      padding: '3px 8px',
                      background: 'rgba(60,179,113,0.1)',
                      border: `1px solid ${colors.greenBorder}`,
                      color: colors.green,
                      fontSize: 11, cursor: 'pointer', letterSpacing: 0.5,
                    }}
                  >
                    {initials(p.name)} {p.name.split(' ')[0]}
                    <span style={{ fontSize: 12, opacity: 0.7 }}>×</span>
                  </span>
                ))}
              </div>
            )}

            <button
              onClick={() => setShowPicker(v => !v)}
              style={{
                width: '100%', padding: '6px',
                background: 'transparent',
                border: `1px dashed rgba(60,179,113,0.25)`,
                color: colors.greenDim,
                fontSize: 11, letterSpacing: 1.5, cursor: 'pointer',
              }}
            >
              {showPicker ? '▲ COLLAPSE' : `+ ADD PERSON${selectedParticipants.length > 0 ? ` (${selectedParticipants.length})` : ''}`}
            </button>

            {showPicker && (
              <div style={{ border: `1px solid rgba(200,160,32,0.12)`, maxHeight: 180, overflowY: 'auto', marginTop: 5 }}>
                {allPersons.length === 0 && (
                  <div style={{ padding: '12px', fontSize: 12, color: 'rgba(240,224,196,0.2)', fontStyle: 'italic', textAlign: 'center' }}>
                    No other persons in archive.
                  </div>
                )}
                {allPersons.map(p => {
                  const selected = participantIds.includes(p.id);
                  return (
                    <div
                      key={p.id}
                      onClick={() => toggleParticipant(p.id)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 10,
                        padding: '8px 12px', cursor: 'pointer',
                        background: selected ? 'rgba(60,179,113,0.06)' : 'transparent',
                        borderLeft: selected ? `2px solid ${colors.greenBorder}` : '2px solid transparent',
                        borderBottom: `1px solid rgba(200,160,32,0.05)`,
                      }}
                    >
                      <span style={{ fontSize: 13, color: selected ? colors.green : colors.text, flex: 1 }}>{p.name}</span>
                      <span style={{ fontSize: 11, color: colors.textFaint }}>{p.type}</span>
                      {selected && <span style={{ fontSize: 12, color: colors.green }}>✓</span>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Notes */}
          <div>
            <label style={labelStyle}>Notes (optional)</label>
            <textarea
              style={{ ...inputStyle, minHeight: 56, resize: 'vertical', fontStyle: 'italic' }}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Brief note about the interaction..."
            />
          </div>
        </div>

        <div style={{ padding: '12px 20px', borderTop: `1px solid rgba(200,160,32,0.1)`, display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: `1px solid rgba(240,224,196,0.15)`,
              color: colors.textDim,
              padding: '7px 16px', fontSize: 12, letterSpacing: 1.5, cursor: 'pointer',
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
              padding: '7px 20px', fontSize: 12, letterSpacing: 1.5,
              cursor: date ? 'pointer' : 'default',
            }}
          >
            {saving ? 'SAVING...' : isEdit ? 'SAVE CHANGES' : 'LOG'}
          </button>
        </div>
      </div>
    </div>
  );
}
