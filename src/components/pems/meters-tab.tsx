"use client";

// POEMS PEMS — Meters tab: live meter monitoring + per-meter detail sheet.

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Activity,
  Blend,
  Boxes,
  Building2,
  Cable,
  ChevronRight,
  CircleAlert,
  Factory,
  Layers,
  LayoutGrid,
  List,
  ListTree,
  Plus,
  RotateCcw,
  Search,
  SearchX,
  Settings2,
  Snowflake,
  Trash2,
  Wind,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SldDiagram } from "@/components/pems/sld-diagram";
import { CardPowerModern01 } from "@/components/pems/card-power-modern-01";
import { useMeterDetail, useMeters, type MeterFilters } from "@/components/pems/use-pems-data";
import type { MeterRow } from "@/lib/pems/api-types";
import {
  assetNumOf,
  partitionBySubActivity,
  type SubActivityDef,
} from "@/lib/pems/meter-activities";
import {
  PANEL_NODES,
  PANEL_TREE,
  PANEL_TYPE_LABELS,
  type PanelNode,
  type PanelNodeType,
} from "@/lib/pems/panel-tree";
import { METER_GROUPS, type MeterGroupDef } from "@/lib/pems/meter-groups";
import {
  agoLabel,
  areaColor,
  dateTimeLabel,
  fmtEnergy,
  fmtNum,
  fmtPower,
  timeLabel,
} from "@/lib/pems/format";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Local helpers
// ---------------------------------------------------------------------------

type Tone = "neutral" | "emerald" | "orange";

const CHIP_TONES: Record<Tone, { chip: string; text: string }> = {
  neutral: { chip: "", text: "text-foreground" },
  emerald: {
    chip: "border-emerald-400/30 bg-emerald-500/10",
    text: "text-emerald-300",
  },
  orange: {
    chip: "border-sky-400/30 bg-sky-500/10",
    text: "text-sky-300",
  },
};

function StatChip({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string | number;
  icon: typeof Activity;
  tone: Tone;
}) {
  const t = CHIP_TONES[tone];
  return (
    <div className={cn("flex items-center gap-3 rounded-lg border px-3 py-2.5", t.chip)}>
      <Icon className={cn("size-5 shrink-0", t.text)} />
      <div className="min-w-0">
        <div className={cn("text-xl font-semibold leading-none tabular-nums", t.text)}>
          {value}
        </div>
        <div className="mt-1 truncate text-xs text-muted-foreground">{label}</div>
      </div>
    </div>
  );
}

function MetricTile({
  label,
  value,
  valueClass,
}: {
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div className="rounded-lg border bg-card p-2.5">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className={cn("mt-1 font-mono text-base font-semibold tabular-nums", valueClass)}>
        {value}
      </div>
    </div>
  );
}

/** Compact live-meter card — whole card opens the detail sheet. */
function MeterCard({ m, onOpen }: { m: MeterRow; onOpen: () => void }) {
  const vAvg = avg3(m.live.v1, m.live.v2, m.live.v3);
  const pfLow = m.live.pf !== null && m.live.pf < 0.85;
  return (
    <Card
      tabIndex={0}
      role="button"
      aria-label={`Open detail for meter ${m.meterCode}`}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      className={cn(
        "group cursor-pointer gap-3 py-4 transition-all hover:border-sky-400/50 hover:shadow-lg hover:shadow-sky-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        !m.online && "opacity-75"
      )}
    >
      <CardHeader className="gap-1 px-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={cn(
                "size-2 shrink-0 rounded-full",
                m.online ? "animate-pulse bg-emerald-500" : "bg-stone-400"
              )}
            />
            <CardTitle className="truncate font-mono text-sm">{m.meterCode}</CardTitle>
          </div>
          {qualityBadge(m.live.quality)}
        </div>
        <CardDescription className="flex min-w-0 items-center gap-1.5 text-xs">
          <span
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: areaColor(m.areaCode) }}
          />
          <span className="truncate">
            {m.assetName} · {m.areaName}
          </span>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 px-4">
        {/* Hero — live power vs today energy */}
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Live power
            </div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <Zap className="size-4 shrink-0 fill-sky-500/25 text-sky-400" />
              <span className="truncate text-2xl font-semibold leading-none tabular-nums text-foreground">
                {m.online ? fmtPower(m.live.kw) : "—"}
              </span>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Today
            </div>
            <div className="mt-0.5 text-sm font-semibold leading-none tabular-nums">
              {fmtEnergy(m.todayKwh)}
            </div>
          </div>
        </div>
        {/* Electrical mini-metrics */}
        <div className="grid grid-cols-3 gap-2">
          <MetricTile
            label="PF"
            value={fmtNum(m.live.pf, 3)}
            valueClass={pfLow ? "text-amber-600 dark:text-amber-400" : undefined}
          />
          <MetricTile label="V avg" value={withUnit(vAvg, "V", 1)} />
          <MetricTile label="Hz" value={withUnit(m.live.freq, "Hz", 1)} />
        </div>
        {/* Footer — cumulative energy + last seen */}
        <div className="flex items-center justify-between gap-2 border-t pt-2.5 text-xs text-muted-foreground">
          <span className="truncate">
            Cumulative{" "}
            <span className="font-medium tabular-nums text-foreground">
              {fmtEnergy(m.live.energyKwh)}
            </span>
          </span>
          <span className="whitespace-nowrap">{agoLabel(m.lastSeenAt || m.live.ts)}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function qualityBadge(q: string) {
  if (q === "good") {
    return (
      <Badge
        variant="outline"
        className="border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-400"
      >
        good
      </Badge>
    );
  }
  if (q === "uncertain") {
    return (
      <Badge
        variant="outline"
        className="border-amber-300 text-amber-700 dark:border-amber-800 dark:text-amber-400"
      >
        uncertain
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="border-stone-300 text-stone-600 dark:border-stone-700 dark:text-stone-400"
    >
      {q || "stale"}
    </Badge>
  );
}

function methodBadge(m: string) {
  if (m === "meter_delta_validated") {
    return (
      <Badge
        variant="outline"
        className="border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-400"
      >
        meter validated
      </Badge>
    );
  }
  if (m === "power_integral") {
    return (
      <Badge
        variant="outline"
        className="border-amber-300 text-amber-700 dark:border-amber-800 dark:text-amber-400"
      >
        power integral
      </Badge>
    );
  }
  return <Badge variant="outline">{m.replace(/_/g, " ")}</Badge>;
}

/** Average of three nullable readings; null if none present. */
function avg3(a: number | null, b: number | null, c: number | null): number | null {
  const vals = [a, b, c].filter((v): v is number => v !== null && !Number.isNaN(v));
  if (vals.length === 0) return null;
  return vals.reduce((s, v) => s + v, 0) / vals.length;
}

function withUnit(v: number | null | undefined, unit: string, digits = 1): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return `${fmtNum(v, digits)} ${unit}`;
}

const TOOLTIP_STYLE = {
  contentStyle: {
    backgroundColor: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    fontSize: 12,
  },
  labelStyle: { color: "var(--muted-foreground)" },
  itemStyle: { color: "var(--foreground)" },
} as const;

/** Icon per equipment group (Meters tab). */
const GROUP_ICONS: Record<string, LucideIcon> = {
  INCOMING: Cable,
  UTILITY: Snowflake,
  COMPRESSOR: Wind,
  FACILITY: Building2,
  OTHER: Wrench,
  EXTRUSION: Factory,
  MIXING: Blend,
  INJECTION: Boxes,
};

/** Inline totals (online, live power, today energy) for a set of meters. */
function GroupTotals({ meters }: { meters: MeterRow[] }) {
  const online = meters.filter((m) => m.online).length;
  const totalKw = meters.reduce((s, m) => s + (m.online ? (m.live.kw ?? 0) : 0), 0);
  const todayKwh = meters.reduce((s, m) => s + m.todayKwh, 0);
  return (
    <span className="hidden shrink-0 items-center gap-4 text-xs text-muted-foreground sm:flex">
      <span className="tabular-nums">
        <span
          className={cn(
            "font-semibold",
            online > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-stone-500"
          )}
        >
          {online}
        </span>
        /{meters.length} online
      </span>
      <span className="hidden tabular-nums md:inline">
        Live <span className="font-semibold text-foreground">{fmtPower(totalKw)}</span>
      </span>
      <span className="hidden tabular-nums lg:inline">
        Today <span className="font-semibold text-foreground">{fmtEnergy(todayKwh)}</span>
      </span>
    </span>
  );
}

/**
 * Summary header for a group's meter grid — navigation itself lives in the
 * sidebar, so this header is purely informational (no collapse toggle).
 */
function GroupHeader({
  def,
  meters,
  compact = false,
}: {
  def: MeterGroupDef;
  meters: MeterRow[];
  compact?: boolean;
}) {
  const Icon = GROUP_ICONS[def.code] ?? Boxes;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-sky-400/30 bg-sky-500/10">
        <Icon className="size-4.5 text-sky-300" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h2 className="truncate text-sm font-semibold" title={def.description}>
            {def.name}
          </h2>
          <Badge variant="outline" className="tabular-nums">
            {meters.length}
          </Badge>
        </div>
        {!compact && <p className="truncate text-xs text-muted-foreground">{def.description}</p>}
      </div>
      <GroupTotals meters={meters} />
    </div>
  );
}

/** Selectable entry in the equipment-group sidebar. */
function GroupNavItem({
  icon: Icon,
  name,
  description,
  count,
  online,
  liveKw,
  active,
  onSelect,
}: {
  icon: LucideIcon;
  name: string;
  description?: string;
  count: number;
  online: number;
  liveKw: number;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? "true" : undefined}
      title={description}
      className={cn(
        "flex shrink-0 items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:w-full",
        active
          ? "border-sky-400/50 bg-sky-500/10 shadow-sm shadow-sky-500/10"
          : "border-transparent hover:bg-muted/40"
      )}
    >
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-md border",
          active
            ? "border-sky-400/40 bg-sky-500/20 text-sky-300"
            : "border-border bg-muted/40 text-muted-foreground"
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className={cn("truncate text-sm", active ? "font-semibold" : "font-medium")}>
            {name}
          </span>
          <span
            className={cn(
              "ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
              active ? "bg-sky-500/20 text-sky-300" : "bg-muted text-muted-foreground"
            )}
          >
            {count}
          </span>
        </span>
        <span className="hidden text-[11px] tabular-nums text-muted-foreground lg:block">
          <span className={cn(online > 0 && "font-medium text-emerald-600 dark:text-emerald-400")}>
            {online}
          </span>
          /{count} online
          <span className="px-1" aria-hidden>
            ·
          </span>
          Live {fmtPower(liveKw)}
        </span>
      </span>
    </button>
  );
}

/** Grid of live meter cards. */
function MeterGrid({
  meters,
  onOpenMeter,
}: {
  meters: MeterRow[];
  onOpenMeter: (id: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {meters.map((m) => (
        <CardPowerModern01 key={m.id} meter={m} onClick={() => onOpenMeter(m.id)} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Panel Distribution view (single-line diagram tree)
// ---------------------------------------------------------------------------

/** Chip/dot colors per node type — mirrors the one-line diagram legend. */
const PANEL_TYPE_STYLES: Record<PanelNodeType, string> = {
  root: "border-sky-400/50 bg-sky-500/15 text-sky-300",
  mv: "border-orange-400/50 bg-orange-500/15 text-orange-300",
  lvmdp: "border-yellow-400/50 bg-yellow-500/15 text-yellow-300",
  sdb: "border-sky-400/40 bg-sky-500/10 text-sky-200",
  panel: "border-sky-400/40 bg-sky-500/10 text-sky-200",
  load: "border-rose-400/50 bg-rose-500/10 text-rose-300",
  component: "border-border bg-muted/40 text-muted-foreground",
};

const PANEL_DOT: Record<PanelNodeType, string> = {
  root: "bg-sky-400",
  mv: "bg-orange-400",
  lvmdp: "bg-yellow-400",
  sdb: "bg-sky-300",
  panel: "bg-sky-300",
  load: "bg-rose-400",
  component: "bg-stone-500",
};

/** Sub-activity block inside a selected activity group (Group Activity view). */
function SubSection({
  def,
  meters,
  onOpenMeter,
}: {
  def: SubActivityDef;
  meters: MeterRow[];
  onOpenMeter: (id: string) => void;
}) {
  const online = meters.filter((m) => m.online).length;
  const totalKw = meters.reduce((s, m) => s + (m.online ? (m.live.kw ?? 0) : 0), 0);
  return (
    <section aria-label={def.name} className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border-l-2 border-l-sky-400/50 bg-card px-3 py-2">
        <h3 className="truncate text-xs font-semibold">{def.name}</h3>
        <Badge variant="outline" className="tabular-nums">
          {meters.length}
        </Badge>
        <span className="ml-auto shrink-0 text-xs tabular-nums text-muted-foreground">
          <span
            className={cn(
              "font-semibold",
              online > 0 && "text-emerald-600 dark:text-emerald-400"
            )}
          >
            {online}
          </span>
          /{meters.length} online
          <span className="px-1" aria-hidden>
            ·
          </span>
          Live <span className="font-semibold text-foreground">{fmtPower(totalKw)}</span>
        </span>
      </div>
      <MeterGrid meters={meters} onOpenMeter={onOpenMeter} />
    </section>
  );
}

/** Content header for the selected panel-distribution node. */
function PanelNodeHeader({
  node,
  meters,
  metersByAsset,
}: {
  node: PanelNode;
  meters: MeterRow[];
  metersByAsset: Map<number, MeterRow>;
}) {
  const online = meters.filter((m) => m.online).length;
  const kwOf = (nums: number[]) =>
    nums.reduce((s, num) => {
      const m = metersByAsset.get(num);
      return s + (m && m.online ? (m.live.kw ?? 0) : 0);
    }, 0);
  const hasBoundary = (node.meters?.length ?? 0) > 0;
  const ancestors = node.ancestorIds
    .map((id) => PANEL_NODES.get(id)?.name)
    .filter((n): n is string => !!n);
  return (
    <div className="space-y-1.5 rounded-xl border bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className={cn("size-3 shrink-0 rounded-full", PANEL_DOT[node.type])} aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-sm font-semibold">{node.name}</h2>
            <Badge variant="outline">{PANEL_TYPE_LABELS[node.type]}</Badge>
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {ancestors.length > 0 ? ancestors.join(" › ") : "Distribution root"}
          </p>
        </div>
        <div className="hidden shrink-0 items-center gap-4 text-xs tabular-nums text-muted-foreground sm:flex">
          <span>
            <span
              className={cn(
                "font-semibold",
                online > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-stone-500"
              )}
            >
              {online}
            </span>
            /{meters.length} online
          </span>
          {hasBoundary && (
            <span>
              Boundary{" "}
              <span className="font-semibold text-foreground">
                {fmtPower(kwOf(node.meters ?? []))}
              </span>
            </span>
          )}
          <span>
            Downstream{" "}
            <span className="font-semibold text-foreground">{fmtPower(kwOf(node.loadAssetNums))}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

/** Collapsible panel-distribution tree shown in the sidebar. */
function PanelTreeNav({
  metersByAsset,
  selectedId,
  onSelect,
}: {
  metersByAsset: Map<number, MeterRow>;
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(
    () =>
      new Set(
        Array.from(PANEL_NODES.values())
          .filter((n) => n.depth < 3)
          .map((n) => n.id)
      )
  );

  const toggle = useCallback((id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const select = useCallback(
    (id: string) => {
      onSelect(id);
      setExpanded((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
    },
    [onSelect]
  );

  const renderNode = (node: PanelNode): ReactNode => {
    const hasKids = (node.children?.length ?? 0) > 0;
    const isOpen = expanded.has(node.id);
    const selected = selectedId === node.id;
    const subtreeCount = node.assetNums.filter((n) => metersByAsset.has(n)).length;
    const ownKw = (node.meters ?? []).reduce((s, num) => {
      const m = metersByAsset.get(num);
      return s + (m && m.online ? (m.live.kw ?? 0) : 0);
    }, 0);
    return (
      <div key={node.id}>
        <div
          className={cn(
            "flex items-center gap-1.5 rounded-lg py-1 pr-1.5 transition-colors",
            selected && "bg-sky-500/10"
          )}
        >
          {hasKids ? (
            <button
              type="button"
              onClick={() => toggle(node.id)}
              aria-expanded={isOpen}
              aria-label={`${isOpen ? "Collapse" : "Expand"} ${node.name}`}
              className="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <ChevronRight
                className={cn("size-3.5 transition-transform duration-150", isOpen && "rotate-90")}
              />
            </button>
          ) : (
            <span className="size-5 shrink-0" aria-hidden />
          )}
          <button
            type="button"
            onClick={() => select(node.id)}
            aria-current={selected ? "true" : undefined}
            title={node.name}
            className={cn(
              "min-w-0 truncate rounded-md border px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
              PANEL_TYPE_STYLES[node.type],
              selected && "ring-1 ring-sky-400/60"
            )}
          >
            {node.name}
          </button>
          <span className="ml-auto flex shrink-0 items-center gap-1.5 text-[10px] tabular-nums text-muted-foreground">
            {ownKw > 0 && <span className="hidden md:inline">Live {fmtPower(ownKw)}</span>}
            {subtreeCount > 0 && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 font-semibold",
                  selected ? "bg-sky-500/20 text-sky-300" : "bg-muted"
                )}
              >
                {subtreeCount}
              </span>
            )}
          </span>
        </div>
        {hasKids && isOpen && (
          <div className="ml-[10px] flex flex-col border-l border-border/70 pl-1.5">
            {node.children!.map((c) => renderNode(c))}
          </div>
        )}
      </div>
    );
  };

  return <div className="flex flex-col gap-0.5">{renderNode(PANEL_TREE)}</div>;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface GroupActivitySettings {
  groups: MeterGroupDef[];
  meterGroupOverrides: Record<string, string>;
}

const GROUP_SETTINGS_STORAGE_KEY = "poems-group-activity-settings-v1";
const BUILTIN_GROUP_CODES = new Set(METER_GROUPS.map((g) => g.code));

const DEFAULT_GROUP_SETTINGS: GroupActivitySettings = {
  groups: METER_GROUPS.map((g) => ({ ...g })),
  meterGroupOverrides: {},
};

export default function MetersTab() {
  const [view, setView] = useState<"activity" | "panel">("panel");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("all");
  const [online, setOnline] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState("mv-pln");
  const [range, setRange] = useState("6h");

  // Group Activity Settings state (persisted in localStorage)
  const [groupSettings, setGroupSettings] = useState<GroupActivitySettings>(() => {
    if (typeof window === "undefined") return DEFAULT_GROUP_SETTINGS;
    try {
      const raw = localStorage.getItem(GROUP_SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GroupActivitySettings>;
        if (Array.isArray(parsed.groups) && parsed.groups.length > 0) {
          return {
            groups: parsed.groups,
            meterGroupOverrides: parsed.meterGroupOverrides ?? {},
          };
        }
      }
    } catch {
      // ignore invalid storage
    }
    return DEFAULT_GROUP_SETTINGS;
  });
  const [groupSettingOpen, setGroupSettingOpen] = useState(false);
  const [draftGroups, setDraftGroups] = useState<MeterGroupDef[]>(DEFAULT_GROUP_SETTINGS.groups);
  const [draftOverrides, setDraftOverrides] = useState<Record<string, string>>({});
  const [newGroupCode, setNewGroupCode] = useState("");
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDesc, setNewGroupDesc] = useState("");
  const [assignSearch, setAssignSearch] = useState("");
  const [assignGroupFilter, setAssignGroupFilter] = useState("all");

  // Debounce the search text (300 ms).
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const filters = useMemo<MeterFilters>(
    () => ({
      search: search || undefined,
      online: online === "all" ? undefined : online,
    }),
    [search, online]
  );

  const { data, isLoading, isError } = useMeters(filters);
  const detail = useMeterDetail(selectedId, range);

  const rawMeters = useMemo(() => data?.meters ?? [], [data?.meters]);
  const meters = useMemo(
    () =>
      rawMeters.map((m) => {
        const override = groupSettings.meterGroupOverrides[m.meterCode];
        return override ? { ...m, groupCode: override } : m;
      }),
    [rawMeters, groupSettings.meterGroupOverrides]
  );
  const stats = data?.stats;

  // Sidebar navigation entries using configured group order.
  const navGroups = useMemo(() => {
    const byCode = new Map<string, MeterRow[]>();
    for (const m of meters) {
      const arr = byCode.get(m.groupCode);
      if (arr) arr.push(m);
      else byCode.set(m.groupCode, [m]);
    }
    return groupSettings.groups.map((def) => ({ def, meters: byCode.get(def.code) ?? [] }));
  }, [meters, groupSettings.groups]);

  const openGroupSettingDialog = () => {
    setDraftGroups(groupSettings.groups.map((g) => ({ ...g })));
    setDraftOverrides({ ...groupSettings.meterGroupOverrides });
    setNewGroupCode("");
    setNewGroupName("");
    setNewGroupDesc("");
    setAssignSearch("");
    setAssignGroupFilter("all");
    setGroupSettingOpen(true);
  };

  const handleAddCustomGroup = () => {
    const cleanName = newGroupName.trim();
    if (!cleanName) {
      toast.error("Nama grup wajib diisi");
      return;
    }
    const code = (
      newGroupCode.trim() ||
      cleanName.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "")
    ).toUpperCase();
    if (!code || draftGroups.some((g) => g.code === code)) {
      toast.error(`Kode grup "${code}" sudah digunakan`);
      return;
    }
    setDraftGroups((prev) => [
      ...prev,
      {
        code,
        name: cleanName,
        description: newGroupDesc.trim() || "Custom activity group",
        sortOrder: prev.length,
      },
    ]);
    setNewGroupCode("");
    setNewGroupName("");
    setNewGroupDesc("");
    toast.success(`Grup "${cleanName}" ditambahkan ke daftar`);
  };

  const handleRemoveCustomGroup = (code: string) => {
    setDraftGroups((prev) => prev.filter((g) => g.code !== code));
    setDraftOverrides((prev) => {
      const next = { ...prev };
      for (const [meterCode, gCode] of Object.entries(next)) {
        if (gCode === code) next[meterCode] = "OTHER";
      }
      return next;
    });
  };

  const handleSaveGroupSettings = () => {
    const nextSettings: GroupActivitySettings = {
      groups: draftGroups.map((g, idx) => ({ ...g, sortOrder: idx })),
      meterGroupOverrides: draftOverrides,
    };
    setGroupSettings(nextSettings);
    try {
      localStorage.setItem(GROUP_SETTINGS_STORAGE_KEY, JSON.stringify(nextSettings));
    } catch {
      // ignore storage error
    }
    if (group !== "all" && !nextSettings.groups.some((g) => g.code === group)) {
      setGroup("all");
    }
    setGroupSettingOpen(false);
    toast.success("Pengaturan Group Activity berhasil disimpan");
  };

  const handleResetGroupSettings = () => {
    setDraftGroups(METER_GROUPS.map((g) => ({ ...g })));
    setDraftOverrides({});
    toast.info("Daftar dikembalikan ke pengaturan default (klik Simpan untuk menerapkan)");
  };

  // Groups with at least one meter after search/online filtering.
  const groups = useMemo(() => navGroups.filter((g) => g.meters.length > 0), [navGroups]);

  // Client-side group filter (grouping itself is server-computed per meter).
  const filteredMeters = useMemo(
    () => (group === "all" ? meters : meters.filter((m) => m.groupCode === group)),
    [meters, group]
  );

  const selectedGroup =
    group === "all" ? null : (navGroups.find((g) => g.def.code === group) ?? null);

  // Meters indexed by WAV-BTG register number (panel tree lookups).
  const metersByAsset = useMemo(() => {
    const map = new Map<number, MeterRow>();
    for (const m of meters) map.set(assetNumOf(m), m);
    return map;
  }, [meters]);

  // Sub-activity partition of the selected activity group (Group Activity view).
  const subSections = useMemo(
    () =>
      view === "activity" && group !== "all"
        ? partitionBySubActivity(group, filteredMeters)
        : [],
    [view, group, filteredMeters]
  );

  // Selected node in the Panel Distribution view.
  const panelNode = PANEL_NODES.get(selectedNodeId) ?? PANEL_TREE;
  const panelMeters = useMemo(() => {
    const own = new Set(panelNode.meters ?? []);
    const list = panelNode.assetNums
      .map((n) => metersByAsset.get(n))
      .filter((m): m is MeterRow => !!m);
    return list.sort(
      (a, b) =>
        Number(own.has(assetNumOf(b))) - Number(own.has(assetNumOf(a))) ||
        assetNumOf(a) - assetNumOf(b)
    );
  }, [panelNode, metersByAsset]);

  const d = detail.data;
  const live = d?.meter.live;

  return (
    <div className="space-y-4">
      {/* 0 — View mode switcher + Group Setting */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={view}
          onValueChange={(v) => v && setView(v as "activity" | "panel")}
          aria-label="Meter view mode"
        >
          <ToggleGroupItem value="activity" className="gap-1.5 px-3 text-xs">
            <Layers className="size-3.5" />
            Group Activity
          </ToggleGroupItem>
          <ToggleGroupItem value="panel" className="gap-1.5 px-3 text-xs">
            <ListTree className="size-3.5" />
            Panel Distribution
          </ToggleGroupItem>
        </ToggleGroup>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={openGroupSettingDialog}
          className="h-8 gap-1.5 px-3 text-xs"
        >
          <Settings2 className="size-3.5 text-sky-400" />
          Group Setting
        </Button>
      </div>

      {/* 1 — Stats strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {isLoading && !isError ? (
          Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-[62px] rounded-lg" />
          ))
        ) : (
          <>
            <StatChip
              label="Meters online"
              value={stats ? `${stats.online}/${stats.total}` : "—"}
              icon={Activity}
              tone="emerald"
            />
            <StatChip
              label="Boundary energy today"
              value={stats ? fmtEnergy(stats.todayEnergyKwh) : "—"}
              icon={Zap}
              tone="orange"
            />
            <StatChip
              label="Meters listed"
              value={view === "panel" ? panelMeters.length : filteredMeters.length}
              icon={List}
              tone="neutral"
            />
          </>
        )}
      </div>

      {/* 2 — Visual SLD Diagram (Panel Distribution) OR Equipment-group sidebar + live meter grid */}
      {isError ? (
        <Card className="gap-4 py-4">
          <CardHeader className="px-4">
            <CardTitle>Live meters</CardTitle>
          </CardHeader>
          <CardContent className="px-4">
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <CircleAlert className="size-8 text-red-400" />
              <p className="text-sm font-medium">Failed to load meters.</p>
              <p className="text-xs text-muted-foreground">
                Check the /api/pems/meters endpoint and try again.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : view === "panel" ? (
        <div className="space-y-4">
          <SldDiagram
            meters={meters}
            metersByAsset={metersByAsset}
            selectedNodeId={selectedNodeId}
            onSelectNode={(nodeId) => {
              setSelectedNodeId(nodeId);
              setGroup("all");
            }}
            selectedGroupCode={group}
            onSelectGroupCode={setGroup}
          />
          <section aria-label={group !== "all" && selectedGroup ? selectedGroup.def.name : panelNode.name} className="space-y-3">
            {group !== "all" && selectedGroup ? (
              <GroupHeader def={selectedGroup.def} meters={filteredMeters} />
            ) : (
              <PanelNodeHeader
                node={panelNode}
                meters={panelMeters}
                metersByAsset={metersByAsset}
              />
            )}
            {(group === "all" ? panelMeters : filteredMeters).length === 0 ? (
              <div className="rounded-xl border border-dashed py-10 text-center">
                <SearchX className="mx-auto size-7 text-muted-foreground" />
                <p className="mt-2 text-sm font-medium">
                  No meters recorded under this selection.
                </p>
              </div>
            ) : (
              <MeterGrid
                meters={group === "all" ? panelMeters : filteredMeters}
                onOpenMeter={setSelectedId}
              />
            )}
          </section>
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[288px_minmax(0,1fr)]">
          {/* Sidebar — search, online filter, group navigation */}
          <aside className="scrollbar-slim flex min-w-0 flex-col gap-3 lg:sticky lg:top-[7rem] lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto lg:pr-1">
            <div className="flex gap-2 lg:flex-col">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search meter code, asset…"
                  className="pl-8"
                  aria-label="Search meter code or asset"
                />
              </div>
              <Select value={online} onValueChange={setOnline}>
                <SelectTrigger
                  className="w-[132px] shrink-0 lg:w-full"
                  aria-label="Filter by online status"
                >
                  <SelectValue placeholder="All" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="true">Online</SelectItem>
                  <SelectItem value="false">Offline</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <nav aria-label={view === "panel" ? "Panel distribution" : "Equipment groups"}>
              <p className="hidden px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground lg:block">
                {view === "panel" ? "Panel distribution" : "Equipment groups"}
              </p>
              {isLoading || !data ? (
                <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-[54px] w-44 shrink-0 rounded-lg lg:w-full" />
                  ))}
                </div>
              ) : view === "panel" ? (
                <PanelTreeNav
                  metersByAsset={metersByAsset}
                  selectedId={selectedNodeId}
                  onSelect={setSelectedNodeId}
                />
              ) : (
                <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
                  <GroupNavItem
                    icon={LayoutGrid}
                    name="All groups"
                    description="All equipment groups"
                    count={meters.length}
                    online={meters.filter((m) => m.online).length}
                    liveKw={meters.reduce((s, m) => s + (m.online ? (m.live.kw ?? 0) : 0), 0)}
                    active={group === "all"}
                    onSelect={() => setGroup("all")}
                  />
                  {navGroups
                    .filter((g) => g.meters.length > 0 || g.def.code === group)
                    .map((g) => (
                      <GroupNavItem
                        key={g.def.code}
                        icon={GROUP_ICONS[g.def.code] ?? Boxes}
                        name={g.def.name}
                        description={g.def.description}
                        count={g.meters.length}
                        online={g.meters.filter((m) => m.online).length}
                        liveKw={g.meters.reduce((s, m) => s + (m.online ? (m.live.kw ?? 0) : 0), 0)}
                        active={group === g.def.code}
                        onSelect={() => setGroup(g.def.code)}
                      />
                    ))}
                </div>
              )}
            </nav>
          </aside>

          {/* Content — meters of the selected group */}
          <div className="min-w-0 space-y-4">
            {isLoading || !data ? (
              <div className="space-y-3">
                <Skeleton className="h-16 w-full rounded-xl" />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <Skeleton key={i} className="h-[196px] rounded-xl" />
                  ))}
                </div>
              </div>
            ) : view === "panel" ? (
              <section aria-label={panelNode.name} className="space-y-3">
                <PanelNodeHeader
                  node={panelNode}
                  meters={panelMeters}
                  metersByAsset={metersByAsset}
                />
                {panelMeters.length === 0 ? (
                  <div className="rounded-xl border border-dashed py-10 text-center">
                    <SearchX className="mx-auto size-7 text-muted-foreground" />
                    <p className="mt-2 text-sm font-medium">
                      {panelNode.assetNums.length === 0
                        ? "No meters recorded under this node (shown for diagram completeness)."
                        : "No meters match the current filters in this node."}
                    </p>
                    {panelNode.assetNums.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        Try clearing the search or the online filter.
                      </p>
                    )}
                  </div>
                ) : (
                  <MeterGrid meters={panelMeters} onOpenMeter={setSelectedId} />
                )}
              </section>
            ) : group !== "all" && selectedGroup ? (
              <section aria-label={selectedGroup.def.name} className="space-y-3">
                <GroupHeader def={selectedGroup.def} meters={selectedGroup.meters} />
                {selectedGroup.meters.length === 0 ? (
                  <div className="rounded-xl border border-dashed py-10 text-center">
                    <SearchX className="mx-auto size-7 text-muted-foreground" />
                    <p className="mt-2 text-sm font-medium">
                      No meters match the current filters in this group.
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Try clearing the search or the online filter.
                    </p>
                  </div>
                ) : subSections.length > 0 ? (
                  <div className="space-y-4">
                    {subSections.map((s) => (
                      <SubSection
                        key={s.def.code}
                        def={s.def}
                        meters={s.meters}
                        onOpenMeter={setSelectedId}
                      />
                    ))}
                  </div>
                ) : (
                  <MeterGrid meters={selectedGroup.meters} onOpenMeter={setSelectedId} />
                )}
              </section>
            ) : groups.length === 0 ? (
              <Card className="gap-4 py-4">
                <CardHeader className="px-4">
                  <CardTitle>Live meters</CardTitle>
                </CardHeader>
                <CardContent className="px-4">
                  <div className="flex flex-col items-center gap-2 py-12 text-center">
                    <SearchX className="size-8 text-muted-foreground" />
                    <p className="text-sm font-medium">No meters match the current filters.</p>
                    <p className="text-xs text-muted-foreground">Try clearing the search or filters.</p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-5">
                {groups.map((g) => (
                  <section key={g.def.code} aria-label={g.def.name} className="space-y-3">
                    <GroupHeader def={g.def} meters={g.meters} compact />
                    <MeterGrid meters={g.meters} onOpenMeter={setSelectedId} />
                  </section>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4 — Meter detail sheet */}
      <Sheet open={selectedId !== null} onOpenChange={(open) => !open && setSelectedId(null)}>
        <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-2xl">
          {detail.isError ? (
            <div className="flex flex-col items-center gap-2 p-8 pt-12 text-center">
              <CircleAlert className="size-8 text-red-400" />
              <p className="text-sm font-medium">Failed to load meter detail.</p>
              <p className="text-xs text-muted-foreground">Close this panel and try again.</p>
            </div>
          ) : !d || !live ? (
            <div className="space-y-4 p-4">
              <SheetHeader className="p-0">
                <SheetTitle className="text-sm text-muted-foreground">Loading meter detail…</SheetTitle>
              </SheetHeader>
              <Skeleton className="h-6 w-2/3" />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {Array.from({ length: 9 }).map((_, i) => (
                  <Skeleton key={i} className="h-16" />
                ))}
              </div>
              <Skeleton className="h-[240px] w-full" />
            </div>
          ) : (
            <>
              <SheetHeader className="border-b">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "size-2.5 shrink-0 rounded-full",
                      d.meter.online ? "animate-pulse bg-emerald-500" : "bg-stone-400"
                    )}
                  />
                  <SheetTitle className="truncate">{d.meter.assetName}</SheetTitle>
                </div>
                <SheetDescription className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span className="font-mono font-medium text-foreground">{d.meter.meterCode}</span>
                  <span aria-hidden>·</span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: areaColor(d.meter.areaCode) }}
                    />
                    {d.meter.areaName}
                  </span>
                  <span aria-hidden>·</span>
                  <span>Gateway {d.meter.gatewayCode ?? "—"}</span>
                </SheetDescription>
                <div className="font-mono text-xs text-muted-foreground">
                  {d.meter.manufacturer} {d.meter.model}
                  {d.meter.serialNumber ? ` · S/N ${d.meter.serialNumber}` : ""}
                </div>
              </SheetHeader>

              <div className="space-y-6 px-4 pb-8">
                {/* Live electrical grid */}
                <section className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <h3 className="text-sm font-semibold">Live electrical</h3>
                    <span className="text-xs text-muted-foreground">
                      updated {agoLabel(live.ts)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <MetricTile label="V L1" value={withUnit(live.v1, "V", 1)} />
                    <MetricTile label="V L2" value={withUnit(live.v2, "V", 1)} />
                    <MetricTile label="V L3" value={withUnit(live.v3, "V", 1)} />
                    <MetricTile label="I L1" value={withUnit(live.i1, "A", 1)} />
                    <MetricTile label="I L2" value={withUnit(live.i2, "A", 1)} />
                    <MetricTile label="I L3" value={withUnit(live.i3, "A", 1)} />
                    <MetricTile label="Power" value={fmtPower(live.kw)} />
                    <MetricTile
                      label="Power factor"
                      value={fmtNum(live.pf, 3)}
                      valueClass={
                        live.pf !== null && live.pf < 0.85
                          ? "text-amber-600 dark:text-amber-400"
                          : undefined
                      }
                    />
                    <MetricTile label="Frequency" value={withUnit(live.freq, "Hz", 2)} />
                    <MetricTile label="Cumulative" value={fmtEnergy(live.energyKwh)} />
                  </div>
                </section>

                {/* Range selector + power chart */}
                <section className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Power history</h3>
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      size="sm"
                      value={range}
                      onValueChange={(v) => v && setRange(v)}
                    >
                      <ToggleGroupItem value="1h" className="px-3 text-xs">
                        1h
                      </ToggleGroupItem>
                      <ToggleGroupItem value="6h" className="px-3 text-xs">
                        6h
                      </ToggleGroupItem>
                      <ToggleGroupItem value="24h" className="px-3 text-xs">
                        24h
                      </ToggleGroupItem>
                    </ToggleGroup>
                  </div>
                  {d.history.length === 0 ? (
                    <p className="rounded-md border border-dashed py-8 text-center text-xs text-muted-foreground">
                      No power history for this range.
                    </p>
                  ) : (
                    <div className="text-zinc-300 dark:text-zinc-700">
                      <ResponsiveContainer width="100%" height={240}>
                        <LineChart data={d.history} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="currentColor" vertical={false} />
                          <XAxis
                            dataKey="time"
                            tickFormatter={(t) => timeLabel(String(t))}
                            tick={{ fontSize: 11, fill: "currentColor" }}
                            axisLine={{ stroke: "currentColor" }}
                            tickLine={false}
                            minTickGap={24}
                          />
                          <YAxis
                            domain={[0, "auto"]}
                            tick={{ fontSize: 11, fill: "currentColor" }}
                            axisLine={false}
                            tickLine={false}
                            width={44}
                          />
                          <Tooltip
                            {...TOOLTIP_STYLE}
                            labelFormatter={(t) => dateTimeLabel(String(t))}
                            formatter={(value) => [
                              value === null || value === undefined
                                ? "—"
                                : fmtPower(Number(value)),
                              "Power",
                            ]}
                          />
                          <Line
                            type="monotone"
                            dataKey="kw"
                            name="Power"
                            stroke="#38BDF8"
                            strokeWidth={2}
                            dot={false}
                            connectNulls
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </section>

                {/* Cumulative energy chart */}
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold">Cumulative energy</h3>
                  {d.energyCumulative.length === 0 ? (
                    <p className="rounded-md border border-dashed py-8 text-center text-xs text-muted-foreground">
                      No cumulative energy data for this range.
                    </p>
                  ) : (
                    <div className="text-zinc-300 dark:text-zinc-700">
                      <ResponsiveContainer width="100%" height={220}>
                        <AreaChart
                          data={d.energyCumulative}
                          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="currentColor" vertical={false} />
                          <XAxis
                            dataKey="time"
                            tickFormatter={(t) => timeLabel(String(t))}
                            tick={{ fontSize: 11, fill: "currentColor" }}
                            axisLine={{ stroke: "currentColor" }}
                            tickLine={false}
                            minTickGap={24}
                          />
                          <YAxis
                            domain={["auto", "auto"]}
                            tick={{ fontSize: 11, fill: "currentColor" }}
                            axisLine={false}
                            tickLine={false}
                            width={56}
                            tickFormatter={(v) =>
                              typeof v === "number" && Math.abs(v) >= 1000
                                ? `${(v / 1000).toFixed(1)}k`
                                : String(v)
                            }
                          />
                          <Tooltip
                            {...TOOLTIP_STYLE}
                            labelFormatter={(t) => dateTimeLabel(String(t))}
                            formatter={(value) => [
                              value === null || value === undefined
                                ? "—"
                                : fmtEnergy(Number(value)),
                              "Energy",
                            ]}
                          />
                          <Area
                            type="monotone"
                            dataKey="kwh"
                            name="Energy"
                            stroke="#0D9488"
                            fill="#0D9488"
                            fillOpacity={0.15}
                            strokeWidth={2}
                            dot={false}
                            connectNulls
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </section>

                {/* Reconciliation panel */}
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold">Energy reconciliation</h3>
                  <div className="grid grid-cols-2 gap-2">
                    <MetricTile
                      label="E_meter (register Δ)"
                      value={fmtEnergy(d.reconciliation.meterKwh)}
                    />
                    <MetricTile
                      label="E_power (kW integral)"
                      value={fmtEnergy(d.reconciliation.powerKwh)}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-muted-foreground">Delta:</span>
                    <span className="font-medium tabular-nums">
                      {fmtEnergy(d.reconciliation.deltaKwh)}
                      {d.reconciliation.deltaPct !== null && d.reconciliation.deltaPct !== undefined
                        ? ` (${fmtNum(d.reconciliation.deltaPct, 1)}%)`
                        : ""}
                    </span>
                    {d.reconciliation.withinTolerance === true ? (
                      <Badge
                        variant="outline"
                        className="border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-400"
                      >
                        within tolerance
                      </Badge>
                    ) : d.reconciliation.withinTolerance === false ? (
                      <Badge
                        variant="outline"
                        className="border-red-300 text-red-700 dark:border-red-800 dark:text-red-400"
                      >
                        deviation
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="border-stone-300 text-stone-600 dark:border-stone-700 dark:text-stone-400"
                      >
                        insufficient data
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Tolerance 5% (commissioning diagnostic).
                  </p>
                </section>

                {/* Totals row */}
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold">Range totals</h3>
                  <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                    <MetricTile label="Range energy" value={fmtEnergy(d.totals.rangeKwh)} />
                    <MetricTile label="Avg power" value={fmtPower(d.totals.avgKw)} />
                    <MetricTile label="Peak power" value={fmtPower(d.totals.peakKw)} />
                    <MetricTile
                      label="Coverage"
                      value={`${fmtNum(d.totals.coveragePct, 0)}%`}
                    />
                  </div>
                </section>

                {/* Recent intervals */}
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold">Recent intervals</h3>
                  <div className="max-h-64 overflow-y-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead>Interval</TableHead>
                          <TableHead className="text-right">Meter kWh</TableHead>
                          <TableHead className="text-right">Power kWh</TableHead>
                          <TableHead className="text-right">Selected kWh</TableHead>
                          <TableHead className="text-right">Δ %</TableHead>
                          <TableHead>Method</TableHead>
                          <TableHead>Quality</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {d.intervals.length === 0 ? (
                          <TableRow>
                            <TableCell
                              colSpan={7}
                              className="py-8 text-center text-muted-foreground"
                            >
                              No intervals recorded for this range.
                            </TableCell>
                          </TableRow>
                        ) : (
                          d.intervals.map((iv) => (
                            <TableRow key={iv.intervalStart}>
                              <TableCell className="whitespace-nowrap text-xs">
                                {dateTimeLabel(iv.intervalStart)}
                              </TableCell>
                              <TableCell className="text-right text-xs tabular-nums">
                                {fmtEnergy(iv.energyMeterKwh)}
                              </TableCell>
                              <TableCell className="text-right text-xs tabular-nums">
                                {fmtEnergy(iv.energyPowerIntegratedKwh)}
                              </TableCell>
                              <TableCell className="text-right text-xs font-bold tabular-nums">
                                {fmtEnergy(iv.energySelectedKwh)}
                              </TableCell>
                              <TableCell className="text-right text-xs tabular-nums">
                                {iv.deltaPct === null || iv.deltaPct === undefined
                                  ? "—"
                                  : `${fmtNum(iv.deltaPct, 1)}%`}
                              </TableCell>
                              <TableCell>{methodBadge(iv.method)}</TableCell>
                              <TableCell>{qualityBadge(iv.quality)}</TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </section>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Group Activity Settings Dialog */}
      <Dialog open={groupSettingOpen} onOpenChange={setGroupSettingOpen}>
        <DialogContent className="sm:max-w-[680px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings2 className="size-4 text-sky-400" />
              Group Activity Settings
            </DialogTitle>
            <DialogDescription>
              Kelola daftar Group Activity dan atur penempatan masing-masing power/energy meter ke grup yang sesuai.
            </DialogDescription>
          </DialogHeader>
          <Separator />

          <Tabs defaultValue="groups" className="space-y-3">
            <TabsList className="grid w-full grid-cols-2 h-9">
              <TabsTrigger value="groups" className="text-xs">
                Kelola Grup ({draftGroups.length})
              </TabsTrigger>
              <TabsTrigger value="assign" className="text-xs">
                Assign Meter ke Grup ({rawMeters.length})
              </TabsTrigger>
            </TabsList>

            {/* Tab 1: Manage Groups */}
            <TabsContent value="groups" className="space-y-3 mt-0">
              <div className="rounded-lg border border-border/50 bg-muted/20 p-3 space-y-2.5">
                <p className="text-xs font-semibold">Tambah Group Activity Baru</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Kode (Opsional)</Label>
                    <Input
                      placeholder="e.g. CHILLER"
                      className="h-8 text-xs font-mono uppercase"
                      value={newGroupCode}
                      onChange={(e) => setNewGroupCode(e.target.value.toUpperCase())}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Nama Grup *</Label>
                    <Input
                      placeholder="e.g. Chiller & HVAC"
                      className="h-8 text-xs"
                      value={newGroupName}
                      onChange={(e) => setNewGroupName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Deskripsi</Label>
                    <div className="flex gap-1.5">
                      <Input
                        placeholder="Keterangan singkat"
                        className="h-8 text-xs"
                        value={newGroupDesc}
                        onChange={(e) => setNewGroupDesc(e.target.value)}
                      />
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 px-2.5 shrink-0 gap-1 text-xs"
                        onClick={handleAddCustomGroup}
                      >
                        <Plus className="size-3.5" />
                        Add
                      </Button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="max-h-[290px] overflow-y-auto space-y-2 pr-1">
                {draftGroups.map((g) => {
                  const isBuiltIn = BUILTIN_GROUP_CODES.has(g.code);
                  const memberCount = rawMeters.filter(
                    (m) => (draftOverrides[m.meterCode] ?? m.groupCode) === g.code
                  ).length;
                  return (
                    <div
                      key={g.code}
                      className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-border/50 bg-card/60 p-2.5"
                    >
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {g.code}
                        </Badge>
                        <Badge variant="secondary" className="text-[10px] tabular-nums">
                          {memberCount} meters
                        </Badge>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 flex-1">
                        <Input
                          className="h-7 text-xs font-medium"
                          value={g.name}
                          onChange={(e) =>
                            setDraftGroups((prev) =>
                              prev.map((item) =>
                                item.code === g.code ? { ...item, name: e.target.value } : item
                              )
                            )
                          }
                          aria-label={`Nama grup ${g.code}`}
                        />
                        <Input
                          className="h-7 text-xs text-muted-foreground"
                          value={g.description}
                          onChange={(e) =>
                            setDraftGroups((prev) =>
                              prev.map((item) =>
                                item.code === g.code ? { ...item, description: e.target.value } : item
                              )
                            )
                          }
                          aria-label={`Deskripsi grup ${g.code}`}
                        />
                      </div>
                      {!isBuiltIn && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          title="Hapus grup custom"
                          className="h-7 w-7 p-0 text-muted-foreground hover:text-red-400 shrink-0"
                          onClick={() => handleRemoveCustomGroup(g.code)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </TabsContent>

            {/* Tab 2: Assign Meters to Groups */}
            <TabsContent value="assign" className="space-y-3 mt-0">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Cari kode meter atau nama asset..."
                    className="pl-8 h-8 text-xs"
                    value={assignSearch}
                    onChange={(e) => setAssignSearch(e.target.value)}
                  />
                </div>
                <Select value={assignGroupFilter} onValueChange={setAssignGroupFilter}>
                  <SelectTrigger className="w-full sm:w-48 h-8 text-xs">
                    <SelectValue placeholder="Filter grup" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua Grup</SelectItem>
                    {draftGroups.map((g) => (
                      <SelectItem key={g.code} value={g.code}>
                        {g.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="max-h-[310px] overflow-y-auto rounded-lg border border-border/50">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-card">
                    <TableRow>
                      <TableHead className="text-[11px]">Meter & Asset</TableHead>
                      <TableHead className="text-[11px] w-52">Group Activity</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rawMeters
                      .filter((m) => {
                        const effectiveG = draftOverrides[m.meterCode] ?? m.groupCode;
                        const matchG = assignGroupFilter === "all" || effectiveG === assignGroupFilter;
                        const q = assignSearch.trim().toLowerCase();
                        const matchQ =
                          !q ||
                          m.meterCode.toLowerCase().includes(q) ||
                          m.assetName.toLowerCase().includes(q);
                        return matchG && matchQ;
                      })
                      .map((m) => {
                        const currentG = draftOverrides[m.meterCode] ?? m.groupCode;
                        return (
                          <TableRow key={m.id}>
                            <TableCell className="py-2">
                              <div className="text-xs font-medium">{m.assetName}</div>
                              <div className="text-[10px] font-mono text-muted-foreground">
                                {m.meterCode} · {m.areaName}
                              </div>
                            </TableCell>
                            <TableCell className="py-2">
                              <Select
                                value={currentG}
                                onValueChange={(val) =>
                                  setDraftOverrides((prev) => ({ ...prev, [m.meterCode]: val }))
                                }
                              >
                                <SelectTrigger className="h-7 text-xs w-full">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {draftGroups.map((g) => (
                                    <SelectItem key={g.code} value={g.code}>
                                      {g.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
          </Tabs>

          <Separator />
          <DialogFooter className="flex-row justify-between sm:justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={handleResetGroupSettings}
            >
              <RotateCcw className="size-3.5" />
              Reset Default
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setGroupSettingOpen(false)}>
                Batal
              </Button>
              <Button size="sm" onClick={handleSaveGroupSettings}>
                Simpan Pengaturan
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
