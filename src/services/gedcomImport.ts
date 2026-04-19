import { v4 as uuidv4 } from 'uuid';
import type { CreatePersonInput, CreateRelationshipInput } from '../types';
import { gedcomDateToIso } from '../utils/dates';

interface GedcomIndividual {
  xref: string;
  name: string;
  sex?: string;
  birthDate?: string;
  deathDate?: string;
}

interface GedcomFamily {
  xref: string;
  husband?: string;
  wife?: string;
  children: string[];
  marriageYear?: number;
}

interface ParsedGedcom {
  individuals: GedcomIndividual[];
  families: GedcomFamily[];
}

export function parseGedcom(content: string): ParsedGedcom {
  const lines = content.split('\n').map(l => l.trim()).filter(Boolean);
  const individuals: GedcomIndividual[] = [];
  const families: GedcomFamily[] = [];

  let currentIndi: Partial<GedcomIndividual> | null = null;
  let currentFam: Partial<GedcomFamily> | null = null;
  let inBirt = false;
  let inDeat = false;
  let inMarr = false;

  for (const line of lines) {
    const m = line.match(/^(\d+)\s+(@[^@]+@|\S+)\s*(.*)?$/);
    if (!m) continue;
    const [, levelStr, tag, value] = m;
    const level = parseInt(levelStr);
    const val = (value ?? '').trim();

    if (level === 0) {
      if (currentIndi?.xref) individuals.push(currentIndi as GedcomIndividual);
      if (currentFam?.xref) families.push(currentFam as GedcomFamily);
      currentIndi = null;
      currentFam = null;
      inBirt = false; inDeat = false; inMarr = false;

      if (tag.startsWith('@') && val === 'INDI') {
        currentIndi = { xref: tag, name: '' };
      } else if (tag.startsWith('@') && val === 'FAM') {
        currentFam = { xref: tag, children: [] };
      }
    } else if (currentIndi) {
      if (tag === 'NAME') {
        currentIndi.name = val.replace(/\//g, '').trim();
      } else if (tag === 'BIRT') { inBirt = true; inDeat = false; inMarr = false; }
      else if (tag === 'DEAT') { inDeat = true; inBirt = false; inMarr = false; }
      else if (tag === 'DATE' && inBirt) {
        currentIndi.birthDate = gedcomDateToIso(val);
      } else if (tag === 'DATE' && inDeat) {
        currentIndi.deathDate = gedcomDateToIso(val);
      }
    } else if (currentFam) {
      if (tag === 'HUSB') { currentFam.husband = val; }
      else if (tag === 'WIFE') { currentFam.wife = val; }
      else if (tag === 'CHIL') { currentFam.children = [...(currentFam.children ?? []), val]; }
      else if (tag === 'MARR') { inMarr = true; inBirt = false; inDeat = false; }
      else if (tag === 'DATE' && inMarr) {
        const yearMatch = val.match(/\d{4}/);
        if (yearMatch) currentFam.marriageYear = parseInt(yearMatch[0]);
      }
    }
  }

  if (currentIndi?.xref) individuals.push(currentIndi as GedcomIndividual);
  if (currentFam?.xref) families.push(currentFam as GedcomFamily);

  return { individuals, families };
}

export function gedcomToPersonsAndRelationships(content: string): {
  persons: CreatePersonInput[];
  relationships: CreateRelationshipInput[];
} {
  const { individuals, families } = parseGedcom(content);
  const xrefToId = new Map<string, string>();

  const persons: CreatePersonInput[] = individuals.map(indi => {
    const id = uuidv4();
    xrefToId.set(indi.xref, id);
    return {
      id,
      name: indi.name || 'Unknown',
      type: 'unknown' as const,
      birthDate: indi.birthDate,
      deathDate: indi.deathDate,
      familyTreeIds: [],
      story: '',
    };
  });

  const relationships: CreateRelationshipInput[] = [];

  for (const fam of families) {
    const husbandId = fam.husband ? xrefToId.get(fam.husband) : undefined;
    const wifeId = fam.wife ? xrefToId.get(fam.wife) : undefined;

    if (husbandId && wifeId) {
      relationships.push({
        fromId: husbandId,
        toId: wifeId,
        type: 'spouse',
        notes: '',
        startYear: fam.marriageYear,
      });
    }

    for (const childXref of fam.children) {
      const childId = xrefToId.get(childXref);
      if (!childId) continue;
      const parentId = husbandId ?? wifeId;
      if (parentId) {
        relationships.push({
          fromId: parentId,
          toId: childId,
          type: 'parent',
          notes: '',
        });
      }
      if (husbandId && wifeId) {
        relationships.push({
          fromId: wifeId,
          toId: childId,
          type: 'parent',
          notes: '',
        });
      }
    }
  }

  return { persons, relationships };
}
