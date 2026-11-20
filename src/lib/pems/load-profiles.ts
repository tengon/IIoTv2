// POEMS PEMS — Per-meter simulated load profiles

export interface LoadProfile {
  baseKw: number;
  minKw: number;
  maxKw: number;
  dutyCycle: number;
  pfBase: number;
  kind: "continuous" | "batch" | "intermittent" | "standby" | "lighting" | "upstream";
}

interface ProfileRule {
  test: RegExp;
  profile: (name: string) => LoadProfile;
}

export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

const rules: ProfileRule[] = [
  { test: /Kubikel Incoming Genset|JB ACB/i, profile: () => ({ baseKw: 0, minKw: 0, maxKw: 4, dutyCycle: 0.05, pfBase: 0.8, kind: "standby" }) },
  {
    test: /Kubikel Incoming PLN|Kubikel MV Trafo|Kubikel Feeder 1/i,
    profile: (n) => {
      const seed = hashSeed(n);
      return { baseKw: 240 + seed * 160, minKw: 120, maxKw: 460, dutyCycle: 1, pfBase: 0.9, kind: "upstream" };
    },
  },
  {
    test: /LVMDP/i,
    profile: (n) => {
      const seed = hashSeed(n);
      return { baseKw: 170 + seed * 110, minKw: 90, maxKw: 340, dutyCycle: 1, pfBase: 0.9, kind: "upstream" };
    },
  },
  { test: /Chiller Extrusion/i, profile: () => ({ baseKw: 88, minKw: 55, maxKw: 120, dutyCycle: 0.92, pfBase: 0.86, kind: "continuous" }) },
  { test: /Chiller Mixing/i, profile: () => ({ baseKw: 72, minKw: 45, maxKw: 98, dutyCycle: 0.9, pfBase: 0.85, kind: "continuous" }) },
  { test: /Chiller IM/i, profile: () => ({ baseKw: 64, minKw: 40, maxKw: 88, dutyCycle: 0.88, pfBase: 0.86, kind: "continuous" }) },
  { test: /Chiller Backup/i, profile: () => ({ baseKw: 5, minKw: 0, maxKw: 95, dutyCycle: 0.08, pfBase: 0.85, kind: "standby" }) },
  { test: /Condenser Pump/i, profile: (n) => ({ baseKw: 18 + hashSeed(n) * 10, minKw: 12, maxKw: 34, dutyCycle: 0.95, pfBase: 0.85, kind: "continuous" }) },
  { test: /Evaporator Pump/i, profile: (n) => ({ baseKw: 15 + hashSeed(n) * 8, minKw: 9, maxKw: 28, dutyCycle: 0.95, pfBase: 0.85, kind: "continuous" }) },
  { test: /Cooling Water (Pump|Return)/i, profile: (n) => ({ baseKw: 11 + hashSeed(n) * 6, minKw: 6, maxKw: 22, dutyCycle: 0.9, pfBase: 0.84, kind: "continuous" }) },
  { test: /Filter Pump|Irrigation|Softwater|Domestic Pump|Make Up Water|PP PUMP|PP CT/i, profile: (n) => ({ baseKw: 12 + hashSeed(n) * 9, minKw: 5, maxKw: 26, dutyCycle: 0.65, pfBase: 0.84, kind: "intermittent" }) },
  { test: /Scum Chamber/i, profile: () => ({ baseKw: 7, minKw: 3, maxKw: 12, dutyCycle: 0.5, pfBase: 0.83, kind: "intermittent" }) },
  { test: /Mixing Plant Cooling/i, profile: () => ({ baseKw: 22, minKw: 12, maxKw: 33, dutyCycle: 0.85, pfBase: 0.85, kind: "continuous" }) },
  { test: /SDB GROUP/i, profile: (n) => ({ baseKw: 95 + hashSeed(n) * 45, minKw: 40, maxKw: 175, dutyCycle: 0.82, pfBase: 0.88, kind: "batch" }) },
  { test: /SDB IM MACHINE/i, profile: () => ({ baseKw: 88, minKw: 35, maxKw: 150, dutyCycle: 0.78, pfBase: 0.87, kind: "batch" }) },
  { test: /SDB PPR/i, profile: () => ({ baseKw: 38, minKw: 15, maxKw: 68, dutyCycle: 0.72, pfBase: 0.86, kind: "batch" }) },
  { test: /PP MIXING PLANT/i, profile: () => ({ baseKw: 105, minKw: 45, maxKw: 160, dutyCycle: 0.8, pfBase: 0.87, kind: "batch" }) },
  { test: /SCADA/i, profile: (n) => ({ baseKw: 24 + hashSeed(n) * 10, minKw: 14, maxKw: 42, dutyCycle: 0.9, pfBase: 0.85, kind: "continuous" }) },
  { test: /Pelletizer/i, profile: () => ({ baseKw: 42, minKw: 18, maxKw: 66, dutyCycle: 0.7, pfBase: 0.86, kind: "batch" }) },
  { test: /BIGBAG|HOIST CRANE/i, profile: (n) => ({ baseKw: 26 + hashSeed(n) * 12, minKw: 2, maxKw: 55, dutyCycle: 0.4, pfBase: 0.82, kind: "intermittent" }) },
  { test: /CRUSHER|PULVURIZER|BOX SCRAP/i, profile: (n) => ({ baseKw: 55 + hashSeed(n) * 25, minKw: 10, maxKw: 95, dutyCycle: 0.55, pfBase: 0.84, kind: "batch" }) },
  { test: /PP FAN|Exhaust/i, profile: () => ({ baseKw: 14, minKw: 6, maxKw: 24, dutyCycle: 0.75, pfBase: 0.83, kind: "continuous" }) },
  { test: /HVAC/i, profile: () => ({ baseKw: 42, minKw: 18, maxKw: 70, dutyCycle: 0.7, pfBase: 0.88, kind: "batch" }) },
  { test: /UPS/i, profile: (n) => ({ baseKw: 6 + hashSeed(n) * 5, minKw: 3, maxKw: 16, dutyCycle: 1, pfBase: 0.9, kind: "continuous" }) },
  { test: /^LP |LP EMG|LP OUTDOOR|LP OFFICE|LP PRODUCTION|LP CHILLER/i, profile: (n) => ({ baseKw: 7 + hashSeed(n) * 8, minKw: 2, maxKw: 20, dutyCycle: 0.85, pfBase: 0.92, kind: "lighting" }) },
  { test: /GUARD HOUSE|TRUCK SCALE|QC LAB|BATTERY CHARGER|Akses tangga|Ruang Panel MTC/i, profile: (n) => ({ baseKw: 3 + hashSeed(n) * 3, minKw: 0.8, maxKw: 8, dutyCycle: 0.7, pfBase: 0.88, kind: "continuous" }) },
];

const fallback: LoadProfile = {
  baseKw: 12,
  minKw: 2,
  maxKw: 26,
  dutyCycle: 0.7,
  pfBase: 0.85,
  kind: "intermittent",
};

export function resolveLoadProfile(assetName: string): LoadProfile {
  for (const rule of rules) {
    if (rule.test.test(assetName)) return rule.profile(assetName);
  }
  return { ...fallback, baseKw: fallback.baseKw + hashSeed(assetName) * 6 };
}

export function dailyShapeFactor(kind: LoadProfile["kind"], hourJakarta: number): number {
  if (kind === "standby") return 1;
  if (kind === "lighting") {
    if (hourJakarta >= 18 || hourJakarta < 6) return 1.15;
    if (hourJakarta >= 6 && hourJakarta < 8) return 0.9;
    return 0.55;
  }
  if (kind === "upstream" || kind === "continuous") {
    if (hourJakarta >= 8 && hourJakarta < 21) return 1.08;
    if (hourJakarta >= 6 && hourJakarta < 8) return 0.95;
    return 0.72;
  }
  if (hourJakarta >= 8 && hourJakarta < 17) return 1.1;
  if (hourJakarta >= 17 && hourJakarta < 22) return 0.85;
  return 0.45;
}
