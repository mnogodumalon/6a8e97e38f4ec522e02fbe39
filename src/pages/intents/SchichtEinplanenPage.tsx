/**
 * Schicht Einplanen — 3-Schritt-Wizard.
 * Steps: 1) Datum wählen → 2) Mitarbeiter auswählen → 3) Schichttyp wählen & speichern.
 * Reads: mitarbeiter, schichttypen. Writes: schichtplanung (createSchichtplanungEntry).
 * Composes: IntentWizardShell, EntitySelectStep.
 */
import { useState } from 'react';
import { IntentWizardShell } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDashboardData } from '@/hooks/useDashboardData';
import { LivingAppsService, createRecordUrl } from '@/services/livingAppsService';
import { APP_IDS } from '@/types/app';
import type { Mitarbeiter, Schichttypen } from '@/types/app';
import { tx } from '@/i18n';
import {
  IconCalendar,
  IconUser,
  IconClock,
  IconCheck,
  IconAlertCircle,
} from '@tabler/icons-react';

export default function SchichtEinplanenPage() {
  const { mitarbeiter, schichttypen, loading, error, fetchAll } = useDashboardData();

  const [step, setStep] = useState(1);
  const [selectedDatum, setSelectedDatum] = useState('');
  const [selectedMitarbeiter, setSelectedMitarbeiter] = useState<Mitarbeiter | null>(null);
  const [selectedSchichttyp, setSelectedSchichttyp] = useState<Schichttypen | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSave = async () => {
    if (!selectedDatum || !selectedMitarbeiter || !selectedSchichttyp) return;
    setSaving(true);
    setSaveError(null);
    try {
      await LivingAppsService.createSchichtplanungEntry({
        datum: selectedDatum,
        mitarbeiter: createRecordUrl(APP_IDS.MITARBEITER, selectedMitarbeiter.record_id),
        schichttyp: createRecordUrl(APP_IDS.SCHICHTTYPEN, selectedSchichttyp.record_id),
        status: 'geplant',
      });
      await fetchAll();
      setDone(true);
    } catch {
      setSaveError(tx('Fehler beim Speichern. Bitte erneut versuchen.'));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setStep(1);
    setSelectedDatum('');
    setSelectedMitarbeiter(null);
    setSelectedSchichttyp(null);
    setSaveError(null);
    setDone(false);
  };

  const schichtfarbeMap: Record<string, string> = {
    gruen: 'bg-emerald-100 text-emerald-800',
    blau: 'bg-blue-100 text-blue-800',
    gelb: 'bg-yellow-100 text-yellow-800',
    orange: 'bg-orange-100 text-orange-800',
    rot: 'bg-red-100 text-red-800',
    grau: 'bg-gray-100 text-gray-700',
  };

  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border bg-card shadow-lg p-8 text-center space-y-6">
          <div className="flex justify-center">
            <div className="rounded-full bg-emerald-100 p-4">
              <IconCheck size={48} className="text-emerald-600" stroke={1.5} />
            </div>
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-semibold">{tx('Schicht erfolgreich geplant!')}</h2>
            <p className="text-sm text-muted-foreground">
              {selectedMitarbeiter
                ? `${selectedMitarbeiter.fields.vorname ?? ''} ${selectedMitarbeiter.fields.nachname ?? ''}`.trim()
                : ''}{' '}
              {tx('wurde eingeplant für')}{' '}
              <span className="font-medium">{selectedDatum}</span>
              {selectedSchichttyp?.fields.schichtname
                ? ` — ${selectedSchichttyp.fields.schichtname}`
                : ''}
              .
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button onClick={handleReset}>{tx('Weitere Schicht einplanen')}</Button>
            <Button variant="outline" asChild>
              <a href="#/">{tx('Zurück zum Dashboard')}</a>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <IntentWizardShell
      title={tx('Schicht einplanen')}
      subtitle={tx('Mitarbeiter in 3 Schritten für einen Tag einplanen')}
      steps={[
        { label: tx('Datum') },
        { label: tx('Mitarbeiter') },
        { label: tx('Schichttyp') },
      ]}
      currentStep={step}
      onStepChange={setStep}
      loading={loading}
      error={error}
      onRetry={fetchAll}
    >
      {/* Step 1: Datum wählen */}
      {step === 1 && (
        <div className="space-y-6">
          <div className="flex items-center gap-3 mb-2">
            <IconCalendar size={24} className="text-primary shrink-0" stroke={1.5} />
            <div>
              <h3 className="font-semibold text-base">{tx('Datum wählen')}</h3>
              <p className="text-sm text-muted-foreground">
                {tx('Für welchen Tag soll die Schicht eingeplant werden?')}
              </p>
            </div>
          </div>
          <div className="space-y-3">
            <label className="text-sm font-medium" htmlFor="datum-input">
              {tx('Datum')}
            </label>
            <Input
              id="datum-input"
              type="date"
              value={selectedDatum}
              onChange={(e) => setSelectedDatum(e.target.value)}
              className="max-w-xs"
            />
          </div>
          <div className="pt-2">
            <Button
              disabled={!selectedDatum}
              onClick={() => setStep(2)}
            >
              {tx('Weiter: Mitarbeiter wählen')}
            </Button>
          </div>
        </div>
      )}

      {/* Step 2: Mitarbeiter auswählen */}
      {step === 2 && (
        selectedDatum ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 mb-2">
              <IconUser size={24} className="text-primary shrink-0" stroke={1.5} />
              <div>
                <h3 className="font-semibold text-base">{tx('Mitarbeiter auswählen')}</h3>
                <p className="text-sm text-muted-foreground">
                  {tx('Wer soll am')} <span className="font-medium">{selectedDatum}</span> {tx('eingeplant werden?')}
                </p>
              </div>
            </div>
            <EntitySelectStep
              items={mitarbeiter.map((m) => ({
                id: m.record_id,
                title: `${m.fields.vorname ?? ''} ${m.fields.nachname ?? ''}`.trim() || m.record_id,
                subtitle: [m.fields.abteilung, m.fields.position].filter(Boolean).join(' · ') || undefined,
                status: m.fields.beschaeftigungsart
                  ? { key: m.fields.beschaeftigungsart.key, label: m.fields.beschaeftigungsart.label }
                  : undefined,
                icon: <IconUser size={20} className="text-primary" stroke={1.5} />,
              }))}
              onSelect={(id) => {
                const found = mitarbeiter.find((m) => m.record_id === id) ?? null;
                setSelectedMitarbeiter(found);
                if (found) setStep(3);
              }}
              searchPlaceholder={tx('Mitarbeiter suchen …')}
              emptyText={tx('Keine Mitarbeiter gefunden')}
            />
          </div>
        ) : (
          <div className="text-center py-12 space-y-3">
            <p className="text-sm text-muted-foreground">
              {tx('Dieser Schritt braucht ein Datum aus Schritt 1.')}
            </p>
            <Button variant="outline" onClick={() => setStep(1)}>
              {tx('Neu starten')}
            </Button>
          </div>
        )
      )}

      {/* Step 3: Schichttyp wählen und speichern */}
      {step === 3 && (
        selectedDatum && selectedMitarbeiter ? (
          <div className="space-y-6">
            <div className="flex items-center gap-3 mb-2">
              <IconClock size={24} className="text-primary shrink-0" stroke={1.5} />
              <div>
                <h3 className="font-semibold text-base">{tx('Schichttyp wählen')}</h3>
                <p className="text-sm text-muted-foreground">
                  {tx('Welche Schicht für')}{' '}
                  <span className="font-medium">
                    {`${selectedMitarbeiter.fields.vorname ?? ''} ${selectedMitarbeiter.fields.nachname ?? ''}`.trim()}
                  </span>{' '}
                  {tx('am')} <span className="font-medium">{selectedDatum}</span>?
                </p>
              </div>
            </div>

            {/* Schichttyp Auswahl als Kacheln */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {schichttypen.map((s) => {
                const isSelected = selectedSchichttyp?.record_id === s.record_id;
                const farbeKey = s.fields.schichtfarbe?.key ?? 'grau';
                const farbeClass = schichtfarbeMap[farbeKey] ?? schichtfarbeMap['grau'];
                return (
                  <button
                    key={s.record_id}
                    type="button"
                    onClick={() => setSelectedSchichttyp(s)}
                    className={[
                      'rounded-2xl border p-4 text-left transition-all space-y-2',
                      isSelected
                        ? 'border-primary ring-2 ring-primary bg-primary/5'
                        : 'border-border bg-card hover:border-primary/50',
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">
                        {s.fields.schichtname ?? tx('Unbenannte Schicht')}
                      </span>
                      {s.fields.schichtfarbe && (
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${farbeClass}`}>
                          {s.fields.schichtfarbe.label}
                        </span>
                      )}
                    </div>
                    {(s.fields.startzeit || s.fields.endzeit) && (
                      <p className="text-sm text-muted-foreground">
                        {[s.fields.startzeit, s.fields.endzeit].filter(Boolean).join(' – ')}
                      </p>
                    )}
                    {s.fields.bereich && (
                      <p className="text-xs text-muted-foreground">{s.fields.bereich}</p>
                    )}
                  </button>
                );
              })}
            </div>

            {schichttypen.length === 0 && (
              <div className="text-center py-8 text-sm text-muted-foreground">
                {tx('Keine Schichttypen vorhanden. Bitte zuerst Schichttypen anlegen.')}
              </div>
            )}

            {saveError && (
              <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                <IconAlertCircle size={16} className="shrink-0" />
                {saveError}
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              <Button
                disabled={!selectedSchichttyp || saving}
                onClick={handleSave}
              >
                {saving ? tx('Wird gespeichert …') : tx('Schicht einplanen')}
              </Button>
              <Button variant="outline" onClick={() => setStep(2)}>
                {tx('Zurück')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="text-center py-12 space-y-3">
            <p className="text-sm text-muted-foreground">
              {tx('Dieser Schritt braucht die Auswahl aus Schritt 1 und 2.')}
            </p>
            <Button variant="outline" onClick={() => setStep(1)}>
              {tx('Neu starten')}
            </Button>
          </div>
        )
      )}
    </IntentWizardShell>
  );
}
