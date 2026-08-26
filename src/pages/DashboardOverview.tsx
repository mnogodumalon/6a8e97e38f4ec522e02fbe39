import { useMemo, useState, useCallback } from 'react';
import { format, isToday, isTomorrow, parseISO, startOfDay } from 'date-fns';
import { useDashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import { DashboardSkeleton, DashboardError } from '@/components/DashboardStates';
import { DashboardGrid } from '@/components/DashboardGrid';
import { HeroBanner } from '@/components/HeroBanner';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { WorkList } from '@/components/WorkList';
import { ResourceTimeline, type ResourceEvent, type ResourceGroup, type ResourceTone } from '@/components/widgets/ResourceTimeline';
import { tx, appLabel, dateFnsLocale } from '@/i18n';
import { useClock, gruss, namen, undoToast } from '@/lib/polish';
import { formatDate, lookupKey } from '@/lib/formatters';
import { LivingAppsService, extractRecordId, createRecordUrl } from '@/services/livingAppsService';
import { APP_IDS, LOOKUP_OPTIONS, lookupOption } from '@/types/app';
import {
  IconUserCheck,
  IconAlertTriangle,
  IconCalendarStats,
  IconUsers,
  IconClockHour4,
  IconPlus,
} from '@tabler/icons-react';

// Shift color → ResourceTone
function toneForStatus(statusKey: string | undefined): ResourceTone {
  switch (statusKey) {
    case 'bestaetigt': return 'success';
    case 'abwesend': return 'destructive';
    case 'vertretung': return 'warning';
    default: return 'primary'; // geplant
  }
}

// Schichtfarbe → Tailwind color class (inline chip in renderGroupHeader)
function colorDotClass(farbe: string | undefined): string {
  switch (farbe) {
    case 'gruen': return 'bg-emerald-500';
    case 'blau': return 'bg-blue-500';
    case 'gelb': return 'bg-yellow-400';
    case 'orange': return 'bg-orange-500';
    case 'rot': return 'bg-red-500';
    case 'grau': return 'bg-slate-400';
    default: return 'bg-primary';
  }
}

export default function DashboardOverview() {
  const data = useDashboardData();
  const {
    mitarbeiter, schichttypen, schichtplanung,
    mitarbeiterMap, schichttypenMap,
    loading, error, fetchAll,
    setSchichtplanung,
  } = data;
  const crud = useEntityCrud(data, {
    footer: (top) => {
      if (top.type !== 'schichtplanung') return undefined;
      const sk = lookupKey(top.record.fields.status);
      if (sk === 'geplant') return { label: tx('Bestätigen'), onClick: () => void confirmShift(top.record.record_id) };
      return undefined;
    },
  });
  const enrichedSchichtplanung = crud.enriched.schichtplanung;

  const clock = useClock();

  // Memos
  const todayKey = useMemo(() => format(clock, 'yyyy-MM-dd'), [clock]);

  const tomorrowKey = useMemo(() => {
    const d = new Date(clock);
    d.setDate(d.getDate() + 1);
    return format(d, 'yyyy-MM-dd');
  }, [clock]);

  const unconfirmedToday = useMemo(
    () =>
      enrichedSchichtplanung.filter(
        s => s.fields.datum === todayKey && lookupKey(s.fields.status) === 'geplant',
      ),
    [enrichedSchichtplanung, todayKey],
  );

  const abwesendToday = useMemo(
    () =>
      enrichedSchichtplanung.filter(
        s => s.fields.datum === todayKey && lookupKey(s.fields.status) === 'abwesend',
      ),
    [enrichedSchichtplanung, todayKey],
  );

  const bestaetigtToday = useMemo(
    () => enrichedSchichtplanung.filter(s => s.fields.datum === todayKey && lookupKey(s.fields.status) === 'bestaetigt'),
    [enrichedSchichtplanung, todayKey],
  );

  const totalThisWeek = useMemo(() => {
    const weekStart = startOfDay(clock);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay() + 1); // Monday
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const ws = format(weekStart, 'yyyy-MM-dd');
    const we = format(weekEnd, 'yyyy-MM-dd');
    return enrichedSchichtplanung.filter(s => !!s.fields.datum && s.fields.datum >= ws && s.fields.datum <= we);
  }, [enrichedSchichtplanung, clock]);

  const tomorrowShifts = useMemo(
    () =>
      enrichedSchichtplanung
        .filter(s => s.fields.datum === tomorrowKey)
        .sort((a, b) => (a.mitarbeiterName ?? '').localeCompare(b.mitarbeiterName ?? '')),
    [enrichedSchichtplanung, tomorrowKey],
  );

  // ResourceTimeline groups = Mitarbeiter rows
  const groups = useMemo<ResourceGroup[]>(
    () =>
      mitarbeiter
        .filter(m => !!m.fields.vorname || !!m.fields.nachname)
        .sort((a, b) =>
          `${a.fields.nachname ?? ''} ${a.fields.vorname ?? ''}`.localeCompare(
            `${b.fields.nachname ?? ''} ${b.fields.vorname ?? ''}`,
          ),
        )
        .map(m => ({
          key: m.record_id,
          label: `${m.fields.vorname ?? ''} ${m.fields.nachname ?? ''}`.trim(),
        })),
    [mitarbeiter],
  );

  // ResourceTimeline events = Schichtplanung entries
  const events = useMemo<ResourceEvent[]>(
    () =>
      enrichedSchichtplanung
        .filter(s => !!s.fields.datum && !!s.fields.mitarbeiter)
        .map(s => {
          const mitId = extractRecordId(s.fields.mitarbeiter) ?? '';
          const schichttypId = extractRecordId(s.fields.schichttyp) ?? '';
          const st = schichttypenMap.get(schichttypId);
          const statusKey = lookupKey(s.fields.status);
          const name = s.mitarbeiterName || s.schichttypName || tx('Schicht');
          const subtitle = st
            ? `${st.fields.schichtname ?? ''} ${st.fields.startzeit ?? ''}–${st.fields.endzeit ?? ''}`.trim()
            : s.schichttypName;
          return {
            id: `schichtplanung:${s.record_id}`,
            start: s.fields.datum!,
            allDay: true,
            title: name,
            subtitle: subtitle || undefined,
            tone: toneForStatus(statusKey),
            group: mitId,
          };
        }),
    [enrichedSchichtplanung, schichttypenMap],
  );

  // Confirm a shift (geplant → bestaetigt)
  const confirmShift = useCallback(
    async (id: string) => {
      const prev = schichtplanung.find(s => s.record_id === id);
      if (!prev) return;
      const newStatus = lookupOption('schichtplanung', 'status', 'bestaetigt');
      setSchichtplanung(all =>
        all.map(s => (s.record_id === id ? { ...s, fields: { ...s.fields, status: newStatus } } : s)),
      );
      undoToast(
        tx`${prev.fields.datum ?? ''} — Schicht bestätigt`,
        async () => {
          setSchichtplanung(all =>
            all.map(s => (s.record_id === id ? { ...s, fields: { ...s.fields, status: prev.fields.status } } : s)),
          );
          await LivingAppsService.updateSchichtplanungEntry(id, { status: 'geplant' });
        },
      );
      try {
        await LivingAppsService.updateSchichtplanungEntry(id, { status: 'bestaetigt' });
      } catch {
        await fetchAll();
      }
    },
    [schichtplanung, setSchichtplanung, fetchAll],
  );

  // Drag drop: reschedule a shift (change date and/or mitarbeiter)
  const handleEventDrop = useCallback(
    async (id: string, newStart: string, _end?: string, newGroup?: string): Promise<void | string> => {
      const rid = id.split(':')[1] ?? '';
      const prev = schichtplanung.find(s => s.record_id === rid);
      if (!rid || !prev) return;
      const mitPatch = newGroup ? { mitarbeiter: createRecordUrl(APP_IDS.MITARBEITER, newGroup) } : {};
      const snapshot = prev;
      setSchichtplanung(all =>
        all.map(s =>
          s.record_id === rid
            ? { ...s, fields: { ...s.fields, datum: newStart, ...mitPatch } }
            : s,
        ),
      );
      const mitName = newGroup ? mitarbeiterMap.get(newGroup)?.fields : undefined;
      const name = mitName ? `${mitName.vorname ?? ''} ${mitName.nachname ?? ''}`.trim() : prev.fields.datum ?? '';
      undoToast(
        tx`${name} — Schicht verschoben`,
        async () => {
          setSchichtplanung(all =>
            all.map(s => (s.record_id === rid ? snapshot : s)),
          );
          await LivingAppsService.updateSchichtplanungEntry(rid, {
            datum: snapshot.fields.datum,
            mitarbeiter: snapshot.fields.mitarbeiter ?? undefined,
          });
        },
      );
      try {
        await LivingAppsService.updateSchichtplanungEntry(rid, {
          datum: newStart,
          ...mitPatch,
        });
      } catch {
        await fetchAll();
      }
    },
    [schichtplanung, setSchichtplanung, fetchAll, mitarbeiterMap],
  );

  // Context line
  const contextLine = useMemo(() => {
    if (mitarbeiter.length === 0) return tx('Lege Mitarbeiter an, um mit der Planung zu beginnen.');
    const todayNames = enrichedSchichtplanung
      .filter(s => s.fields.datum === todayKey)
      .map(s => s.mitarbeiterName);
    if (todayNames.length === 0) return tx('Heute keine Schichten geplant.');
    return tx`Heute im Einsatz: ${namen(todayNames.filter(Boolean) as string[])}`;
  }, [mitarbeiter, enrichedSchichtplanung, todayKey]);

  // Hero: unconfirmed shifts today
  const heroVisible = unconfirmedToday.length > 0;

  // ─── Loading / Error guards ───────────────────────────────────────────────
  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;
  // ─── Below: plain derivations + JSX ──────────────────────────────────────

  const statusOpts = LOOKUP_OPTIONS['schichtplanung']?.['status'] ?? [];

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {gruss(clock)} {tx('— Schichtplaner')}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground truncate">{contextLine}</p>
        </div>
        <button
          onClick={() => crud.schichtplanung.openCreate({ datum: todayKey, status: 'geplant' })}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          <IconPlus size={16} className="shrink-0" />
          <span className="hidden sm:inline">{tx('Neue Schicht')}</span>
        </button>
      </div>

      <DashboardGrid
        variant="wide"
        hero={
          heroVisible ? (
            <HeroBanner
              icon={<IconAlertTriangle size={18} />}
              action={{
                label: tx('Alle bestätigen'),
                onClick: () => {
                  unconfirmedToday.forEach(s => void confirmShift(s.record_id));
                },
              }}
            >
              <b>{namen(unconfirmedToday.map(s => s.mitarbeiterName).filter(Boolean) as string[])}</b>
              {unconfirmedToday.length === 1
                ? tx` — Schicht heute noch unbestätigt`
                : tx` — Schichten heute noch unbestätigt`}
            </HeroBanner>
          ) : undefined
        }
        kpis={
          <StatStrip>
            <StatStripItem
              title={tx('Heute bestätigt')}
              value={bestaetigtToday.length}
              icon={<IconUserCheck size={16} className="shrink-0" />}
              tone={bestaetigtToday.length > 0 ? 'success' : 'default'}
            />
            <StatStripItem
              title={tx('Unbestätigt')}
              value={unconfirmedToday.length}
              icon={<IconAlertTriangle size={16} className="shrink-0" />}
              tone={unconfirmedToday.length > 0 ? 'warning' : 'default'}
              onClick={unconfirmedToday.length > 0 ? () => void confirmShift(unconfirmedToday[0].record_id) : undefined}
            />
            <StatStripItem
              title={tx('Abwesend heute')}
              value={abwesendToday.length}
              icon={<IconClockHour4 size={16} className="shrink-0" />}
              tone={abwesendToday.length > 0 ? 'destructive' : 'default'}
            />
            <StatStripItem
              title={tx('Schichten diese Woche')}
              value={totalThisWeek.length}
              icon={<IconCalendarStats size={16} className="shrink-0" />}
            />
            <StatStripItem
              title={appLabel('mitarbeiter')}
              value={mitarbeiter.length}
              icon={<IconUsers size={16} className="shrink-0" />}
            />
          </StatStrip>
        }
        primary={
          mitarbeiter.length === 0 ? (
            // Empty state
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-20 gap-4 bg-muted/30">
              <IconUsers size={48} className="text-muted-foreground" stroke={1.5} />
              <div className="text-center">
                <p className="font-semibold text-foreground">{tx('Noch keine Mitarbeiter angelegt')}</p>
                <p className="text-sm text-muted-foreground mt-1">{tx('Lege zuerst Mitarbeiter an, dann kannst du Schichten planen.')}</p>
              </div>
              <button
                onClick={() => crud.mitarbeiter.openCreate({})}
                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                <IconPlus size={16} className="shrink-0" />
                {tx('Ersten Mitarbeiter anlegen')}
              </button>
            </div>
          ) : (
            <ResourceTimeline
              events={events}
              groups={groups}
              axis="day"
              defaultRange="week"
              locale={dateFnsLocale()}
              weekDays={5}
              onEventClick={ev => {
                const rid = ev.id.split(':')[1] ?? '';
                const record = schichtplanung.find(s => s.record_id === rid);
                if (record) crud.schichtplanung.openDetail(record);
              }}
              onEventDrop={handleEventDrop}
              onEmptyClick={(date, group) => {
                const dateStr = format(date, 'yyyy-MM-dd');
                const defaults: Record<string, string> = { datum: dateStr, status: 'geplant' };
                if (group) defaults['mitarbeiter'] = group;
                crud.schichtplanung.openCreate(defaults);
              }}
              onRangeCreate={(start, _end, group) => {
                const dateStr = format(start, 'yyyy-MM-dd');
                const defaults: Record<string, string> = { datum: dateStr, status: 'geplant' };
                if (group) defaults['mitarbeiter'] = group;
                crud.schichtplanung.openCreate(defaults);
              }}
              renderGroupHeader={group => {
                const mit = mitarbeiter.find(m => m.record_id === group.key);
                const shiftsToday = enrichedSchichtplanung.filter(
                  s => s.fields.datum === todayKey && extractRecordId(s.fields.mitarbeiter) === group.key,
                );
                const hasToday = shiftsToday.length > 0;
                const statusKey = hasToday ? lookupKey(shiftsToday[0].fields.status) : undefined;
                return (
                  <div className="flex w-full items-center justify-between gap-1.5 min-w-0">
                    <div className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground leading-tight">
                        {group.label}
                      </span>
                      {mit?.fields.position && (
                        <span className="block truncate text-[11px] text-muted-foreground leading-tight">
                          {mit.fields.position}
                        </span>
                      )}
                    </div>
                    {hasToday && (
                      <span
                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                          statusKey === 'bestaetigt'
                            ? 'bg-emerald-100 text-emerald-700'
                            : statusKey === 'abwesend'
                            ? 'bg-red-100 text-red-700'
                            : statusKey === 'vertretung'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-blue-100 text-blue-700'
                        }`}
                      >
                        {statusKey === 'bestaetigt'
                          ? '✓'
                          : statusKey === 'abwesend'
                          ? tx('Abw.')
                          : statusKey === 'vertretung'
                          ? tx('Vertr.')
                          : tx('Gep.')}
                      </span>
                    )}
                  </div>
                );
              }}
              cellClassName={(date, _group) => {
                const key = format(date, 'yyyy-MM-dd');
                if (isToday(date)) return 'bg-primary/5';
                if (key === tomorrowKey) return 'bg-muted/30';
                return '';
              }}
            >
              {/* Legend below toolbar */}
              <div className="flex flex-wrap gap-3 px-1 py-1 text-xs text-muted-foreground">
                {statusOpts.map(opt => (
                  <span key={opt.key} className="flex items-center gap-1">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        opt.key === 'bestaetigt'
                          ? 'bg-emerald-500'
                          : opt.key === 'abwesend'
                          ? 'bg-red-500'
                          : opt.key === 'vertretung'
                          ? 'bg-amber-500'
                          : 'bg-blue-500'
                      }`}
                    />
                    {opt.label}
                  </span>
                ))}
              </div>
            </ResourceTimeline>
          )
        }
        aside={
          <>
            {/* Unconfirmed / action list */}
            <WorkList
              title={tx('Heute zu bestätigen')}
              items={unconfirmedToday.map(s => {
                const st = schichttypenMap.get(extractRecordId(s.fields.schichttyp) ?? '');
                const timeRange = st ? `${st.fields.startzeit ?? ''}–${st.fields.endzeit ?? ''}` : '';
                return {
                  id: s.record_id,
                  title: s.mitarbeiterName || tx('Unbekannt'),
                  secondLine: (
                    <>
                      <span className="font-medium text-amber-600">{tx('Unbestätigt')}</span>
                      {timeRange ? (
                        <span className="text-muted-foreground"> · {timeRange}</span>
                      ) : null}
                    </>
                  ),
                  action: {
                    label: tx('✓ Bestätigen'),
                    onClick: () => void confirmShift(s.record_id),
                  },
                };
              })}
              onItemClick={id => {
                const record = schichtplanung.find(s => s.record_id === id);
                if (record) crud.schichtplanung.openDetail(record);
              }}
              empty={{
                text: tx('Alle Schichten heute bestätigt'),
                action: {
                  label: tx('Schicht anlegen'),
                  onClick: () => crud.schichtplanung.openCreate({ datum: todayKey, status: 'geplant' }),
                },
              }}
            />

            {/* Tomorrow preview */}
            <WorkList
              title={tx('Morgen im Plan')}
              items={tomorrowShifts.map(s => {
                const st = schichttypenMap.get(extractRecordId(s.fields.schichttyp) ?? '');
                const schichtName = st?.fields.schichtname ?? s.schichttypName ?? '';
                const timeRange = st ? `${st.fields.startzeit ?? ''}–${st.fields.endzeit ?? ''}` : '';
                const statusKey = lookupKey(s.fields.status);
                return {
                  id: s.record_id,
                  title: s.mitarbeiterName || tx('Unbekannt'),
                  secondLine: (
                    <>
                      <span
                        className={`font-medium ${
                          statusKey === 'bestaetigt'
                            ? 'text-emerald-600'
                            : statusKey === 'abwesend'
                            ? 'text-destructive'
                            : 'text-muted-foreground'
                        }`}
                      >
                        {s.fields.status?.label ?? statusKey ?? ''}
                      </span>
                      {schichtName ? <span className="text-muted-foreground"> · {schichtName}</span> : null}
                      {timeRange ? <span className="text-muted-foreground"> {timeRange}</span> : null}
                    </>
                  ),
                };
              })}
              onItemClick={id => {
                const record = schichtplanung.find(s => s.record_id === id);
                if (record) crud.schichtplanung.openDetail(record);
              }}
              empty={{
                text: tx('Morgen noch nichts geplant'),
                action: {
                  label: tx('Schicht für morgen anlegen'),
                  onClick: () => crud.schichtplanung.openCreate({ datum: tomorrowKey, status: 'geplant' }),
                },
              }}
            />
          </>
        }
      />

      {crud.surfaces}
    </div>
  );
}
