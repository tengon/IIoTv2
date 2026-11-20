// POEMS PEMS — Shared API response contracts (frontend <-> backend)

export interface SimulatorStatus {
  running: boolean;
  tickMs: number;
  tickCount: number;
  lastTickAt: number | null;
  lastTickDurationMs: number;
  messagesSent: number;
  anomaliesEnabled: boolean;
  meterCount: number;
}

export interface OverviewKpis {
  livePowerKw: number;
  livePowerDeltaPct: number | null;
  energyTodayKwh: number;
  energyYesterdayKwh: number;
  avgPowerFactor: number | null;
  metersOnline: number;
  metersTotal: number;
  activeAlarms: number;
  criticalAlarms: number;
  boundaryEnergyTodayKwh: number;
  upstreamEnergyTodayKwh: number;
}

export interface PowerTrendPoint {
  time: string; // ISO with +07:00
  kw: number;
  estimated?: boolean;
}

export interface AreaEnergyRow {
  areaCode: string;
  name: string;
  energyKwh: number;
  coveragePct: number;
  metersCount: number;
}

export interface AlarmSummaryRow {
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
}

export interface PipelineStats {
  completedLastHour: number;
  rejectedLastHour: number;
  duplicatesLastHour: number;
  avgLatencyMs: number;
  maxLatencyMs: number;
}

export interface TopConsumerRow {
  meterId: string;
  meterCode: string;
  assetName: string;
  areaName: string;
  areaCode: string;
  kw: number;
  pf: number | null;
  online: boolean;
}

export interface OverviewResponse {
  generatedAt: string;
  site: { name: string; siteCode: string; timezone: string };
  simulator: SimulatorStatus;
  kpis: OverviewKpis;
  powerTrend: PowerTrendPoint[];
  areaEnergy: AreaEnergyRow[];
  meterStatus: { online: number; stale: number; offline: number; total: number };
  pipeline: PipelineStats;
  recentAlarms: AlarmSummaryRow[];
  topConsumers: TopConsumerRow[];
  messagingHealth: { mosquitto: "online"; bridge: "online"; rabbitmq: "online"; workers: "online" };
}

export interface AssetMeterInfo {
  id: string;
  meterCode: string;
  enabled: boolean;
  commissioned: boolean;
  lastSeenAt: string | null;
  online: boolean;
  liveKw: number | null;
}

export interface AssetRow {
  id: string;
  assetCode: string;
  assetName: string;
  assetType: string;
  functionDescription: string | null;
  physicalLocation: string | null;
  meterStatus: string;
  operationalStatus: string;
  verificationStatus: string;
  areaCode: string;
  areaName: string;
  sourceRecordNo: number | null;
  notes: string | null;
  isBoundaryMeter: boolean;
  meter: AssetMeterInfo | null;
}

export interface AssetsResponse {
  total: number;
  page: number;
  pageSize: number;
  stats: { available: number; availableUnused: number; notUsed: number; unknown: number; metersEnabled: number };
  areas: Array<{ code: string; name: string }>;
  assets: AssetRow[];
}

export interface MeterLive {
  kw: number | null;
  pf: number | null;
  freq: number | null;
  v1: number | null;
  v2: number | null;
  v3: number | null;
  i1: number | null;
  i2: number | null;
  i3: number | null;
  energyKwh: number | null;
  ts: string | null;
  quality: string;
}

export interface MeterRow {
  id: string;
  meterCode: string;
  assetCode: string;
  assetName: string;
  assetType: string;
  groupCode: string;
  areaCode: string;
  areaName: string;
  gatewayCode: string | null;
  enabled: boolean;
  commissioned: boolean;
  online: boolean;
  lastSeenAt: string | null;
  todayKwh: number;
  live: MeterLive;
}

export interface MeterGroupInfo {
  code: string;
  name: string;
  description: string;
}

export interface MetersResponse {
  meters: MeterRow[];
  stats: { online: number; total: number; todayEnergyKwh: number };
  areas: Array<{ code: string; name: string }>;
  groups: MeterGroupInfo[];
}

export interface MeterHistoryPoint {
  time: string;
  kw: number | null;
  pf: number | null;
  vAvg: number | null;
  iAvg: number | null;
}

export interface MeterIntervalPoint {
  intervalStart: string;
  energyMeterKwh: number | null;
  energyPowerIntegratedKwh: number | null;
  energySelectedKwh: number | null;
  deltaPct: number | null;
  method: string;
  quality: string;
}

export interface MeterDetailResponse {
  meter: MeterRow & {
    manufacturer: string;
    model: string;
    serialNumber: string | null;
    protocol: string;
    slaveId: number | null;
    ctPrimaryA: number;
    ctSecondaryA: number;
    energyMultiplier: number;
    pollingIntervalSeconds: number;
  };
  range: string;
  history: MeterHistoryPoint[];
  energyCumulative: Array<{ time: string; kwh: number }>;
  intervals: MeterIntervalPoint[];
  reconciliation: {
    meterKwh: number;
    powerKwh: number;
    deltaKwh: number;
    deltaPct: number | null;
    tolerancePct: number;
    withinTolerance: boolean | null;
  };
  totals: { rangeKwh: number; avgKw: number | null; peakKw: number | null; coveragePct: number };
}

export interface EnergySummaryResponse {
  from: string;
  to: string;
  bucket: string;
  totals: {
    boundaryEnergyKwh: number;
    upstreamEnergyKwh: number;
    avgKw: number | null;
    peakKw: number | null;
    coveragePct: number;
  };
  series: Array<{ time: string } & Record<string, number | null>>;
  seriesAreaCodes: string[];
  areas: AreaEnergyRow[];
  topAssets: Array<{ assetCode: string; assetName: string; areaName: string; energyKwh: number; coveragePct: number }>;
  boundaryPolicyNote: string;
}

export interface ReconciliationResponse {
  window: { from: string; to: string };
  overall: {
    meterKwh: number;
    powerKwh: number;
    deltaKwh: number;
    deltaPct: number | null;
    tolerancePct: number;
    withinTolerance: boolean | null;
  };
  byMeter: Array<{
    meterCode: string;
    assetName: string;
    areaName: string;
    meterKwh: number;
    powerKwh: number;
    deltaKwh: number;
    deltaPct: number | null;
    status: "ok" | "deviation" | "estimated" | "no_data";
  }>;
  stats: { totalIntervals: number; estimatedIntervals: number; resetEvents: number };
}

export interface ProductionLineRow {
  id: string;
  lineCode: string;
  name: string;
  areaName: string;
  productName: string;
  uom: string;
  todayGood: number;
  todayReject: number;
  energyKwh: number | null;
  sec: number | null;
  shiftTotals: Array<{ shift: string; good: number }>;
  hourly: Array<{ time: string; good: number; reject: number }>;
}

export interface ProductionResponse {
  generatedAt: string;
  lines: ProductionLineRow[];
  totals: { todayGood: number; todayReject: number; avgSec: number | null };
  note: string;
}

export interface PipelineMessageRow {
  id: string;
  messageId: string;
  topic: string;
  status: string;
  rejectReason: string | null;
  sizeBytes: number;
  latencyMs: number | null;
  mqttReceivedAt: string;
  amqpPublishedAt: string | null;
  persistedAt: string | null;
  meterCode: string | null;
}

export interface PipelineResponse {
  simulator: SimulatorStatus;
  topology: {
    exchanges: Array<{ name: string; type: string; routingKey: string; queue: string; dlq: string; publishedLastHour: number }>;
  };
  stats: {
    mqttReceivedLastHour: number;
    bridgeValidated: number;
    amqpConfirmed: number;
    consumed: number;
    persisted: number;
    rejected: number;
    duplicates: number;
    avgBridgeLatencyMs: number | null;
    avgEndToEndLatencyMs: number | null;
    dlqTotal: number;
  };
  stageFlow: Array<{ stage: string; count: number }>;
  messages: PipelineMessageRow[];
  brokerConfig: {
    mosquitto: { listener: string; qos: number; persistence: string; acl: string };
    rabbitmq: { vhost: string; publisherConfirms: boolean; persistent: boolean; prefetch: number };
    bridge: { subscription: string; clientId: string };
  };
}

export interface ReportResponse {
  report: {
    period: string;
    periodLabel: string;
    fromDate?: string;
    toDate?: string;
    days?: number;
    generatedAt: string;
    site: string;
    energy: { boundaryKwh: number; upstreamKwh: number; avgKw: number | null; peakKw: number | null; coveragePct: number };
    dailyBreakdown?: Array<{
      date: string;
      dayName: string;
      energyKwh: number;
      peakKw: number;
      isWeekend: boolean;
      isFuture: boolean;
    }>;
    byArea: Array<{ name: string; energyKwh: number; pct: number }>;
    byMeter: Array<{ meterCode: string; assetName: string; areaName: string; energyKwh: number }>;
    production: { goodTotal: number; uom: string; secByLine: Array<{ line: string; sec: number | null; uom: string }> } | null;
    reconciliation: { meterKwh: number; powerKwh: number; deltaPct: number | null; withinTolerance: boolean | null };
    alarms: { total: number; bySeverity: Record<string, number>; topAlarms: Array<{ severity: string; message: string; occurredAt: string }> };
  };
  csv: string;
}
