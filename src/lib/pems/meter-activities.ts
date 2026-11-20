// POEMS PEMS — "Group Activity" sub-activities for the Meters tab.

import type { MeterRow } from "@/lib/pems/api-types";

export interface SubActivityDef {
  code: string;
  name: string;
  groupCode: string;
  sortOrder: number;
  assets: number[];
}

export const SUB_ACTIVITIES: SubActivityDef[] = [
  { code: "in-pln", name: "PLN Incoming", groupCode: "INCOMING", sortOrder: 0, assets: [4, 9] },
  { code: "in-genset", name: "Genset", groupCode: "INCOMING", sortOrder: 1, assets: [2, 3] },
  { code: "in-feeder", name: "Feeders", groupCode: "INCOMING", sortOrder: 2, assets: [5, 6] },
  { code: "in-jbacb", name: "JB ACB", groupCode: "INCOMING", sortOrder: 3, assets: [7] },
  { code: "in-mvtrafo", name: "MV Trafo Cubicles", groupCode: "INCOMING", sortOrder: 4, assets: [10, 11, 12, 13] },
  { code: "in-lvmdp", name: "LVMDP Panels", groupCode: "INCOMING", sortOrder: 5, assets: [14, 15, 16, 17] },

  { code: "ut-cool-mixing", name: "Cooling system Mixing", groupCode: "UTILITY", sortOrder: 0, assets: [28, 30, 36] },
  { code: "ut-cool-ext", name: "Cooling system Extrusion", groupCode: "UTILITY", sortOrder: 1, assets: [26, 31, 35, 38, 40] },
  { code: "ut-cool-im", name: "Cooling system IM", groupCode: "UTILITY", sortOrder: 2, assets: [29, 32, 37] },
  { code: "ut-cool-backup", name: "Cooling system back up", groupCode: "UTILITY", sortOrder: 3, assets: [27, 33] },
  { code: "ut-cool-main", name: "Cooling system main plant & CT", groupCode: "UTILITY", sortOrder: 4, assets: [18, 19, 20, 21] },

  { code: "cp-vsd75", name: "VSD 75", groupCode: "COMPRESSOR", sortOrder: 0, assets: [] },
  { code: "cp-fix75a", name: "Fix 75 (1)", groupCode: "COMPRESSOR", sortOrder: 1, assets: [] },
  { code: "cp-fix75b", name: "Fix 75 (2)", groupCode: "COMPRESSOR", sortOrder: 2, assets: [] },
  { code: "cp-drier", name: "Drier", groupCode: "COMPRESSOR", sortOrder: 3, assets: [] },

  { code: "fa-hvac", name: "HVAC", groupCode: "FACILITY", sortOrder: 0, assets: [55, 61] },
  { code: "fa-light-office", name: "Lighting office", groupCode: "FACILITY", sortOrder: 1, assets: [56] },
  { code: "fa-cleanwater", name: "Clean Water system + Fire Fighting", groupCode: "FACILITY", sortOrder: 2, assets: [22, 23, 24, 25, 41] },
  { code: "fa-light-prod", name: "Lighting production", groupCode: "FACILITY", sortOrder: 3, assets: [58] },
  { code: "fa-light-emg", name: "Lighting emergency", groupCode: "FACILITY", sortOrder: 4, assets: [57, 59] },
  { code: "fa-light-outdoor", name: "Lighting outdoor", groupCode: "FACILITY", sortOrder: 5, assets: [64] },
  { code: "fa-ups", name: "UPS - server", groupCode: "FACILITY", sortOrder: 6, assets: [69] },
  { code: "fa-building", name: "Building & others", groupCode: "FACILITY", sortOrder: 7, assets: [1, 8, 68] },

  { code: "ex-line1", name: "Line 1 (SDB 3)", groupCode: "EXTRUSION", sortOrder: 0, assets: [52] },
  { code: "ex-line2-3", name: "Line 2–3 (SDB 2)", groupCode: "EXTRUSION", sortOrder: 1, assets: [51] },
  { code: "ex-line4-6", name: "Line 4–6 (SDB 1)", groupCode: "EXTRUSION", sortOrder: 2, assets: [50] },
  { code: "ex-scada", name: "SCADA & control", groupCode: "EXTRUSION", sortOrder: 3, assets: [47] },

  { code: "ij-im", name: "IM 1–11 (SDB IM)", groupCode: "INJECTION", sortOrder: 0, assets: [53] },
  { code: "ij-ppr", name: "SDB PPR", groupCode: "INJECTION", sortOrder: 1, assets: [54] },

  { code: "mx-hotcold", name: "Hot & Cold Mix - material convey", groupCode: "MIXING", sortOrder: 0, assets: [42] },
  { code: "mx-pelletizer", name: "Pelletizer", groupCode: "MIXING", sortOrder: 1, assets: [48] },
  { code: "mx-debagging", name: "Debagging (Big Bag)", groupCode: "MIXING", sortOrder: 2, assets: [49] },
  { code: "mx-panel", name: "Panel, UPS & SCADA Mixing", groupCode: "MIXING", sortOrder: 3, assets: [43, 44, 45, 46] },

  { code: "ot-qc", name: "QC equipment", groupCode: "OTHER", sortOrder: 0, assets: [62] },
  { code: "ot-crane", name: "Crane", groupCode: "OTHER", sortOrder: 1, assets: [60] },
  { code: "ot-crusher", name: "Crusher", groupCode: "OTHER", sortOrder: 2, assets: [65, 66] },
  { code: "ot-battery", name: "Batre Charger", groupCode: "OTHER", sortOrder: 3, assets: [63] },
  { code: "ot-truckscale", name: "Truck scale", groupCode: "OTHER", sortOrder: 4, assets: [67] },
];

const SUB_BY_ASSET = new Map<number, SubActivityDef>();
for (const s of SUB_ACTIVITIES) {
  for (const a of s.assets) {
    if (!SUB_BY_ASSET.has(a)) SUB_BY_ASSET.set(a, s);
  }
}

const SUB_BY_CODE = new Map(SUB_ACTIVITIES.map((s) => [s.code, s]));

export function assetNumOf(m: { assetCode: string; meterCode: string }): number {
  const raw = m.assetCode.split("-").pop() ?? m.meterCode.split("-").pop() ?? "";
  const n = Number(raw);
  return Number.isFinite(n) ? n : Number.NaN;
}

export function subActivityFor(assetNum: number): SubActivityDef | undefined {
  return Number.isFinite(assetNum) ? SUB_BY_ASSET.get(assetNum) : undefined;
}

export function subActivityDef(code: string): SubActivityDef | undefined {
  return SUB_BY_CODE.get(code);
}

export function subActivitiesForGroup(groupCode: string): SubActivityDef[] {
  return SUB_ACTIVITIES.filter((s) => s.groupCode === groupCode).sort(
    (a, b) => a.sortOrder - b.sortOrder
  );
}

export function partitionBySubActivity(
  groupCode: string,
  meters: MeterRow[]
): Array<{ def: SubActivityDef; meters: MeterRow[] }> {
  const defs = subActivitiesForGroup(groupCode);
  const buckets = new Map<string, MeterRow[]>(defs.map((d) => [d.code, []]));
  const general: MeterRow[] = [];
  for (const m of meters) {
    const def = subActivityFor(assetNumOf(m));
    const bucket = def ? buckets.get(def.code) : undefined;
    if (bucket) bucket.push(m);
    else general.push(m);
  }
  const out = defs
    .map((def) => ({ def, meters: buckets.get(def.code)! }))
    .filter((s) => s.meters.length > 0);
  if (general.length > 0) {
    out.push({
      def: {
        code: "general",
        name: "General",
        groupCode,
        sortOrder: Number.MAX_SAFE_INTEGER,
        assets: [],
      },
      meters: general,
    });
  }
  return out;
}
