"use client";

// POEMS PEMS — Assets tab: electrical asset register (engineering workbook records).

import { useEffect, useMemo, useState } from "react";
import {
  Boxes,
  CircleDashed,
  CircleSlash,
  Gauge,
  Info,
  PlugZap,
  Search,
  SearchX,
  TriangleAlert,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAssets, type AssetFilters } from "@/components/pems/use-pems-data";
import {
  ASSET_TYPE_LABELS,
  METER_STATUS_LABELS,
  areaColor,
  fmtPower,
} from "@/lib/pems/format";
import type { AssetRow } from "@/lib/pems/api-types";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Local helpers
// ---------------------------------------------------------------------------

type Tone = "neutral" | "emerald" | "amber" | "stone" | "orange";

const CHIP_TONES: Record<Tone, { chip: string; text: string }> = {
  neutral: { chip: "", text: "text-foreground" },
  emerald: {
    chip: "border-emerald-400/30 bg-emerald-500/10",
    text: "text-emerald-300",
  },
  amber: {
    chip: "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40",
    text: "text-amber-700 dark:text-amber-400",
  },
  stone: {
    chip: "border-stone-200 bg-stone-100 dark:border-stone-800 dark:bg-stone-900/60",
    text: "text-stone-700 dark:text-stone-300",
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
  icon: typeof Boxes;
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

function titleCase(s: string): string {
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function meterStatusBadge(status: string) {
  const label = METER_STATUS_LABELS[status] ?? titleCase(status);
  switch (status) {
    case "available":
      return (
        <Badge className="border-emerald-200 bg-emerald-100 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300">
          {label}
        </Badge>
      );
    case "available_unused":
      return (
        <Badge className="border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
          {label}
        </Badge>
      );
    default: // not_used, unknown, not_applicable
      return (
        <Badge className="border-stone-200 bg-stone-100 text-stone-700 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-300">
          {label}
        </Badge>
      );
  }
}

function verificationBadge(vs: string) {
  const label = titleCase(vs);
  if (vs === "verified") {
    return (
      <Badge
        variant="outline"
        className="border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-400"
      >
        {label}
      </Badge>
    );
  }
  if (vs === "requires_review") {
    return (
      <Badge
        variant="outline"
        className="border-red-300 text-red-700 dark:border-red-800 dark:text-red-400"
      >
        {label}
      </Badge>
    );
  }
  if (vs === "provisional") {
    return (
      <Badge
        variant="outline"
        className="border-amber-300 text-amber-700 dark:border-amber-800 dark:text-amber-400"
      >
        {label}
      </Badge>
    );
  }
  return <Badge variant="outline">{label}</Badge>;
}

function AreaCell({ code, name }: { code: string; name: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: areaColor(code) }}
      />
      {name}
    </span>
  );
}

function MeterCell({ asset }: { asset: AssetRow }) {
  if (!asset.meter) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <div className="inline-flex flex-col items-end gap-0.5">
      <span className="inline-flex items-center gap-1.5 font-mono text-xs">
        <span
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            asset.meter.online ? "bg-emerald-500" : "bg-stone-400"
          )}
        />
        {asset.meter.meterCode}
      </span>
      <span className="text-xs tabular-nums text-muted-foreground">
        {asset.meter.online ? fmtPower(asset.meter.liveKw) : "offline"}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function AssetsTab() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [area, setArea] = useState("all");
  const [status, setStatus] = useState("all");

  // Debounce the search text (300 ms).
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const filters = useMemo<AssetFilters>(
    () => ({
      search: search || undefined,
      area: area === "all" ? undefined : area,
      status: status === "all" ? undefined : status,
    }),
    [search, area, status]
  );

  const { data, isLoading, isError } = useAssets(filters);

  const stats = data?.stats;
  const assets = data?.assets ?? [];
  const loading = isLoading || !data;

  return (
    <div className="space-y-4">
      {/* 1 — Stats strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {loading && !isError ? (
          Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-[62px] rounded-lg" />
          ))
        ) : (
          <>
            <StatChip label="Total assets" value={data?.total ?? "—"} icon={Boxes} tone="neutral" />
            <StatChip label="Available" value={stats ? stats.available : "—"} icon={PlugZap} tone="emerald" />
            <StatChip
              label="Available unused"
              value={stats ? stats.availableUnused : "—"}
              icon={CircleDashed}
              tone="amber"
            />
            <StatChip
              label="Not used / Unresolved"
              value={stats ? stats.notUsed + stats.unknown : "—"}
              icon={CircleSlash}
              tone="stone"
            />
            <StatChip
              label="Active meters"
              value={stats ? stats.metersEnabled : "—"}
              icon={Gauge}
              tone="orange"
            />
          </>
        )}
      </div>

      {/* 2 — Filter bar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search name, code, function, location…"
            className="pl-8"
          />
        </div>
        <Select value={area} onValueChange={setArea}>
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="All areas" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All areas</SelectItem>
            {(data?.areas ?? []).map((a) => (
              <SelectItem key={a.code} value={a.code}>
                {a.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-full sm:w-[190px]">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {["available", "available_unused", "not_used", "unknown"].map((s) => (
              <SelectItem key={s} value={s}>
                {METER_STATUS_LABELS[s] ?? s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* 3 — Register table */}
      <Card className="gap-4 py-4">
        <CardHeader className="px-4">
          <CardTitle>Asset register</CardTitle>
          <CardDescription>
            Electrical assets from the engineering workbook
            {data ? ` · ${assets.length} shown of ${data.total}` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 px-4">
          {isError ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <TriangleAlert className="size-8 text-red-400" />
              <p className="text-sm font-medium">Failed to load the asset register.</p>
              <p className="text-xs text-muted-foreground">
                Check the /api/assets endpoint and try again.
              </p>
            </div>
          ) : loading ? (
            <div className="space-y-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : assets.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <SearchX className="size-8 text-muted-foreground" />
              <p className="text-sm font-medium">No assets match the current filters.</p>
              <p className="text-xs text-muted-foreground">Try clearing the search or filters.</p>
            </div>
          ) : (
            <div className="max-h-[600px] overflow-auto rounded-md border">
              {/* Raw <table> (not <Table/>) so the sticky header owns this scroll container. */}
              <table className="w-full min-w-[920px] text-sm">
                <TableHeader className="sticky top-0 z-10 bg-card [&_th]:bg-card">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-10 text-right">#</TableHead>
                    <TableHead>Asset code</TableHead>
                    <TableHead>Asset name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Area</TableHead>
                    <TableHead>Meter status</TableHead>
                    <TableHead>Verification</TableHead>
                    <TableHead className="text-right">Meter</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assets.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                        {a.sourceRecordNo ?? "—"}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-medium text-sky-300">
                        {a.assetCode}
                      </TableCell>
                      <TableCell className="max-w-[280px]">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-medium">{a.assetName}</span>
                          {a.isBoundaryMeter ? (
                            <Badge
                              variant="outline"
                              className="border-stone-300 px-1.5 py-0 text-[10px] uppercase tracking-wide text-stone-600 dark:border-stone-700 dark:text-stone-400"
                            >
                              upstream
                            </Badge>
                          ) : null}
                        </div>
                        {a.functionDescription ? (
                          <div className="truncate text-xs text-muted-foreground">
                            {a.functionDescription}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-normal">
                          {ASSET_TYPE_LABELS[a.assetType] ?? titleCase(a.assetType)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <AreaCell code={a.areaCode} name={a.areaName} />
                      </TableCell>
                      <TableCell>{meterStatusBadge(a.meterStatus)}</TableCell>
                      <TableCell>{verificationBadge(a.verificationStatus)}</TableCell>
                      <TableCell className="text-right">
                        <MeterCell asset={a} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </table>
            </div>
          )}

          {/* Footnote */}
          <div className="flex items-start gap-2 border-t pt-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            <p>
              Areas are provisional pending SLD/site survey verification. Upstream
              (MV/LVMDP/incoming) meters are monitored but excluded from boundary energy totals.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
