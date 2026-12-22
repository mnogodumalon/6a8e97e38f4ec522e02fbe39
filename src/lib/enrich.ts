import type { EnrichedSchichtplanung } from '@/types/enriched';
import type { Mitarbeiter, Schichtplanung, Schichttypen } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import { displayPart } from '@/lib/journey/rules';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveDisplay(url: unknown, map: Map<string, any>, ...fields: string[]): string {
  if (!url) return '';
  const id = extractRecordId(url);
  if (!id) return '';
  const r = map.get(id);
  if (!r) return '';
  return fields.map(f => displayPart(r.fields[f])).filter(Boolean).join(' ').trim();
}

interface SchichtplanungMaps {
  mitarbeiterMap: Map<string, Mitarbeiter>;
  schichttypenMap: Map<string, Schichttypen>;
}

export function enrichSchichtplanung(
  schichtplanung: Schichtplanung[],
  maps: SchichtplanungMaps
): EnrichedSchichtplanung[] {
  return schichtplanung.map(r => ({
    ...r,
    mitarbeiterName: resolveDisplay(r.fields.mitarbeiter, maps.mitarbeiterMap, 'vorname', 'nachname'),
    schichttypName: resolveDisplay(r.fields.schichttyp, maps.schichttypenMap, 'startzeit'),
  }));
}
