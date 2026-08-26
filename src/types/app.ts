import { lookupLabel } from '@/i18n';

// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export type LookupValue = { key: string; label: string };
export type GeoLocation = { lat: number; long: number; info?: string };

export type AttachmentType = 'file' | 'note' | 'url' | 'json';
export interface Attachment {
  id: string;
  type: AttachmentType;
  label: string | null;
  value: string | null;
  active: boolean;
  createdat?: string | null;
  updatedat?: string | null;
}

export interface AttachmentInput {
  type: AttachmentType;
  label?: string;
  value: string;
  active?: boolean;
}

export interface Mitarbeiter {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    vorname?: string;
    nachname?: string;
    abteilung?: string;
    position?: string;
    telefon?: string;
    email?: string;
    beschaeftigungsart?: LookupValue;
    eintrittsdatum?: string; // Format: YYYY-MM-DD oder ISO String
    notizen?: string;
  };
}

export interface Schichttypen {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    startzeit?: string;
    endzeit?: string;
    bereich?: string;
    schichtfarbe?: LookupValue;
    beschreibung?: string;
    schichtname?: string;
  };
}

export interface Schichtplanung {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    datum?: string; // Format: YYYY-MM-DD oder ISO String
    mitarbeiter?: string; // applookup -> URL zu 'Mitarbeiter' Record
    schichttyp?: string; // applookup -> URL zu 'Schichttypen' Record
    status?: LookupValue;
    notizen?: string;
  };
}

export const APP_IDS = {
  MITARBEITER: '6a8e97c0ca89a3ba118dc86b',
  SCHICHTTYPEN: '6a8e97ccdcf2f62300768af7',
  SCHICHTPLANUNG: '6a8e97cd9dbce726ebeed236',
} as const;


export const LOOKUP_OPTIONS: Record<string, Record<string, {key: string, label: string}[]>> = {
  'mitarbeiter': {
    beschaeftigungsart: [{ key: "vollzeit", get label() { return lookupLabel('mitarbeiter', 'beschaeftigungsart', "vollzeit") ?? "{'label': 'Vollzeit', 'translations': None}"; } }, { key: "teilzeit", get label() { return lookupLabel('mitarbeiter', 'beschaeftigungsart', "teilzeit") ?? "{'label': 'Teilzeit', 'translations': None}"; } }, { key: "minijob", get label() { return lookupLabel('mitarbeiter', 'beschaeftigungsart', "minijob") ?? "{'label': 'Minijob', 'translations': None}"; } }, { key: "aushilfe", get label() { return lookupLabel('mitarbeiter', 'beschaeftigungsart', "aushilfe") ?? "{'label': 'Aushilfe', 'translations': None}"; } }],
  },
  'schichttypen': {
    schichtfarbe: [{ key: "gruen", get label() { return lookupLabel('schichttypen', 'schichtfarbe', "gruen") ?? "{'label': 'Grün', 'translations': None}"; } }, { key: "blau", get label() { return lookupLabel('schichttypen', 'schichtfarbe', "blau") ?? "{'label': 'Blau', 'translations': None}"; } }, { key: "gelb", get label() { return lookupLabel('schichttypen', 'schichtfarbe', "gelb") ?? "{'label': 'Gelb', 'translations': None}"; } }, { key: "orange", get label() { return lookupLabel('schichttypen', 'schichtfarbe', "orange") ?? "{'label': 'Orange', 'translations': None}"; } }, { key: "rot", get label() { return lookupLabel('schichttypen', 'schichtfarbe', "rot") ?? "{'label': 'Rot', 'translations': None}"; } }, { key: "grau", get label() { return lookupLabel('schichttypen', 'schichtfarbe', "grau") ?? "{'label': 'Grau', 'translations': None}"; } }],
  },
  'schichtplanung': {
    status: [{ key: "geplant", get label() { return lookupLabel('schichtplanung', 'status', "geplant") ?? "{'label': 'Geplant', 'translations': None}"; } }, { key: "bestaetigt", get label() { return lookupLabel('schichtplanung', 'status', "bestaetigt") ?? "{'label': 'Bestätigt', 'translations': None}"; } }, { key: "abwesend", get label() { return lookupLabel('schichtplanung', 'status', "abwesend") ?? "{'label': 'Abwesend', 'translations': None}"; } }, { key: "vertretung", get label() { return lookupLabel('schichtplanung', 'status', "vertretung") ?? "{'label': 'Vertretung', 'translations': None}"; } }],
  },
};

// Optimistic LookupValue writes: never re-type a label — resolve the schema
// option instead (its label is a locale-aware getter; falls back to the key).
// WRONG: status: { key: 'offen', label: 'Offen' }   (frozen in one language)
// RIGHT: status: lookupOption('<appKey>', 'status', 'offen')
export function lookupOption(app: string, field: string, key: string): LookupValue {
  return LOOKUP_OPTIONS[app]?.[field]?.find(o => o.key === key) ?? { key, label: key };
}

export const FIELD_TYPES: Record<string, Record<string, string>> = {
  'mitarbeiter': {
    'vorname': 'string/text',
    'nachname': 'string/text',
    'abteilung': 'string/text',
    'position': 'string/text',
    'telefon': 'string/tel',
    'email': 'string/email',
    'beschaeftigungsart': 'lookup/radio',
    'eintrittsdatum': 'date/date',
    'notizen': 'string/textarea',
  },
  'schichttypen': {
    'startzeit': 'string/text',
    'endzeit': 'string/text',
    'bereich': 'string/text',
    'schichtfarbe': 'lookup/select',
    'beschreibung': 'string/textarea',
    'schichtname': 'string/text',
  },
  'schichtplanung': {
    'datum': 'date/date',
    'mitarbeiter': 'applookup/select',
    'schichttyp': 'applookup/select',
    'status': 'lookup/select',
    'notizen': 'string/textarea',
  },
};

export const HUB_TOPOLOGY: Record<string, { field: string; entity: string }[]> = {
};

type StripLookup<T> = {
  [K in keyof T]: T[K] extends LookupValue | undefined ? string | LookupValue | undefined
    : T[K] extends LookupValue[] | undefined ? string[] | LookupValue[] | undefined
    : T[K];
};

// Helper Types for creating new records (lookup fields as plain strings for API)
export type CreateMitarbeiter = StripLookup<Mitarbeiter['fields']>;
export type CreateSchichttypen = StripLookup<Schichttypen['fields']>;
export type CreateSchichtplanung = StripLookup<Schichtplanung['fields']>;