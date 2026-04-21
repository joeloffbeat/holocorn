import { v4 as uuidv4 } from 'uuid';
import { supabase } from './supabase';
import type { Person, CreatePersonInput, UpdatePersonInput } from '../types';

function rowToPerson(row: Record<string, unknown>): Person {
  return {
    id: row.id as string,
    name: row.name as string,
    type: row.type as Person['type'],
    birthDate: (row.birth_date as string | null) ?? undefined,
    deathDate: (row.death_date as string | null) ?? undefined,
    familyTreeIds: (row.family_tree_ids as string[]) ?? [],
    story: (row.story as string) ?? '',
    alwaysInSync: (row.always_in_sync as boolean) ?? false,
    avatarUrl: (row.avatar_url as string | null) ?? undefined,
    birthTime: (row.birth_time as string | null) ?? undefined,
    birthPlace: (row.birth_place as string | null) ?? undefined,
    sunSign: (row.sun_sign as string | null) ?? undefined,
    moonSign: (row.moon_sign as string | null) ?? undefined,
    risingSign: (row.rising_sign as string | null) ?? undefined,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export async function getAllPersons(): Promise<Person[]> {
  const { data, error } = await supabase
    .from('persons')
    .select('*')
    .order('name', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(rowToPerson);
}

export async function getPersonById(id: string): Promise<Person | null> {
  const { data, error } = await supabase
    .from('persons')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data ? rowToPerson(data) : null;
}

export async function searchPersons(query: string): Promise<Person[]> {
  const { data, error } = await supabase
    .from('persons')
    .select('*')
    .ilike('name', `%${query}%`)
    .order('name', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(rowToPerson);
}

export async function createPerson(input: CreatePersonInput & { id?: string }): Promise<Person> {
  const now = new Date().toISOString();
  const row = {
    id: input.id ?? uuidv4(),
    name: input.name,
    type: input.type,
    birth_date: input.birthDate ?? null,
    death_date: input.deathDate ?? null,
    family_tree_ids: input.familyTreeIds ?? [],
    story: input.story ?? '',
    avatar_url: input.avatarUrl ?? null,
    birth_time: input.birthTime ?? null,
    birth_place: input.birthPlace ?? null,
    sun_sign: input.sunSign ?? null,
    moon_sign: input.moonSign ?? null,
    rising_sign: input.risingSign ?? null,
    created_at: now,
    updated_at: now,
  };
  const { data, error } = await supabase
    .from('persons')
    .insert(row)
    .select()
    .single();
  if (error) throw error;
  return rowToPerson(data);
}

export async function updatePerson(id: string, input: UpdatePersonInput): Promise<Person> {
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.name !== undefined) updates.name = input.name;
  if (input.type !== undefined) updates.type = input.type;
  if ('birthDate' in input) updates.birth_date = input.birthDate ?? null;
  if ('deathDate' in input) updates.death_date = input.deathDate ?? null;
  if (input.familyTreeIds !== undefined) updates.family_tree_ids = input.familyTreeIds;
  if (input.story !== undefined) updates.story = input.story;
  if (input.alwaysInSync !== undefined) updates.always_in_sync = input.alwaysInSync;
  if ('avatarUrl' in input) updates.avatar_url = input.avatarUrl ?? null;
  if ('birthTime' in input) updates.birth_time = input.birthTime ?? null;
  if ('birthPlace' in input) updates.birth_place = input.birthPlace ?? null;
  if ('sunSign' in input) updates.sun_sign = input.sunSign ?? null;
  if ('moonSign' in input) updates.moon_sign = input.moonSign ?? null;
  if ('risingSign' in input) updates.rising_sign = input.risingSign ?? null;

  const { data, error } = await supabase
    .from('persons')
    .update(updates)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return rowToPerson(data);
}

export async function deletePerson(id: string): Promise<void> {
  const { error } = await supabase.from('persons').delete().eq('id', id);
  if (error) throw error;
}

export async function getRelationshipCount(id: string): Promise<number> {
  const { count, error } = await supabase
    .from('relationships')
    .select('id', { count: 'exact', head: true })
    .or(`from_id.eq.${id},to_id.eq.${id}`);
  if (error) throw error;
  return count ?? 0;
}
