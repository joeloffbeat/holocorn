import { v4 as uuidv4 } from 'uuid';
import { supabase } from './supabase';
import type { Interaction, CreateInteractionInput } from '../types';

function rowToInteraction(row: Record<string, unknown>): Interaction {
  return {
    id: row.id as string,
    personId: row.person_id as string,
    participantIds: (row.participant_ids as string[]) ?? [],
    type: row.type as Interaction['type'],
    date: row.date as string,
    notes: (row.notes as string) ?? '',
    createdAt: row.created_at as string,
  };
}

export async function getInteractionsForPerson(personId: string): Promise<Interaction[]> {
  // Fetch rows where this person is the primary participant or an additional participant
  const [primary, additional] = await Promise.all([
    supabase.from('interactions').select('*').eq('person_id', personId).order('date', { ascending: false }),
    supabase.from('interactions').select('*').filter('participant_ids', 'cs', JSON.stringify([personId])).order('date', { ascending: false }),
  ]);
  if (primary.error) throw primary.error;
  if (additional.error) throw additional.error;

  // Merge, deduplicate by id, sort by date desc
  const seen = new Set<string>();
  const merged: Interaction[] = [];
  for (const row of [...(primary.data ?? []), ...(additional.data ?? [])]) {
    if (!seen.has(row.id as string)) {
      seen.add(row.id as string);
      merged.push(rowToInteraction(row));
    }
  }
  merged.sort((a, b) => b.date.localeCompare(a.date));
  return merged;
}

/**
 * Returns a Map of personId → most recent Interaction.
 * Considers both primary person_id and participant_ids.
 */
export async function getLatestInteractionPerPerson(): Promise<Map<string, Interaction>> {
  const { data, error } = await supabase
    .from('interactions')
    .select('*')
    .order('date', { ascending: false });
  if (error) throw error;

  const map = new Map<string, Interaction>();
  for (const row of data ?? []) {
    const interaction = rowToInteraction(row);
    const allPersonIds = [interaction.personId, ...interaction.participantIds];
    for (const pid of allPersonIds) {
      if (!map.has(pid)) map.set(pid, interaction);
    }
  }
  return map;
}

export async function createInteraction(input: CreateInteractionInput): Promise<Interaction> {
  const row = {
    id: uuidv4(),
    person_id: input.personId,
    participant_ids: input.participantIds ?? [],
    type: input.type,
    date: input.date,
    notes: input.notes ?? '',
    created_at: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from('interactions')
    .insert(row)
    .select()
    .single();
  if (error) throw error;
  return rowToInteraction(data);
}

export async function updateInteraction(id: string, input: Omit<CreateInteractionInput, 'personId'>): Promise<Interaction> {
  const updates = {
    participant_ids: input.participantIds ?? [],
    type: input.type,
    date: input.date,
    notes: input.notes ?? '',
  };
  const { data, error } = await supabase
    .from('interactions')
    .update(updates)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return rowToInteraction(data);
}

export async function deleteInteraction(id: string): Promise<void> {
  const { error } = await supabase.from('interactions').delete().eq('id', id);
  if (error) throw error;
}
