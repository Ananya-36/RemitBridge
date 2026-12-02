import type {
  DemoProfile,
  FxQuote,
  HealthStatus,
  InspectorResponse,
  LedgerBlock,
  LedgerEvent,
  MetricsSummary,
  OrgMSP,
  PiiScanResult,
  RemittanceRecord,
  CompliancePassport,
} from './types';

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, opts?: RequestInit & { org?: OrgMSP }): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opts?.org ? { 'x-org-msp': opts.org } : {}),
  };
  const res = await fetch(path, {
    ...opts,
    headers: { ...headers, ...(opts?.headers as Record<string, string> | undefined) },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new ApiClientError(
      data?.code ?? 'ERR_HTTP',
      data?.message ?? `Request failed (${res.status})`,
      res.status,
    );
  }
  return data as T;
}

export const api = {
  getHealth: () => request<HealthStatus>('/api/health'),
  getProfiles: () => request<{ profiles: DemoProfile[] }>('/api/profiles'),
  getRemittances: () =>
    request<{ remittances: RemittanceRecord[]; metrics: MetricsSummary }>('/api/remittances'),
  getRemittance: (id: string) =>
    request<{ remittance: RemittanceRecord; passport: CompliancePassport | null }>(
      `/api/remittances/${encodeURIComponent(id)}`,
    ),
  getInspector: (id: string, viewerOrg: OrgMSP) =>
    request<InspectorResponse>(
      `/api/remittances/${encodeURIComponent(id)}/inspector?org=${encodeURIComponent(viewerOrg)}`,
    ),
  getAudit: () =>
    request<{
      blocks: LedgerBlock[];
      events: LedgerEvent[];
      integrity: HealthStatus['integrity'];
      piiScan: PiiScanResult;
    }>('/api/audit'),
  getQuote: (amountAed: number) =>
    request<FxQuote>('/api/quote', {
      method: 'POST',
      body: JSON.stringify({ amountAed }),
    }),
  createRemittance: (org: OrgMSP, body: { profileId: string; amountAed: number }) =>
    request<{ result: RemittanceRecord; txId: string; blockNumber: number; quote: FxQuote }>(
      '/api/remittances',
      { method: 'POST', org, body: JSON.stringify(body) },
    ),
  attest: (id: string, org: OrgMSP, body?: { forceFresh?: boolean; forceFail?: boolean }) =>
    request<{ result: RemittanceRecord; adapterMeta: Record<string, unknown> }>(
      `/api/remittances/${encodeURIComponent(id)}/attest`,
      { method: 'POST', org, body: JSON.stringify(body ?? {}) },
    ),
  validateBeneficiary: (id: string, org: OrgMSP, body?: { forceFail?: boolean }) =>
    request<{ result: RemittanceRecord }>(
      `/api/remittances/${encodeURIComponent(id)}/validate`,
      { method: 'POST', org, body: JSON.stringify(body ?? {}) },
    ),
  lockFx: (id: string, org: OrgMSP) =>
    request<{ result: RemittanceRecord }>(
      `/api/remittances/${encodeURIComponent(id)}/lock`,
      { method: 'POST', org, body: JSON.stringify({}) },
    ),
  markInTransit: (id: string, org: OrgMSP) =>
    request<{ result: RemittanceRecord }>(
      `/api/remittances/${encodeURIComponent(id)}/transit`,
      { method: 'POST', org, body: JSON.stringify({}) },
    ),
  settle: (id: string, org: OrgMSP) =>
    request<{ result: RemittanceRecord }>(
      `/api/remittances/${encodeURIComponent(id)}/settle`,
      { method: 'POST', org, body: JSON.stringify({}) },
    ),
  credit: (id: string, org: OrgMSP) =>
    request<{ result: RemittanceRecord }>(
      `/api/remittances/${encodeURIComponent(id)}/credit`,
      { method: 'POST', org, body: JSON.stringify({}) },
    ),
  dispute: (id: string, org: OrgMSP, reason: string) =>
    request<{ result: RemittanceRecord }>(
      `/api/remittances/${encodeURIComponent(id)}/dispute`,
      { method: 'POST', org, body: JSON.stringify({ reason }) },
    ),
  refund: (id: string, org: OrgMSP) =>
    request<{ result: RemittanceRecord }>(
      `/api/remittances/${encodeURIComponent(id)}/refund`,
      { method: 'POST', org, body: JSON.stringify({}) },
    ),

  // Demo controls
  demoIllegalSettlement: (remittanceId?: string) =>
    request('/api/demo/illegal-settlement', {
      method: 'POST',
      body: JSON.stringify(remittanceId ? { remittanceId } : {}),
    }),
  demoExpirePassport: () =>
    request<{ ok: boolean; nowMs: number; expiredPassports: string[] }>(
      '/api/demo/expire-passport',
      { method: 'POST' },
    ),
  demoHappyPath: () =>
    request<{ remittance: RemittanceRecord }>('/api/demo/happy-path', { method: 'POST' }),
  demoReusePassport: () =>
    request<{ remittance: RemittanceRecord; reusedPassportId: string }>(
      '/api/demo/reuse-passport',
      { method: 'POST' },
    ),
  demoFailAndRefund: () =>
    request<{ remittance: RemittanceRecord }>('/api/demo/fail-and-refund', { method: 'POST' }),
  demoTamper: () =>
    request<{ integrity: HealthStatus['integrity'] }>('/api/demo/tamper', { method: 'POST' }),
  demoRestoreIntegrity: () =>
    request<{ restoredBlocks: number; integrity: HealthStatus['integrity'] }>(
      '/api/demo/restore-integrity',
      { method: 'POST' },
    ),
  demoReset: () =>
    request<{ ok: boolean; seededRemittances: string[] }>('/api/demo/reset', { method: 'POST' }),
};
