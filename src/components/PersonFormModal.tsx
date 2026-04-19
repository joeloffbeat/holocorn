import { useState, useEffect } from 'react';
import type { Person, PersonType, CreatePersonInput } from '../types';
import { colors } from '../theme/tokens';

interface Props {
  person?: Person | null;
  onSave: (data: CreatePersonInput) => void;
  onClose: () => void;
}

export default function PersonFormModal({ person, onSave, onClose }: Props) {
  const [name, setName] = useState(person?.name ?? '');
  const [type, setType] = useState<PersonType>(person?.type ?? 'living');
  const [birthDate, setBirthDate] = useState(person?.birthDate ?? '');
  const [deathDate, setDeathDate] = useState(person?.deathDate ?? '');
  const [story, setStory] = useState(person?.story ?? '');

  useEffect(() => {
    if (person) {
      setName(person.name);
      setType(person.type);
      setBirthDate(person.birthDate ?? '');
      setDeathDate(person.deathDate ?? '');
      setStory(person.story);
    }
  }, [person]);

  function handleSave() {
    if (!name.trim()) return;
    onSave({
      name: name.trim(),
      type,
      birthDate: birthDate || undefined,
      deathDate: (type !== 'living' && deathDate) ? deathDate : undefined,
      familyTreeIds: person?.familyTreeIds ?? [],
      story,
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

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'rgba(18,13,6,0.85)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 100,
    }} onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: colors.sidebar,
          border: `1px solid ${colors.goldBorder}`,
          width: 420,
          padding: '28px 24px',
        }}
      >
        <div style={{ fontSize: 11, color: colors.gold, letterSpacing: 2, marginBottom: 24 }}>
          // {person ? 'EDIT' : 'ADD'} PERSON NODE
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={labelStyle}>Name *</label>
            <input
              style={inputStyle}
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Full name"
              autoFocus
            />
          </div>

          <div>
            <label style={labelStyle}>Type</label>
            <select
              style={{ ...inputStyle, cursor: 'pointer' }}
              value={type}
              onChange={e => setType(e.target.value as PersonType)}
            >
              <option value="living">Living</option>
              <option value="historical">Historical</option>
              <option value="unknown">Unknown</option>
            </select>
          </div>

          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>Birth Date</label>
              <input
                style={inputStyle}
                type="date"
                value={birthDate}
                onChange={e => setBirthDate(e.target.value)}
              />
            </div>
            {type !== 'living' && (
              <div style={{ flex: 1 }}>
                <label style={labelStyle}>Death Date</label>
                <input
                  style={inputStyle}
                  type="date"
                  value={deathDate}
                  onChange={e => setDeathDate(e.target.value)}
                />
              </div>
            )}
          </div>

          <div>
            <label style={labelStyle}>Story</label>
            <textarea
              style={{ ...inputStyle, minHeight: 80, resize: 'vertical', fontStyle: 'italic' }}
              value={story}
              onChange={e => setStory(e.target.value)}
              placeholder="Narrative biography..."
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 24, justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: `1px solid rgba(240,224,196,0.15)`,
              color: colors.textDim,
              padding: '7px 16px',
              fontSize: 10,
              letterSpacing: 1.5,
            }}
          >
            CANCEL
          </button>
          <button
            onClick={handleSave}
            disabled={!name.trim()}
            style={{
              background: name.trim() ? 'rgba(60,179,113,0.1)' : 'transparent',
              border: `1px solid ${name.trim() ? colors.greenBorder : 'rgba(60,179,113,0.2)'}`,
              color: name.trim() ? colors.green : 'rgba(60,179,113,0.3)',
              padding: '7px 20px',
              fontSize: 10,
              letterSpacing: 1.5,
              cursor: name.trim() ? 'pointer' : 'default',
            }}
          >
            SAVE NODE
          </button>
        </div>
      </div>
    </div>
  );
}
