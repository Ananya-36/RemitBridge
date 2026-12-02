import { Eye, EyeOff, Lock, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import type { InspectorResponse, OrgMSP } from '../types';

const ORGS: OrgMSP[] = [
  'SenderBankMSP',
  'IndiaBankMSP',
  'FxProviderMSP',
  'RegulatorObserverMSP',
];

export function LedgerInspectorDrawer({
  remittanceId,
  initialOrg,
  open,
  onClose,
}: {
  remittanceId: string | null;
  initialOrg: OrgMSP;
  open: boolean;
  onClose: () => void;
}) {
  const [viewerOrg, setViewerOrg] = useState<OrgMSP>(initialOrg);
  const [data, setData] = useState<InspectorResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setViewerOrg(initialOrg);
  }, [initialOrg]);

  useEffect(() => {
    if (!open || !remittanceId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getInspector(remittanceId, viewerOrg)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load inspector');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, remittanceId, viewerOrg]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
      <div className="w-full max-w-2xl h-full overflow-y-auto bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4 mb-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Ledger Inspector
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Public world state vs org-scoped Private Data Collections (KeyDB transient store model)
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close Ledger Inspector"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
            Inspect Visibility As Org
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {ORGS.map((org) => (
              <button
                key={org}
                onClick={() => setViewerOrg(org)}
                className={`rounded-lg px-2.5 py-2 text-xs font-mono font-semibold border transition ${
                  viewerOrg === org
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900'
                }`}
              >
                {org.replace('MSP', '')}
              </button>
            ))}
          </div>
        </div>

        {loading && (
          <div className="py-12 text-center text-sm text-slate-500">Loading ledger state...</div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {data && !loading && (
          <div className="space-y-5">
            {/* Integrity Verification */}
            <div
              className={`rounded-xl border p-4 ${
                data.integrity.valid
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
                  : 'border-rose-400 dark:border-rose-700 bg-rose-50/80 dark:bg-rose-950/40'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm">
                {data.integrity.valid ? (
                  <>
                    <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-800 dark:text-emerald-300">
                      Block Hash-Chain Verified ({data.integrity.checkedBlocks} blocks intact)
                    </span>
                  </>
                ) : (
                  <>
                    <ShieldAlert className="h-5 w-5 text-rose-600 dark:text-rose-400" />
                    <span className="text-rose-800 dark:text-rose-300">
                      HASH-CHAIN TAMPER DETECTED at Block #{data.integrity.brokenAtBlock}
                    </span>
                  </>
                )}
              </div>
              {data.integrity.reason && (
                <p className="text-xs font-mono text-rose-700 dark:text-rose-300 mt-1">
                  {data.integrity.reason}
                </p>
              )}
              <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400 mt-1 truncate">
                Tip Block Hash: {data.integrity.latestBlockHash}
              </div>
            </div>

            {/* Private Data Collections */}
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5" />
                Private Data Collections Visible to {data.viewerOrg}
              </h3>
              <div className="space-y-2.5">
                {data.privateView.visibleCollections.map((col) => (
                  <div
                    key={col.collection}
                    className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-3"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 dark:text-emerald-300 mb-1.5">
                      <span className="flex items-center gap-1.5 font-mono">
                        <Eye className="h-3.5 w-3.5" />
                        {col.collection}
                      </span>
                      <span className="text-[11px] font-mono">sha256:{col.dataHash.slice(0, 12)}...</span>
                    </div>
                    <pre className="text-[11px] font-mono overflow-x-auto text-slate-800 dark:text-slate-200 bg-white/80 dark:bg-slate-900/80 rounded-lg p-2.5">
                      {JSON.stringify(col.payload, null, 2)}
                    </pre>
                  </div>
                ))}

                {data.privateView.redactedCollections.map((red) => (
                  <div
                    key={red.collection}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/70 p-3 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                      <EyeOff className="h-4 w-4 text-slate-400 shrink-0" />
                      <div>
                        <div className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {red.collection} — REDACTED
                        </div>
                        <div className="text-[11px]">{red.reason}</div>
                      </div>
                    </div>
                    {red.dataHash && (
                      <span className="text-[11px] font-mono text-slate-400">
                        hash:{red.dataHash.slice(0, 10)}...
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Public World State JSON */}
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                Public Shared Ledger JSON (Zero PII)
              </h3>
              <pre className="text-[11px] font-mono overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-emerald-300 p-4 max-h-80">
                {JSON.stringify(data.publicRecord, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
