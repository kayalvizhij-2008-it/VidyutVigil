import type {
  DTRResponse,
  ScoreBatchRequest,
  BatchScoreResponse,
  DispatchRequest,
  DispatchResponse,
  WhatIfRequest,
  WhatIfResponse,
  ModelMetrics,
} from "@/types/vidyut";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) throw new ApiError(`API ${path} failed: ${res.statusText}`, res.status);
  return (await res.json()) as T;
}

export const api = {
  async health(): Promise<{ status: string }> {
    return request<{ status: string }>("/api/v1/health");
  },
  async listDTRs(signal?: AbortSignal): Promise<DTRResponse[]> {
    return request<DTRResponse[]>("/api/v1/dtrs", { signal });
  },
  async getDTR(id: string, signal?: AbortSignal): Promise<DTRResponse> {
    return request<DTRResponse>(`/api/v1/dtrs/${id}`, { signal });
  },
  async scoreBatch(body: ScoreBatchRequest): Promise<BatchScoreResponse> {
    return request<BatchScoreResponse>("/api/v1/score/batch", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  async optimizeDispatch(body: DispatchRequest): Promise<DispatchResponse> {
    return request<DispatchResponse>("/api/v1/optimize/dispatch", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  async simulateWhatIf(body: WhatIfRequest): Promise<WhatIfResponse> {
    return request<WhatIfResponse>("/api/v1/simulate/what-if", {
      method: "POST",
      body: JSON.stringify(body),
    });
  },
  async modelMetrics(): Promise<ModelMetrics> {
    return request<ModelMetrics>("/api/v1/model/metrics");
  },
  async dtrHistory(id: string, signal?: AbortSignal): Promise<import("@/types/vidyut").DTRHistoryEntry[]> {
    return request<import("@/types/vidyut").DTRHistoryEntry[]>(`/api/v1/dtrs/${id}/history`, { signal });
  },
  async approveWorkOrder(dtr_id: string, approved: boolean, approved_by = "engineer", note = ""): Promise<import("@/types/vidyut").WorkOrderApproval> {
    return request<import("@/types/vidyut").WorkOrderApproval>("/api/v1/work-orders/approve", {
      method: "POST",
      body: JSON.stringify({ dtr_id, approved, approved_by, note }),
    });
  },
  async listApprovals(signal?: AbortSignal): Promise<import("@/types/vidyut").WorkOrderApproval[]> {
    return request<import("@/types/vidyut").WorkOrderApproval[]>("/api/v1/work-orders/approvals", { signal });
  },
  async auditLog(limit = 50, signal?: AbortSignal): Promise<import("@/types/vidyut").AuditLogEntry[]> {
    return request<import("@/types/vidyut").AuditLogEntry[]>(`/api/v1/audit-log?limit=${limit}`, { signal });
  },
  async fairnessSummary(signal?: AbortSignal): Promise<{ by_discom: Array<{ discom: string; n: number; high: number; sparse: number; avg_risk: number }>; total: number }> {
    return request(`/api/v1/fairness/summary`, { signal });
  },
  async ingestReading(dtr_id: string, body: { feeder_load_kw?: number; ambient_temp_c?: number; oil_temp_c?: number; maintenance_notes?: string; past_fault_count?: number }): Promise<DTRResponse> {
    return request<DTRResponse>(`/api/v1/dtrs/${dtr_id}/readings`, { method: "POST", body: JSON.stringify({ dtr_id, ...body }) });
  },
  async retrainModel(): Promise<{ status: string; message: string }> {
    return request<{ status: string; message: string }>("/api/v1/model/retrain", { method: "POST" });
  },
  async exportWorkOrdersUrl(): Promise<string> {
    return `${API_URL}/api/v1/export/work-orders.csv`;
  },
};
