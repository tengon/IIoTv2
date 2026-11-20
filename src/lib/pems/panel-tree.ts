// POEMS PEMS — Panel distribution tree for the Meters tab ("Panel Distribution" view).

export type PanelNodeType =
  | "root"
  | "mv"
  | "lvmdp"
  | "sdb"
  | "panel"
  | "load"
  | "component";

export interface PanelNodeDef {
  id: string;
  name: string;
  type: PanelNodeType;
  meters?: number[];
  children?: PanelNodeDef[];
}

export interface PanelNode extends PanelNodeDef {
  depth: number;
  assetNums: number[];
  loadAssetNums: number[];
  ancestorIds: string[];
}

const BOUNDARY_TYPES: ReadonlySet<PanelNodeType> = new Set(["root", "mv", "lvmdp"]);

const LINE_COMPONENTS = ["Extruder", "Vacuum Cooling Unit", "Haul-Off", "Cutting", "Belling"];

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function lineNode(id: string, name: string): PanelNodeDef {
  return {
    id,
    name,
    type: "load",
    children: LINE_COMPONENTS.map((c) => ({
      id: `${id}-${slug(c)}`,
      name: c,
      type: "component" as const,
    })),
  };
}

function imNodes(): PanelNodeDef[] {
  return Array.from({ length: 11 }, (_, i) => ({
    id: `im-${i + 1}`,
    name: `IM ${String(i + 1).padStart(2, "0")}`,
    type: "load" as const,
  }));
}

const RAW_TREE: PanelNodeDef = {
  id: "mv-pln",
  name: "MV PLN",
  type: "root",
  meters: [2, 3, 4, 5, 6, 7, 9],
  children: [
    {
      id: "mv-1",
      name: "MV 1",
      type: "mv",
      meters: [10],
      children: [
        {
          id: "lvmdp-1",
          name: "LVMDP 1",
          type: "lvmdp",
          meters: [14],
          children: [
            {
              id: "utility-system",
              name: "Utility System",
              type: "panel",
              children: [
                { id: "chiller", name: "Chiller", type: "panel", meters: [26, 27, 28, 29] },
                {
                  id: "cooling-pump",
                  name: "Cooling Pump",
                  type: "panel",
                  meters: [18, 30, 31, 32, 33, 35, 36, 37, 38, 40],
                },
                { id: "cooling-tower", name: "Cooling Tower", type: "panel", meters: [19, 20] },
                { id: "fire-fighting", name: "Fire Fighting System", type: "panel", meters: [21, 25] },
                {
                  id: "water-system",
                  name: "Water System",
                  type: "panel",
                  meters: [22, 23, 24, 41],
                },
              ],
            },
            { id: "compressor", name: "Compressor", type: "panel" },
            { id: "hvac", name: "HVAC", type: "panel", meters: [55, 61] },
            { id: "charger-battery", name: "Charger Battery", type: "panel", meters: [63] },
            { id: "cargo-lift-mixing", name: "Cargo Lift Mixing", type: "panel" },
            { id: "crane", name: "Crane", type: "panel", meters: [60] },
            {
              id: "ups-building",
              name: "UPS & Building",
              type: "panel",
              children: [
                { id: "ups-server", name: "UPS Server", type: "panel", meters: [69] },
                { id: "power-house", name: "Power House", type: "panel", meters: [1] },
                { id: "guard-house-1", name: "Guard House 1", type: "panel", meters: [8] },
                { id: "guard-house-2", name: "Guard House 2", type: "panel", meters: [68] },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "mv-2",
      name: "MV 2",
      type: "mv",
      meters: [11],
      children: [
        {
          id: "lvmdp-2",
          name: "LVMDP 2",
          type: "lvmdp",
          meters: [15],
          children: [
            {
              id: "sdb-2",
              name: "SDB 2",
              type: "sdb",
              meters: [51],
              children: [lineNode("line-2", "Line 2"), lineNode("line-3", "Line 3")],
            },
            { id: "sdb-ppr", name: "SDB PPR", type: "sdb", meters: [54] },
            { id: "scada-2", name: "SCADA 2 (Extrusion)", type: "panel", meters: [47] },
          ],
        },
      ],
    },
    {
      id: "mv-3",
      name: "MV 3",
      type: "mv",
      meters: [12],
      children: [
        {
          id: "lvmdp-3",
          name: "LVMDP 3",
          type: "lvmdp",
          meters: [16],
          children: [
            {
              id: "sdb-im",
              name: "SDB IM",
              type: "sdb",
              meters: [53],
              children: imNodes(),
            },
            {
              id: "sdb-1",
              name: "SDB 1",
              type: "sdb",
              meters: [50],
              children: [
                lineNode("line-4", "Line 4"),
                lineNode("line-5", "Line 5"),
                lineNode("line-6", "Line 6"),
              ],
            },
          ],
        },
      ],
    },
    {
      id: "mv-4",
      name: "MV 4",
      type: "mv",
      meters: [13],
      children: [
        {
          id: "lvmdp-4",
          name: "LVMDP 4",
          type: "lvmdp",
          meters: [17],
          children: [
            { id: "hot-cool-mixing", name: "Hot & Cooling Mixing", type: "panel", meters: [42] },
            { id: "crusher-zamba", name: "Crusher Zamba", type: "panel", meters: [65, 66] },
            { id: "big-bag", name: "Big Bag", type: "panel", meters: [49] },
            { id: "palletizer", name: "Palletizer", type: "panel", meters: [48] },
            { id: "qc", name: "QC", type: "panel", meters: [62] },
            { id: "truck-scale", name: "Truck Scale", type: "panel", meters: [67] },
            {
              id: "lighting-panel",
              name: "Lighting Panel",
              type: "panel",
              children: [
                { id: "lighting-office", name: "Office", type: "load", meters: [56, 57] },
                { id: "lighting-production", name: "Production", type: "load", meters: [58, 59] },
                { id: "lighting-mixing", name: "Mixing Tank", type: "load", meters: [43, 44] },
                { id: "lighting-outdoor", name: "Outdoor", type: "load", meters: [64] },
              ],
            },
            { id: "ups-mixing", name: "UPS Mixing", type: "panel", meters: [45] },
            { id: "scada-1", name: "SCADA 1 (Mixing)", type: "panel", meters: [46] },
            {
              id: "sdb-3",
              name: "SDB 3",
              type: "sdb",
              meters: [52],
              children: [lineNode("line-1", "Line 1")],
            },
          ],
        },
      ],
    },
  ],
};

function annotate(def: PanelNodeDef, depth: number, ancestors: string[]): PanelNode {
  const children = (def.children ?? []).map((c) =>
    annotate(c, depth + 1, [...ancestors, def.id])
  );
  const own = def.meters ?? [];
  const assetNums = [...own];
  const loadAssetNums = BOUNDARY_TYPES.has(def.type) ? [] : [...own];
  for (const c of children) {
    assetNums.push(...c.assetNums);
    loadAssetNums.push(...c.loadAssetNums);
  }
  return {
    ...def,
    children: children.length > 0 ? children : undefined,
    depth,
    assetNums,
    loadAssetNums,
    ancestorIds: ancestors,
  };
}

export const PANEL_TREE: PanelNode = annotate(RAW_TREE, 0, []);

export const PANEL_NODES: ReadonlyMap<string, PanelNode> = (() => {
  const map = new Map<string, PanelNode>();
  const walk = (n: PanelNode) => {
    map.set(n.id, n);
    for (const c of n.children ?? []) walk(c);
  };
  walk(PANEL_TREE);
  return map;
})();

export const PANEL_TYPE_LABELS: Record<PanelNodeType, string> = {
  root: "Incoming",
  mv: "MV cubicle",
  lvmdp: "LVMDP",
  sdb: "SDB panel",
  panel: "Panel",
  load: "Load",
  component: "Component",
};

export const PANEL_COVERED_ASSETS: ReadonlySet<number> = new Set(PANEL_TREE.assetNums);
