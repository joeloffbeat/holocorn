import { v4 as uuidv4 } from 'uuid';
import { supabase } from './supabase';
import type { Relationship, RelationshipWithPerson, CreateRelationshipInput } from '../types';
import { getPersonById } from './PersonRepository';

function rowToRel(row: Record<string, unknown>): Relationship {
  return {
    id: row.id as string,
    fromId: row.from_id as string,
    toId: row.to_id as string,
    type: row.type as Relationship['type'],
    startYear: row.start_year as number | undefined ?? undefined,
    endYear: row.end_year as number | undefined ?? undefined,
    notes: (row.notes as string) ?? '',
    anniversaryDate: (row.anniversary_date as string | null) ?? undefined,
    createdAt: row.created_at as string,
  };
}

export async function getAllRelationships(): Promise<Relationship[]> {
  const { data, error } = await supabase.from('relationships').select('*');
  if (error) throw error;
  return (data ?? []).map(rowToRel);
}

export async function getRelationshipsForPerson(personId: string): Promise<RelationshipWithPerson[]> {
  const { data, error } = await supabase
    .from('relationships')
    .select('*')
    .or(`from_id.eq.${personId},to_id.eq.${personId}`);
  if (error) throw error;

  const results: RelationshipWithPerson[] = [];
  for (const row of data ?? []) {
    const rel = rowToRel(row);
    const otherId = rel.fromId === personId ? rel.toId : rel.fromId;
    const person = await getPersonById(otherId);
    if (person) {
      results.push({ ...rel, person, direction: rel.fromId === personId ? 'from' : 'to' });
    }
  }
  return results;
}

export async function createRelationship(input: CreateRelationshipInput): Promise<Relationship> {
  const row = {
    id: uuidv4(),
    from_id: input.fromId,
    to_id: input.toId,
    type: input.type,
    start_year: input.startYear ?? null,
    end_year: input.endYear ?? null,
    notes: input.notes ?? '',
    anniversary_date: input.anniversaryDate ?? null,
    created_at: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from('relationships')
    .insert(row)
    .select()
    .single();
  if (error) throw error;
  return rowToRel(data);
}

export async function updateRelationship(id: string, input: Partial<CreateRelationshipInput>): Promise<Relationship> {
  const updates: Record<string, unknown> = {};
  if (input.type !== undefined) updates.type = input.type;
  if (input.fromId !== undefined) updates.from_id = input.fromId;
  if (input.toId !== undefined) updates.to_id = input.toId;
  if ('startYear' in input) updates.start_year = input.startYear ?? null;
  if ('endYear' in input) updates.end_year = input.endYear ?? null;
  if (input.notes !== undefined) updates.notes = input.notes;
  if ('anniversaryDate' in input) updates.anniversary_date = input.anniversaryDate ?? null;

  const { data, error } = await supabase
    .from('relationships')
    .update(updates)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return rowToRel(data);
}

export async function deleteRelationship(id: string): Promise<void> {
  const { error } = await supabase.from('relationships').delete().eq('id', id);
  if (error) throw error;
}
