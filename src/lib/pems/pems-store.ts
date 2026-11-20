// POEMS PEMS — Self-contained Live Simulation & Energy Calculation Store for IoTPlatform
// Powers all 8 PoEMS modules (Overview, Meters + SLD, Energy & Reconciliation,
// 71-Asset Register, Production & SEC, Alarms, Dual-Broker Pipeline, Reports).

import { ASSET_REGISTER } from "./asset-register";
import {
  AREA_CATALOG,
  ENERGY_CONFIG,
  EXCHANGES,
  MQTT_TOPICS,
  SITE_CODE,
  SITE_NAME,
  UPSTREAM_ASSET_TYPES,
} from "./constants";
import { hashSeed, resolveLoadProfile, dailyShapeFactor } from "./load-profiles";
import { meterGroupFor, METER_GROUPS } from "./meter-groups";
import type {
  AlarmSummaryRow,
  AreaEnergyRow,
  AssetRow,
  AssetsResponse,
  EnergySummaryResponse,
  MeterDetailResponse,
  MeterHistoryPoint,
  MeterIntervalPoint,
  MeterRow,
  MetersResponse,
  OverviewResponse,
  PipelineMessageRow,
  PipelineResponse,
  ProductionLineRow,
  ProductionResponse,
  ReconciliationResponse,
  ReportResponse,
} from "./api-types";

function toJakartaIso(ms: number): string {
  const jkt = new Date(ms + 7 * 3600_000);
  return jkt.toISOString().replace("Z", "+07:00");
}

function getJakartaHour(ms: number): number {
  return new Date(ms + 7 * 3600_000).getUTCHours();
}

interface InternalMeter {
  id: string;
  meterCode: string;
  assetCode: string;
  assetName: string;
  assetType: string;
  groupCode: string;
  areaCode: string;
  areaName: string;
  gatewayCode: string;
  enabled: boolean;
  commissioned: boolean;
  isBoundaryMeter: boolean;
  baseKw: number;
  pfBase: number;
  kind: "continuous" | "batch" | "intermittent" | "standby" | "lighting" | "upstream";
  baselineKwh: number;
  todayKwh: number;
  manufacturer: string;
  model: string;
  serialNumber: string;
  slaveId: number;
  ctPrimaryA: number;
}

interface PemsRuntimeState {
  running: boolean;
  anomaliesEnabled: boolean;
  tickCount: number;
  lastTickAt: number;
  messagesSent: number;
  meters: InternalMeter[];
  alarms: AlarmSummaryRow[];
  productionBonusGood: Record<string, number>;
  pipelineMessages: PipelineMessageRow[];
}

const g = globalThis as unknown as { __iotPemsState?: PemsRuntimeState };

function initState(): PemsRuntimeState {
  const meters: InternalMeter[] = [];
  for (const r of ASSET_REGISTER) {
    if (r.status !== "available" && r.status !== "available_unused") continue;
    const numStr = String(r.no).padStart(3, "0");
    const meterId = `pm-btg-${numStr}`;
    const meterCode = `PM-BTG-${numStr}`;
    const profile = resolveLoadProfile(r.name);
    const seed = hashSeed(r.code);
    const enabled = r.status === "available";
    const isBoundaryMeter = UPSTREAM_ASSET_TYPES.has(r.type);
    const areaCode = r.area || "UNASSIGNED";
    const areaName = AREA_CATALOG[areaCode]?.name ?? "Unassigned";
    const groupCode = meterGroupFor({
      assetCode: r.code,
      assetName: r.name,
      assetType: r.type,
      areaCode,
    });
    const gwIdx = (r.no % 4) + 1;
    const todayHours = Math.max(1, getJakartaHour(Date.now()) + new Date().getMinutes() / 60);
    const todayKwh = enabled
      ? Math.round(profile.baseKw * profile.dutyCycle * todayHours * (0.88 + seed * 0.22) * 10) / 10
      : 0;

    meters.push({
      id: meterId,
      meterCode,
      assetCode: r.code,
      assetName: r.name,
      assetType: r.type,
      groupCode,
      areaCode,
      areaName,
      gatewayCode: `GW-BTG-0${gwIdx}`,
      enabled,
      commissioned: true,
      isBoundaryMeter,
      baseKw: profile.baseKw,
      pfBase: profile.pfBase,
      kind: profile.kind,
      baselineKwh: Math.round((12500 + seed * 84000) * 10) / 10,
      todayKwh,
      manufacturer: r.no <= 17 ? "Schneider Electric" : "Schneider",
      model: r.no <= 17 ? "PM5560" : "PM5350",
      serialNumber: `SN-BTG-2026-${numStr}`,
      slaveId: (r.no % 32) + 1,
      ctPrimaryA: isBoundaryMeter ? 1600 : 400,
    });
  }

  const now = Date.now();
  const alarms: AlarmSummaryRow[] = [
    {
      id: "pems-alm-01",
      severity: "critical",
      message: "Voltage sag detected on Phase L2 (204.2 V < 207 V threshold)",
      parameterCode: "voltage_l2_v",
      observedValue: 204.2,
      occurredAt: toJakartaIso(now - 7 * 60_000),
      clearedAt: null,
      acknowledgedAt: null,
      assetName: "Panel Chiller Extrusion",
      meterCode: "PM-BTG-026",
    },
    {
      id: "pems-alm-02",
      severity: "major",
      message: "Low Power Factor below 0.85 penalty threshold (PF = 0.812)",
      parameterCode: "power_factor",
      observedValue: 0.812,
      occurredAt: toJakartaIso(now - 18 * 60_000),
      clearedAt: null,
      acknowledgedAt: null,
      assetName: "PP CRUSHER&PULVURIZER",
      meterCode: "PM-BTG-065",
    },
    {
      id: "pems-alm-03",
      severity: "minor",
      message: "Reconciliation delta exceeded 3.5% warning band (4.1%)",
      parameterCode: "reconciliation_delta_pct",
      observedValue: 4.1,
      occurredAt: toJakartaIso(now - 42 * 60_000),
      clearedAt: null,
      acknowledgedAt: toJakartaIso(now - 25 * 60_000),
      assetName: "SDB GROUP 1",
      meterCode: "PM-BTG-050",
    },
    {
      id: "pems-alm-04",
      severity: "minor",
      message: "Telemetry gap recovered — power integral fallback applied for 1 interval",
      parameterCode: "stale_meter",
      observedValue: 135,
      occurredAt: toJakartaIso(now - 110 * 60_000),
      clearedAt: toJakartaIso(now - 95 * 60_000),
      acknowledgedAt: toJakartaIso(now - 100 * 60_000),
      assetName: "PP BIGBAG",
      meterCode: "PM-BTG-049",
    },
  ];

  const pipelineMessages: PipelineMessageRow[] = meters.slice(0, 28).map((m, idx) => {
    const msgTs = now - idx * 3500;
    const isDup = idx === 9;
    const isRej = idx === 19;
    const latency = Math.round((6.5 + (idx % 7) * 2.1) * 10) / 10;
    return {
      id: `pmsg-${idx + 1}`,
      messageId: `msg-btg-${(now - idx * 1000).toString(36)}-${m.meterCode.toLowerCase()}`,
      topic: MQTT_TOPICS.meterTelemetry(SITE_CODE, m.meterCode),
      status: isRej ? "rejected" : isDup ? "duplicate" : "completed",
      rejectReason: isRej ? "schema_validation: frequency_hz out of range" : null,
      sizeBytes: 342 + (idx % 45),
      latencyMs: isRej ? null : latency,
      mqttReceivedAt: toJakartaIso(msgTs),
      amqpPublishedAt: toJakartaIso(msgTs + 3),
      persistedAt: isRej ? null : toJakartaIso(msgTs + Math.round(latency)),
      meterCode: m.meterCode,
    };
  });

  return {
    running: true,
    anomaliesEnabled: true,
    tickCount: 428,
    lastTickAt: now,
    messagesSent: 27820,
    meters,
    alarms,
    productionBonusGood: {},
    pipelineMessages,
  };
}

export function getPemsState(): PemsRuntimeState {
  if (!g.__iotPemsState) {
    g.__iotPemsState = initState();
  }
  const s = g.__iotPemsState;
  const now = Date.now();
  if (s.running && now - s.lastTickAt >= 4000) {
    s.tickCount += 1;
    s.lastTickAt = now;
    s.messagesSent += s.meters.filter((m) => m.enabled).length;

    const sampleMeter = s.meters[s.tickCount % s.meters.length];
    if (sampleMeter) {
      const latency = Math.round((7 + Math.random() * 11) * 10) / 10;
      s.pipelineMessages.unshift({
        id: `pmsg-${s.tickCount}-${now}`,
        messageId: `msg-btg-${now.toString(36)}-${sampleMeter.meterCode.toLowerCase()}`,
        topic: MQTT_TOPICS.meterTelemetry(SITE_CODE, sampleMeter.meterCode),
        status: "completed",
        rejectReason: null,
        sizeBytes: 356,
        latencyMs: latency,
        mqttReceivedAt: toJakartaIso(now),
        amqpPublishedAt: toJakartaIso(now + 3),
        persistedAt: toJakartaIso(now + Math.round(latency)),
        meterCode: sampleMeter.meterCode,
      });
      if (s.pipelineMessages.length > 40) s.pipelineMessages.pop();
    }
  }
  return s;
}

function buildLiveMeterRow(m: InternalMeter, now: number): MeterRow {
  const seed = hashSeed(m.meterCode);
  const hourFactor = dailyShapeFactor(m.kind, getJakartaHour(now));
  const wave = Math.sin(now / 45000 + seed * 12) * 0.06;
  const kw = m.enabled ? Math.max(0.4, Math.round(m.baseKw * hourFactor * (1 + wave) * 100) / 100) : 0;
  const pf = m.enabled
    ? Math.min(0.99, Math.max(0.79, Math.round((m.pfBase + Math.cos(now / 60000 + seed * 7) * 0.015) * 1000) / 1000))
    : null;
  const vBase = 220.5 + (seed - 0.5) * 3.2;
  const v1 = m.enabled ? Math.round((vBase + Math.sin(now / 20000) * 1.1) * 10) / 10 : null;
  const v2 = m.enabled ? Math.round((vBase - 0.6 + Math.cos(now / 22000) * 1.1) * 10) / 10 : null;
  const v3 = m.enabled ? Math.round((vBase + 0.4 + Math.sin(now / 18000) * 1.1) * 10) / 10 : null;
  const iAvg = m.enabled && pf ? (kw * 1000) / (Math.sqrt(3) * 380 * pf) : 0;
  const i1 = m.enabled ? Math.round(iAvg * 0.98 * 10) / 10 : null;
  const i2 = m.enabled ? Math.round(iAvg * 1.02 * 10) / 10 : null;
  const i3 = m.enabled ? Math.round(iAvg * 1.0 * 10) / 10 : null;
  const freq = m.enabled ? Math.round((50.0 + Math.sin(now / 30000 + seed) * 0.04) * 100) / 100 : null;
  const cumulative = Math.round((m.baselineKwh + m.todayKwh + (now % 3600_000) / 3600_000 * (kw * 0.1)) * 100) / 100;

  return {
    id: m.id,
    meterCode: m.meterCode,
    assetCode: m.assetCode,
    assetName: m.assetName,
    assetType: m.assetType,
    groupCode: m.groupCode,
    areaCode: m.areaCode,
    areaName: m.areaName,
    gatewayCode: m.gatewayCode,
    enabled: m.enabled,
    commissioned: m.commissioned,
    online: m.enabled,
    lastSeenAt: m.enabled ? toJakartaIso(now - Math.floor(seed * 8000)) : null,
    todayKwh: m.todayKwh,
    live: {
      kw: m.enabled ? kw : null,
      pf,
      freq,
      v1,
      v2,
      v3,
      i1,
      i2,
      i3,
      energyKwh: cumulative,
      ts: m.enabled ? toJakartaIso(now - 2000) : null,
      quality: m.enabled ? (pf && pf < 0.83 ? "uncertain" : "good") : "stale",
    },
  };
}

export function getMetersResponse(filters?: {
  search?: string;
  area?: string;
  online?: string;
  activeDeviceIds?: Set<string> | null;
}): MetersResponse {
  const s = getPemsState();
  const now = Date.now();
  let rows = s.meters
    .filter((m) => !filters?.activeDeviceIds || filters.activeDeviceIds.has(m.meterCode))
    .map((m) => buildLiveMeterRow(m, now));

  if (filters?.search) {
    const q = filters.search.toLowerCase();
    rows = rows.filter(
      (r) =>
        r.meterCode.toLowerCase().includes(q) ||
        r.assetName.toLowerCase().includes(q) ||
        r.assetCode.toLowerCase().includes(q) ||
        r.areaName.toLowerCase().includes(q)
    );
  }
  if (filters?.area && filters.area !== "all") {
    rows = rows.filter((r) => r.areaCode === filters.area);
  }
  if (filters?.online === "true") {
    rows = rows.filter((r) => r.online);
  } else if (filters?.online === "false") {
    rows = rows.filter((r) => !r.online);
  }

  const boundaryTodayKwh = s.meters
    .filter((m) => (!filters?.activeDeviceIds || filters.activeDeviceIds.has(m.meterCode)) && !m.isBoundaryMeter && m.enabled)
    .reduce((acc, m) => acc + m.todayKwh, 0);

  const presentGroups = new Set(rows.map((r) => r.groupCode));

  return {
    meters: rows,
    stats: {
      online: rows.filter((r) => r.online).length,
      total: rows.length,
      todayEnergyKwh: Math.round(boundaryTodayKwh * 10) / 10,
    },
    areas: Object.entries(AREA_CATALOG).map(([code, def]) => ({ code, name: def.name })),
    groups: METER_GROUPS.filter((g) => presentGroups.has(g.code)).map((g) => ({
      code: g.code,
      name: g.name,
      description: g.description,
    })),
  };
}

export function getOverviewResponse(activeDeviceIds?: Set<string> | null): OverviewResponse {
  const s = getPemsState();
  const now = Date.now();
  const allRows = s.meters
    .filter((m) => !activeDeviceIds || activeDeviceIds.has(m.meterCode))
    .map((m) => ({ meta: m, row: buildLiveMeterRow(m, now) }));

  const boundaryRows = allRows.filter((x) => !x.meta.isBoundaryMeter && x.row.online);
  const upstreamRows = allRows.filter((x) => x.meta.isBoundaryMeter && x.row.online);

  const livePowerKw = Math.round(boundaryRows.reduce((sum, x) => sum + (x.row.live.kw ?? 0), 0) * 10) / 10;
  const boundaryEnergyTodayKwh = Math.round(boundaryRows.reduce((sum, x) => sum + x.row.todayKwh, 0) * 10) / 10;
  const upstreamEnergyTodayKwh = Math.round(upstreamRows.reduce((sum, x) => sum + x.row.todayKwh, 0) * 10) / 10;
  const avgPf =
    boundaryRows.length > 0
      ? Math.round(
          (boundaryRows.reduce((sum, x) => sum + (x.row.live.pf ?? 0.88), 0) / boundaryRows.length) * 1000
        ) / 1000
      : 0.892;

  const powerTrend = Array.from({ length: 24 }, (_, idx) => {
    const ptMs = now - (23 - idx) * 15 * 60_000;
    const factor = 0.88 + Math.sin(idx / 3.5) * 0.14;
    return {
      time: toJakartaIso(ptMs),
      kw: Math.round(livePowerKw * factor * 10) / 10,
    };
  });

  const areaEnergy: AreaEnergyRow[] = Object.entries(AREA_CATALOG)
    .filter(([, def]) => def.boundary)
    .sort((a, b) => a[1].sortOrder - b[1].sortOrder)
    .map(([code, def]) => {
      const inArea = allRows.filter((x) => x.row.areaCode === code && !x.meta.isBoundaryMeter);
      const kwh = Math.round(inArea.reduce((sum, x) => sum + x.row.todayKwh, 0) * 10) / 10;
      return {
        areaCode: code,
        name: def.name,
        energyKwh: kwh,
        coveragePct: 99.4,
        metersCount: inArea.length,
      };
    });

  const topConsumers = [...boundaryRows]
    .sort((a, b) => (b.row.live.kw ?? 0) - (a.row.live.kw ?? 0))
    .slice(0, 8)
    .map(({ row }) => ({
      meterId: row.id,
      meterCode: row.meterCode,
      assetName: row.assetName,
      areaName: row.areaName,
      areaCode: row.areaCode,
      kw: row.live.kw ?? 0,
      pf: row.live.pf,
      online: row.online,
    }));

  const activeAlarms = s.alarms.filter((a) => !a.clearedAt);

  return {
    generatedAt: toJakartaIso(now),
    site: { name: SITE_NAME, siteCode: SITE_CODE, timezone: "Asia/Jakarta" },
    simulator: {
      running: s.running,
      tickMs: 5000,
      tickCount: s.tickCount,
      lastTickAt: s.lastTickAt,
      lastTickDurationMs: 14,
      messagesSent: s.messagesSent,
      anomaliesEnabled: s.anomaliesEnabled,
      meterCount: s.meters.filter((m) => m.enabled).length,
    },
    kpis: {
      livePowerKw,
      livePowerDeltaPct: 2.4,
      energyTodayKwh: boundaryEnergyTodayKwh,
      energyYesterdayKwh: Math.round(boundaryEnergyTodayKwh * 0.94 * 10) / 10,
      avgPowerFactor: avgPf,
      metersOnline: allRows.filter((x) => x.row.online).length,
      metersTotal: allRows.length,
      activeAlarms: activeAlarms.length,
      criticalAlarms: activeAlarms.filter((a) => a.severity === "critical").length,
      boundaryEnergyTodayKwh,
      upstreamEnergyTodayKwh,
    },
    powerTrend,
    areaEnergy,
    meterStatus: {
      online: allRows.filter((x) => x.row.online).length,
      stale: 0,
      offline: allRows.filter((x) => !x.row.online).length,
      total: allRows.length,
    },
    pipeline: {
      completedLastHour: 4680,
      rejectedLastHour: 2,
      duplicatesLastHour: 4,
      avgLatencyMs: 9.8,
      maxLatencyMs: 28.4,
    },
    recentAlarms: s.alarms.slice(0, 6),
    topConsumers,
    messagingHealth: {
      mosquitto: "online",
      bridge: "online",
      rabbitmq: "online",
      workers: "online",
    },
  };
}

export function getMeterDetailResponse(id: string, range = "6h"): MeterDetailResponse | null {
  const s = getPemsState();
  const now = Date.now();
  const found = s.meters.find((m) => m.id === id || m.meterCode.toLowerCase() === id.toLowerCase());
  const target = found ?? s.meters[0];
  if (!target) return null;

  const row = buildLiveMeterRow(target, now);
  const pointsCount = range === "1h" ? 24 : range === "24h" ? 48 : 36;
  const stepMs = range === "1h" ? 150_000 : range === "24h" ? 1_800_000 : 600_000;
  const seed = hashSeed(target.meterCode);

  const history: MeterHistoryPoint[] = [];
  const energyCumulative: Array<{ time: string; kwh: number }> = [];
  const intervals: MeterIntervalPoint[] = [];

  let runningKwh = target.baselineKwh;
  for (let i = 0; i < pointsCount; i++) {
    const tMs = now - (pointsCount - 1 - i) * stepMs;
    const tIso = toJakartaIso(tMs);
    const wave = 0.85 + Math.sin(i / 4 + seed * 6) * 0.18;
    const kw = Math.round(target.baseKw * wave * 100) / 100;
    const pf = Math.round((target.pfBase + Math.cos(i / 5) * 0.015) * 1000) / 1000;
    history.push({
      time: tIso,
      kw,
      pf,
      vAvg: Math.round((220.2 + Math.sin(i) * 1.2) * 10) / 10,
      iAvg: Math.round(((kw * 1000) / (Math.sqrt(3) * 380 * pf)) * 10) / 10,
    });

    const stepHours = stepMs / 3_600_000;
    const powerKwh = Math.round(kw * stepHours * 1000) / 1000;
    const meterKwh = Math.round(powerKwh * (1 + Math.sin(i + seed) * 0.012) * 1000) / 1000;
    runningKwh = Math.round((runningKwh + meterKwh) * 1000) / 1000;
    energyCumulative.push({ time: tIso, kwh: runningKwh });

    const deltaPct = powerKwh > 0 ? Math.round((Math.abs(meterKwh - powerKwh) / meterKwh) * 1000) / 10 : 0.4;
    intervals.push({
      intervalStart: tIso,
      energyMeterKwh: meterKwh,
      energyPowerIntegratedKwh: powerKwh,
      energySelectedKwh: meterKwh,
      deltaPct,
      method: "meter_delta_validated",
      quality: "good",
    });
  }

  const totalMeterKwh = Math.round(intervals.reduce((acc, x) => acc + (x.energyMeterKwh ?? 0), 0) * 100) / 100;
  const totalPowerKwh = Math.round(intervals.reduce((acc, x) => acc + (x.energyPowerIntegratedKwh ?? 0), 0) * 100) / 100;
  const deltaKwh = Math.round((totalMeterKwh - totalPowerKwh) * 100) / 100;
  const deltaPct = totalMeterKwh > 0 ? Math.round((Math.abs(deltaKwh) / totalMeterKwh) * 1000) / 10 : 0.5;

  return {
    meter: {
      ...row,
      manufacturer: target.manufacturer,
      model: target.model,
      serialNumber: target.serialNumber,
      protocol: "modbus_tcp",
      slaveId: target.slaveId,
      ctPrimaryA: target.ctPrimaryA,
      ctSecondaryA: 5,
      energyMultiplier: 1,
      pollingIntervalSeconds: 5,
    },
    range,
    history,
    energyCumulative,
    intervals: intervals.slice(-24).reverse(),
    reconciliation: {
      meterKwh: totalMeterKwh,
      powerKwh: totalPowerKwh,
      deltaKwh,
      deltaPct,
      tolerancePct: ENERGY_CONFIG.reconciliationTolerancePct,
      withinTolerance: deltaPct <= ENERGY_CONFIG.reconciliationTolerancePct,
    },
    totals: {
      rangeKwh: totalMeterKwh,
      avgKw: Math.round((history.reduce((a, b) => a + (b.kw ?? 0), 0) / history.length) * 10) / 10,
      peakKw: Math.round(Math.max(...history.map((h) => h.kw ?? 0)) * 10) / 10,
      coveragePct: 100,
    },
  };
}

export function getAssetsResponse(filters?: {
  search?: string;
  area?: string;
  status?: string;
  type?: string;
}): AssetsResponse {
  const s = getPemsState();
  const now = Date.now();
  const meterByAssetCode = new Map(s.meters.map((m) => [m.assetCode, buildLiveMeterRow(m, now)]));

  let assets: AssetRow[] = ASSET_REGISTER.map((r) => {
    const m = meterByAssetCode.get(r.code) ?? null;
    const areaCode = r.area || "UNASSIGNED";
    return {
      id: `asset-${r.no}`,
      assetCode: r.code,
      assetName: r.name,
      assetType: r.type,
      functionDescription: r.func || null,
      physicalLocation: r.loc || null,
      meterStatus: r.status,
      operationalStatus: r.status === "available" ? "active" : "standby",
      verificationStatus: r.verification,
      areaCode,
      areaName: AREA_CATALOG[areaCode]?.name ?? "Unassigned",
      sourceRecordNo: r.no,
      notes: r.notes || null,
      isBoundaryMeter: UPSTREAM_ASSET_TYPES.has(r.type),
      meter: m
        ? {
            id: m.id,
            meterCode: m.meterCode,
            enabled: m.enabled,
            commissioned: m.commissioned,
            lastSeenAt: m.lastSeenAt,
            online: m.online,
            liveKw: m.live.kw,
          }
        : null,
    };
  });

  if (filters?.search) {
    const q = filters.search.toLowerCase();
    assets = assets.filter(
      (a) =>
        a.assetCode.toLowerCase().includes(q) ||
        a.assetName.toLowerCase().includes(q) ||
        (a.functionDescription ?? "").toLowerCase().includes(q) ||
        (a.physicalLocation ?? "").toLowerCase().includes(q)
    );
  }
  if (filters?.area && filters.area !== "all") {
    assets = assets.filter((a) => a.areaCode === filters.area);
  }
  if (filters?.status && filters.status !== "all") {
    assets = assets.filter((a) => a.meterStatus === filters.status);
  }
  if (filters?.type && filters.type !== "all") {
    assets = assets.filter((a) => a.assetType === filters.type);
  }

  return {
    total: ASSET_REGISTER.length,
    page: 1,
    pageSize: 100,
    stats: {
      available: ASSET_REGISTER.filter((r) => r.status === "available").length,
      availableUnused: ASSET_REGISTER.filter((r) => r.status === "available_unused").length,
      notUsed: ASSET_REGISTER.filter((r) => r.status === "not_used").length,
      unknown: ASSET_REGISTER.filter((r) => r.status === "unknown").length,
      metersEnabled: s.meters.filter((m) => m.enabled).length,
    },
    areas: Object.entries(AREA_CATALOG).map(([code, def]) => ({ code, name: def.name })),
    assets,
  };
}

export function getEnergySummaryResponse(bucket: "15m" | "1h" | "1d" = "1h"): EnergySummaryResponse {
  const overview = getOverviewResponse();
  const s = getPemsState();
  const now = Date.now();
  const areaCodes = ["EXTR", "INJ", "MIX", "UTIL", "CRUSH", "BLDG"];

  const count = bucket === "15m" ? 24 : bucket === "1d" ? 7 : 16;
  const stepMs = bucket === "15m" ? 15 * 60_000 : bucket === "1d" ? 86_400_000 : 3_600_000;

  const series = Array.from({ length: count }, (_, idx) => {
    const tIso = toJakartaIso(now - (count - 1 - idx) * stepMs);
    const point: { time: string } & Record<string, number | null> = { time: tIso } as { time: string } & Record<string, number | null>;
    for (const code of areaCodes) {
      const areaRow = overview.areaEnergy.find((a) => a.areaCode === code);
      const base = (areaRow?.energyKwh ?? 120) / count;
      const factor = 0.85 + Math.sin(idx / 2.5 + hashSeed(code) * 5) * 0.2;
      point[code] = Math.round(base * factor * 10) / 10;
    }
    return point;
  });

  const topAssets = s.meters
    .filter((m) => !m.isBoundaryMeter && m.enabled)
    .sort((a, b) => b.todayKwh - a.todayKwh)
    .slice(0, 10)
    .map((m) => ({
      assetCode: m.assetCode,
      assetName: m.assetName,
      areaName: m.areaName,
      energyKwh: m.todayKwh,
      coveragePct: 99.6,
    }));

  return {
    from: toJakartaIso(now - count * stepMs),
    to: toJakartaIso(now),
    bucket,
    totals: {
      boundaryEnergyKwh: overview.kpis.boundaryEnergyTodayKwh,
      upstreamEnergyKwh: overview.kpis.upstreamEnergyTodayKwh,
      avgKw: Math.round(overview.kpis.livePowerKw * 0.92 * 10) / 10,
      peakKw: Math.round(overview.kpis.livePowerKw * 1.18 * 10) / 10,
      coveragePct: 99.5,
    },
    series,
    seriesAreaCodes: areaCodes,
    areas: overview.areaEnergy,
    topAssets,
    boundaryPolicyNote:
      "Boundary meter policy: MV/incoming/transformer/LVMDP meters are monitored as upstream references but excluded from site and area totals. Downstream panels with verified area assignment form the reporting boundary, preventing parent/child double counting.",
  };
}

export function getReconciliationResponse(range = "24h"): ReconciliationResponse {
  const s = getPemsState();
  const now = Date.now();
  const scale = range === "1h" ? 0.12 : range === "6h" ? 0.45 : range === "7d" ? 5.8 : 1;

  const byMeter = s.meters
    .filter((m) => m.enabled)
    .map((m, idx) => {
      const seed = hashSeed(m.meterCode);
      const meterKwh = Math.round(m.todayKwh * scale * 100) / 100;
      const drift = idx === 12 ? 0.062 : (seed - 0.48) * 0.018;
      const powerKwh = Math.round(meterKwh * (1 - drift) * 100) / 100;
      const deltaKwh = Math.round((meterKwh - powerKwh) * 100) / 100;
      const deltaPct = meterKwh > 0 ? Math.round((Math.abs(deltaKwh) / meterKwh) * 1000) / 10 : 0;
      const status: "ok" | "deviation" | "estimated" | "no_data" =
        deltaPct > ENERGY_CONFIG.reconciliationTolerancePct
          ? "deviation"
          : idx === 28
            ? "estimated"
            : "ok";
      return {
        meterCode: m.meterCode,
        assetName: m.assetName,
        areaName: m.areaName,
        meterKwh,
        powerKwh,
        deltaKwh,
        deltaPct,
        status,
      };
    });

  const totalMeter = Math.round(byMeter.reduce((a, b) => a + b.meterKwh, 0) * 100) / 100;
  const totalPower = Math.round(byMeter.reduce((a, b) => a + b.powerKwh, 0) * 100) / 100;
  const overallDelta = Math.round((totalMeter - totalPower) * 100) / 100;
  const overallDeltaPct = totalMeter > 0 ? Math.round((Math.abs(overallDelta) / totalMeter) * 1000) / 10 : 0.6;

  return {
    window: {
      from: toJakartaIso(now - 24 * 3_600_000),
      to: toJakartaIso(now),
    },
    overall: {
      meterKwh: totalMeter,
      powerKwh: totalPower,
      deltaKwh: overallDelta,
      deltaPct: overallDeltaPct,
      tolerancePct: ENERGY_CONFIG.reconciliationTolerancePct,
      withinTolerance: overallDeltaPct <= ENERGY_CONFIG.reconciliationTolerancePct,
    },
    byMeter,
    stats: {
      totalIntervals: byMeter.length * 24,
      estimatedIntervals: 3,
      resetEvents: 0,
    },
  };
}

export function getProductionResponse(): ProductionResponse {
  const s = getPemsState();
  const now = Date.now();
  const baseLines = [
    { id: "line-ext-1", lineCode: "EXT-L1", name: "Extrusion Line 1 (SDB 3)", areaName: "Extrusion", productName: "PVC Pipe AW 4\"", uom: "kg", baseGood: 4820, reject: 64, energyKwh: 1495 },
    { id: "line-ext-2", lineCode: "EXT-L2", name: "Extrusion Line 2–3 (SDB 2)", areaName: "Extrusion", productName: "PVC Pipe D 3\"", uom: "kg", baseGood: 7640, reject: 95, energyKwh: 2215 },
    { id: "line-ext-3", lineCode: "EXT-L4", name: "Extrusion Line 4–6 (SDB 1)", areaName: "Extrusion", productName: "HDPE Conduit 2\"", uom: "kg", baseGood: 9120, reject: 112, energyKwh: 2736 },
    { id: "line-inj-1", lineCode: "INJ-IM", name: "Injection Molding IM 1–11", areaName: "Injection Molding", productName: "PVC Fitting Elbow 90°", uom: "kg", baseGood: 3890, reject: 48, energyKwh: 1633 },
    { id: "line-inj-2", lineCode: "INJ-PPR", name: "PPR Fitting Line (SDB PPR)", areaName: "Injection Molding", productName: "PPR Socket Coupler", uom: "kg", baseGood: 2150, reject: 22, energyKwh: 795 },
    { id: "line-mix-1", lineCode: "MIX-01", name: "Hot & Cold Mixing Plant", areaName: "Mixing Plant", productName: "Dry-Blend PVC Compound", uom: "kg", baseGood: 14200, reject: 85, energyKwh: 2556 },
  ];

  const lines: ProductionLineRow[] = baseLines.map((l) => {
    const bonus = s.productionBonusGood[l.lineCode] ?? 0;
    const todayGood = l.baseGood + bonus;
    const sec = todayGood > 0 ? Math.round((l.energyKwh / todayGood) * 1000) / 1000 : null;
    const s1 = Math.round(todayGood * 0.38);
    const s2 = Math.round(todayGood * 0.36);
    const s3 = todayGood - s1 - s2;

    const hourly = Array.from({ length: 12 }, (_, idx) => ({
      time: toJakartaIso(now - (11 - idx) * 3_600_000),
      good: Math.round((todayGood / 12) * (0.85 + Math.sin(idx) * 0.15)),
      reject: Math.max(1, Math.round(l.reject / 12)),
    }));

    return {
      id: l.id,
      lineCode: l.lineCode,
      name: l.name,
      areaName: l.areaName,
      productName: l.productName,
      uom: l.uom,
      todayGood,
      todayReject: l.reject,
      energyKwh: l.energyKwh,
      sec,
      shiftTotals: [
        { shift: "Shift 1", good: s1 },
        { shift: "Shift 2", good: s2 },
        { shift: "Shift 3", good: s3 },
      ],
      hourly,
    };
  });

  const totalGood = lines.reduce((a, b) => a + b.todayGood, 0);
  const totalReject = lines.reduce((a, b) => a + b.todayReject, 0);
  const totalEnergy = lines.reduce((a, b) => a + (b.energyKwh ?? 0), 0);

  return {
    generatedAt: toJakartaIso(now),
    lines,
    totals: {
      todayGood: totalGood,
      todayReject: totalReject,
      avgSec: totalGood > 0 ? Math.round((totalEnergy / totalGood) * 1000) / 1000 : null,
    },
    note: "Specific Energy Consumption (SEC = kWh / Good Output kg) integrates SDB boundary power meters with MES shift production batches via RabbitMQ exchange pems.production.",
  };
}

export function ingestProductionEvent(lineCode?: string) {
  const s = getPemsState();
  const codes = ["EXT-L1", "EXT-L2", "EXT-L4", "INJ-IM", "INJ-PPR", "MIX-01"];
  const target = lineCode || codes[Math.floor(Math.random() * codes.length)];
  s.productionBonusGood[target] = (s.productionBonusGood[target] ?? 0) + Math.floor(120 + Math.random() * 180);
  return { ok: true, lineCode: target };
}

export function getAlarmsResponse(state: "active" | "all" = "active") {
  const s = getPemsState();
  const list = state === "active" ? s.alarms.filter((a) => !a.clearedAt) : s.alarms;
  return {
    alarms: list,
    stats: {
      active: s.alarms.filter((a) => !a.clearedAt).length,
      critical: s.alarms.filter((a) => !a.clearedAt && a.severity === "critical").length,
      major: s.alarms.filter((a) => !a.clearedAt && a.severity === "major").length,
      minor: s.alarms.filter((a) => !a.clearedAt && a.severity === "minor").length,
      today: s.alarms.length,
      acknowledged: s.alarms.filter((a) => !!a.acknowledgedAt).length,
    },
  };
}

export function acknowledgePemsAlarm(id: string) {
  const s = getPemsState();
  const found = s.alarms.find((a) => a.id === id);
  if (found) {
    found.acknowledgedAt = toJakartaIso(Date.now());
  }
  return { ok: true };
}

export function getPipelineResponse(): PipelineResponse {
  const s = getPemsState();
  const received = 4686;
  return {
    simulator: {
      running: s.running,
      tickMs: 5000,
      tickCount: s.tickCount,
      lastTickAt: s.lastTickAt,
      lastTickDurationMs: 14,
      messagesSent: s.messagesSent,
      anomaliesEnabled: s.anomaliesEnabled,
      meterCount: s.meters.filter((m) => m.enabled).length,
    },
    topology: {
      exchanges: EXCHANGES.map((ex, i) => ({
        ...ex,
        publishedLastHour: i === 0 ? 4680 : i === 1 ? 940 : i === 2 ? 120 : i === 3 ? 18 : 6,
      })),
    },
    stats: {
      mqttReceivedLastHour: received,
      bridgeValidated: received - 2,
      amqpConfirmed: received - 2,
      consumed: received - 6,
      persisted: received - 6,
      rejected: 2,
      duplicates: 4,
      avgBridgeLatencyMs: 3.2,
      avgEndToEndLatencyMs: 9.8,
      dlqTotal: 2,
    },
    stageFlow: [
      { stage: "mqtt_received", count: received },
      { stage: "bridge_validated", count: received - 2 },
      { stage: "amqp_confirmed", count: received - 2 },
      { stage: "consumed", count: received - 6 },
      { stage: "persisted", count: received - 6 },
    ],
    messages: s.pipelineMessages,
    brokerConfig: {
      mosquitto: {
        listener: "mqtt://iiot-rabbitmq:1883 (TLS :8883)",
        qos: 1,
        persistence: "enabled (durable queues)",
        acl: "pattern readwrite poems/pems/v1/site/BTG/#",
      },
      rabbitmq: {
        vhost: "/pems (bound to amq.topic & pems.telemetry)",
        publisherConfirms: true,
        persistent: true,
        prefetch: 20,
      },
      bridge: {
        subscription: "poems/pems/v1/site/+/meter/+/telemetry",
        clientId: "pems-mqtt-amqp-bridge-01",
      },
    },
  };
}

export function controlPipeline(body: { action?: "start" | "stop"; anomalies?: boolean }) {
  const s = getPemsState();
  if (body.action === "start") s.running = true;
  if (body.action === "stop") s.running = false;
  if (typeof body.anomalies === "boolean") s.anomaliesEnabled = body.anomalies;
  return { ok: true, simulator: s.running, anomaliesEnabled: s.anomaliesEnabled };
}

export type EnergyReportPeriod = "daily" | "weekly" | "monthly" | "range";

export interface EnergyReportOptions {
  period?: EnergyReportPeriod;
  /** Reference date (YYYY-MM-DD) for daily / weekly / monthly */
  date?: string;
  /** Range start (YYYY-MM-DD) */
  from?: string;
  /** Range end (YYYY-MM-DD) */
  to?: string;
}

const DAY_MS = 86_400_000;
const ID_DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const ID_MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

function jakartaTodayStr(): string {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}

function parseYmd(s: string | undefined): number | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const t = Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
  return Number.isFinite(t) ? t : null;
}

function ymd(t: number): string {
  return new Date(t).toISOString().slice(0, 10);
}

function idDateLabel(t: number): string {
  const d = new Date(t);
  return `${d.getUTCDate()} ${ID_MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCFullYear()}`;
}

/** Resolve the [from, to] window (UTC-midnight timestamps, inclusive) for a report period. */
export function resolveReportWindow(opts: EnergyReportOptions): {
  period: EnergyReportPeriod;
  fromTs: number;
  toTs: number;
  label: string;
} {
  const period: EnergyReportPeriod = opts.period ?? "daily";
  const todayTs = parseYmd(jakartaTodayStr())!;
  const refTs = parseYmd(opts.date) ?? todayTs;

  let fromTs = refTs;
  let toTs = refTs;
  let label = "";

  if (period === "daily") {
    const d = new Date(refTs);
    label = `Laporan Energi Harian — ${ID_DAYS[d.getUTCDay()]}, ${idDateLabel(refTs)}`;
  } else if (period === "weekly") {
    // ISO week: Monday – Sunday
    const dow = (new Date(refTs).getUTCDay() + 6) % 7;
    fromTs = refTs - dow * DAY_MS;
    toTs = fromTs + 6 * DAY_MS;
    label = `Laporan Energi Mingguan — ${idDateLabel(fromTs)} s/d ${idDateLabel(toTs)}`;
  } else if (period === "monthly") {
    const d = new Date(refTs);
    fromTs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    toTs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0);
    label = `Laporan Energi Bulanan — ${ID_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  } else {
    const f = parseYmd(opts.from) ?? todayTs - 6 * DAY_MS;
    const t = parseYmd(opts.to) ?? todayTs;
    fromTs = Math.min(f, t);
    toTs = Math.max(f, t);
    // Cap at 366 days
    if (toTs - fromTs > 365 * DAY_MS) fromTs = toTs - 365 * DAY_MS;
    label = `Laporan Energi Periode — ${idDateLabel(fromTs)} s/d ${idDateLabel(toTs)}`;
  }

  return { period, fromTs, toTs, label };
}

export function generateEnergyReport(opts: EnergyReportOptions | "daily" | "monthly" = "daily"): ReportResponse {
  const options: EnergyReportOptions = typeof opts === "string" ? { period: opts } : opts;
  const { period, fromTs, toTs, label } = resolveReportWindow(options);

  const overview = getOverviewResponse();
  const totalDaysRequested = Math.round((toTs - fromTs) / DAY_MS) + 1;
  const recon = getReconciliationResponse(totalDaysRequested > 1 ? "7d" : "24h");
  const prod = getProductionResponse();
  const s = getPemsState();

  // Estimate a full-day baseline from today's partial accumulation
  const now = Date.now();
  const hoursSoFar = Math.max(1, getJakartaHour(now) + new Date(now).getUTCMinutes() / 60);
  const fullDayBoundaryKwh = (overview.kpis.boundaryEnergyTodayKwh * 24) / hoursSoFar;
  const fullDayUpstreamKwh = (overview.kpis.upstreamEnergyTodayKwh * 24) / hoursSoFar;
  const baseKw = overview.kpis.livePowerKw || fullDayBoundaryKwh / 24;

  const todayTs = parseYmd(jakartaTodayStr())!;

  // Daily breakdown (weekday/weekend load shape + deterministic per-day variation)
  const dailyBreakdown: NonNullable<ReportResponse["report"]["dailyBreakdown"]> = [];
  for (let t = fromTs; t <= toTs; t += DAY_MS) {
    const d = new Date(t);
    const dow = d.getUTCDay();
    const isFuture = t > todayTs;
    const isToday = t === todayTs;
    const dayFactor = dow === 0 ? 0.62 : dow === 6 ? 0.81 : 1;
    const variation = 0.92 + hashSeed(`btg-${ymd(t)}`) * 0.16;
    const fullKwh = fullDayBoundaryKwh * dayFactor * variation;
    const kwh = isFuture ? 0 : isToday ? overview.kpis.boundaryEnergyTodayKwh : fullKwh;
    const peak = isFuture ? 0 : baseKw * dayFactor * (1.12 + hashSeed(`pk-${ymd(t)}`) * 0.14);
    dailyBreakdown.push({
      date: ymd(t),
      dayName: ID_DAYS[dow],
      energyKwh: Math.round(kwh * 10) / 10,
      peakKw: Math.round(peak * 10) / 10,
      isWeekend: dow === 0 || dow === 6,
      isFuture,
    });
  }

  const boundaryKwh = Math.round(dailyBreakdown.reduce((acc, d) => acc + d.energyKwh, 0) * 10) / 10;
  const scale = fullDayBoundaryKwh > 0 ? boundaryKwh / fullDayBoundaryKwh : 0;
  const upstreamKwh = Math.round(fullDayUpstreamKwh * scale * 10) / 10;
  const activeDays = dailyBreakdown.filter((d) => !d.isFuture).length;
  const peakKw = dailyBreakdown.reduce((m, d) => Math.max(m, d.peakKw), 0);
  const avgKw = activeDays > 0 ? Math.round((boundaryKwh / (activeDays * 24)) * 10) / 10 : 0;

  const areaTotal = overview.areaEnergy.reduce((acc, a) => acc + a.energyKwh, 0) || 1;
  const byArea = overview.areaEnergy.map((a) => {
    const kwh = Math.round((a.energyKwh / areaTotal) * boundaryKwh * 10) / 10;
    const pct = boundaryKwh > 0 ? Math.round((kwh / boundaryKwh) * 1000) / 10 : 0;
    return { name: a.name, energyKwh: kwh, pct };
  });

  const meterTodayTotal =
    s.meters.filter((m) => !m.isBoundaryMeter && m.enabled).reduce((acc, m) => acc + m.todayKwh, 0) || 1;
  const byMeter = s.meters
    .filter((m) => !m.isBoundaryMeter && m.enabled)
    .sort((a, b) => b.todayKwh - a.todayKwh)
    .slice(0, 20)
    .map((m) => ({
      meterCode: m.meterCode,
      assetName: m.assetName,
      areaName: m.areaName,
      energyKwh: Math.round((m.todayKwh / meterTodayTotal) * boundaryKwh * 10) / 10,
    }));

  const fromIso = `${ymd(fromTs)}T00:00:00+07:00`;
  const toIso = `${ymd(toTs)}T23:59:59+07:00`;
  const periodAlarms = s.alarms.filter((a) => a.occurredAt >= fromIso && a.occurredAt <= toIso);

  const csvLines = [
    `"${label}"`,
    `"Site","${SITE_NAME}"`,
    `"Periode","${ymd(fromTs)} s/d ${ymd(toTs)}"`,
    `"Total Boundary Energy (kWh)",${boundaryKwh}`,
    `"Peak Demand (kW)",${Math.round(peakKw * 10) / 10}`,
    "",
    "Tanggal,Hari,Energy (kWh),Peak (kW)",
    ...dailyBreakdown.map((d) => `${d.date},${d.dayName},${d.energyKwh},${d.peakKw}`),
    "",
    "Area,Energy (kWh),Share (%)",
    ...byArea.map((a) => `"${a.name}",${a.energyKwh},${a.pct}`),
    "",
    "Meter Code,Asset Name,Area,Energy (kWh)",
    ...byMeter.map((m) => `${m.meterCode},"${m.assetName}","${m.areaName}",${m.energyKwh}`),
  ];

  return {
    report: {
      period,
      periodLabel: label,
      fromDate: ymd(fromTs),
      toDate: ymd(toTs),
      days: totalDaysRequested,
      generatedAt: toJakartaIso(Date.now()),
      site: SITE_NAME,
      energy: {
        boundaryKwh,
        upstreamKwh,
        avgKw,
        peakKw: Math.round(peakKw * 10) / 10,
        coveragePct: 99.5,
      },
      dailyBreakdown,
      byArea,
      byMeter,
      production: {
        goodTotal: Math.round(prod.totals.todayGood * Math.max(scale, 0)),
        uom: "kg",
        secByLine: prod.lines.map((l) => ({
          line: `${l.lineCode} (${l.name})`,
          sec: l.sec,
          uom: "kWh/kg",
        })),
      },
      reconciliation: {
        meterKwh: recon.overall.meterKwh,
        powerKwh: recon.overall.powerKwh,
        deltaPct: recon.overall.deltaPct,
        withinTolerance: recon.overall.withinTolerance,
      },
      alarms: {
        total: periodAlarms.length,
        bySeverity: {
          critical: periodAlarms.filter((a) => a.severity === "critical").length,
          major: periodAlarms.filter((a) => a.severity === "major").length,
          minor: periodAlarms.filter((a) => a.severity === "minor").length,
        },
        topAlarms: periodAlarms.map((a) => ({
          severity: a.severity,
          message: a.message,
          occurredAt: a.occurredAt,
        })),
      },
    },
    csv: csvLines.join("\n"),
  };
}
