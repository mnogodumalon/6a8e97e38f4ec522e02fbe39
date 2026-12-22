/**
 * EntityCrud — pre-generated CRUD + overlay plumbing for the dashboard.
 * Compose it; NEVER re-roll dialog state, submit handlers, an overlay stack
 * or a RecordOverlayHost in the page — this file owns all of it.
 *
 * API at a glance:
 *   const data = useDashboardData();
 *   const crud = useEntityCrud(data, {
 *     // optional — the ONE semantic slot on the overlay: the record's next
 *     // workflow step. Return undefined for types without one.
 *     footer: (top) => top.type === 'mitarbeiter'
 *       ? { label: …, onClick: () => … }
 *       : undefined,
 *   });
 *
 *   `top.type` is the SAME camelCase key as `crud.<entity>` — one spelling
 *   per entity, everywhere in this API.
 *   …
 *   crud.mitarbeiter.openCreate({ …defaults })   // create dialog, prefilled — defaults are
 *                                       // shape-tolerant: bare lookup keys / record ids are fine
 *   crud.mitarbeiter.openEdit(record)            // edit dialog (recordId + defaults wired)
 *   crud.mitarbeiter.openDetail(record)          // record overlay — pass the RAW record,
 *                                       // enrichment is resolved inside
 *   crud.overlay                         // RecordOverlayStack<OverlayItem> for drills:
 *                                       // push / pop / replace / close
 *   crud.enriched.mitarbeiter              // the display-ready array for EVERY entity —
 *                                       // Enriched* where relations exist, the raw array
 *                                       // otherwise. Reuse these; never call enrich*()
 *                                       // in the page, and never guess which entity has
 *                                       // one: they all do.
 *   {crud.surfaces}                      // render ONCE at the end of the page JSX:
 *                                       // all entity dialogs + the overlay host
 *
 * Built in (do NOT re-implement): optimistic update + Rückgängig counter-write
 * on edit, fetchAll-on-error, edit-from-overlay, and per-entity overlay bodies
 * (RecordHeader + <{Entity}Details> with every relation reachable and the
 * contextual "+" prefilled; list-field back-references additionally get a
 * "choose existing" picker that links an EXISTING record — built in, do not
 * re-roll). Drag writes (onEventDrop/onCardMove) stay YOURS:
 * optimistic setter first, PATCH in background, undoToast with counter-write.
 *
 * Overlay content per entity (the host renders these — you never compose
 * Details blocks yourself):
 *   mitarbeiter: vorname, nachname, abteilung, position, telefon, email, beschaeftigungsart, eintrittsdatum, …  ·  ← schichtplanung (list + contextual +)
 *   schichttypen: startzeit, endzeit, bereich, schichtfarbe, beschreibung, schichtname  ·  ← schichtplanung (list + contextual +)
 *   schichtplanung: datum, mitarbeiter, schichttyp, status, notizen  ·  → mitarbeiter · → schichttypen
 */
import { useState, useMemo, type ReactNode } from 'react';
import type { Mitarbeiter, Schichttypen, Schichtplanung } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { LivingAppsService, createRecordUrl } from '@/services/livingAppsService';
import { enrichSchichtplanung } from '@/lib/enrich';
import type { EnrichedSchichtplanung } from '@/types/enriched';
import { useDashboardData } from '@/hooks/useDashboardData';
import {
  useRecordOverlayStack, RecordOverlayHost, RecordHeader,
  type RecordOverlayStack,
} from '@/components/widgets/RecordView';
import { MitarbeiterDialog, type MitarbeiterDialogDefaults } from '@/components/dialogs/MitarbeiterDialog';
import { MitarbeiterDetails } from '@/components/details/MitarbeiterDetails';
import { SchichttypenDialog, type SchichttypenDialogDefaults } from '@/components/dialogs/SchichttypenDialog';
import { SchichttypenDetails } from '@/components/details/SchichttypenDetails';
import { SchichtplanungDialog, type SchichtplanungDialogDefaults } from '@/components/dialogs/SchichtplanungDialog';
import { SchichtplanungDetails } from '@/components/details/SchichtplanungDetails';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import { t, appLabel } from '@/i18n';
import { undoToast } from '@/lib/polish';
import { usePermissions } from '@/lib/permissions';
import { toast } from 'sonner';
import { syncDoorsAfterWrite } from '@/lib/publicDoors';
import { displayNameOf, displayPart } from '@/lib/journey/rules';
import { formatDate } from '@/lib/formatters';

// The overlay union — one branch per entity, `record` typed the way the data
// flows: Enriched* where enrichment exists, the raw record type otherwise.
// The host resolves enrichment itself; pages pass raw records everywhere.
export type OverlayItem =
  | { type: 'mitarbeiter'; record: Mitarbeiter }
  | { type: 'schichttypen'; record: Schichttypen }
  | { type: 'schichtplanung'; record: EnrichedSchichtplanung };

/** The useDashboardData() return — pass it in, never re-fetch inside. */
export type EntityCrudData = ReturnType<typeof useDashboardData>;

export interface EntityCrudOptions {
  /** Per-type overlay footer — the record's next workflow step. */
  /** The action may return a sentence — the reason the step was NOT taken; the overlay shows it under the button. */
  footer?: (top: OverlayItem) => ReactNode | { label: ReactNode; onClick: () => void | string | Promise<void | string> } | undefined;
  placement?: 'side' | 'center';
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export interface EntityCrudApi<TRecord, TDefaults> {
  /** Open the create dialog, optionally prefilled (shape-tolerant defaults). */
  openCreate: (defaults?: TDefaults) => void;
  /** Open the edit dialog for a record (recordId + defaults are wired). */
  openEdit: (record: TRecord) => void;
  /** Open the record overlay (raw record is fine — enrichment resolved inside). */
  openDetail: (record: TRecord) => void;
  /** May the signed-in user create/change records of this list? (the
   *  platform's rights — show a „+ Neu“ only when true; openCreate/openEdit
   *  refuse with a notice otherwise). */
  canWrite: boolean;
}

export interface EntityCrud {
  /** The overlay stack for drills: push / pop / replace / close. */
  overlay: RecordOverlayStack<OverlayItem>;
  /** Render ONCE at the end of the page JSX — all dialogs + the overlay host. */
  surfaces: ReactNode;
  mitarbeiter: EntityCrudApi<Mitarbeiter, MitarbeiterDialogDefaults>;
  schichttypen: EntityCrudApi<Schichttypen, SchichttypenDialogDefaults>;
  schichtplanung: EntityCrudApi<Schichtplanung, SchichtplanungDialogDefaults>;
  /** The display-ready array per entity: Enriched* where an enrich function
   *  exists, the raw array otherwise. One key per entity so no page has to
   *  know which is which. Reuse these; never re-enrich in the page. */
  enriched: { mitarbeiter: Mitarbeiter[]; schichttypen: Schichttypen[]; schichtplanung: EnrichedSchichtplanung[] };
}

export function useEntityCrud(data: EntityCrudData, options?: EntityCrudOptions): EntityCrud {
  const overlay = useRecordOverlayStack<OverlayItem>();
  // the platform's rights of the signed-in user (lib/permissions.ts) — unknown = allowed
  const perms = usePermissions();
  const refuse = () => { toast.error(t('perm_denied_title'), { description: t('perm_denied_desc') }); };
  const [mitarbeiterDialog, setMitarbeiterDialog] = useState<{ defaults?: MitarbeiterDialogDefaults; editing?: Mitarbeiter } | null>(null);
  const [schichttypenDialog, setSchichttypenDialog] = useState<{ defaults?: SchichttypenDialogDefaults; editing?: Schichttypen } | null>(null);
  const [schichtplanungDialog, setSchichtplanungDialog] = useState<{ defaults?: SchichtplanungDialogDefaults; editing?: Schichtplanung } | null>(null);
  const enrichedSchichtplanung = useMemo(() => enrichSchichtplanung(data.schichtplanung, { mitarbeiterMap: data.mitarbeiterMap, schichttypenMap: data.schichttypenMap }), [data.schichtplanung, data.mitarbeiterMap, data.schichttypenMap]);

  function detailMitarbeiter(record: Mitarbeiter, push = false) {
    const item: OverlayItem = { type: 'mitarbeiter', record };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitMitarbeiter(fields: Mitarbeiter['fields']) {
    const editing = mitarbeiterDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setMitarbeiter(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateMitarbeiterEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('mitarbeiter')} — ${t('crud_updated')}`, async () => {
        data.setMitarbeiter(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateMitarbeiterEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('mitarbeiter', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createMitarbeiterEntry(fields);
      undoToast(`${appLabel('mitarbeiter')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('mitarbeiter', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  function detailSchichttypen(record: Schichttypen, push = false) {
    const item: OverlayItem = { type: 'schichttypen', record };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitSchichttypen(fields: Schichttypen['fields']) {
    const editing = schichttypenDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setSchichttypen(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateSchichttypenEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('schichttypen')} — ${t('crud_updated')}`, async () => {
        data.setSchichttypen(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateSchichttypenEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('schichttypen', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createSchichttypenEntry(fields);
      undoToast(`${appLabel('schichttypen')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('schichttypen', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  function detailSchichtplanung(record: Schichtplanung, push = false) {
    const rec = enrichedSchichtplanung.find(r => r.record_id === record.record_id);
    if (!rec) return;
    const item: OverlayItem = { type: 'schichtplanung', record: rec };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitSchichtplanung(fields: Schichtplanung['fields']) {
    const editing = schichtplanungDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setSchichtplanung(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateSchichtplanungEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('schichtplanung')} — ${t('crud_updated')}`, async () => {
        data.setSchichtplanung(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateSchichtplanungEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('schichtplanung', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createSchichtplanungEntry(fields);
      undoToast(`${appLabel('schichtplanung')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('schichtplanung', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  const surfaces = (
    <>
      <MitarbeiterDialog
        open={mitarbeiterDialog !== null}
        onClose={() => setMitarbeiterDialog(null)}
        onSubmit={submitMitarbeiter}
        defaultValues={mitarbeiterDialog?.defaults}
        recordId={mitarbeiterDialog?.editing?.record_id}
        enablePhotoScan={AI_PHOTO_SCAN['Mitarbeiter']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Mitarbeiter']}
      />
      <SchichttypenDialog
        open={schichttypenDialog !== null}
        onClose={() => setSchichttypenDialog(null)}
        onSubmit={submitSchichttypen}
        defaultValues={schichttypenDialog?.defaults}
        recordId={schichttypenDialog?.editing?.record_id}
        enablePhotoScan={AI_PHOTO_SCAN['Schichttypen']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Schichttypen']}
      />
      <SchichtplanungDialog
        open={schichtplanungDialog !== null}
        onClose={() => setSchichtplanungDialog(null)}
        onSubmit={submitSchichtplanung}
        defaultValues={schichtplanungDialog?.defaults}
        recordId={schichtplanungDialog?.editing?.record_id}
        mitarbeiterList={data.mitarbeiter}
        schichttypenList={data.schichttypen}
        enablePhotoScan={AI_PHOTO_SCAN['Schichtplanung']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Schichtplanung']}
      />
      <RecordOverlayHost
        overlay={overlay}
        placement={options?.placement}
        size={options?.size}
        footer={options?.footer}
        render={(top) => {
          if (top.type === 'mitarbeiter') {
            return (
              <>
                <RecordHeader title={displayNameOf('mitarbeiter', top.record.fields as Record<string, unknown>) || appLabel('mitarbeiter')} subtitle={top.record.fields.eintrittsdatum ? formatDate(top.record.fields.eintrittsdatum) : undefined} />
                <MitarbeiterDetails
                  record={top.record}
                  schichtplanungList={data.schichtplanung}
                  onOpenSchichtplanung={(r) => detailSchichtplanung(r, true)}
                  onAddSchichtplanung={perms.canWrite('schichtplanung') ? () => setSchichtplanungDialog({ defaults: { mitarbeiter: createRecordUrl(APP_IDS.MITARBEITER, top.record.record_id) } }) : undefined}
                />
              </>
            );
          }
          if (top.type === 'schichttypen') {
            return (
              <>
                <RecordHeader title={displayNameOf('schichttypen', top.record.fields as Record<string, unknown>) || appLabel('schichttypen')} subtitle={undefined} />
                <SchichttypenDetails
                  record={top.record}
                  schichtplanungList={data.schichtplanung}
                  onOpenSchichtplanung={(r) => detailSchichtplanung(r, true)}
                  onAddSchichtplanung={perms.canWrite('schichtplanung') ? () => setSchichtplanungDialog({ defaults: { schichttyp: createRecordUrl(APP_IDS.SCHICHTTYPEN, top.record.record_id) } }) : undefined}
                />
              </>
            );
          }
          if (top.type === 'schichtplanung') {
            return (
              <>
                <RecordHeader title={displayNameOf('schichtplanung', top.record.fields as Record<string, unknown>) || appLabel('schichtplanung')} subtitle={top.record.fields.datum ? formatDate(top.record.fields.datum) : undefined} />
                <SchichtplanungDetails
                  record={top.record}
                  mitarbeiterList={data.mitarbeiter}
                  onOpenMitarbeiter={(r) => detailMitarbeiter(r, true)}
                  schichttypenList={data.schichttypen}
                  onOpenSchichttypen={(r) => detailSchichttypen(r, true)}
                />
              </>
            );
          }
          return null;
        }}
        canEdit={(top) => {
          if (top.type === 'mitarbeiter') return perms.canWrite('mitarbeiter');
          if (top.type === 'schichttypen') return perms.canWrite('schichttypen');
          if (top.type === 'schichtplanung') return perms.canWrite('schichtplanung');
          return true;
        }}
        onEdit={(top) => {
          overlay.close();
          if (top.type === 'mitarbeiter') setMitarbeiterDialog({ editing: top.record, defaults: top.record.fields });
          if (top.type === 'schichttypen') setSchichttypenDialog({ editing: top.record, defaults: top.record.fields });
          if (top.type === 'schichtplanung') setSchichtplanungDialog({ editing: top.record, defaults: top.record.fields });
        }}
      />
    </>
  );

  return {
    overlay,
    surfaces,
    mitarbeiter: {
      openCreate: (defaults?: MitarbeiterDialogDefaults) => (perms.canWrite('mitarbeiter') ? setMitarbeiterDialog({ defaults }) : refuse()),
      openEdit: (record: Mitarbeiter) => (perms.canWrite('mitarbeiter') ? setMitarbeiterDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Mitarbeiter) => detailMitarbeiter(record, false),
      canWrite: perms.canWrite('mitarbeiter'),
    },
    schichttypen: {
      openCreate: (defaults?: SchichttypenDialogDefaults) => (perms.canWrite('schichttypen') ? setSchichttypenDialog({ defaults }) : refuse()),
      openEdit: (record: Schichttypen) => (perms.canWrite('schichttypen') ? setSchichttypenDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Schichttypen) => detailSchichttypen(record, false),
      canWrite: perms.canWrite('schichttypen'),
    },
    schichtplanung: {
      openCreate: (defaults?: SchichtplanungDialogDefaults) => (perms.canWrite('schichtplanung') ? setSchichtplanungDialog({ defaults }) : refuse()),
      openEdit: (record: Schichtplanung) => (perms.canWrite('schichtplanung') ? setSchichtplanungDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Schichtplanung) => detailSchichtplanung(record, false),
      canWrite: perms.canWrite('schichtplanung'),
    },
    enriched: { mitarbeiter: data.mitarbeiter, schichttypen: data.schichttypen, schichtplanung: enrichedSchichtplanung },
  };
}
