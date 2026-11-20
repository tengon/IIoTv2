"use client";

// POEMS PEMS — Energy tab: boundary energy analytics + meter reconciliation.

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Info } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  useEnergySummary,
  useReconciliation,
} from "@/components/pems/use-pems-data";
import {
  areaColor,
  fmtEnergy,
  fmtInt,
  fmtNum,
  fmtPower,
  timeLabel,
} from "@/lib/pems/format";
import type { EnergySummaryResponse } from "@/lib/pems/api-types";

const BUCKETS = [
  { value: "15m", label: "15 minutes" },
  { value: "1h", label: "1 hour" },
  { value: "1d", label: "1 day" },
] as const;

const RANGES = [
  { value: "1h", label: "Last 1h" },
  { value: "6h", label: "Last 6h" },
  { value: "24h", label: "Last 24h" },
  { value: "7d", label: "Last 7d" },
] as const;

const REC_STATUS_STYLES: Record<string, string> = {
  ok: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-900",
  deviation:
    "bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-900",
  estimated:
    "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900",
  no_data:
    "bg-stone-100 text-stone-600 border-stone-200 dark:bg-stone-900 dark:text-stone-400 dark:border-stone-700",
};

const REC_STATUS_LABELS: Record<string, string> = {
  ok: "ok",
  deviation: "deviation",
  estimated: "estimated",
  no_data: "no data",
};

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

function StatTile({
  label,
  value,
  tone,
  hint,
}: {
  label: string;
  value: string;
  tone?: "stone";
  hint?: string;
}) {
  const stone = tone === "stone";
  return (
    <Card className={stone ? "border-stone-200 bg-stone-50 dark:border-stone-800 dark:bg-stone-900/40" : undefined}>
      <CardContent className="p-4">
        <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
          {hint ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Info className="size-3.5 cursor-help opacity-60" />
              </TooltipTrigger>
              <TooltipContent className="max-w-56">{hint}</TooltipContent>
            </Tooltip>
          ) : null}
        </div>
        <div
          className={`mt-1 text-2xl font-semibold tabular-nums ${
            stone ? "text-stone-500 dark:text-stone-400" : "text-foreground"
          }`}
        >
          {value}
        </div>
      </CardContent>
    </Card>
  );
}

function LoadingState() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-9 w-40" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-72 w-full" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}

export default function EnergyTab() {
  const [bucket, setBucket] = useState<"15m" | "1h" | "1d">("1h");
  const [range, setRange] = useState<string>("24h");

  const summary = useEnergySummary(bucket);
  const recon = useReconciliation(range);

  const data: EnergySummaryResponse | undefined = summary.data;

  const areaNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const a of data?.areas ?? []) map[a.areaCode] = a.name;
    return map;
  }, [data?.areas]);

  if (summary.isPending) return <LoadingState />;

  if (summary.isError) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          Failed to load energy summary. Retrying automatically…
        </CardContent>
      </Card>
    );
  }

  if (!data) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 p-10 text-muted-foreground">
          <span className="text-sm">No energy data available yet.</span>
        </CardContent>
      </Card>
    );
  }

  const chartData = data.series;
  const hasSeries = chartData.length > 0 && data.seriesAreaCodes.length > 0;

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Bucket</span>
          <Select value={bucket} onValueChange={(v) => setBucket(v as typeof bucket)}>
            <SelectTrigger size="sm" className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {BUCKETS.map((b) => (
                <SelectItem key={b.value} value={b.value}>
                  {b.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Reconciliation</span>
          <Select value={range} onValueChange={setRange}>
            <SelectTrigger size="sm" className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANGES.map((r) => (
                <SelectItem key={r.value} value={r.value}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <span className="ml-auto text-xs text-muted-foreground">
          Coverage {fmtNum(data.totals.coveragePct, 1)}%
        </span>
      </div>

      {/* Totals strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Boundary Energy" value={fmtEnergy(data.totals.boundaryEnergyKwh)} />
        <StatTile
          label="Upstream Reference"
          value={fmtEnergy(data.totals.upstreamEnergyKwh)}
          tone="stone"
          hint="Monitored upstream MV/LVMDP meters — excluded from boundary totals"
        />
        <StatTile label="Avg Power" value={fmtPower(data.totals.avgKw)} />
        <StatTile label="Peak Power" value={fmtPower(data.totals.peakKw)} />
      </div>

      {/* Stacked energy chart */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Energy by Area</CardTitle>
          <CardDescription>
            Stacked boundary energy per {BUCKETS.find((b) => b.value === bucket)?.label.toLowerCase()} interval
          </CardDescription>
        </CardHeader>
        <CardContent>
          {hasSeries ? (
            <>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="time"
                    tickFormatter={timeLabel}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    stroke="var(--border)"
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    stroke="var(--border)"
                    tickLine={false}
                    width={48}
                  />
                  <ChartTooltip
                    formatter={(value) => fmtEnergy(typeof value === "number" ? value : null)}
                    labelFormatter={(l) => timeLabel(String(l))}
                    contentStyle={{
                      background: "var(--popover)",
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                      fontSize: 12,
                      color: "var(--popover-foreground)",
                    }}
                  />
                  {data.seriesAreaCodes.map((code) => (
                    <Bar
                      key={code}
                      dataKey={code}
                      stackId="a"
                      name={areaNames[code] ?? code}
                      fill={areaColor(code)}
                      maxBarSize={40}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
              {/* Legend below with area names */}
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                {data.seriesAreaCodes.map((code) => (
                  <span key={code} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span
                      className="inline-block size-2.5 rounded-sm"
                      style={{ backgroundColor: areaColor(code) }}
                    />
                    {areaNames[code] ?? code}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
              No series data for this bucket.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Area table + Top assets */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">By Area</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Area</TableHead>
                  <TableHead className="text-right">Energy</TableHead>
                  <TableHead className="text-right">Coverage</TableHead>
                  <TableHead className="text-right">Meters</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.areas.map((a) => (
                  <TableRow key={a.areaCode}>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        <span
                          className="inline-block size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: areaColor(a.areaCode) }}
                        />
                        <span className="truncate">{a.name}</span>
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{fmtEnergy(a.energyKwh)}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtNum(a.coveragePct, 0)}%</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtInt(a.metersCount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Top Assets by Energy</CardTitle>
          </CardHeader>
          <CardContent>
            {data.topAssets.length > 0 ? (
              <div className="max-h-80">
                <ResponsiveContainer width="100%" height={Math.min(320, Math.max(160, data.topAssets.length * 34 + 40))}>
                  <BarChart
                    layout="vertical"
                    data={data.topAssets.map((t) => ({
                      label: truncate(`${t.assetCode} · ${t.assetName}`, 22),
                      energyKwh: t.energyKwh,
                    }))}
                    margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      stroke="var(--border)"
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={150}
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      stroke="var(--border)"
                      tickLine={false}
                    />
                    <ChartTooltip
                      formatter={(value) => fmtEnergy(typeof value === "number" ? value : null)}
                      contentStyle={{
                        background: "var(--popover)",
                        border: "1px solid var(--border)",
                        borderRadius: 8,
                        fontSize: 12,
                        color: "var(--popover-foreground)",
                      }}
                    />
                    <Bar dataKey="energyKwh" fill="#38BDF8" radius={[0, 4, 4, 0]} barSize={14} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">
                No asset data in range.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Reconciliation panel */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Reconciliation</CardTitle>
          <CardDescription>
            Meter register vs power-integrated energy —{" "}
            {RANGES.find((r) => r.value === range)?.label.toLowerCase()}
            {recon.data ? ` · tolerance ${fmtNum(recon.data.overall.tolerancePct, 1)}%` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {recon.isPending ? (
            <Skeleton className="h-40 w-full" />
          ) : recon.isError || !recon.data ? (
            <div className="text-sm text-muted-foreground">
              Reconciliation data unavailable — retrying automatically…
            </div>
          ) : (
            <>
              {/* Overall tiles */}
              <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
                <div>
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">E_meter</div>
                  <div className="text-xl font-semibold tabular-nums">{fmtEnergy(recon.data.overall.meterKwh)}</div>
                </div>
                <div>
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">E_power</div>
                  <div className="text-xl font-semibold tabular-nums">{fmtEnergy(recon.data.overall.powerKwh)}</div>
                </div>
                <div>
                  <div className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">Delta</div>
                  <Badge
                    className={
                      recon.data.overall.withinTolerance
                        ? "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-900"
                        : "bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-900"
                    }
                  >
                    {recon.data.overall.deltaPct === null
                      ? "n/a"
                      : `${fmtNum(recon.data.overall.deltaPct, 2)}%`}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="tabular-nums">
                    {fmtInt(recon.data.stats.totalIntervals)} intervals
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      recon.data.stats.estimatedIntervals > 0
                        ? "border-amber-200 bg-amber-100 text-amber-800 tabular-nums dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300"
                        : "tabular-nums"
                    }
                  >
                    {fmtInt(recon.data.stats.estimatedIntervals)} estimated
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      recon.data.stats.resetEvents > 0
                        ? "border-red-200 bg-red-100 text-red-800 tabular-nums dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                        : "tabular-nums"
                    }
                  >
                    {fmtInt(recon.data.stats.resetEvents)} resets
                  </Badge>
                </div>
              </div>

              {/* By-meter table */}
              <div className="max-h-72 overflow-y-auto rounded-md border">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-card">
                    <TableRow>
                      <TableHead>Meter</TableHead>
                      <TableHead>Asset</TableHead>
                      <TableHead>Area</TableHead>
                      <TableHead className="text-right">Meter kWh</TableHead>
                      <TableHead className="text-right">Power kWh</TableHead>
                      <TableHead className="text-right">Delta</TableHead>
                      <TableHead className="text-right">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recon.data.byMeter.map((m) => (
                      <TableRow key={m.meterCode}>
                        <TableCell className="font-mono text-xs">{m.meterCode}</TableCell>
                        <TableCell className="max-w-40 truncate">{m.assetName}</TableCell>
                        <TableCell className="max-w-32 truncate text-muted-foreground">{m.areaName}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmtEnergy(m.meterKwh)}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmtEnergy(m.powerKwh)}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {m.deltaPct === null ? "—" : `${fmtNum(m.deltaPct, 2)}%`}
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge
                            variant="outline"
                            className={REC_STATUS_STYLES[m.status] ?? REC_STATUS_STYLES.no_data}
                          >
                            {REC_STATUS_LABELS[m.status] ?? m.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}

          {/* Boundary policy note */}
          {data.boundaryPolicyNote ? (
            <Alert className="border-stone-200 bg-stone-50 text-stone-700 dark:border-stone-800 dark:bg-stone-900/40 dark:text-stone-400">
              <Info className="size-4" />
              <AlertDescription className="text-xs">{data.boundaryPolicyNote}</AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
