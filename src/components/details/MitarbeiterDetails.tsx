import type { Mitarbeiter, Schichtplanung } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { SatelliteSection } from '@/components/SatelliteSection';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf, displayPart } from '@/lib/journey/rules';

export interface MitarbeiterDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Mitarbeiter;
  /** 1:N „Schichtplanung" (mitarbeiter): VOLLE Liste — der Block filtert auf diesen Record. */
  schichtplanungList: Schichtplanung[];
  /** Zeilen-Klick → overlay.push auf das Schichtplanung-Detail (nie der Edit-Dialog). */
  onOpenSchichtplanung: (record: Schichtplanung) => void;
  /** Kontextuelles „+": öffnet den Schichtplanung-Dialog mit diesem Record vorgesetzt. */
  onAddSchichtplanung?: () => void;
}

export function MitarbeiterDetails({
  record,
  schichtplanungList,
  onOpenSchichtplanung,
  onAddSchichtplanung,
}: MitarbeiterDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('mitarbeiter', 'vorname')} value={record.fields.vorname} format="text" />
        <RecordField label={fieldLabel('mitarbeiter', 'nachname')} value={record.fields.nachname} format="text" />
        <RecordField label={fieldLabel('mitarbeiter', 'abteilung')} value={record.fields.abteilung} format="text" />
        <RecordField label={fieldLabel('mitarbeiter', 'position')} value={record.fields.position} format="text" />
        <RecordField label={fieldLabel('mitarbeiter', 'telefon')} value={record.fields.telefon} format="text" />
        <RecordField label={fieldLabel('mitarbeiter', 'email')} value={record.fields.email} format="email" />
        <RecordField label={fieldLabel('mitarbeiter', 'beschaeftigungsart')} value={record.fields.beschaeftigungsart} format="pill" />
        <RecordField label={fieldLabel('mitarbeiter', 'eintrittsdatum')} value={record.fields.eintrittsdatum} format="date" />
        <RecordField label={fieldLabel('mitarbeiter', 'notizen')} value={record.fields.notizen} format="longtext" className="md:col-span-2" />
      </RecordSection>

      <SatelliteSection
        title={appLabel('schichtplanung')}
        items={schichtplanungList.filter(r => extractRecordId(r.fields.mitarbeiter) === record.record_id)}
        map={r => ({ name: displayNameOf('schichtplanung', r.fields as Record<string, unknown>) || appLabel('schichtplanung'), meta: displayPart(r.fields.datum) })}
        onOpen={onOpenSchichtplanung}
        onAdd={onAddSchichtplanung}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.MITARBEITER} recordId={record.record_id} readOnly={!perms.canWrite('mitarbeiter')} />
    </>
  );
}
