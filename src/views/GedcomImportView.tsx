import { useState } from 'react';
import { open, save } from '@tauri-apps/plugin-dialog';
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs';
import { colors } from '../theme/tokens';
import { parseGedcom, gedcomToPersonsAndRelationships } from '../services/gedcomImport';
import { generateGedcom } from '../services/gedcomExport';
import { createPerson, getAllPersons } from '../db/PersonRepository';
import { createRelationship, getAllRelationships } from '../db/RelationshipRepository';
import type { CreatePersonInput, CreateRelationshipInput } from '../types';

interface ParsedPreview {
  personCount: number;
  familyCount: number;
  persons: CreatePersonInput[];
  relationships: CreateRelationshipInput[];
}

export default function GedcomImportView() {
  const [preview, setPreview] = useState<ParsedPreview | null>(null);
  const [importing, setImporting] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handlePickFile() {
    setError(null);
    setDone(null);
    setPreview(null);
    try {
      const path = await open({ filters: [{ name: 'GEDCOM', extensions: ['ged'] }], multiple: false });
      if (!path) return;
      const content = await readTextFile(path as string);
      const parsed = parseGedcom(content);
      const { persons, relationships } = gedcomToPersonsAndRelationships(content);
      setPreview({ personCount: parsed.individuals.length, familyCount: parsed.families.length, persons, relationships });
    } catch (e) {
      setError(String(e));
    }
  }

  async function handleImport() {
    if (!preview) return;
    setImporting(true);
    setError(null);
    try {
      for (const person of preview.persons) {
        await createPerson(person);
      }
      let relCount = 0;
      for (const rel of preview.relationships) {
        try {
          await createRelationship(rel);
          relCount++;
        } catch {
          // skip invalid refs
        }
      }
      setDone(`Imported ${preview.persons.length} persons and ${relCount} relationships.`);
      setPreview(null);
    } catch (e) {
      setError(String(e));
    } finally {
      setImporting(false);
    }
  }

  async function handleExport() {
    setError(null);
    try {
      const [persons, relationships] = await Promise.all([getAllPersons(), getAllRelationships()]);
      const gedcom = generateGedcom(persons, relationships);
      const path = await save({ filters: [{ name: 'GEDCOM', extensions: ['ged'] }], defaultPath: 'holocorn-export.ged' });
      if (!path) return;
      await writeTextFile(path, gedcom);
      setDone(`Exported ${persons.length} persons to ${path}`);
    } catch (e) {
      setError(String(e));
    }
  }

  return (
    <div style={{ padding: '32px 40px', flex: 1, overflowY: 'auto' }}>
      <div style={{ fontSize: 13, color: colors.greenDim, letterSpacing: 1.5, marginBottom: 24 }}>
        // GEDCOM IMPORT · EXPORT
      </div>

      <div style={{ maxWidth: 560 }}>
        {/* Import section */}
        <div style={{
          background: '#150E06',
          border: `1px solid ${colors.goldBorder}`,
          padding: '24px',
          marginBottom: 20,
        }}>
          <div style={{ fontSize: 12, color: colors.gold, letterSpacing: 2, marginBottom: 12 }}>IMPORT</div>
          <p style={{ fontSize: 13, color: colors.textDim, lineHeight: 1.7, marginBottom: 16 }}>
            Import a GEDCOM (.ged) file from Ancestry, MyHeritage, FamilySearch,
            or any GEDCOM-compatible application.
          </p>

          <button onClick={handlePickFile} style={{
            background: 'rgba(60,179,113,0.08)',
            border: `1px solid rgba(60,179,113,0.3)`,
            color: colors.green,
            padding: '8px 20px', fontSize: 12, letterSpacing: 1.5,
            cursor: 'pointer',
          }}>
            SELECT .GED FILE
          </button>

          {preview && (
            <div style={{ marginTop: 16, padding: '14px', background: 'rgba(200,160,32,0.04)', border: `1px solid rgba(200,160,32,0.15)` }}>
              <div style={{ fontSize: 11, color: colors.gold, letterSpacing: 1.5, marginBottom: 8 }}>PREVIEW</div>
              <div style={{ fontSize: 13, color: colors.textDim, lineHeight: 1.8 }}>
                <div>Individuals: <span style={{ color: colors.text }}>{preview.personCount}</span></div>
                <div>Families: <span style={{ color: colors.text }}>{preview.familyCount}</span></div>
                <div>Relationships: <span style={{ color: colors.text }}>{preview.relationships.length}</span></div>
              </div>
              <button onClick={handleImport} disabled={importing} style={{
                marginTop: 12,
                background: importing ? 'transparent' : 'rgba(60,179,113,0.1)',
                border: `1px solid ${importing ? 'rgba(60,179,113,0.2)' : colors.greenBorder}`,
                color: importing ? colors.greenDim : colors.green,
                padding: '7px 20px', fontSize: 12, letterSpacing: 1.5,
                cursor: importing ? 'default' : 'pointer',
              }}>
                {importing ? 'IMPORTING...' : 'IMPORT TO ARCHIVE'}
              </button>
            </div>
          )}
        </div>

        {/* Export section */}
        <div style={{
          background: '#150E06',
          border: `1px solid ${colors.goldBorder}`,
          padding: '24px',
          marginBottom: 20,
        }}>
          <div style={{ fontSize: 12, color: colors.gold, letterSpacing: 2, marginBottom: 12 }}>EXPORT</div>
          <p style={{ fontSize: 13, color: colors.textDim, lineHeight: 1.7, marginBottom: 16 }}>
            Export your entire archive as a GEDCOM file compatible with any genealogy application.
          </p>
          <button onClick={handleExport} style={{
            background: 'rgba(200,160,32,0.06)',
            border: `1px solid rgba(200,160,32,0.3)`,
            color: colors.gold,
            padding: '8px 20px', fontSize: 12, letterSpacing: 1.5,
            cursor: 'pointer',
          }}>
            EXPORT TO .GED
          </button>
        </div>

        {done && (
          <div style={{ padding: '12px 16px', background: 'rgba(60,179,113,0.06)', border: `1px solid rgba(60,179,113,0.25)`, color: colors.green, fontSize: 13 }}>
            ✓ {done}
          </div>
        )}
        {error && (
          <div style={{ padding: '12px 16px', background: 'rgba(200,60,60,0.06)', border: `1px solid rgba(200,60,60,0.25)`, color: 'rgba(220,80,80,0.9)', fontSize: 13 }}>
            ✗ {error}
          </div>
        )}
      </div>
    </div>
  );
}
