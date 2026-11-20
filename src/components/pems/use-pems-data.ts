"use client";

// POEMS PEMS — client data hooks (TanStack Query) with live polling (/api/pems/*).

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  OverviewResponse,
  AssetsResponse,
  MetersResponse,
  MeterDetailResponse,
  EnergySummaryResponse,
  ReconciliationResponse,
  ProductionResponse,
  PipelineResponse,
  ReportResponse,
} from "@/lib/pems/api-types";

export interface AlarmsResponse {
  alarms: Array<{
    id: string;
    severity: string;
    message: string;
    parameterCode: string | null;
    observedValue: number | null;
    occurredAt: string;
    clearedAt: string | null;
    acknowledgedAt: string | null;
    assetName: string | null;
    meterCode: string | null;
  }>;
  stats: { active: number; critical: number; major: number; minor: number; today: number; acknowledged: number };
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`GET ${url} failed: ${res.status}`);
  return res.json() as Promise<T>;
}

async function postJson<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`POST ${url} failed: ${res.status}`);
  return res.json() as Promise<T>;
}

export function useOverview(intervalMs = 5000) {
  return useQuery({
    queryKey: ["pems-overview"],
    queryFn: () => getJson<OverviewResponse>("/api/pems/overview"),
    refetchInterval: intervalMs,
  });
}

export interface AssetFilters {
  search?: string;
  area?: string;
  status?: string;
  type?: string;
}

export function useAssets(filters: AssetFilters, intervalMs = 15000) {
  const qs = new URLSearchParams();
  if (filters.search) qs.set("search", filters.search);
  if (filters.area) qs.set("area", filters.area);
  if (filters.status) qs.set("status", filters.status);
  if (filters.type) qs.set("type", filters.type);
  qs.set("pageSize", "100");
  return useQuery({
    queryKey: ["pems-assets", filters],
    queryFn: () => getJson<AssetsResponse>(`/api/pems/assets?${qs.toString()}`),
    refetchInterval: intervalMs,
  });
}

export interface MeterFilters {
  search?: string;
  area?: string;
  online?: string;
}

export function useMeters(filters: MeterFilters, intervalMs = 5000) {
  const qs = new URLSearchParams();
  if (filters.search) qs.set("search", filters.search);
  if (filters.area) qs.set("area", filters.area);
  if (filters.online) qs.set("online", filters.online);
  return useQuery({
    queryKey: ["pems-meters", filters],
    queryFn: () => getJson<MetersResponse>(`/api/pems/meters?${qs.toString()}`),
    refetchInterval: intervalMs,
  });
}

export function useMeterDetail(id: string | null, range: string, intervalMs = 5000) {
  return useQuery({
    queryKey: ["pems-meter-detail", id, range],
    queryFn: () => getJson<MeterDetailResponse>(`/api/pems/meters/${id}?range=${range}`),
    refetchInterval: intervalMs,
    enabled: !!id,
  });
}

export function useEnergySummary(bucket: "15m" | "1h" | "1d", from?: number, to?: number, intervalMs = 30000) {
  const qs = new URLSearchParams({ bucket });
  if (from) qs.set("from", String(from));
  if (to) qs.set("to", String(to));
  return useQuery({
    queryKey: ["pems-energy-summary", bucket, from ?? null, to ?? null],
    queryFn: () => getJson<EnergySummaryResponse>(`/api/pems/energy/summary?${qs.toString()}`),
    refetchInterval: intervalMs,
  });
}

export function useReconciliation(range: string, intervalMs = 30000) {
  return useQuery({
    queryKey: ["pems-reconciliation", range],
    queryFn: () => getJson<ReconciliationResponse>(`/api/pems/energy/reconciliation?range=${range}`),
    refetchInterval: intervalMs,
  });
}

export function useProduction(intervalMs = 30000) {
  return useQuery({
    queryKey: ["pems-production"],
    queryFn: () => getJson<ProductionResponse>("/api/pems/production"),
    refetchInterval: intervalMs,
  });
}

export function useAlarms(state: "active" | "all", intervalMs = 10000) {
  return useQuery({
    queryKey: ["pems-alarms", state],
    queryFn: () => getJson<AlarmsResponse>(`/api/pems/alarms?state=${state}`),
    refetchInterval: intervalMs,
  });
}

export function usePipeline(intervalMs = 4000) {
  return useQuery({
    queryKey: ["pems-pipeline"],
    queryFn: () => getJson<PipelineResponse>("/api/pems/pipeline"),
    refetchInterval: intervalMs,
  });
}

export function useAckAlarm() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => postJson<{ ok: boolean }>(`/api/pems/alarms/${id}/acknowledge`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["pems-alarms"] });
      void qc.invalidateQueries({ queryKey: ["pems-overview"] });
    },
  });
}

export function usePipelineControl() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { action: "start" | "stop"; anomalies?: boolean }) =>
      postJson<{ ok: boolean }>("/api/pems/pipeline/control", body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["pems-pipeline"] });
      void qc.invalidateQueries({ queryKey: ["pems-overview"] });
    },
  });
}

export function useIngestProduction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (lineCode?: string) => postJson<{ ok: boolean }>("/api/pems/production/ingest", { lineCode }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["pems-production"] });
      void qc.invalidateQueries({ queryKey: ["pems-pipeline"] });
    },
  });
}

export interface EnergyReportRequest {
  period: "daily" | "weekly" | "monthly" | "range";
  date?: string;
  from?: string;
  to?: string;
}

export function useGenerateReport() {
  return useMutation({
    mutationFn: (req: EnergyReportRequest | "daily" | "monthly") =>
      postJson<ReportResponse>(
        "/api/pems/reports/energy",
        typeof req === "string" ? { period: req } : req
      ),
  });
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
