// POEMS PEMS — shared formatting helpers and palette (client-safe)

export const AREA_COLORS: Record<string, string> = {
  EXTR: "#F97316", // orange — Extrusion
  INJ: "#EAB308", // amber — Injection Molding
  MIX: "#22C55E", // green — Mixing Plant
  UTIL: "#14B8A6", // teal — Utility & Chiller
  CRUSH: "#EF4444", // red — Crusher PVC
  BLDG: "#A855F7", // purple — Buildings
  UNASSIGNED: "#A8A29E", // stone
};

export function areaColor(code: string): string {
  return AREA_COLORS[code] ?? "#A8A29E";
}

export function fmtPower(kw: number | null | undefined, digits = 1): string {
  if (kw === null || kw === undefined || Number.isNaN(kw)) return "—";
  if (Math.abs(kw) >= 1000) return `${(kw / 1000).toFixed(2)} MW`;
  return `${kw.toFixed(digits)} kW`;
}

export function fmtEnergy(kwh: number | null | undefined): string {
  if (kwh === null || kwh === undefined || Number.isNaN(kwh)) return "—";
  if (Math.abs(kwh) >= 1000) return `${(kwh / 1000).toFixed(2)} MWh`;
  if (Math.abs(kwh) >= 100) return `${kwh.toFixed(1)} kWh`;
  return `${kwh.toFixed(2)} kWh`;
}

export function fmtNum(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function fmtInt(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return Math.round(v).toLocaleString("en-US");
}

export function timeLabel(iso: string): string {
  return iso.slice(11, 16);
}

export function dateTimeLabel(iso: string): string {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dd = iso.slice(8, 10);
  const mo = months[parseInt(iso.slice(5, 7)) - 1] ?? "";
  return `${dd} ${mo} ${iso.slice(11, 16)}`;
}

export function agoLabel(iso: string | null, nowMs: number = Date.now()): string {
  if (!iso) return "never";
  const delta = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  if (delta < 60) return `${delta}s ago`;
  if (delta < 3600) return `${Math.floor(delta / 60)}m ago`;
  return `${Math.floor(delta / 3600)}h ago`;
}

export const ASSET_TYPE_LABELS: Record<string, string> = {
  incoming: "Incoming",
  transformer_cubicle: "MV Transformer Cubicle",
  transformer: "Transformer",
  lvmdp: "LVMDP",
  feeder: "Feeder",
  distribution_panel: "Distribution Panel",
  sub_distribution_panel: "Sub-distribution Panel",
  motor_panel: "Motor Panel",
  lighting_panel: "Lighting Panel",
  ups_panel: "UPS Panel",
  equipment: "Equipment",
  other: "Other",
};

export const METER_STATUS_LABELS: Record<string, string> = {
  available: "Available",
  available_unused: "Available (unused)",
  not_used: "Not used",
  unknown: "Unresolved",
  not_applicable: "N/A",
};

export const SEVERITY_STYLES: Record<string, string> = {
  critical: "bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-900",
  major: "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-900",
  minor: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900",
  info: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
};
