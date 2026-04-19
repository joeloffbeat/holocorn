import type { Person, Relationship } from '../types';
import { isoToGedcomDate } from '../utils/dates';

export function generateGedcom(persons: Person[], relationships: Relationship[]): string {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, ' ');
  const idToXref: Record<string, string> = {};
  persons.forEach((p, i) => { idToXref[p.id] = `@I${i + 1}@`; });

  // Build family groups from spouse + parent relationships
  const families: Array<{ husb?: string; wife?: string; children: string[]; marriageYear?: number }> = [];
  const coupleKey = (a: string, b: string) => [a, b].sort().join(':');
  const coupleToFam: Record<string, number> = {};

  for (const rel of relationships) {
    if (rel.type === 'spouse') {
      const key = coupleKey(rel.fromId, rel.toId);
      if (!(key in coupleToFam)) {
        coupleToFam[key] = families.length;
        families.push({ husb: rel.fromId, wife: rel.toId, children: [], marriageYear: rel.startYear });
      }
    }
  }

  for (const rel of relationships) {
    if (rel.type === 'parent') {
      // Find a family where this person is a parent
      const famIdx = families.findIndex(f => f.husb === rel.fromId || f.wife === rel.fromId);
      if (famIdx >= 0) {
        if (!families[famIdx].children.includes(rel.toId)) {
          families[famIdx].children.push(rel.toId);
        }
      } else {
        // Create single-parent family
        families.push({ husb: rel.fromId, children: [rel.toId] });
        coupleToFam[`solo:${rel.fromId}`] = families.length - 1;
      }
    }
  }

  const lines: string[] = [
    '0 HEAD',
    '1 SOUR Holocron',
    '1 GEDC',
    '2 VERS 5.5.1',
    '1 CHAR UTF-8',
    `1 DATE ${dateStr}`,
  ];

  // Individual records
  for (const person of persons) {
    const xref = idToXref[person.id];
    lines.push(`0 ${xref} INDI`);
    lines.push(`1 NAME ${person.name}`);
    if (person.birthDate) lines.push(`1 BIRT\n2 DATE ${isoToGedcomDate(person.birthDate)}`);
    if (person.deathDate) lines.push(`1 DEAT\n2 DATE ${isoToGedcomDate(person.deathDate)}`);
    if (person.story) {
      lines.push(`1 NOTE ${person.story.replace(/\n/g, ' ')}`);
    }
  }

  // Family records
  families.forEach((fam, i) => {
    lines.push(`0 @F${i + 1}@ FAM`);
    if (fam.husb) lines.push(`1 HUSB ${idToXref[fam.husb]}`);
    if (fam.wife) lines.push(`1 WIFE ${idToXref[fam.wife]}`);
    if (fam.marriageYear) {
      lines.push('1 MARR');
      lines.push(`2 DATE ${fam.marriageYear}`);
    }
    for (const childId of fam.children) {
      if (idToXref[childId]) lines.push(`1 CHIL ${idToXref[childId]}`);
    }
  });

  lines.push('0 TRLR');
  return lines.join('\n') + '\n';
}
