"use client";

import { useMemo, useState } from "react";
import {
  GitFork,
  Network,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PANEL_TREE, type PanelNode } from "@/lib/pems/panel-tree";
import { fmtEnergy, fmtPower } from "@/lib/pems/format";
import type { MeterRow } from "@/lib/pems/api-types";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Group Activity Legend Definition (matches uploaded reference images)
// ---------------------------------------------------------------------------

export interface ActivityLegendGroup {
  code: string;
  title: string;
  borderClass: string;
  bgClass: string;
  titleClass: string;
  badgeClass: string;
  items: string[];
  nodeIds: string[];
}

export const ACTIVITY_LEGEND_GROUPS: ActivityLegendGroup[] = [
  {
    code: "UTILITY",
    title: "Utility",
    borderClass: "border-orange-500/50 hover:border-orange-400",
    bgClass: "bg-orange-950/25",
    titleClass: "text-orange-400",
    badgeClass: "bg-orange-500/20 text-orange-300 border-orange-500/30",
    items: [
      "1. Cooling system Mixing",
      "2. Cooling system Extrusion",
      "3. Cooling system IM",
      "4. Cooling system back up",
    ],
    nodeIds: ["utility-system", "chiller", "cooling-pump", "cooling-tower", "fire-fighting", "water-system"],
  },
  {
    code: "COMPRESSOR",
    title: "Compressor",
    borderClass: "border-yellow-500/50 hover:border-yellow-400",
    bgClass: "bg-yellow-950/20",
    titleClass: "text-yellow-400",
    badgeClass: "bg-yellow-500/20 text-yellow-300 border-yellow-500/30",
    items: [
      "1. VSD 75",
      "2. PPM 75 / Fix 75",
      "3. JAC 90 / Fix 75",
      "4. Drier",
    ],
    nodeIds: ["compressor"],
  },
  {
    code: "FACILITY",
    title: "Facility",
    borderClass: "border-emerald-500/50 hover:border-emerald-400",
    bgClass: "bg-emerald-950/25",
    titleClass: "text-emerald-400",
    badgeClass: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
    items: [
      "1. HVAC",
      "2. Lighting office",
      "3. Clean Water system-Fire Fighting",
      "4. Lighting produksi",
      "5. Lighting emergency",
      "6. Lighting outdoor",
      "7. UPS Server",
    ],
    nodeIds: [
      "hvac",
      "ups-building",
      "ups-server",
      "power-house",
      "guard-house-1",
      "guard-house-2",
      "lighting-panel",
      "lighting-office",
      "lighting-production",
      "lighting-mixing",
      "lighting-outdoor",
    ],
  },
  {
    code: "EXTRUSION",
    title: "Extrusion",
    borderClass: "border-pink-500/50 hover:border-pink-400",
    bgClass: "bg-pink-950/25",
    titleClass: "text-pink-400",
    badgeClass: "bg-pink-500/20 text-pink-300 border-pink-500/30",
    items: [
      "1. Line 1",
      "2. Line 2",
      "3. Line 3",
      "4. Line 4",
      "5. Line 5",
      "6. Line 6",
    ],
    nodeIds: ["sdb-1", "sdb-2", "sdb-3", "scada-2", "line-1", "line-2", "line-3", "line-4", "line-5", "line-6"],
  },
  {
    code: "INJECTION",
    title: "Injection",
    borderClass: "border-sky-500/50 hover:border-sky-400",
    bgClass: "bg-sky-950/25",
    titleClass: "text-sky-400",
    badgeClass: "bg-sky-500/20 text-sky-300 border-sky-500/30",
    items: [
      "1. IM 1",
      "2. IM 2",
      "3. IM 3",
      "4. IM 4",
      "5. IM 5",
      "6. IM 6",
      "7. IM 7",
      "8. IM 8",
      "9. IM 9",
      "10. IM 10",
      "11. IM 11",
    ],
    nodeIds: ["sdb-im", "sdb-ppr", ...Array.from({ length: 11 }, (_, i) => `im-${i + 1}`)],
  },
  {
    code: "MIXING",
    title: "Mixing",
    borderClass: "border-amber-600/50 hover:border-amber-500",
    bgClass: "bg-amber-950/25",
    titleClass: "text-amber-400",
    badgeClass: "bg-amber-500/20 text-amber-300 border-amber-500/30",
    items: [
      "1. Hot & Cold Mix - material convey",
      "2. Pelletizer",
      "3. Debagging (Big Bag)",
      "4. Cargo Lift",
    ],
    nodeIds: ["hot-cool-mixing", "big-bag", "palletizer", "cargo-lift-mixing", "ups-mixing", "scada-1"],
  },
  {
    code: "OTHER",
    title: "Other Equipment",
    borderClass: "border-green-500/50 hover:border-green-400",
    bgClass: "bg-green-950/25",
    titleClass: "text-green-400",
    badgeClass: "bg-green-500/20 text-green-300 border-green-500/30",
    items: [
      "1. QC equipment",
      "2. Crane",
      "3. Crusher",
      "4. Battery Charger",
    ],
    nodeIds: ["qc", "crane", "crusher-zamba", "charger-battery", "truck-scale"],
  },
];

// ---------------------------------------------------------------------------
// Node Color & Meter Category Helpers
// ---------------------------------------------------------------------------

function getNodePalette(node: PanelNode): {
  border: string;
  bg: string;
  title: string;
  dot: string;
  topDownBg: string;
  topDownText: string;
} {
  const id = node.id;
  if (node.type === "root" || node.type === "mv" || node.type === "lvmdp") {
    return {
      border: "border-blue-500/70",
      bg: "bg-blue-950/55",
      title: "text-sky-200",
      dot: "bg-emerald-400",
      topDownBg: "bg-[#0047BA] border-[#2563eb]",
      topDownText: "text-white",
    };
  }
  if (id.includes("utility") || id.includes("chiller") || id.includes("cooling") || id.includes("fire") || id.includes("water")) {
    return {
      border: "border-orange-500/70",
      bg: "bg-orange-950/40",
      title: "text-orange-200",
      dot: "bg-sky-400",
      topDownBg: "bg-[#EA580C] border-orange-400",
      topDownText: "text-white",
    };
  }
  if (id.includes("compressor")) {
    return {
      border: "border-yellow-500/70",
      bg: "bg-yellow-950/40",
      title: "text-yellow-200",
      dot: "bg-slate-200",
      topDownBg: "bg-[#FACC15] border-yellow-300",
      topDownText: "text-slate-950",
    };
  }
  if (id.startsWith("sdb-") || id.startsWith("line-")) {
    if (id === "sdb-ppr" || id === "sdb-im" || id.startsWith("im-")) {
      return {
        border: id === "sdb-im" ? "border-pink-500/70" : "border-sky-500/60",
        bg: id === "sdb-im" ? "bg-pink-950/40" : "bg-sky-950/45",
        title: id === "sdb-im" ? "text-pink-200" : "text-sky-200",
        dot: "bg-sky-400",
        topDownBg: "bg-[#BFDBFE] border-sky-300",
        topDownText: "text-slate-900",
      };
    }
    return {
      border: "border-pink-500/65",
      bg: "bg-pink-950/40",
      title: "text-pink-200",
      dot: "bg-slate-100",
      topDownBg: "bg-[#FBCFE8] border-pink-300",
      topDownText: "text-slate-900",
    };
  }
  if (id.startsWith("im-")) {
    return {
      border: "border-sky-500/60",
      bg: "bg-sky-950/45",
      title: "text-sky-200",
      dot: "bg-emerald-400",
      topDownBg: "bg-[#DBEAFE] border-sky-300",
      topDownText: "text-slate-900",
    };
  }
  if (
    id.includes("mixing") ||
    id.includes("big-bag") ||
    id.includes("palletizer") ||
    id.includes("cargo-lift") ||
    id.includes("scada-1")
  ) {
    return {
      border: "border-amber-500/60",
      bg: "bg-amber-950/35",
      title: "text-amber-200",
      dot: "bg-slate-200",
      topDownBg: "bg-[#FDE68A] border-amber-300",
      topDownText: "text-slate-900",
    };
  }
  if (id.includes("crusher") || id.includes("qc") || id.includes("crane") || id.includes("charger") || id.includes("truck")) {
    return {
      border: "border-emerald-500/65",
      bg: "bg-emerald-950/40",
      title: "text-emerald-200",
      dot: "bg-slate-200",
      topDownBg: "bg-[#22C55E] border-emerald-400",
      topDownText: "text-slate-950",
    };
  }
  if (node.type === "component") {
    return {
      border: "border-slate-600/70",
      bg: "bg-slate-900/80",
      title: "text-slate-200",
      dot: "bg-emerald-400",
      topDownBg: "bg-zinc-900 border-zinc-700",
      topDownText: "text-white",
    };
  }
  // Facility / HVAC / Lighting / UPS
  return {
    border: "border-teal-500/65",
    bg: "bg-teal-950/40",
    title: "text-teal-200",
    dot: "bg-slate-200",
    topDownBg: "bg-[#A7F3D0] border-emerald-300",
    topDownText: "text-slate-900",
  };
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface SldDiagramProps {
  meters: MeterRow[];
  metersByAsset: Map<number, MeterRow>;
  selectedNodeId: string;
  onSelectNode: (id: string) => void;
  selectedGroupCode: string;
  onSelectGroupCode: (code: string) => void;
}

export function SldDiagram({
  meters,
  metersByAsset,
  selectedNodeId,
  onSelectNode,
  selectedGroupCode,
  onSelectGroupCode,
}: SldDiagramProps) {
  const [diagramMode, setDiagramMode] = useState<"horizontal" | "topdown">("horizontal");
  const [zoom, setZoom] = useState(1);

  // Count meters per activity group
  const groupCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of meters) {
      map.set(m.groupCode, (map.get(m.groupCode) ?? 0) + 1);
    }
    return map;
  }, [meters]);

  // Calculate live kW and today kWh for any PanelNode
  const getNodeMetrics = (node: PanelNode) => {
    const targetNums = (node.meters && node.meters.length > 0) ? node.meters : node.loadAssetNums;
    let kw = 0;
    let kwh = 0;
    let hasMeter = false;
    for (const num of targetNums) {
      const m = metersByAsset.get(num);
      if (m) {
        hasMeter = true;
        if (m.online && m.live.kw) kw += m.live.kw;
        kwh += m.todayKwh;
      }
    }
    return { hasMeter, kw, kwh };
  };

  // Highlighted node IDs when a group activity card is selected
  const highlightedNodes = useMemo(() => {
    if (selectedGroupCode === "all") return new Set<string>();
    const found = ACTIVITY_LEGEND_GROUPS.find((g) => g.code === selectedGroupCode);
    return new Set(found?.nodeIds ?? []);
  }, [selectedGroupCode]);

  // -------------------------------------------------------------------------
  // Render Horizontal Tree Node (Matches Image 1 Dark SLD Tree)
  // -------------------------------------------------------------------------
  const renderHorizontalSubtree = (node: PanelNode): React.ReactNode => {
    const palette = getNodePalette(node);
    const { hasMeter, kw, kwh } = getNodeMetrics(node);
    const isSelected = selectedNodeId === node.id;
    const isGroupHighlighted = highlightedNodes.has(node.id);
    const children = node.children ?? [];

    const dotColor =
      node.type === "root" || node.type === "mv"
        ? "bg-emerald-400 ring-2 ring-emerald-400/30"
        : node.type === "lvmdp" || node.type === "sdb"
          ? "bg-sky-400 ring-2 ring-sky-400/30"
          : "bg-slate-200 ring-2 ring-white/20";

    return (
      <div key={node.id} className="flex items-center">
        {/* Node Pill */}
        <button
          type="button"
          onClick={() => onSelectNode(node.id)}
          className={cn(
            "relative flex flex-col justify-center rounded-xl border px-3 py-1.5 text-left transition-all duration-150 shrink-0",
            palette.border,
            palette.bg,
            node.type === "component" ? "min-w-[140px] py-1" : "min-w-[158px]",
            isSelected && "ring-2 ring-sky-400 shadow-lg shadow-sky-500/20 scale-[1.02]",
            isGroupHighlighted && !isSelected && "ring-2 ring-amber-400/80 shadow-md shadow-amber-500/10"
          )}
        >
          {/* Left connector dot */}
          <span
            className={cn(
              "absolute -left-1.5 top-1/2 -translate-y-1/2 size-2.5 rounded-full",
              dotColor
            )}
          />
          <div className={cn("text-xs font-semibold leading-tight", palette.title)}>
            {node.name}
          </div>
          {hasMeter && node.type !== "component" && (
            <div className="mt-0.5 text-[10px] font-mono tabular-nums whitespace-nowrap">
              <span className="text-emerald-400 font-semibold">{fmtPower(kw)}</span>
              <span className="text-muted-foreground mx-1">·</span>
              <span className="text-slate-300/90">{fmtEnergy(kwh)}</span>
            </div>
          )}
        </button>

        {/* Children column with orthogonal tree lines */}
        {children.length > 0 && (
          <div className="flex items-center">
            {/* Horizontal line out from parent */}
            <div className="w-6 h-px bg-slate-600/80 shrink-0" />
            {/* Vertical spine + branches */}
            <div className="flex flex-col justify-center">
              {children.map((child, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === children.length - 1;
                const isOnly = children.length === 1;
                return (
                  <div key={child.id} className="relative flex items-center py-1">
                    {/* Vertical connector spine */}
                    {!isOnly && (
                      <div
                        className={cn(
                          "absolute left-0 w-px bg-slate-600/80",
                          isFirst ? "top-1/2 bottom-0" : isLast ? "top-0 bottom-1/2" : "top-0 bottom-0"
                        )}
                      />
                    )}
                    {/* Horizontal branch into child */}
                    <div className="w-5 h-px bg-slate-600/80 shrink-0" />
                    {renderHorizontalSubtree(child)}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  // -------------------------------------------------------------------------
  // Render Top-Down Busbar SLD (Matches Image 2 Miro Diagram)
  // -------------------------------------------------------------------------
  const renderTopDownBusbar = () => {
    const mvNodes = PANEL_TREE.children ?? [];
    const rootMetrics = getNodeMetrics(PANEL_TREE);

    return (
      <div className="min-w-[1380px] p-6 flex flex-col items-center">
        {/* Dari PLN Incoming Chevron + MV PLN Root */}
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-3">
            <div className="bg-[#0047BA] text-white text-[11px] font-bold px-4 py-1.5 rounded-r-full border border-blue-400 shadow">
              Dari PLN
            </div>
            <div className="w-10 h-px bg-slate-400" />
            <div className="size-2.5 bg-red-600 border border-white/60 rounded-[2px]" title="Incoming Meter" />
          </div>
          <div className="w-px h-4 bg-slate-400" />
          <button
            type="button"
            onClick={() => onSelectNode(PANEL_TREE.id)}
            className={cn(
              "rounded-md bg-[#0047BA] border-2 border-blue-400 px-6 py-2 text-white shadow-md transition-transform hover:scale-105",
              selectedNodeId === PANEL_TREE.id && "ring-2 ring-amber-400"
            )}
          >
            <div className="text-xs font-bold tracking-wide text-center">MV PLN</div>
            <div className="text-[10px] font-mono text-sky-200 mt-0.5">
              {fmtPower(rootMetrics.kw)} · {fmtEnergy(rootMetrics.kwh)}
            </div>
          </button>
          <div className="w-px h-6 bg-slate-400" />
        </div>

        {/* Main MV Busbar across MV 1, MV 2, MV 3, MV 4 */}
        <div className="w-full grid grid-cols-4 gap-6 relative pt-4 border-t-2 border-slate-400">
          {mvNodes.map((mvNode) => {
            const lvmdpNode = mvNode.children?.[0];
            const feeders = lvmdpNode?.children ?? [];
            const mvMetrics = getNodeMetrics(mvNode);
            const lvMetrics = lvmdpNode ? getNodeMetrics(lvmdpNode) : { kw: 0, kwh: 0, hasMeter: false };

            return (
              <div key={mvNode.id} className="flex flex-col items-center">
                {/* Red meter square above MV */}
                <div className="size-2.5 bg-red-600 border border-white/70 rounded-[2px] -mt-5 mb-2" />
                {/* MV Box */}
                <button
                  type="button"
                  onClick={() => onSelectNode(mvNode.id)}
                  className={cn(
                    "w-36 rounded-md bg-[#0047BA] border border-blue-400 px-3 py-2 text-white text-center shadow",
                    selectedNodeId === mvNode.id && "ring-2 ring-amber-400"
                  )}
                >
                  <div className="text-xs font-bold">{mvNode.name}</div>
                  <div className="text-[10px] font-mono text-sky-200">{fmtPower(mvMetrics.kw)}</div>
                </button>

                <div className="w-px h-5 bg-slate-400" />
                <div className="size-2.5 bg-red-600 border border-white/70 rounded-[2px] mb-1" />

                {/* LVMDP Box */}
                {lvmdpNode && (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelectNode(lvmdpNode.id)}
                      className={cn(
                        "w-36 rounded-md bg-[#0047BA] border border-blue-400 px-3 py-2 text-white text-center shadow",
                        selectedNodeId === lvmdpNode.id && "ring-2 ring-amber-400"
                      )}
                    >
                      <div className="text-xs font-bold">{lvmdpNode.name}</div>
                      <div className="text-[10px] font-mono text-sky-200">{fmtPower(lvMetrics.kw)}</div>
                    </button>
                    <div className="w-px h-5 bg-slate-400" />

                    {/* Feeder Busbar under LVMDP */}
                    <div className="w-full border-t-2 border-slate-400 pt-3 flex flex-wrap justify-center gap-2">
                      {feeders.map((feeder) => {
                        const fp = getNodePalette(feeder);
                        const fMetrics = getNodeMetrics(feeder);
                        const subLoads = feeder.children ?? [];
                        return (
                          <div key={feeder.id} className="flex flex-col items-center min-w-[92px] max-w-[115px] flex-1">
                            <div className="size-2 bg-red-600 border border-white/70 rounded-[2px] -mt-4 mb-1.5" />
                            <button
                              type="button"
                              onClick={() => onSelectNode(feeder.id)}
                              className={cn(
                                "w-full rounded border px-2 py-1.5 text-center shadow-sm transition-transform hover:scale-105",
                                fp.topDownBg,
                                fp.topDownText,
                                selectedNodeId === feeder.id && "ring-2 ring-sky-400"
                              )}
                            >
                              <div className="text-[10px] font-bold leading-tight truncate">{feeder.name}</div>
                              {fMetrics.hasMeter && (
                                <div className="text-[9px] font-mono opacity-90 mt-0.5">{fmtPower(fMetrics.kw)}</div>
                              )}
                            </button>

                            {/* Sub-loads / Lines / IM machines / Components */}
                            {subLoads.length > 0 && (
                              <div className="w-full mt-2 pl-2 border-l border-slate-500/80 space-y-1.5">
                                {subLoads.map((sub) => {
                                  const sp = getNodePalette(sub);
                                  const comps = sub.children ?? [];
                                  return (
                                    <div key={sub.id} className="space-y-1">
                                      <button
                                        type="button"
                                        onClick={() => onSelectNode(sub.id)}
                                        className={cn(
                                          "w-full rounded border px-2 py-1 text-center text-[10px] font-semibold",
                                          sp.topDownBg,
                                          sp.topDownText,
                                          selectedNodeId === sub.id && "ring-2 ring-sky-400"
                                        )}
                                      >
                                        {sub.name}
                                      </button>
                                      {comps.length > 0 && (
                                        <div className="pl-2 border-l border-slate-600 space-y-1">
                                          {comps.map((comp) => (
                                            <div
                                              key={comp.id}
                                              onClick={() => onSelectNode(comp.id)}
                                              className="cursor-pointer rounded bg-zinc-900 border border-zinc-700 px-1.5 py-0.5 text-[9px] text-slate-200 text-center hover:border-sky-400"
                                            >
                                              {comp.name}
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] gap-4 items-start">
      {/* LEFT COLUMN: Group Activity Legend Card (Matches Image 1 & Image 2) */}
      <div className="rounded-2xl border border-border/80 bg-[#0b1220]/90 p-4 space-y-3.5 shadow-xl">
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold tracking-tight text-blue-300">Group Activity</h3>
            {selectedGroupCode !== "all" && (
              <button
                type="button"
                onClick={() => onSelectGroupCode("all")}
                className="text-[11px] text-sky-400 hover:underline"
              >
                Reset filter
              </button>
            )}
          </div>
          <p className="text-[11px] leading-snug text-muted-foreground">
            Plant activity legend — metered load groups per activity
          </p>
        </div>

        <div className="space-y-2.5">
          {ACTIVITY_LEGEND_GROUPS.map((grp) => {
            const count = groupCounts.get(grp.code) ?? 0;
            const isSelected = selectedGroupCode === grp.code;
            return (
              <button
                key={grp.code}
                type="button"
                onClick={() =>
                  onSelectGroupCode(selectedGroupCode === grp.code ? "all" : grp.code)
                }
                className={cn(
                  "w-full rounded-xl border p-3 text-left transition-all duration-150",
                  grp.borderClass,
                  grp.bgClass,
                  isSelected && "ring-2 ring-sky-400 shadow-lg"
                )}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className={cn("text-xs font-bold", grp.titleClass)}>{grp.title}</span>
                  <Badge
                    variant="outline"
                    className={cn("text-[10px] px-2 py-0 h-5 font-semibold tabular-nums", grp.badgeClass)}
                  >
                    {count} meters
                  </Badge>
                </div>
                <ul className="space-y-0.5 text-[11px] text-slate-300/90 leading-relaxed">
                  {grp.items.map((item) => (
                    <li key={item} className="truncate">
                      {item}
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>
      </div>

      {/* RIGHT COLUMN: Panel Distribution Single-Line Diagram Canvas */}
      <div className="rounded-2xl border border-border/80 bg-[#0b1220]/95 p-5 shadow-xl overflow-hidden flex flex-col">
        {/* Header & Controls */}
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-800">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-foreground">Panel Distribution</h3>
            <p className="text-xs text-muted-foreground">
              Single-line diagram — MV PLN › MV cubicles › LVMDP › SDB panels › loads. Click a node to list its meters below.
            </p>
            {/* Meter Type Dot Legend */}
            <div className="flex flex-wrap items-center gap-4 pt-1.5 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-emerald-400" />
                Main Power Meter
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-sky-400" />
                Sub Main Meter
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-slate-200" />
                Distribution Power Meter
              </span>
            </div>
          </div>

          {/* Diagram Layout & Zoom Controls */}
          <div className="flex items-center gap-1.5">
            <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900/90 p-0.5">
              <button
                type="button"
                onClick={() => setDiagramMode("horizontal")}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  diagramMode === "horizontal"
                    ? "bg-sky-500/20 text-sky-300 border border-sky-400/40"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <GitFork className="size-3.5 rotate-90" />
                Horizontal SLD
              </button>
              <button
                type="button"
                onClick={() => setDiagramMode("topdown")}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  diagramMode === "topdown"
                    ? "bg-sky-500/20 text-sky-300 border border-sky-400/40"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Network className="size-3.5" />
                Busbar SLD (Miro)
              </button>
            </div>

            <Button
              variant="outline"
              size="sm"
              className="h-7 w-7 p-0"
              title="Zoom Out"
              onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))}
            >
              <ZoomOut className="size-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 w-7 p-0"
              title="Reset Zoom"
              onClick={() => setZoom(1)}
            >
              <RotateCcw className="size-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 w-7 p-0"
              title="Zoom In"
              onClick={() => setZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(2))))}
            >
              <ZoomIn className="size-3.5" />
            </Button>
          </div>
        </div>

        {/* Scrollable Diagram Viewport */}
        <div className="overflow-auto py-4 max-h-[820px] scrollbar-slim">
          <div
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: "top left",
            }}
            className="transition-transform duration-150"
          >
            {diagramMode === "horizontal" ? (
              <div className="min-w-[1120px] pl-3 pr-6 py-2">
                {renderHorizontalSubtree(PANEL_TREE)}
              </div>
            ) : (
              renderTopDownBusbar()
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
