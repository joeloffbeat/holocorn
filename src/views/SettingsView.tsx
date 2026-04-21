import { useState, useEffect } from 'react';
import { colors } from '../theme/tokens';
import { getAllPersons } from '../db/PersonRepository';
import type { Person } from '../types';

export const PRIMARY_PERSON_KEY = 'holocorn:primaryPersonId';

export function getPrimaryPersonId(): string | null {
  return localStorage.getItem(PRIMARY_PERSON_KEY);
}

export function setPrimaryPersonId(id: string): void {
  localStorage.setItem(PRIMARY_PERSON_KEY, id);
}

function initials(name: string) {
  return name.split(' ').slice(0, 2).map(n => n[0]?.toUpperCase() ?? '').join('');
}

export default function SettingsView() {
  const [persons, setPersons] = useState<Person[]>([]);
  const [primaryId, setPrimaryId] = useState<string | null>(getPrimaryPersonId());

  useEffect(() => {
    getAllPersons().then(setPersons);
  }, []);

  function handleSelect(person: Person) {
    setPrimaryPersonId(person.id);
    setPrimaryId(person.id);
  }

  const primary = persons.find(p => p.id === primaryId);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{
        padding: '14px 20px',
        borderBottom: `1px solid ${colors.sidebarBorder}`,
        display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0,
      }}>
        <span style={{ fontSize: 13, color: colors.greenDim, letterSpacing: 1.5 }}>// SETTINGS</span>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '28px 32px', maxWidth: 560 }}>

        {/* Section: Primary Person */}
        <div style={{ marginBottom: 40 }}>
          <div style={{
            fontSize: 11, color: colors.gold, letterSpacing: 2, marginBottom: 12,
            borderBottom: `1px solid rgba(200,160,32,0.15)`, paddingBottom: 8,
          }}>
            // PRIMARY PERSON (ME)
          </div>
          <div style={{ fontSize: 13, color: colors.textDim, marginBottom: 20, lineHeight: 1.7 }}>
            Select which person in the archive represents you. Used as the implicit actor
            when logging interactions via the{' '}
            <span style={{ color: colors.green, fontFamily: "'Courier New', monospace" }}>/holocorn</span> skill.
          </div>

          {/* Current selection */}
          {primary ? (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 14,
              padding: '12px 16px',
              background: 'rgba(60,179,113,0.06)',
              border: `1px solid ${colors.greenBorder}`,
              marginBottom: 20,
            }}>
              <div style={{
                width: 36, height: 36, borderRadius: '50%',
                background: 'rgba(60,179,113,0.12)',
                border: `1.5px solid ${colors.nodeLiving}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 14, color: colors.nodeLiving,
                fontFamily: "'Courier New', monospace", fontWeight: 'bold', flexShrink: 0,
              }}>
                {initials(primary.name)}
              </div>
              <div>
                <div style={{ fontSize: 13, color: colors.green }}>{primary.name}</div>
                <div style={{ fontSize: 11, color: colors.textFaint, marginTop: 3, letterSpacing: 1 }}>
                  {primary.type.toUpperCase()} · PRIMARY PERSON
                </div>
              </div>
            </div>
          ) : (
            <div style={{
              padding: '12px 16px', marginBottom: 20,
              border: `1px dashed rgba(200,160,32,0.2)`,
              fontSize: 13, color: 'rgba(240,224,196,0.25)', fontStyle: 'italic',
            }}>
              No primary person set — select one below.
            </div>
          )}

          {/* Person list */}
          <div style={{ fontSize: 11, color: colors.textFaint, letterSpacing: 2, marginBottom: 8 }}>
            SELECT FROM ARCHIVE
          </div>
          <div style={{ border: `1px solid rgba(200,160,32,0.12)`, maxHeight: 340, overflowY: 'auto' }}>
            {persons.map(p => {
              const isSelected = p.id === primaryId;
              return (
                <div
                  key={p.id}
                  onClick={() => handleSelect(p)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 12,
                    padding: '10px 16px', cursor: 'pointer',
                    background: isSelected ? 'rgba(60,179,113,0.06)' : 'transparent',
                    borderLeft: isSelected ? `2px solid ${colors.greenBorder}` : '2px solid transparent',
                    borderBottom: `1px solid rgba(200,160,32,0.05)`,
                    transition: 'background 0.12s',
                  }}
                >
                  <span style={{ fontSize: 14, color: isSelected ? colors.green : colors.text, flex: 1 }}>
                    {p.name}
                  </span>
                  <span style={{ fontSize: 11, color: colors.textFaint }}>{p.type}</span>
                  {isSelected && (
                    <span style={{ fontSize: 11, color: colors.green, letterSpacing: 1, marginLeft: 8 }}>
                      ◆ ME
                    </span>
                  )}
                </div>
              );
            })}
            {persons.length === 0 && (
              <div style={{ padding: 20, fontSize: 13, color: 'rgba(240,224,196,0.2)', fontStyle: 'italic', textAlign: 'center' }}>
                No persons in archive.
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
