import { useState, useEffect, useRef } from 'react';
import type { Person, PersonType, CreatePersonInput } from '../types';
import { colors } from '../theme/tokens';
import { supabase } from '../db/supabase';
import { getSunSign, getMoonSign, SIGN_GLYPH, SIGN_LABEL } from '../utils/astrology';

interface Props {
  person?: Person | null;
  onSave: (data: CreatePersonInput) => void;
  onClose: () => void;
}

export default function PersonFormModal({ person, onSave, onClose }: Props) {
  const [name, setName] = useState(person?.name ?? '');
  const [type, setType] = useState<PersonType>(person?.type ?? 'living');
  const [birthDate, setBirthDate] = useState(person?.birthDate ?? '');
  const [birthTime, setBirthTime] = useState(person?.birthTime ?? '');
  const [birthPlace, setBirthPlace] = useState(person?.birthPlace ?? '');
  const [deathDate, setDeathDate] = useState(person?.deathDate ?? '');
  const [story, setStory] = useState(person?.story ?? '');
  const [risingSign, setRisingSign] = useState(person?.risingSign ?? '');
  const [avatarUrl, setAvatarUrl] = useState(person?.avatarUrl ?? '');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (person) {
      setName(person.name);
      setType(person.type);
      setBirthDate(person.birthDate ?? '');
      setBirthTime(person.birthTime ?? '');
      setBirthPlace(person.birthPlace ?? '');
      setDeathDate(person.deathDate ?? '');
      setStory(person.story);
      setRisingSign(person.risingSign ?? '');
      setAvatarUrl(person.avatarUrl ?? '');
    }
  }, [person]);

  async function handleAvatarFile(file: File) {
    setUploading(true);
    const ext = file.name.split('.').pop() ?? 'jpg';
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true });
    if (!error) {
      const { data } = supabase.storage.from('avatars').getPublicUrl(path);
      setAvatarUrl(data.publicUrl);
    }
    setUploading(false);
  }

  function handleSave() {
    if (!name.trim()) return;
    const sunSign = birthDate ? (getSunSign(birthDate) ?? undefined) : undefined;
    const moonSign = birthDate ? (getMoonSign(birthDate, birthTime || undefined) ?? undefined) : undefined;
    onSave({
      name: name.trim(),
      type,
      birthDate: birthDate || undefined,
      deathDate: (type !== 'living' && deathDate) ? deathDate : undefined,
      familyTreeIds: person?.familyTreeIds ?? [],
      story,
      avatarUrl: avatarUrl || undefined,
      birthTime: birthTime || undefined,
      birthPlace: birthPlace || undefined,
      sunSign,
      moonSign,
      risingSign: risingSign.trim() || undefined,
    });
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

  // Live preview — computed from current form state
  const previewSun = birthDate ? getSunSign(birthDate) : null;
  const previewMoon = birthDate ? getMoonSign(birthDate, birthTime || undefined) : null;
  const hasAstro = previewSun || previewMoon || risingSign;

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
          width: 440,
          maxHeight: '88vh',
          display: 'flex', flexDirection: 'column',
        }}
      >
        <div style={{ padding: '20px 24px 14px', fontSize: 13, color: colors.gold, letterSpacing: 2, borderBottom: `1px solid rgba(200,160,32,0.1)`, flexShrink: 0 }}>
          // {person ? 'EDIT' : 'ADD'} PERSON NODE
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={labelStyle}>Name *</label>
            <input style={inputStyle} value={name} onChange={e => setName(e.target.value)} placeholder="Full name" autoFocus />
          </div>

          <div>
            <label style={labelStyle}>Type</label>
            <select style={{ ...inputStyle, cursor: 'pointer' }} value={type} onChange={e => setType(e.target.value as PersonType)}>
              <option value="living">Living</option>
              <option value="historical">Historical</option>
              <option value="unknown">Unknown</option>
            </select>
          </div>

          {/* Birth date + time on same row */}
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 2 }}>
              <label style={labelStyle}>Birth Date</label>
              <input style={inputStyle} type="date" value={birthDate} onChange={e => setBirthDate(e.target.value)} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={labelStyle}>Birth Time <span style={{ color: colors.goldDim, letterSpacing: 0 }}>(☽)</span></label>
              <input style={inputStyle} type="time" value={birthTime} onChange={e => setBirthTime(e.target.value)} />
            </div>
          </div>

          <div>
            <label style={labelStyle}>Birth Place <span style={{ color: colors.goldDim, letterSpacing: 0 }}>(optional)</span></label>
            <input style={inputStyle} value={birthPlace} onChange={e => setBirthPlace(e.target.value)} placeholder="City, Country" />
          </div>

          {type !== 'living' && (
            <div>
              <label style={labelStyle}>Death Date</label>
              <input style={inputStyle} type="date" value={deathDate} onChange={e => setDeathDate(e.target.value)} />
            </div>
          )}

          {/* Astrology preview + rising sign */}
          {(birthDate || risingSign) && (
            <div style={{ padding: '10px 12px', background: 'rgba(200,160,32,0.04)', border: `1px solid rgba(200,160,32,0.12)` }}>
              <div style={{ fontSize: 10, color: colors.textFaint, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 8 }}>
                ASTROLOGY
              </div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                {/* Sun sign badge */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ fontSize: 11, color: colors.textFaint }}>☉</span>
                  <span style={{ fontSize: 12, color: previewSun ? colors.gold : 'rgba(200,160,32,0.3)' }}>
                    {previewSun ? `${SIGN_GLYPH[previewSun]} ${SIGN_LABEL[previewSun]}` : '— add full date'}
                  </span>
                </div>
                {/* Moon sign badge */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ fontSize: 11, color: colors.textFaint }}>☽</span>
                  <span style={{ fontSize: 12, color: previewMoon ? colors.gold : 'rgba(200,160,32,0.3)' }}>
                    {previewMoon ? `${SIGN_GLYPH[previewMoon]} ${SIGN_LABEL[previewMoon]}` : birthDate ? '— add birth time' : '—'}
                  </span>
                </div>
                {/* Rising sign — manual */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 100 }}>
                  <span style={{ fontSize: 11, color: colors.textFaint, flexShrink: 0 }}>↑</span>
                  <input
                    style={{ ...inputStyle, fontSize: 12, padding: '4px 8px' }}
                    value={risingSign}
                    onChange={e => setRisingSign(e.target.value)}
                    placeholder="Rising sign (manual)"
                  />
                </div>
              </div>
              {!hasAstro && (
                <div style={{ fontSize: 11, color: 'rgba(200,160,32,0.3)', marginTop: 6 }}>
                  Sun &amp; moon signs auto-calculate from birth date + time
                </div>
              )}
            </div>
          )}

          <div>
            <label style={labelStyle}>Story</label>
            <textarea
              style={{ ...inputStyle, minHeight: 72, resize: 'vertical', fontStyle: 'italic' }}
              value={story}
              onChange={e => setStory(e.target.value)}
              placeholder="Narrative biography..."
            />
          </div>

          {/* Avatar image */}
          <div>
            <label style={labelStyle}>Avatar <span style={{ color: colors.goldDim, letterSpacing: 0 }}>(optional)</span></label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {avatarUrl && (
                <img src={avatarUrl} alt="avatar" style={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover', border: `1px solid rgba(200,160,32,0.3)`, flexShrink: 0 }} />
              )}
              <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }}
                onChange={e => { const f = e.target.files?.[0]; if (f) handleAvatarFile(f); }} />
              <button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploading}
                style={{ flex: 1, padding: '7px', background: 'transparent', border: `1px dashed rgba(200,160,32,0.3)`, color: uploading ? colors.textFaint : colors.goldDim, fontSize: 11, letterSpacing: 1.5, cursor: uploading ? 'default' : 'pointer' }}>
                {uploading ? 'UPLOADING...' : avatarUrl ? 'CHANGE IMAGE' : 'UPLOAD IMAGE'}
              </button>
              {avatarUrl && (
                <button type="button" onClick={() => setAvatarUrl('')}
                  style={{ background: 'none', border: 'none', color: 'rgba(200,80,80,0.5)', fontSize: 13, cursor: 'pointer', padding: '0 4px' }}
                  title="Remove">×</button>
              )}
            </div>
          </div>
        </div>

        <div style={{ padding: '12px 24px', borderTop: `1px solid rgba(200,160,32,0.1)`, display: 'flex', gap: 10, justifyContent: 'flex-end', flexShrink: 0 }}>
          <button onClick={onClose} style={{ background: 'transparent', border: `1px solid rgba(240,224,196,0.15)`, color: colors.textDim, padding: '7px 16px', fontSize: 12, letterSpacing: 1.5, cursor: 'pointer' }}>
            CANCEL
          </button>
          <button onClick={handleSave} disabled={!name.trim()}
            style={{ background: name.trim() ? 'rgba(60,179,113,0.1)' : 'transparent', border: `1px solid ${name.trim() ? colors.greenBorder : 'rgba(60,179,113,0.2)'}`, color: name.trim() ? colors.green : 'rgba(60,179,113,0.3)', padding: '7px 20px', fontSize: 12, letterSpacing: 1.5, cursor: name.trim() ? 'pointer' : 'default' }}>
            SAVE NODE
          </button>
        </div>
      </div>
    </div>
  );
}
