// POEMS PEMS — Engineering constants

export const MQTT_BASE = "poems/pems/v1";
export const UNS_TOPIC_PATTERN = "{Enterprise}/{Site}/{Area}/{Line}/{Cell}/{Functional_Domain}/{Metric}";
export const MQTT_TOPICS = {
  gatewayStatus: (siteId: string, gatewayId: string) =>
    `${MQTT_BASE}/site/${siteId}/gateway/${gatewayId}/status`,
  meterTelemetry: (siteId: string, meterId: string) =>
    `${MQTT_BASE}/site/${siteId}/meter/${meterId}/telemetry`,
  meterEnergy: (siteId: string, meterId: string) =>
    `${MQTT_BASE}/site/${siteId}/meter/${meterId}/energy`,
  meterEvent: (siteId: string, meterId: string) =>
    `${MQTT_BASE}/site/${siteId}/meter/${meterId}/event`,
  unsElectric: (
    enterprise = "Wavin",
    site = "Batang",
    area = "Extrution",
    line = "Line_1",
    cell = "Extrude",
    functionalDomain = "Wages",
    metric = "Electric"
  ) => `${enterprise}/${site}/${area}/${line}/${cell}/${functionalDomain}/${metric}`,
  unsOeeStatus: (
    enterprise = "Wavin",
    site = "Batang",
    area = "Extrution",
    line = "Line_1",
    cell = "Extrude"
  ) => `${enterprise}/${site}/${area}/${line}/${cell}/OEE/Status`,
};

export const BRIDGE_MQTT_SUBSCRIPTION = `${MQTT_BASE}/site/+/meter/+/telemetry`;

export const AMQP_VHOST = "/pems";

export const EXCHANGES = [
  { name: "pems.telemetry", type: "topic", routingKey: "meter.telemetry", queue: "q.telemetry.ingest", dlq: "q.telemetry.dlq" },
  { name: "pems.energy", type: "topic", routingKey: "energy.calculate", queue: "q.energy.calculate", dlq: "q.energy.dlq" },
  { name: "pems.production", type: "topic", routingKey: "production.*", queue: "q.production.sync", dlq: "q.production.dlq" },
  { name: "pems.alarm", type: "topic", routingKey: "alarm.*", queue: "q.alarm.process", dlq: "q.alarm.dlq" },
  { name: "pems.report", type: "topic", routingKey: "report.*", queue: "q.report.generate", dlq: "q.report.dlq" },
] as const;

export const DLQ_QUEUES = [
  "q.telemetry.dlq",
  "q.energy.dlq",
  "q.production.dlq",
  "q.alarm.dlq",
  "q.report.dlq",
] as const;

export const DEFAULT_EXCHANGE = "pems.telemetry";
export const DEFAULT_ROUTING_KEY = "meter.telemetry";
export const DEFAULT_QUEUE = "q.telemetry.ingest";

export const ENERGY_CONFIG = {
  reconciliationTolerancePct: 5,
  epsilonKwh: 0.0001,
  rolloverGuardKwh: -50,
  calculationVersion: "1.0",
  staleMeterSeconds: 120,
};

export const SIMULATOR = {
  tickMs: 5000,
  energySnapshotEveryTicks: 6,
  rawTelemetryRetentionHours: 2,
  energyReadingRetentionHours: 3,
  energyIntervalRetentionDays: 7,
  pipelineLogRetention: 1600,
};

export const AREA_CATALOG: Record<
  string,
  { name: string; type: string; boundary: boolean; sortOrder: number }
> = {
  EXTR: { name: "Extrusion", type: "production", boundary: true, sortOrder: 1 },
  INJ: { name: "Injection Molding", type: "production", boundary: true, sortOrder: 2 },
  MIX: { name: "Mixing Plant", type: "production", boundary: true, sortOrder: 3 },
  UTIL: { name: "Utility & Chiller Plant", type: "utility", boundary: true, sortOrder: 4 },
  CRUSH: { name: "Crusher PVC", type: "production", boundary: true, sortOrder: 5 },
  BLDG: { name: "Buildings & Ancillary", type: "building", boundary: true, sortOrder: 6 },
  UNASSIGNED: { name: "Unassigned / Pending Survey", type: "other", boundary: false, sortOrder: 99 },
};

export const UPSTREAM_ASSET_TYPES = new Set([
  "incoming",
  "transformer_cubicle",
  "lvmdp",
  "feeder",
]);

export const SEVERITY_ORDER: Record<string, number> = {
  critical: 0,
  major: 1,
  minor: 2,
  info: 3,
};

export const ALARM_DEDUP_WINDOW_MS = 60 * 60 * 1000;

export const TENANT_CODE = "POEMS";
export const SITE_CODE = "BTG";
export const SITE_NAME = "POEMS Plant Batang";
