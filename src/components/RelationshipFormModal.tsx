import { useState, useEffect } from 'react';
import type { Person, Relationship, RelationshipType, CreateRelationshipInput } from '../types';
import { colors } from '../theme/tokens';
import { getAllPersons } from '../db/PersonRepository';

interface Props {
  fromPerson?: Person | null;
  relationship?: Relationship | null; // pre-fill for edit mode
  onSave: (data: CreateRelationshipInput, existingId?: string) => void;
  onClose: () => void;
}

const REL_LABELS: Record<RelationshipType, string> = {
  parent: 'Parent → Child',
  spouse: 'Spouse / Partner',
  sibling: 'Sibling',
  adopted: 'Adopted',
  social: 'Social',
};

export default function RelationshipFormModal({ fromPerson, relationship, onSave, onClose }: Props) {
  const [persons, setPersons] = useState<Person[]>([]);
  const [fromId, setFromId] = useState(relationship?.fromId ?? fromPerson?.id ?? '');
  const [toId, setToId] = useState(relationship?.toId ?? '');
  const [relType, setRelType] = useState<RelationshipType>(relationship?.type ?? 'social');
  const [startYear, setStartYear] = useState(relationship?.startYear?.toString() ?? '');
  const [endYear, setEndYear] = useState(relationship?.endYear?.toString() ?? '');
  const [anniversaryDate, setAnniversaryDate] = useState(relationship?.anniversaryDate ?? '');
  const [notes, setNotes] = useState(relationship?.notes ?? '');

  const isEdit = !!relationship;

  useEffect(() => {
    getAllPersons().then(setPersons);
  }, []);

  function handleSave() {
    if (!fromId || !toId || fromId === toId) return;
    const data: CreateRelationshipInput = {
      fromId,
      toId,
      type: relType,
      startYear: (relType !== 'parent' && startYear) ? parseInt(startYear) : undefined,
      endYear: (relType !== 'parent' && endYear) ? parseInt(endYear) : undefined,
      anniversaryDate: (relType === 'spouse' && anniversaryDate) ? anniversaryDate : undefined,
      notes,
    };
    onSave(data, isEdit ? relationship!.id : undefined);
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
    textTransform: 'uppercase',
    display: 'block',
    marginBottom: 5,
  };

  const canSave = fromId && toId && fromId !== toId;

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'rgba(18,13,6,0.85)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 100,
    }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{
        background: colors.sidebar,
        border: `1px solid ${colors.goldBorder}`,
        width: 420,
        padding: '28px 24px',
      }}>
        <div style={{ fontSize: 13, color: colors.gold, letterSpacing: 2, marginBottom: 24 }}>
          // {isEdit ? 'EDIT' : 'ADD'} RELATIONSHIP EDGE
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={labelStyle}>From Person</label>
            <select style={{ ...inputStyle, cursor: 'pointer' }} value={fromId} onChange={e => setFromId(e.target.value)}>
              <option value="">— select —</option>
              {persons.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>

          <div>
            <label style={labelStyle}>To Person</label>
            <select style={{ ...inputStyle, cursor: 'pointer' }} value={toId} onChange={e => setToId(e.target.value)}>
              <option value="">— select —</option>
              {persons.filter(p => p.id !== fromId).map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label style={labelStyle}>Relationship Type</label>
            <select style={{ ...inputStyle, cursor: 'pointer' }} value={relType} onChange={e => setRelType(e.target.value as RelationshipType)}>
              {(Object.keys(REL_LABELS) as RelationshipType[]).map(k => (
                <option key={k} value={k}>{REL_LABELS[k]}</option>
              ))}
            </select>
          </div>

          {/* Anniversary date — only for spouse */}
          {relType === 'spouse' && (
            <div>
              <label style={labelStyle}>Anniversary Date <span style={{ color: colors.goldDim }}>(optional)</span></label>
              <input
                style={inputStyle}
                type="date"
                value={anniversaryDate}
                onChange={e => setAnniversaryDate(e.target.value)}
              />
            </div>
          )}

          {/* Start/end year — hidden for parent (implicit from child's birth) */}
          {relType !== 'parent' && (
            <div style={{ display: 'flex', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <label style={labelStyle}>Since (year)</label>
                <input style={inputStyle} type="number" value={startYear} onChange={e => setStartYear(e.target.value)} placeholder="e.g. 2005" />
              </div>
              <div style={{ flex: 1 }}>
                <label style={labelStyle}>Until (year)</label>
                <input style={inputStyle} type="number" value={endYear} onChange={e => setEndYear(e.target.value)} placeholder="ongoing if blank" />
              </div>
            </div>
          )}

          <div>
            <label style={labelStyle}>Notes</label>
            <textarea
              style={{ ...inputStyle, minHeight: 56, resize: 'vertical' }}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Optional context..."
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 24, justifyContent: 'flex-end' }}>
          <button onClick={onClose} style={{
            background: 'transparent',
            border: `1px solid rgba(240,224,196,0.15)`,
            color: colors.textDim,
            padding: '7px 16px', fontSize: 12, letterSpacing: 1.5, cursor: 'pointer',
          }}>CANCEL</button>
          <button onClick={handleSave} disabled={!canSave} style={{
            background: canSave ? 'rgba(60,179,113,0.1)' : 'transparent',
            border: `1px solid ${canSave ? colors.greenBorder : 'rgba(60,179,113,0.2)'}`,
            color: canSave ? colors.green : 'rgba(60,179,113,0.3)',
            padding: '7px 20px', fontSize: 12, letterSpacing: 1.5,
            cursor: canSave ? 'pointer' : 'default',
          }}>{isEdit ? 'SAVE CHANGES' : 'ADD EDGE'}</button>
        </div>
      </div>
    </div>
  );
}
