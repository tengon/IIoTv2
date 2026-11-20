// POEMS PEMS — Equipment grouping for the Meters tab.

export interface MeterGroupDef {
  code: string;
  name: string;
  description: string;
  sortOrder: number;
}

export const METER_GROUPS: MeterGroupDef[] = [
  {
    code: "INCOMING",
    name: "Incoming & Distribution",
    description: "PLN & genset incoming, MV cubicles, LVMDP, feeders",
    sortOrder: 0,
  },
  {
    code: "UTILITY",
    name: "Utility",
    description: "Cooling system Mixing / Extrusion / IM / backup & chiller plant pumps",
    sortOrder: 1,
  },
  {
    code: "COMPRESSOR",
    name: "Compressor",
    description: "Compressed air: VSD & fixed compressors, air drier",
    sortOrder: 2,
  },
  {
    code: "FACILITY",
    name: "Facility",
    description: "HVAC, office & production lighting, clean water system, UPS",
    sortOrder: 3,
  },
  {
    code: "OTHER",
    name: "Other Equipment",
    description: "QC equipment, crane, crusher, battery charger",
    sortOrder: 4,
  },
  {
    code: "EXTRUSION",
    name: "Extrusion",
    description: "Extrusion lines 1–6",
    sortOrder: 5,
  },
  {
    code: "MIXING",
    name: "Mixing",
    description: "Hot & cold mix convey, pelletizer, debagging, cargo lift",
    sortOrder: 6,
  },
  {
    code: "INJECTION",
    name: "Injection",
    description: "Injection molding machines IM 1–11",
    sortOrder: 7,
  },
];

const GROUP_BY_CODE = new Map(METER_GROUPS.map((g) => [g.code, g]));

export function meterGroupDef(code: string): MeterGroupDef | undefined {
  return GROUP_BY_CODE.get(code);
}

export function meterGroupName(code: string): string {
  return GROUP_BY_CODE.get(code)?.name ?? code;
}

export function meterGroupFor(asset: {
  assetCode: string;
  assetName: string;
  assetType: string;
  areaCode: string;
}): string {
  const num = Number(asset.assetCode.split("-").pop());
  if (Number.isFinite(num)) {
    if (num >= 2 && num <= 7) return "INCOMING";
    if (num === 8) return "FACILITY";
    if (num >= 9 && num <= 17) return "INCOMING";
    if (num >= 18 && num <= 21) return "UTILITY";
    if (num >= 22 && num <= 25) return "FACILITY";
    if (num >= 26 && num <= 40) return "UTILITY";
    if (num === 41) return "FACILITY";
    if (num >= 42 && num <= 46) return "MIXING";
    if (num === 47) return "EXTRUSION";
    if (num === 48 || num === 49) return "MIXING";
    if (num >= 50 && num <= 52) return "EXTRUSION";
    if (num === 53 || num === 54) return "INJECTION";
    if (num >= 55 && num <= 59) return "FACILITY";
    if (num === 60 || num === 62 || num === 63) return "OTHER";
    if (num === 61) return "FACILITY";
    if (num === 64) return "FACILITY";
    if (num === 65 || num === 66) return "OTHER";
    if (num === 67) return "OTHER";
    if (num === 68) return "FACILITY";
    if (num === 69) return "FACILITY";
    if (num === 70) return "INCOMING";
    if (num === 71) return "OTHER";
  }

  const t = asset.assetType;
  const n = asset.assetName.toUpperCase();
  if (
    t === "incoming" ||
    t === "transformer_cubicle" ||
    t === "lvmdp" ||
    n.includes("INCOMING") ||
    n.includes("TRAFO") ||
    n.includes("LVMDP") ||
    n.includes("FEEDER")
  ) {
    return "INCOMING";
  }
  if (
    n.includes("CHILLER") ||
    n.includes("COOLING") ||
    n.includes("CONDENSER") ||
    n.includes("EVAPORATOR") ||
    n.includes("COOLING TOWER") ||
    (n.includes("PUMP") && asset.areaCode === "UTIL")
  ) {
    return "UTILITY";
  }
  if (n.includes("COMPRESSOR") || n.includes("DRIER") || n.includes("DRYER") || n.includes("VSD") || n.includes("AIR ")) {
    return "COMPRESSOR";
  }
  if (n.includes("IM ") || n.includes("IM MACHINE") || asset.areaCode === "INJ") {
    return "INJECTION";
  }
  if (asset.areaCode === "EXTR" || n.includes("EXTRUSION")) {
    return "EXTRUSION";
  }
  if (asset.areaCode === "MIX" || n.includes("MIXING") || n.includes("PELLETIZER") || n.includes("BIGBAG")) {
    return "MIXING";
  }
  if (
    n.includes("HVAC") ||
    n.includes("LP ") ||
    n.includes("LIGHT") ||
    n.includes("UPS") ||
    n.includes("GUARD") ||
    n.includes("WATER") ||
    asset.areaCode === "BLDG"
  ) {
    return "FACILITY";
  }
  if (
    n.includes("QC") ||
    n.includes("CRANE") ||
    n.includes("CRUSHER") ||
    n.includes("BATTERY") ||
    n.includes("SCALE") ||
    asset.areaCode === "CRUSH"
  ) {
    return "OTHER";
  }
  return "OTHER";
}
