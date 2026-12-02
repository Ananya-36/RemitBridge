import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  BadgeIndianRupee,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  FileSearch,
  Info,
  Undo2,
  Landmark,
  Moon,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiClientError } from './api';
import { AboutModal } from './components/AboutModal';
import { CompliancePassportCard } from './components/CompliancePassportCard';
import { DemoControlsPanel } from './components/DemoControlsPanel';
import { LedgerInspectorDrawer } from './components/LedgerInspectorDrawer';
import { RegulatorAuditView } from './components/RegulatorAuditView';
import { SendMoneyPanel } from './components/SendMoneyPanel';
import { TimelineStepper, type TimelineErrorBanner } from './components/TimelineStepper';
import {
  formatAedFromFils,
  formatCountdown,
  formatInrFromPaise,
  type CompliancePassport,
  type DemoProfile,
  type HealthStatus,
  type LedgerBlock,
  type LedgerEvent,
  type MetricsSummary,
  type OrgMSP,
  type PiiScanResult,
  type RemittanceRecord,
} from './types';

const ROLES: Array<{ msp: OrgMSP; label: string; short: string; badge: string }> = [
  { msp: 'SenderBankMSP', label: 'Sender Bank', short: 'Emirates Remit (UAE)', badge: 'Originator' },
  { msp: 'IndiaBankMSP', label: 'India Bank', short: 'BharatPay PSP (India)', badge: 'Beneficiary / NPCI' },
  { msp: 'FxProviderMSP', label: 'FX Provider', short: 'GulfRupee Desk', badge: 'Liquidity' },
  { msp: 'RegulatorObserverMSP', label: 'Regulator', short: 'Supervisory Node', badge: 'Read-Only' },
];

interface Toast {
  id: number;
  kind: 'success' | 'error' | 'info';
  title: string;
  message: string;
}

export function App() {
  const [dark, setDark] = useState(true);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [activeOrg, setActiveOrg] = useState<OrgMSP>('SenderBankMSP');
  const [showExplainer, setShowExplainer] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [profiles, setProfiles] = useState<DemoProfile[]>([]);
  const [remittances, setRemittances] = useState<RemittanceRecord[]>([]);
  const [metrics, setMetrics] = useState<MetricsSummary | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedPassport, setSelectedPassport] = useState<CompliancePassport | null>(null);

  const [auditData, setAuditData] = useState<{
    blocks: LedgerBlock[];
    events: LedgerEvent[];
    integrity: HealthStatus['integrity'];
    piiScan: PiiScanResult;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [inlineError, setInlineError] = useState<TimelineErrorBanner | null>(null);
  const [nowTick, setNowTick] = useState(Date.now());

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const pushToast = useCallback((kind: Toast['kind'], title: string, message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [{ id, kind, title, message }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6500);
  }, []);

  const refreshAll = useCallback(async (preferId?: string) => {
    try {
      const [h, prof, list, aud] = await Promise.all([
        api.getHealth(),
        api.getProfiles(),
        api.getRemittances(),
        api.getAudit(),
      ]);
      setHealth(h);
      setProfiles(prof.profiles);
      setRemittances(list.remittances);
      setMetrics(list.metrics);
      setAuditData(aud);
      setLoadError(null);

      setSelectedId((prev) => {
        if (preferId && list.remittances.some((r) => r.remittanceId === preferId)) {
          return preferId;
        }
        if (prev && list.remittances.some((r) => r.remittanceId === prev)) {
          return prev;
        }
        return list.remittances[0]?.remittanceId ?? null;
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to reach RemitBridge backend');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // SSE live updates
  useEffect(() => {
    const es = new EventSource('/api/events');
    es.addEventListener('state-updated', () => {
      refreshAll();
    });
    es.addEventListener('ledger-event', () => {
      refreshAll();
    });
    return () => es.close();
  }, [refreshAll]);

  const selectedRemittance = useMemo(
    () => remittances.find((r) => r.remittanceId === selectedId) ?? null,
    [remittances, selectedId],
  );

  useEffect(() => {
    if (!selectedId) {
      setSelectedPassport(null);
      return;
    }
    api
      .getRemittance(selectedId)
      .then((res) => setSelectedPassport(res.passport))
      .catch(() => setSelectedPassport(null));
  }, [selectedId, remittances]);

  const runAction = async (
    label: string,
    fn: () => Promise<unknown>,
    onSuccess?: (res: any) => void,
  ) => {
    setBusy(label);
    try {
      const res = await fn();
      setInlineError(null);
      await refreshAll();
      if (onSuccess) onSuccess(res);
    } catch (err) {
      if (err instanceof ApiClientError) {
        pushToast('error', err.code, err.message);
        if (selectedId) {
          setInlineError({
            remittanceId: selectedId,
            code: err.code,
            message: err.message,
            attemptedAction: label,
            callerOrg: activeOrg,
            timestamp: Date.now(),
          });
        }
      } else {
        pushToast('error', 'ERROR', err instanceof Error ? err.message : 'Action failed');
      }
    } finally {
      setBusy(null);
    }
  };

  // Demo Control handlers
  const handleIllegalSettlement = async () => {
    setBusy('illegal-settlement');
    const target =
      remittances.find((r) => r.state === 'INITIATED' || r.state === 'COMPLIANCE_CLEARED') ??
      selectedRemittance;
    try {
      await api.demoIllegalSettlement(target?.remittanceId);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const targetId = target?.remittanceId ?? remittances[0]?.remittanceId ?? 'REM-SEED-1002';
        await refreshAll(targetId);
        setSelectedId(targetId);
        setInlineError({
          remittanceId: targetId,
          code: err.code,
          message: err.message,
          attemptedAction: 'SettleRemittance (skipping prerequisites)',
          callerOrg: 'IndiaBankMSP',
          timestamp: Date.now(),
        });
        pushToast('error', `Rejected: ${err.code}`, err.message);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleExpirePassport = () =>
    runAction('expire-passport', () => api.demoExpirePassport(), (res) => {
      pushToast(
        'info',
        'Clock Advanced (+25h)',
        `Expired passports: ${res.expiredPassports.join(', ') || 'none'}. Reuse attempts will fail with ERR_PASSPORT_EXPIRED.`,
      );
    });

  const handleHappyPath = () =>
    runAction('happy-path', () => api.demoHappyPath(), (res) => {
      setSelectedId(res.remittance.remittanceId);
      pushToast(
        'success',
        'Happy Path Completed',
        `${res.remittance.remittanceId} reached CREDITED in 7 enforced steps.`,
      );
    });

  const handleReusePassport = () =>
    runAction('reuse-passport', () => api.demoReusePassport(), (res) => {
      setSelectedId(res.remittance.remittanceId);
      pushToast(
        'success',
        'Compliance Passport Reused',
        `${res.remittance.remittanceId} skipped re-screening via ${res.reusedPassportId} (4 checks and an assumed 14s saved).`,
      );
    });

  const handleFailRefund = () =>
    runAction('fail-refund', () => api.demoFailAndRefund(), (res) => {
      setSelectedId(res.remittance.remittanceId);
      pushToast(
        'info',
        'Rejected & Refunded',
        `${res.remittance.remittanceId} failed NPCI validation and transitioned REJECTED → REFUNDED.`,
      );
    });

  const handleTamper = () =>
    runAction('tamper', () => api.demoTamper(), (res) => {
      pushToast(
        'error',
        'Block Tamper Detected!',
        res.integrity.reason ?? `Broken at block #${res.integrity.brokenAtBlock}`,
      );
    });

  const handleRestoreIntegrity = () =>
    runAction('restore-integrity', () => api.demoRestoreIntegrity(), (res) => {
      pushToast(
        'success',
        'Integrity Restored',
        `Restored ${res.restoredBlocks} block(s). The hash chain verifies again.`,
      );
    });

  const handleReset = () =>
    runAction('reset', () => api.demoReset(), () => {
      setInlineError(null);
      pushToast('success', 'Demo Reset', 'Restored clean seeded ledger state and valid hash chain.');
    });

  const ledgerNow = nowTick + (health?.clockOffsetMs ?? 0);
  const isClosed = selectedRemittance
    ? selectedRemittance.state === 'CREDITED' || selectedRemittance.state === 'REFUNDED'
    : false;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors">
      {/* Permanent Honesty Banner */}
      <div
        className={`px-4 py-2 text-center text-xs font-semibold tracking-wide flex flex-wrap items-center justify-center gap-2 ${
          health?.ledgerMode === 'drunix' && health?.drunixConnected
            ? 'bg-emerald-600 text-white'
            : 'bg-amber-400 text-slate-950 dark:bg-amber-500/95 dark:text-slate-950'
        }`}
      >
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        <span>
          {health?.bannerText ??
            'SIMULATION MODE - ledger engine mimics Drunix semantics; not a live Drunix network'}
        </span>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-600 to-emerald-500 flex items-center justify-center text-white font-bold shadow-sm">
              RB
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight">RemitBridge</h1>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  UAE → India
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Cross-Border Coordination Layer designed for NPCI Drunix
              </p>
            </div>
          </div>

          {/* Role Switcher */}
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
            {ROLES.map((r) => (
              <button
                key={r.msp}
                onClick={() => setActiveOrg(r.msp)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeOrg === r.msp
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setInspectorOpen(true)}
              disabled={!selectedId}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              <FileSearch className="h-3.5 w-3.5 text-indigo-500" />
              <span>Ledger Inspector</span>
            </button>
            <button
              onClick={() => setAboutOpen(true)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Info className="h-3.5 w-3.5 text-indigo-500" />
              <span>About</span>
            </button>
            <button
              onClick={() => setDark((d) => !d)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle color theme"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Toasts */}
      <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-xl border p-3.5 shadow-xl text-xs backdrop-blur-md ${
              t.kind === 'error'
                ? 'border-rose-400 bg-rose-950/95 text-rose-100'
                : t.kind === 'success'
                  ? 'border-emerald-400 bg-emerald-950/95 text-emerald-100'
                  : 'border-indigo-400 bg-slate-900/95 text-slate-100'
            }`}
          >
            <div className="font-bold font-mono">{t.title}</div>
            <div className="mt-0.5 opacity-90">{t.message}</div>
          </div>
        ))}
      </div>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-5">
        {loadError && (
          <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-700 dark:text-rose-300 flex items-center justify-between">
            <span>Backend error: {loadError}</span>
            <button
              onClick={() => refreshAll()}
              className="rounded-lg bg-rose-600 text-white px-3 py-1 text-xs font-semibold"
            >
              Retry
            </button>
          </div>
        )}

        {/* Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Ledger Commit Time (simulated)</span>
              <Clock className="h-4 w-4 text-sky-500" />
            </div>
            <div className="mt-1 text-xl font-bold font-mono">
              {metrics ? `${Math.max(1, metrics.avgTimeToCreditMs)} ms` : '—'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Avg over {metrics?.creditedCount ?? 0} credited transfers · in-memory engine, excludes real bank latency
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Compliance Checks Avoided</span>
              <Sparkles className="h-4 w-4 text-indigo-500" />
            </div>
            <div className="mt-1 text-xl font-bold font-mono text-indigo-600 dark:text-indigo-400">
              {metrics?.checksAvoided ?? 0} checks
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {metrics?.secondsSaved ?? 0}s KYC/AML time saved via Passports (assumed value)
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>On-Chain Events</span>
              <Activity className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-1 text-xl font-bold font-mono">
              {metrics?.onChainEvents ?? 0}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Across {health?.blockHeight ?? 0} committed blocks
            </div>
          </div>

          <div
            className={`rounded-2xl border p-4 ${
              health?.integrity.valid !== false
                ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                : 'border-rose-400 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Ledger Hash Integrity</span>
              {health?.integrity.valid !== false ? (
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-rose-500" />
              )}
            </div>
            <div
              className={`mt-1 text-xl font-bold font-mono ${
                health?.integrity.valid !== false
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {health?.integrity.valid !== false ? 'VERIFIED' : 'TAMPERED'}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 truncate">
              {health?.integrity.valid === false
                ? health.integrity.reason
                : `Tip: ${health?.integrity.latestBlockHash.slice(0, 14) ?? '—'}...`}
            </div>
          </div>
        </div>

        {/* Why a Shared Ledger? + Before/After */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <button
            onClick={() => setShowExplainer((v) => !v)}
            className="w-full flex items-center justify-between text-left cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="h-4 w-4 text-indigo-500" />
              <span className="text-sm font-bold">
                Why a shared permissioned ledger? (Traditional Multi-Hop vs RemitBridge on Drunix)
              </span>
            </div>
            {showExplainer ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {showExplainer && (
            <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3 border border-slate-200 dark:border-slate-800">
                <div className="font-bold text-rose-600 dark:text-rose-400 mb-1">
                  Before: Fragmented 4-Hop Correspondent Messaging
                </div>
                <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                  <li>Each bank re-runs KYC/AML checks & holds opaque bilateral state.</li>
                  <li>Settlement can occur out-of-order or without valid FX locks, causing costly reversals.</li>
                  <li>Regulator audits require manual multi-bank CSV reconciliation.</li>
                </ul>
              </div>
              <div className="rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 p-3 border border-indigo-200 dark:border-indigo-900">
                <div className="font-bold text-emerald-600 dark:text-emerald-400 mb-1">
                  After: RemitBridge Coordination Layer on Drunix
                </div>
                <ul className="space-y-1 text-slate-700 dark:text-slate-200 list-disc pl-4">
                  <li>One deterministic 7-state machine enforced by chaincode rules (Go contract, mirrored by this demo engine) — invalid jumps fail atomically.</li>
                  <li>Zero-PII Ed25519 Compliance Passports reused across transfers; raw PII stays in org-scoped private data collections (KeyDB transient store on Drunix).</li>
                  <li>Read-only Regulator node verifies full audit trail & zero PII leakage in real time.</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Tamper demo banner with restore */}
        {health?.integrity.valid === false && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="text-xs text-rose-800 dark:text-rose-200">
              <div className="font-bold">Demo: tamper detection is active</div>
              <div className="mt-0.5">
                A block was modified on purpose to show that the hash chain catches edits
                {health.integrity.brokenAtBlock !== undefined
                  ? ` (broken at block #${health.integrity.brokenAtBlock})`
                  : ''}
                . This is not an application error.
              </div>
            </div>
            <button
              disabled={Boolean(busy)}
              onClick={handleRestoreIntegrity}
              className="rounded-lg bg-rose-600 hover:bg-rose-500 text-white px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Restore integrity
            </button>
          </div>
        )}

        {/* Demo Controls */}
        <DemoControlsPanel
          busy={busy}
          onIllegalSettlement={handleIllegalSettlement}
          onExpirePassport={handleExpirePassport}
          onHappyPath={handleHappyPath}
          onReusePassport={handleReusePassport}
          onFailRefund={handleFailRefund}
          onTamper={handleTamper}
          onReset={handleReset}
        />

        {/* Regulator View vs Operational Workspace */}
        {activeOrg === 'RegulatorObserverMSP' ? (
          <RegulatorAuditView
            blocks={auditData?.blocks ?? []}
            events={auditData?.events ?? []}
            integrity={auditData?.integrity ?? null}
            piiScan={auditData?.piiScan ?? null}
            onRefreshAudit={() => refreshAll()}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Column: Remittances Queue + Send Money */}
            <div className="lg:col-span-5 space-y-5">
              <SendMoneyPanel
                profiles={profiles}
                activeOrg={activeOrg}
                onCreated={(id, txId, blockNum) => {
                  setSelectedId(id);
                  pushToast('success', 'Initiated', `${id} committed at Block #${blockNum} (${txId})`);
                }}
                onErrorToast={(title, msg) => pushToast('error', title, msg)}
              />

              {/* Remittance List */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Corridor Remittances ({remittances.length})
                  </h3>
                  <span className="text-[11px] font-mono text-slate-400">Click to inspect</span>
                </div>

                {loading ? (
                  <div className="py-8 text-center text-xs text-slate-500">Loading ledger...</div>
                ) : remittances.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    No remittances on ledger. Initiate a transfer or reset demo.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {remittances.map((r) => {
                      const active = r.remittanceId === selectedId;
                      return (
                        <button
                          key={r.remittanceId}
                          onClick={() => setSelectedId(r.remittanceId)}
                          className={`w-full text-left rounded-xl border p-3 transition cursor-pointer ${
                            active
                              ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                              : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold">{r.remittanceId}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                r.state === 'CREDITED'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                                  : r.state === 'REJECTED'
                                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                                    : r.state === 'REFUNDED'
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                                      : 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300'
                              }`}
                            >
                              {r.state}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between text-xs">
                            <span className="font-mono text-slate-600 dark:text-slate-300">
                              {formatAedFromFils(r.amountFils)} → {formatInrFromPaise(r.payoutPaise)}
                            </span>
                            {r.complianceMode === 'PASSPORT_REUSED' && (
                              <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                                ★ PASSPORT REUSED
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Role Action Console + Timeline + Passport */}
            <div className="lg:col-span-7 space-y-5">
              {selectedRemittance && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-bold font-mono">
                          {selectedRemittance.remittanceId}
                        </h2>
                        <button
                          onClick={() => setInspectorOpen(true)}
                          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect JSON & PDC
                        </button>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                        {formatAedFromFils(selectedRemittance.amountFils)} (Fee{' '}
                        {formatAedFromFils(selectedRemittance.feeFils)}) →{' '}
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {formatInrFromPaise(selectedRemittance.payoutPaise)}
                        </span>{' '}
                        @ {(selectedRemittance.fxRateScaled / 10000).toFixed(4)}
                      </p>
                    </div>
                    {selectedRemittance.fxLockExpiresAt && (
                      <div className="rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs font-mono">
                        {selectedRemittance.state === 'FX_LOCKED' ||
                        selectedRemittance.state === 'FUNDS_IN_TRANSIT' ? (
                          <>
                            FX Lock TTL:{' '}
                            <span className="font-bold">
                              {formatCountdown(selectedRemittance.fxLockExpiresAt, ledgerNow)}
                            </span>
                          </>
                        ) : selectedRemittance.state === 'SETTLED' ||
                          selectedRemittance.state === 'CREDITED' ? (
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            FX rate locked and used
                          </span>
                        ) : (
                          <span className="font-bold text-slate-500 dark:text-slate-400">
                            FX lock released
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Role-specific Console Actions */}
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <span className="text-xs font-bold flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                        {activeOrg === 'IndiaBankMSP' ? (
                          <Landmark className="h-4 w-4 text-emerald-500" />
                        ) : activeOrg === 'FxProviderMSP' ? (
                          <BadgeIndianRupee className="h-4 w-4 text-amber-500" />
                        ) : (
                          <Building2 className="h-4 w-4 text-indigo-500" />
                        )}
                        {ROLES.find((r) => r.msp === activeOrg)?.label} Console ({activeOrg})
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {activeOrg === 'IndiaBankMSP'
                          ? 'NpciAdapter [SIMULATED]'
                          : activeOrg === 'FxProviderMSP'
                            ? 'FxAdapter [SIMULATED]'
                            : 'ComplianceAdapter [SIMULATED]'}
                      </span>
                    </div>

                    {isClosed && (
                      <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>
                          {selectedRemittance.state === 'CREDITED'
                            ? 'Completed: beneficiary credited. No further actions are possible on this remittance.'
                            : 'Closed: sender refunded. No further actions are possible on this remittance.'}
                        </span>
                      </div>
                    )}
                    <div className={isClosed ? 'hidden' : 'flex flex-wrap gap-2'}>
                      {activeOrg === 'SenderBankMSP' && (
                        <>
                          <button
                            disabled={Boolean(busy)}
                            onClick={() =>
                              runAction('SubmitComplianceAttestation', () =>
                                api.attest(selectedRemittance.remittanceId, activeOrg),
                              )
                            }
                            className="rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            1. Submit Compliance Passport
                          </button>
                          <button
                            disabled={Boolean(busy)}
                            onClick={() =>
                              runAction('MarkFundsInTransit', () =>
                                api.markInTransit(selectedRemittance.remittanceId, activeOrg),
                              )
                            }
                            className="rounded-lg bg-sky-600 hover:bg-sky-500 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            4. Mark Funds In Transit
                          </button>
                          <button
                            disabled={Boolean(busy)}
                            onClick={() =>
                              runAction('RefundRemittance', () =>
                                api.refund(selectedRemittance.remittanceId, activeOrg),
                              )
                            }
                            className="rounded-lg border border-amber-400 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 px-3 py-1.5 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Refund Sender
                          </button>
                        </>
                      )}

                      {activeOrg === 'IndiaBankMSP' && (
                        <>
                          <button
                            disabled={Boolean(busy)}
                            onClick={() =>
                              runAction('ValidateBeneficiary', () =>
                                api.validateBeneficiary(selectedRemittance.remittanceId, activeOrg),
                              )
                            }
                            className="rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            2. Validate Beneficiary [NPCI SIM]
                          </button>
                          <button
                            disabled={Boolean(busy)}
                            onClick={() =>
                              runAction('SettleRemittance', () =>
                                api.settle(selectedRemittance.remittanceId, activeOrg),
                              )
                            }
                            className="rounded-lg bg-sky-600 hover:bg-sky-500 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            5. Settle Corridor
                          </button>
                          <button
                            disabled={Boolean(busy)}
                            onClick={() =>
                              runAction('CreditBeneficiary', () =>
                                api.credit(selectedRemittance.remittanceId, activeOrg),
                              )
                            }
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            6. Approve Credit [NPCI SIM]
                          </button>
                          <button
                            disabled={Boolean(busy)}
                            onClick={() =>
                              runAction('RaiseDispute', () =>
                                api.dispute(
                                  selectedRemittance.remittanceId,
                                  activeOrg,
                                  'Domestic rail reconciliation hold',
                                ),
                              )
                            }
                            className="rounded-lg border border-amber-400 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Raise Dispute
                          </button>
                        </>
                      )}

                      {activeOrg === 'FxProviderMSP' && (
                        <button
                          disabled={Boolean(busy)}
                          onClick={() =>
                            runAction('LockFXRate', () =>
                              api.lockFx(selectedRemittance.remittanceId, activeOrg),
                            )
                          }
                          className="rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          3. Lock FX Rate [FxAdapter SIM]
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <TimelineStepper
                remittance={selectedRemittance}
                inlineError={inlineError}
                onClearError={() => setInlineError(null)}
              />

              <CompliancePassportCard
                passport={selectedPassport}
                remittance={selectedRemittance}
                clockOffsetMs={health?.clockOffsetMs ?? 0}
              />
            </div>
          </div>
        )}
      </main>

      <LedgerInspectorDrawer
        remittanceId={selectedId}
        initialOrg={activeOrg}
        open={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
      />
    </div>
  );
}
export default App;
