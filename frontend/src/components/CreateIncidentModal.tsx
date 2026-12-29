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
        className="inline-flex items-center gap-1.5 rounded border border-[#E7A93B]/60 bg-[#E7A93B] px-3 py-1.5 text-xs font-semibold text-[#090D13] transition-colors hover:bg-[#F7D794]"
      >
        <Plus className="h-3.5 w-3.5" />
        <span>{buttonLabel}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#090D13]/85 p-4">
          <div className="w-full max-w-md rounded border border-[#334457] bg-[#141C26] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#253241] pb-3">
              <div>
                <h3 className="font-display text-sm font-semibold text-[#EDF2F7]">
                  Create Incident Record
                </h3>
                <p className="text-[11px] text-[#8998A9]">
                  Coordinates must use WGS 84 (EPSG:4326)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-[#8998A9] hover:text-[#EDF2F7]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-3 rounded border border-[#EF6262]/40 bg-[#331216] px-3 py-2 text-xs text-[#FBCACA]">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                  Title
                </label>
                <input
                  required
                  minLength={3}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Thermal cluster near Pithampur"
                  className="w-full rounded border border-[#253241] bg-[#090D13] px-3 py-2 text-[#EDF2F7] placeholder:text-[#8998A9]/60 focus:border-[#E7A93B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Operator ID (Dev Mode)
                  </label>
                  <input
                    value={operatorId}
                    onChange={(e) => setOperatorId(e.target.value)}
                    placeholder="e.g. op-sharma"
                    className="w-full rounded border border-[#253241] bg-[#090D13] px-3 py-2 text-[#EDF2F7] placeholder:text-[#8998A9]/60 focus:border-[#E7A93B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Evidence Links
                  </label>
                  <div className="rounded border border-[#253241] bg-[#101720] px-3 py-2 font-mono text-[#EDF2F7]">
                    {initialEvidenceLinks.length} selected
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                  Description / Assessment Notes
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional operator assessment..."
                  className="w-full rounded border border-[#253241] bg-[#090D13] px-3 py-2 text-[#EDF2F7] placeholder:text-[#8998A9]/60 focus:border-[#E7A93B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Latitude (-90..90)
                  </label>
                  <input
                    required
                    type="number"
                    step="any"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    className="w-full rounded border border-[#253241] bg-[#090D13] px-3 py-2 font-mono text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Longitude (-180..180)
                  </label>
                  <input
                    required
                    type="number"
                    step="any"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    className="w-full rounded border border-[#253241] bg-[#090D13] px-3 py-2 font-mono text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
                    Severity
                  </label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                    className="w-full rounded border border-[#253241] bg-[#090D13] px-3 py-2 text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#8998A9]">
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
                    className="w-full rounded border border-[#253241] bg-[#090D13] px-3 py-2 font-mono text-[#EDF2F7] focus:border-[#E7A93B] focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 rounded border border-[#253241] bg-[#101720] px-3 py-2 text-[#EDF2F7]">
                <input
                  type="checkbox"
                  checked={isSimulated}
                  onChange={(e) => setIsSimulated(e.target.checked)}
                  className="rounded border-[#334457] bg-[#090D13] accent-[#E7A93B]"
                />
                <span>Mark as simulated / demonstration record</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded border border-[#334457] bg-[#17212D] px-3 py-1.5 text-[#EDF2F7] hover:border-[#8998A9]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded bg-[#E7A93B] px-3 py-1.5 font-semibold text-[#090D13] hover:bg-[#F7D794] disabled:opacity-50"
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
