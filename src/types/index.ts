export type PersonType = 'living' | 'historical' | 'unknown';
export type RelationshipType = 'parent' | 'spouse' | 'sibling' | 'adopted' | 'social';
export type InteractionType = 'call' | 'message' | 'meetup' | 'other';

export interface Person {
  id: string;
  name: string;
  type: PersonType;
  birthDate?: string;  // ISO: "1990-03-15" | "1990-03" | "1990"
  deathDate?: string;
  familyTreeIds: string[];
  story: string;
  alwaysInSync?: boolean;  // last contact always treated as today; user resets to unset
  avatarUrl?: string;      // Supabase Storage public URL
  birthTime?: string;      // "HH:MM" — used for moon sign calculation
  birthPlace?: string;
  sunSign?: string;        // auto-derived from birthDate
  moonSign?: string;       // auto-derived from birthDate + birthTime
  risingSign?: string;     // manual — needs precise time + coordinates
  createdAt: string;
  updatedAt: string;
}

export interface Relationship {
  id: string;
  fromId: string;
  toId: string;
  type: RelationshipType;
  startYear?: number;
  endYear?: number;
  notes: string;
  anniversaryDate?: string; // YYYY-MM-DD — used for spouse anniversaries
  createdAt: string;
}

export interface RelationshipWithPerson extends Relationship {
  person: Person;
  direction: 'from' | 'to';
}

export interface FamilyTree {
  id: string;
  name: string;
  rootPersonId?: string;
  createdAt: string;
}

export interface Interaction {
  id: string;
  personId: string;
  participantIds: string[];  // additional people beyond the primary personId
  type: InteractionType;
  date: string;   // ISO date "YYYY-MM-DD"
  notes: string;
  createdAt: string;
}

export type CreatePersonInput = Omit<Person, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdatePersonInput = Partial<CreatePersonInput>;
export type CreateRelationshipInput = Omit<Relationship, 'id' | 'createdAt'>;
export type CreateInteractionInput = Omit<Interaction, 'id' | 'createdAt'>;
