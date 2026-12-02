import { X } from 'lucide-react';

type Status = 'REAL' | 'SIMULATED' | 'NOT CONNECTED';

const ROWS: Array<{ part: string; status: Status; note: string }> = [
  {
    part: 'State machine, org permissions, integer money math, Ed25519 passport checks',
    status: 'REAL',
    note: 'Implemented in the Go chaincode (/chaincode) and mirrored in the TypeScript engine (/engine). Both are checked against the same shared test vectors.',
  },
  {
    part: 'Hash-chained ledger, tamper detection, org-scoped private data, PII scan',
    status: 'SIMULATED',
    note: 'Provided by an in-memory TypeScript ledger engine that mimics Drunix behaviour. It is not a distributed network.',
  },
  {
    part: 'FX quotes, NPCI beneficiary validation, KYC/AML screening, bank rails',
    status: 'SIMULATED',
    note: 'Adapter stubs. No real bank, NPCI or FX provider is contacted. Time and check savings shown for passport reuse use assumed values.',
  },
  {
    part: 'Live Drunix network (Lite/Committing peers, validation service, YugabyteDB, KeyDB)',
    status: 'NOT CONNECTED',
    note: 'The Go chaincode is written for Drunix, but this demo has not been deployed to a running Drunix network. See docs/drunix-deployment.md.',
  },
];

const STYLE: Record<Status, string> = {
  REAL: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
  SIMULATED: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  'NOT CONNECTED': 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300',
};

export function AboutModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="about-title" className="text-base font-bold">
              About this prototype
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              What is real, what is simulated, and what is not connected.
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          {ROWS.map((row) => (
            <div
              key={row.part}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-100">{row.part}</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${STYLE[row.status]}`}>
                  {row.status}
                </span>
              </div>
              <p className="mt-1 text-slate-600 dark:text-slate-300">{row.note}</p>
            </div>
          ))}
        </div>

        <p className="mt-4 text-[11px] text-slate-500 dark:text-slate-400">
          Timings in this demo come from an in-memory engine and exclude real bank or partner
          latency. Comparisons with traditional corridors are illustrative, not measured.
        </p>
      </div>
    </div>
  );
}
