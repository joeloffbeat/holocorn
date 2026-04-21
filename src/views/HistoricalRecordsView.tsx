import { useState, useEffect } from 'react';
import type { Person } from '../types';
import { colors } from '../theme/tokens';
import { getAllPersons } from '../db/PersonRepository';
import { formatDateShort } from '../utils/dates';

function initials(name: string) {
  return name.split(' ').slice(0, 2).map(n => n[0]?.toUpperCase() ?? '').join('');
}

export default function HistoricalRecordsView() {
  const [persons, setPersons] = useState<Person[]>([]);
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    getAllPersons().then(ps => setPersons(ps.filter(p => p.type === 'historical')));
  }, []);

  const filtered = persons.filter(p =>
    !search || p.name.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div style={{ display: 'flex', flex: 1, flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ padding: '14px 20px', borderBottom: `1px solid ${colors.sidebarBorder}`, display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
        <span style={{ fontSize: 13, color: colors.greenDim, letterSpacing: 1.5 }}>// HISTORICAL RECORDS · ARCHIVE</span>
        <span style={{ marginLeft: 'auto', fontSize: 11, color: colors.textFaint }}>{filtered.length} records</span>
      </div>

      <div style={{ padding: '10px 20px', borderBottom: `1px solid ${colors.sidebarBorder}`, flexShrink: 0 }}>
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="// search archive..."
          style={{
            width: '100%', background: '#120D06',
            border: `1px solid rgba(200,160,32,0.15)`,
            color: colors.text, padding: '6px 10px', fontSize: 13,
            outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box',
          }}
        />
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        {filtered.length === 0 && (
          <div style={{ padding: 40, textAlign: 'center', color: 'rgba(240,224,196,0.2)', fontSize: 13, fontStyle: 'italic' }}>
            {search ? 'No records match your search.' : 'No historical nodes in the archive.'}
          </div>
        )}
        {filtered.map(person => (
          <div key={person.id} style={{ borderBottom: `1px solid rgba(200,160,32,0.06)` }}>
            <div
              onClick={() => setExpandedId(expandedId === person.id ? null : person.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '12px 20px', cursor: 'pointer',
                background: expandedId === person.id ? 'rgba(200,160,32,0.04)' : 'transparent',
              }}
            >
              <div style={{
                width: 34, height: 34, borderRadius: '50%', flexShrink: 0,
                background: 'rgba(200,160,32,0.1)', border: `1px solid ${colors.nodeHistorical}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 13, fontWeight: 'bold', color: colors.nodeHistorical,
              }}>
                {initials(person.name)}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, color: colors.text }}>{person.name}</div>
                <div style={{ fontSize: 11, color: colors.textFaint, marginTop: 2 }}>
                  {person.birthDate && `b. ${formatDateShort(person.birthDate)}`}
                  {person.birthDate && person.deathDate && ' · '}
                  {person.deathDate && `d. ${formatDateShort(person.deathDate)}`}
                </div>
              </div>
              <span style={{ fontSize: 11, color: colors.goldDim }}>{expandedId === person.id ? '▲' : '▼'}</span>
            </div>
            {expandedId === person.id && person.story && (
              <div style={{
                padding: '0 20px 16px 66px',
                fontSize: 13, color: colors.textDim, lineHeight: 1.8,
                fontStyle: 'italic',
                borderLeft: `2px solid rgba(200,160,32,0.15)`,
                marginLeft: 20, marginRight: 20,
              }}>
                {person.story}
              </div>
            )}
            {expandedId === person.id && !person.story && (
              <div style={{ padding: '0 20px 14px 66px', fontSize: 12, color: 'rgba(240,224,196,0.15)', fontStyle: 'italic' }}>
                No story recorded.
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
