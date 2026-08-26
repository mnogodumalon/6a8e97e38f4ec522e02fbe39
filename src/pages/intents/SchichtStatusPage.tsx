/**
 * Schicht-Status setzen — 2-Schritt-Wizard.
 * Steps: 1) Tag wählen (Standard: heute) + Vorschau geplanter Schichten →
 *         2) Schicht auswählen und Status auf bestaetigt/abwesend/vertretung setzen.
 * Reads: schichtplanung, mitarbeiter, schichttypen.
 * Writes: schichtplanung (updateSchichtplanungEntry — status + notizen).
 * Composes: IntentWizardShell, EntitySelectStep, StatusBadge, getStatusColor.
 */

import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { IntentWizardShell } from '@/components/blocks/IntentWizardShell';
import { StatusBadge, getStatusColor } from '@/components/blocks/StatusBadge';
import { useDashboardData } from '@/hooks/useDashboardData';
import { enrichSchichtplanung } from '@/lib/enrich';
import { LivingAppsService } from '@/services/livingAppsService';
import type { EnrichedSchichtplanung } from '@/types/enriched';
import { LOOKUP_OPTIONS } from '@/types/app';
import { tx, dateFnsLocale } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  IconCalendar,
  IconUser,
  IconCheck,
  IconAlertTriangle,
  IconClock,
  IconUsers,
  IconRefresh,
} from '@tabler/icons-react';

const STATUS_OPTIONS = LOOKUP_OPTIONS['schichtplanung']?.['status'] ?? [];

// Color map for shift status keys not in the shared StatusBadge table
function schichtStatusColor(key: string | undefined): string {
  if (!key) return 'bg-gray-100 text-gray-600 border-gray-200';
  const map: Record<string, string> = {
    geplant: 'bg-blue-100 text-blue-700 border-blue-200',
    bestaetigt: 'bg-green-100 text-green-700 border-green-200',
    abwesend: 'bg-red-100 text-red-700 border-red-200',
    vertretung: 'bg-amber-100 text-amber-700 border-amber-200',
  };
  return map[key] ?? getStatusColor(key);
}

export default function SchichtStatusPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const initialStep = Math.max(1, Math.min(2, Number(searchParams.get('step') ?? '1')));
  const [step, setStep] = useState(initialStep);

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const [selectedDatum, setSelectedDatum] = useState<string>(
    searchParams.get('datum') ?? todayStr
  );

  const [selectedSchicht, setSelectedSchicht] = useState<EnrichedSchichtplanung | null>(null);
  const [selectedStatusKey, setSelectedStatusKey] = useState<string>('');
  const [notizen, setNotizen] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  const data = useDashboardData();
  const { schichtplanung, mitarbeiterMap, schichttypenMap, loading, error, fetchAll } = data;

  const enriched = useMemo(
    () => enrichSchichtplanung(schichtplanung, { mitarbeiterMap, schichttypenMap }),
    [schichtplanung, mitarbeiterMap, schichttypenMap]
  );

  // Alle Schichten für den gewählten Tag
  const schichtenAmTag = useMemo(
    () => enriched.filter(s => s.fields.datum === selectedDatum),
    [enriched, selectedDatum]
  );

  // Nur "geplant" — noch nicht bestätigt/abwesend
  const offeneSchichten = useMemo(
    () => schichtenAmTag.filter(s => s.fields.status?.key === 'geplant' && !savedIds.has(s.record_id)),
    [schichtenAmTag, savedIds]
  );

  const handleStepChange = (s: number) => {
    setStep(s);
    const next = new URLSearchParams(searchParams);
    next.set('step', String(s));
    if (selectedDatum) next.set('datum', selectedDatum);
    setSearchParams(next, { replace: true });
  };

  const handleDatumWeiter = () => {
    const next = new URLSearchParams(searchParams);
    next.set('step', '2');
    next.set('datum', selectedDatum);
    setSearchParams(next, { replace: true });
    setStep(2);
  };

  const handleSchichtSelect = (schicht: EnrichedSchichtplanung) => {
    setSelectedSchicht(schicht);
    setSelectedStatusKey('');
    setNotizen('');
    setSaveError(null);
  };

  const handleSave = async () => {
    if (!selectedSchicht || !selectedStatusKey || selectedStatusKey === 'none') return;
    setSaving(true);
    setSaveError(null);
    try {
      await LivingAppsService.updateSchichtplanungEntry(selectedSchicht.record_id, {
        status: selectedStatusKey,
        notizen: notizen.trim() || undefined,
      });
      setSavedIds(prev => new Set([...prev, selectedSchicht.record_id]));
      setSelectedSchicht(null);
      setSelectedStatusKey('');
      setNotizen('');
      await fetchAll();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : tx('Speichern fehlgeschlagen'));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setSelectedDatum(todayStr);
    setSelectedSchicht(null);
    setSelectedStatusKey('');
    setNotizen('');
    setSaveError(null);
    setSavedIds(new Set());
    handleStepChange(1);
  };

  // Format date for display
  const formatDatum = (iso: string) => {
    try {
      return format(parseISO(iso), 'EEEE, d. MMMM yyyy', { locale: dateFnsLocale() });
    } catch {
      return iso;
    }
  };

  // Lookup schichttyp name from raw record
  const resolveSchichttypLabel = (s: EnrichedSchichtplanung) => {
    const name = s.schichttypName;
    if (name) return name;
    const id = s.fields.schichttyp ? s.fields.schichttyp.match(/([a-f0-9]{24})$/i)?.[1] : null;
    if (!id) return tx('Unbekannter Schichttyp');
    const t = schichttypenMap.get(id);
    if (!t) return tx('Unbekannter Schichttyp');
    return [t.fields.schichtname, t.fields.startzeit, t.fields.endzeit].filter(Boolean).join(' · ');
  };

  return (
    <IntentWizardShell
      title={tx('Schichtstatus erfassen')}
      subtitle={tx('Bestätige, melde Abwesenheiten oder trage Vertretungen ein')}
      steps={[{ label: tx('Tag wählen') }, { label: tx('Status setzen') }]}
      currentStep={step}
      onStepChange={handleStepChange}
      loading={loading}
      error={error}
      onRetry={fetchAll}
    >
      {/* ── Schritt 1: Tag wählen ── */}
      {step === 1 && (
        <div className="space-y-6">
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground flex items-center gap-2">
              <IconCalendar size={16} className="shrink-0 text-muted-foreground" />
              {tx('Datum auswählen')}
            </label>
            <Input
              type="date"
              value={selectedDatum}
              onChange={e => setSelectedDatum(e.target.value)}
              className="max-w-xs"
            />
          </div>

          {/* Vorschau: wie viele "geplant"-Schichten an diesem Tag */}
          {selectedDatum && (
            <div className="rounded-2xl border bg-card p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                <IconClock size={16} className="shrink-0 text-muted-foreground" />
                <span>{formatDatum(selectedDatum)}</span>
              </div>
              {(() => {
                const alle = enriched.filter(s => s.fields.datum === selectedDatum);
                const geplant = alle.filter(s => s.fields.status?.key === 'geplant');
                if (alle.length === 0) {
                  return (
                    <p className="text-sm text-muted-foreground">
                      {tx('Keine Schichten an diesem Tag geplant.')}
                    </p>
                  );
                }
                return (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-sm">
                      <IconUsers size={16} className="shrink-0 text-muted-foreground" />
                      <span className="text-foreground font-medium">{alle.length}</span>
                      <span className="text-muted-foreground">{tx('Schichten insgesamt')}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${schichtStatusColor('geplant')}`}
                      >
                        {geplant.length} {tx('noch offen')}
                      </span>
                      {alle.length - geplant.length > 0 && (
                        <span className="text-xs text-muted-foreground">
                          · {alle.length - geplant.length} {tx('bereits bearbeitet')}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          <Button
            onClick={handleDatumWeiter}
            disabled={!selectedDatum}
            className="w-full sm:w-auto"
          >
            {tx('Weiter zu den Schichten')}
          </Button>
        </div>
      )}

      {/* ── Schritt 2: Schichten bearbeiten ── */}
      {step === 2 && (
        <div className="space-y-5">
          {/* Datumsheader */}
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <IconCalendar size={15} className="shrink-0" />
            <span>{formatDatum(selectedDatum)}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleStepChange(1)}
              className="ml-auto text-xs h-7 px-2"
            >
              {tx('Datum ändern')}
            </Button>
          </div>

          {offeneSchichten.length === 0 && savedIds.size === 0 && schichtenAmTag.length === 0 ? (
            <div className="rounded-2xl border bg-card p-8 text-center space-y-3">
              <IconAlertTriangle size={40} className="mx-auto text-muted-foreground" stroke={1.5} />
              <p className="text-sm font-medium">{tx('Keine Schichten an diesem Tag')}</p>
              <p className="text-xs text-muted-foreground">
                {tx('Wähle ein anderes Datum oder lege Schichten in der Schichtplanung an.')}
              </p>
              <Button variant="outline" onClick={() => handleStepChange(1)} className="mt-2">
                {tx('Datum neu wählen')}
              </Button>
            </div>
          ) : offeneSchichten.length === 0 ? (
            <div className="rounded-2xl border bg-card p-6 text-center space-y-3">
              <IconCheck size={40} className="mx-auto text-emerald-500" stroke={1.5} />
              <p className="text-sm font-medium text-foreground">
                {tx('Alle Schichten für diesen Tag wurden bearbeitet.')}
              </p>
              {savedIds.size > 0 && (
                <p className="text-xs text-muted-foreground">
                  {savedIds.size} {tx('Schichten aktualisiert')}
                </p>
              )}
              <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
                <Button onClick={handleReset} variant="outline">
                  {tx('Neuen Tag bearbeiten')}
                </Button>
                <a href="#/">
                  <Button>{tx('Zurück zum Dashboard')}</Button>
                </a>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Liste der offenen Schichten */}
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
                {offeneSchichten.length} {tx('offene Schichten')}
              </p>

              {offeneSchichten.map(schicht => {
                const isSelected = selectedSchicht?.record_id === schicht.record_id;
                return (
                  <div key={schicht.record_id} className="space-y-0">
                    {/* Schicht-Karte */}
                    <button
                      type="button"
                      onClick={() => handleSchichtSelect(schicht)}
                      className={`w-full text-left rounded-2xl border p-4 transition-colors ${
                        isSelected
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'bg-card hover:bg-secondary/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex-shrink-0 rounded-full bg-secondary p-2">
                            <IconUser size={16} className="text-muted-foreground" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-sm truncate">
                              {schicht.mitarbeiterName || tx('Unbekannter Mitarbeiter')}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              {resolveSchichttypLabel(schicht)}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${schichtStatusColor(schicht.fields.status?.key)}`}
                        >
                          {schicht.fields.status?.label ?? schicht.fields.status?.key ?? tx('Kein Status')}
                        </span>
                      </div>
                    </button>

                    {/* Mini-Formular — erscheint direkt unter dem gewählten Eintrag */}
                    {isSelected && (
                      <div className="mx-2 rounded-b-2xl border border-t-0 border-primary bg-card p-4 space-y-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-foreground">
                            {tx('Neuer Status')}
                            <span className="text-destructive ml-0.5">*</span>
                          </label>
                          <Select
                            value={selectedStatusKey}
                            onValueChange={setSelectedStatusKey}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder={tx('Status auswählen …')} />
                            </SelectTrigger>
                            <SelectContent>
                              {STATUS_OPTIONS.filter(o => o.key !== 'geplant').map(o => (
                                <SelectItem key={o.key} value={o.key}>
                                  <span className="flex items-center gap-2">
                                    <span
                                      className={`inline-block w-2 h-2 rounded-full border ${schichtStatusColor(o.key)}`}
                                    />
                                    {o.label}
                                  </span>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-foreground">
                            {tx('Notiz (optional)')}
                          </label>
                          <Textarea
                            value={notizen}
                            onChange={e => setNotizen(e.target.value)}
                            placeholder={tx('z. B. Vertretung durch wen, Grund der Abwesenheit …')}
                            rows={2}
                            className="text-sm resize-none"
                          />
                        </div>

                        {saveError && (
                          <p className="text-xs text-destructive flex items-center gap-1">
                            <IconAlertTriangle size={13} className="shrink-0" />
                            {saveError}
                          </p>
                        )}

                        <div className="flex flex-wrap gap-2">
                          <Button
                            onClick={handleSave}
                            disabled={saving || !selectedStatusKey || selectedStatusKey === 'none'}
                            className="flex-1 sm:flex-none"
                          >
                            {saving ? (
                              <span className="flex items-center gap-2">
                                <IconRefresh size={14} className="animate-spin shrink-0" />
                                {tx('Speichern …')}
                              </span>
                            ) : (
                              <span className="flex items-center gap-2">
                                <IconCheck size={14} className="shrink-0" />
                                {tx('Speichern')}
                              </span>
                            )}
                          </Button>
                          <Button
                            variant="outline"
                            onClick={() => {
                              setSelectedSchicht(null);
                              setSaveError(null);
                            }}
                          >
                            {tx('Abbrechen')}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Bereits bearbeitete Schichten (zusammengefasst) */}
              {savedIds.size > 0 && (
                <p className="text-xs text-muted-foreground pt-2">
                  <IconCheck size={12} className="inline shrink-0 mr-1 text-emerald-500" />
                  {savedIds.size} {tx('Schichten in dieser Sitzung aktualisiert')}
                </p>
              )}

              {/* Navigation: Dashboard */}
              <div className="pt-2 border-t">
                <a href="#/">
                  <Button variant="outline" size="sm">
                    {tx('Zurück zum Dashboard')}
                  </Button>
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </IntentWizardShell>
  );
}
