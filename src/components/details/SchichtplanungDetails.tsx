import type { Schichtplanung, Mitarbeiter, Schichttypen } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';

export interface SchichtplanungDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Schichtplanung;
  /** N:1-Ziel „Mitarbeiter": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  mitarbeiterList: Mitarbeiter[];
  /** Klick auf die Mitarbeiter-Relation → overlay.push auf dessen Detail. */
  onOpenMitarbeiter?: (record: Mitarbeiter) => void;
  /** N:1-Ziel „Schichttypen": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  schichttypenList: Schichttypen[];
  /** Klick auf die Schichttypen-Relation → overlay.push auf dessen Detail. */
  onOpenSchichttypen?: (record: Schichttypen) => void;
}

export function SchichtplanungDetails({
  record,
  mitarbeiterList,
  onOpenMitarbeiter,
  schichttypenList,
  onOpenSchichttypen,
}: SchichtplanungDetailsProps) {
  const mitarbeiterTarget = mitarbeiterList.find(r => r.record_id === extractRecordId(record.fields.mitarbeiter));
  const schichttypTarget = schichttypenList.find(r => r.record_id === extractRecordId(record.fields.schichttyp));
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('schichtplanung', 'datum')} value={record.fields.datum} format="date" />
        <RecordField label={fieldLabel('schichtplanung', 'status')} value={record.fields.status} format="pill" />
        <RecordField label={fieldLabel('schichtplanung', 'notizen')} value={record.fields.notizen} format="longtext" className="md:col-span-2" />
      </RecordSection>

      {/* N:1 — verknüpfte Records: IMMER klickbar, nie eine Text-Sackgasse. */}
      <RecordSection title={t('relations')} cols={2}>
        <RecordRelation
          label={fieldLabel('schichtplanung', 'mitarbeiter')}
          name={mitarbeiterTarget?.fields.vorname ?? '—'}
          meta={[mitarbeiterTarget?.fields.telefon, mitarbeiterTarget?.fields.email].filter(Boolean).join(' · ') || undefined}
          onClick={mitarbeiterTarget && onOpenMitarbeiter ? () => onOpenMitarbeiter!(mitarbeiterTarget!) : undefined}
        />
        <RecordRelation
          label={fieldLabel('schichtplanung', 'schichttyp')}
          name={schichttypTarget?.fields.startzeit ?? '—'}
          meta={[schichttypTarget?.fields.endzeit, schichttypTarget?.fields.bereich].filter(Boolean).join(' · ') || undefined}
          onClick={schichttypTarget && onOpenSchichttypen ? () => onOpenSchichttypen!(schichttypTarget!) : undefined}
        />
      </RecordSection>

      <RecordAttachments appId={APP_IDS.SCHICHTPLANUNG} recordId={record.record_id} />
    </>
  );
}
