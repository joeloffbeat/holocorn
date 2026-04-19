import { useState, useEffect } from 'react';
import type { Person, RelationshipType, CreateRelationshipInput } from '../types';
import { colors } from '../theme/tokens';
import { getAllPersons } from '../db/PersonRepository';

interface Props {
  fromPerson?: Person | null;
  onSave: (data: CreateRelationshipInput) => void;
  onClose: () => void;
}

const REL_LABELS: Record<RelationshipType, string> = {
  parent: 'Parent → Child',
  spouse: 'Spouse',
  sibling: 'Sibling',
  adopted: 'Adopted',
  social: 'Social',
};

export default function RelationshipFormModal({ fromPerson, onSave, onClose }: Props) {
  const [persons, setPersons] = useState<Person[]>([]);
  const [fromId, setFromId] = useState(fromPerson?.id ?? '');
  const [toId, setToId] = useState('');
  const [relType, setRelType] = useState<RelationshipType>('social');
  const [startYear, setStartYear] = useState('');
  const [endYear, setEndYear] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    getAllPersons().then(setPersons);
  }, []);

  function handleSave() {
    if (!fromId || !toId || fromId === toId) return;
    onSave({
      fromId,
      toId,
      type: relType,
      startYear: startYear ? parseInt(startYear) : undefined,
      endYear: endYear ? parseInt(endYear) : undefined,
      notes,
    });
  }

  const inputStyle: React.CSSProperties = {
    background: '#120D06',
    border: `1px solid rgba(200,160,32,0.2)`,
    color: colors.text,
    padding: '7px 10px',
    fontSize: 12,
    width: '100%',
    outline: 'none',
    fontFamily: 'inherit',
  };

  const labelStyle: React.CSSProperties = {
    fontSize: 8,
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
        <div style={{ fontSize: 11, color: colors.gold, letterSpacing: 2, marginBottom: 24 }}>
          // ADD RELATIONSHIP EDGE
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

          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>Start Year</label>
              <input style={inputStyle} type="number" value={startYear} onChange={e => setStartYear(e.target.value)} placeholder="e.g. 2005" />
            </div>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>End Year</label>
              <input style={inputStyle} type="number" value={endYear} onChange={e => setEndYear(e.target.value)} placeholder="ongoing if blank" />
            </div>
          </div>

          <div>
            <label style={labelStyle}>Notes</label>
            <textarea
              style={{ ...inputStyle, minHeight: 60, resize: 'vertical' }}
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
            padding: '7px 16px', fontSize: 10, letterSpacing: 1.5,
          }}>CANCEL</button>
          <button onClick={handleSave} disabled={!canSave} style={{
            background: canSave ? 'rgba(60,179,113,0.1)' : 'transparent',
            border: `1px solid ${canSave ? colors.greenBorder : 'rgba(60,179,113,0.2)'}`,
            color: canSave ? colors.green : 'rgba(60,179,113,0.3)',
            padding: '7px 20px', fontSize: 10, letterSpacing: 1.5,
            cursor: canSave ? 'pointer' : 'default',
          }}>SAVE EDGE</button>
        </div>
      </div>
    </div>
  );
}
