import { useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import type {
  IncidentCreatePayload,
  IncidentEvidenceLinkCreate,
  SeverityLevel,
} from '../types/amber';

interface CreateIncidentModalProps {
  onCreate: (payload: IncidentCreatePayload) => Promise<void>;
  initialEvidenceLinks?: IncidentEvidenceLinkCreate[];
  buttonLabel?: string;
}

export function CreateIncidentModal({
  onCreate,
  initialEvidenceLinks = [],
  buttonLabel = 'Log Incident',
}: CreateIncidentModalProps) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [operatorId, setOperatorId] = useState('');
  const [latitude, setLatitude] = useState('22.7196');
  const [longitude, setLongitude] = useState('75.8577');
  const [severity, setSeverity] = useState<SeverityLevel>('medium');
  const [confidence, setConfidence] = useState('0.70');
  const [isSimulated, setIsSimulated] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (initialEvidenceLinks.length > 0 && !operatorId.trim()) {
      setFormError('Operator ID is required when linking evidence records.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreate({
        title: title.trim(),
        description: description.trim() || undefined,
        operator_id: operatorId.trim() || undefined,
        latitude: Number(latitude),
        longitude: Number(longitude),
        severity,
        confidence: Number(confidence),
        evidence_links: initialEvidenceLinks.length > 0 ? initialEvidenceLinks : undefined,
        is_simulated: isSimulated,
        supporting_evidence: { created_via: 'operator_dashboard' },
      });
      setTitle('');
      setDescription('');
      setOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create incident');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-sheen btn-solar inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-[translate,scale,box-shadow,filter] duration-300 ease-out-expo hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
      >
        <Plus aria-hidden="true" className="h-3.5 w-3.5" />
        <span>{buttonLabel}</span>
      </button>

      {open && (
        <div
          role="presentation"
          className="fixed inset-0 z-[1000] flex items-center justify-center overflow-y-auto bg-[#0b0512]/80 p-4 backdrop-blur-md"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-incident-title"
            className="dashboard-page-enter relative my-auto w-full max-w-md overflow-hidden rounded-2xl border border-line-strong/70 bg-[linear-gradient(180deg,#2a1639_0%,#1c0e2b_55%,#170b24_100%)] p-5 shadow-[0_44px_110px_-30px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,241,226,0.08)] sm:p-6"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-coral/70 to-transparent"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-coral/10 blur-3xl"
            />

            <div className="relative mb-4 flex items-start justify-between gap-3 border-b border-line/60 pb-3.5">
              <div>
                <h3
                  id="create-incident-title"
                  className="font-display text-lg font-semibold tracking-[-0.015em] text-ink"
                >
                  Create Incident Record
                </h3>
                <p className="mt-0.5 text-[11px] text-ink-faint">
                  Coordinates must use WGS 84 (EPSG:4326)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line/70 bg-white/[0.03] text-ink-muted transition-[background-color,border-color,color,rotate] duration-300 hover:rotate-90 hover:border-sun/40 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
                aria-label="Close modal"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="relative mb-3 rounded-xl border border-crimson/40 bg-crimson/10 px-3 py-2 text-xs text-[#ffd0d5]"
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="relative space-y-3.5 text-xs">
              <div>
                <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                  Title
                </label>
                <input
                  required
                  minLength={3}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Thermal cluster near Pithampur"
                  className="w-full"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
                <div>
                  <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                    Operator ID (Dev Mode)
                  </label>
                  <input
                    value={operatorId}
                    onChange={(e) => setOperatorId(e.target.value)}
                    placeholder="e.g. op-sharma"
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                    Evidence Links
                  </label>
                  <div className="rounded-xl border border-line/70 bg-[#170c24]/70 px-3 py-2 font-mono text-ink">
                    {initialEvidenceLinks.length} selected
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                  Description / Assessment Notes
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional operator assessment..."
                  className="w-full"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
                <div>
                  <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                    Latitude (-90..90)
                  </label>
                  <input
                    required
                    type="number"
                    step="any"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    className="w-full font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                    Longitude (-180..180)
                  </label>
                  <input
                    required
                    type="number"
                    step="any"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    className="w-full font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
                <div>
                  <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                    Severity
                  </label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                    className="w-full"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                    Confidence (0..1)
                  </label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    value={confidence}
                    onChange={(e) => setConfidence(e.target.value)}
                    className="w-full font-mono tabular-nums"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-line/70 bg-[#170c24]/70 px-3 py-2.5 text-ink transition-colors duration-200 hover:border-line-strong">
                <input
                  type="checkbox"
                  checked={isSimulated}
                  onChange={(e) => setIsSimulated(e.target.checked)}
                  className="rounded border-line-strong bg-[#121110]"
                />
                <span>Mark as simulated / demonstration record</span>
              </label>

              <div className="flex justify-end gap-2 pt-1.5">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="inline-flex h-9 cursor-pointer items-center rounded-full border border-transparent px-4 text-xs font-medium text-ink-muted transition-[background-color,color] duration-300 ease-out-expo hover:bg-white/[0.06] hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-sheen btn-solar inline-flex h-9 cursor-pointer items-center rounded-full border px-4 text-xs font-semibold transition-[translate,scale,box-shadow,filter] duration-300 ease-out-expo hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Create Incident'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
