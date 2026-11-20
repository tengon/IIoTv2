"use client";

// POEMS PEMS — Plant Overview dashboard tab (KPIs, live power trend, area energy,
// per-meter energy totals, top consumers, recent alarms, messaging health).
// Polls /api/dashboard/overview every 5s and /api/meters every 10s.

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Activity,
  CircleCheck,
  Gauge,
  MessageSquareShare,
  Radio,
  SearchX,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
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
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useMeters, useOverview } from "@/components/pems/use-pems-data";
import {
  agoLabel,
  areaColor,
  fmtEnergy,
  fmtInt,
  fmtPower,
  SEVERITY_STYLES,
  timeLabel,
} from "@/lib/pems/format";
import { METER_GROUPS } from "@/lib/pems/meter-groups";
import type { AlarmSummaryRow, MeterRow, TopConsumerRow } from "@/lib/pems/api-types";

const ACCENT = "#38BDF8"; // sky-400 — glass theme accent

const GROUP_NAME = new Map(
  METER_GROUPS.map((g): [string, string] => [g.code, g.name])
);

/** Sticky table header cell — keeps column labels visible while the long meter list scrolls.
 *  Layers a translucent --card gradient over an opaque --background base so the header is
 *  fully opaque (color-mix alone would inherit --card's 0.5 alpha in the glass theme). */
const TH_STICKY =
  "sticky top-0 z-10 bg-[var(--background)] bg-[image:linear-gradient(var(--card),var(--card))] shadow-[0_1px_0_0_var(--border)]";

const PF_BADGE: Record<string, string> = {
  good: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-900",
  warn: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900",
  bad: "bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-900",
};

const ALARM_TONE: Record<string, { badge: string; text: string }> = {
  critical: {
    badge: PF_BADGE.bad,
    text: "text-red-600 dark:text-red-400",
  },
  active: {
    badge: PF_BADGE.warn,
    text: "text-amber-600 dark:text-amber-400",
  },
  clear: {
    badge: PF_BADGE.good,
    text: "text-emerald-600 dark:text-emerald-400",
  },
};

/* ---------------------------------- atoms --------------------------------- */

function KpiCard({
  label,
  icon: Icon,
  children,
}: {
  label: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <Card className="gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <Icon className="size-4 shrink-0 text-muted-foreground/70" />
      </div>
      {children}
    </Card>
  );
}

function EmptyState({
  icon: Icon,
  text,
  height = "h-[220px]",
}: {
  icon: LucideIcon;
  text: string;
  height?: string;
}) {
  return (
    <div className={`flex ${height} flex-col items-center justify-center gap-2 text-muted-foreground`}>
      <Icon className="size-6 opacity-60" />
      <span className="text-sm">{text}</span>
    </div>
  );
}

function AreaBadge({ code, name }: { code: string; name: string }) {
  const color = areaColor(code);
  return (
    <Badge
      variant="outline"
      className="max-w-[140px] font-medium"
      style={{ color, backgroundColor: `${color}14`, borderColor: `${color}45` }}
    >
      <span className="truncate">{name}</span>
    </Badge>
  );
}

function OnlineDot({ online }: { online: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span
        className={`size-2 shrink-0 rounded-full ${
          online ? "bg-emerald-500" : "bg-slate-400 dark:bg-slate-600"
        }`}
      />
      {online ? "Online" : "Offline"}
    </span>
  );
}

function HealthRow({ label, status }: { label: string; status: string }) {
  const ok = status === "online";
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="inline-flex items-center gap-1.5 font-medium">
        <span className="relative flex size-2">
          {ok && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          )}
          <span
            className={`relative inline-flex size-2 rounded-full ${
              ok ? "bg-emerald-500" : "bg-red-500"
            }`}
          />
        </span>
        <span className={ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}>
          {ok ? "online" : "down"}
        </span>
      </span>
    </div>
  );
}

/* --------------------------------- skeletons -------------------------------- */

function OverviewSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Card key={i} className="gap-3 p-4">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-7 w-20" />
            <Skeleton className="h-3 w-16" />
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Skeleton className="h-[330px] xl:col-span-2" />
        <Skeleton className="h-[330px]" />
      </div>
      <Skeleton className="h-[320px]" />
      <Skeleton className="h-[280px]" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Skeleton className="h-[300px] xl:col-span-2" />
        <Skeleton className="h-[300px]" />
      </div>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message?: string; onRetry: () => void }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
        <TriangleAlert className="size-8 text-amber-500" />
        <div>
          <p className="font-medium">Failed to load overview</p>
          <p className="text-sm text-muted-foreground">
            {message ?? "The dashboard API did not respond."}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </CardContent>
    </Card>
  );
}

/* ------------------------------- sub sections ------------------------------ */

function PowerTrendChart({ trend }: { trend: Array<{ time: string; kw: number }> }) {
  if (trend.length === 0) {
    return <EmptyState icon={Activity} text="Waiting for telemetry…" />;
  }
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="pemsPowerFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={ACCENT} stopOpacity={0.25} />
            <stop offset="100%" stopColor={ACCENT} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
        <XAxis
          dataKey="time"
          tick={{ fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          minTickGap={32}
        />
        <YAxis
          tick={{ fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          width={48}
          label={{
            value: "kW",
            angle: -90,
            position: "insideLeft",
            style: { fontSize: 11, fill: "var(--muted-foreground)" },
          }}
        />
        <Tooltip
          cursor={{ stroke: "var(--border)" }}
          contentStyle={{
            backgroundColor: "var(--popover)",
            border: "1px solid var(--border)",
            borderRadius: 8,
            fontSize: 12,
            color: "var(--card-foreground)",
          }}
          labelStyle={{ color: "var(--muted-foreground)" }}
          formatter={(value) => [fmtPower(Number(value)), "Power"]}
        />
        <Area
          type="monotone"
          dataKey="kw"
          stroke={ACCENT}
          strokeWidth={2}
          fill="url(#pemsPowerFill)"
          dot={false}
          activeDot={{ r: 3, fill: ACCENT }}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function AreaEnergyList({ rows }: { rows: Array<{ areaCode: string; name: string; energyKwh: number; coveragePct: number }> }) {
  if (rows.length === 0) {
    return <EmptyState icon={Zap} text="Waiting for telemetry…" height="h-[200px]" />;
  }
  const max = rows[0]?.energyKwh ?? 0;
  return (
    <div className="space-y-4">
      {rows.map((row) => {
        const color = areaColor(row.areaCode);
        const pct = max > 0 ? Math.min(100, (row.energyKwh / max) * 100) : 0;
        return (
          <div key={row.areaCode} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span className="truncate font-medium">{row.name}</span>
              </span>
              <span className="shrink-0 tabular-nums text-muted-foreground">
                {fmtEnergy(row.energyKwh)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${pct}%`, backgroundColor: color }}
                />
              </div>
              <span className="w-9 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground">
                {row.coveragePct.toFixed(0)}%
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TopConsumersTable({ rows }: { rows: TopConsumerRow[] }) {
  if (rows.length === 0) {
    return <EmptyState icon={Gauge} text="Waiting for telemetry…" height="h-[160px]" />;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Asset</TableHead>
          <TableHead>Area</TableHead>
          <TableHead className="text-right">Live Power</TableHead>
          <TableHead className="text-right">PF</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((tc) => (
          <TableRow key={tc.meterId}>
            <TableCell>
              <div className="font-medium">{tc.assetName}</div>
              <div className="text-xs text-muted-foreground">{tc.meterCode}</div>
            </TableCell>
            <TableCell>
              <AreaBadge code={tc.areaCode} name={tc.areaName} />
            </TableCell>
            <TableCell className="text-right font-medium tabular-nums">
              {fmtPower(tc.kw)}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {tc.pf === null ? "—" : tc.pf.toFixed(3)}
            </TableCell>
            <TableCell>
              <OnlineDot online={tc.online} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function LivePowerGauge({
  kw,
  maxKw,
  online,
}: {
  kw: number;
  maxKw: number;
  online: boolean;
}) {
  const safeMax = Math.max(10, maxKw);
  const ratio = online ? Math.min(1, Math.max(0, kw / safeMax)) : 0;
  const radius = 56;
  const cx = 80;
  const cy = 74;
  const circumference = Math.PI * radius; // 180-degree semicircle
  const dashOffset = circumference * (1 - ratio);

  const strokeColor = !online
    ? "#94a3b8"
    : ratio >= 0.8
      ? "#f59e0b"
      : ratio >= 0.55
        ? "#38bdf8"
        : "#10b981";

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-[176px]">
        <svg viewBox="0 0 160 92" className="w-full overflow-visible" aria-label={`Live power ${kw.toFixed(1)} kW`}>
          {/* Background track arc */}
          <path
            d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
            fill="none"
            stroke="currentColor"
            className="text-muted/50 dark:text-slate-800"
            strokeWidth="10"
            strokeLinecap="round"
          />
          {/* Active value arc */}
          <path
            d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
            fill="none"
            stroke={strokeColor}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{
              transition: "stroke-dashoffset 450ms ease, stroke 300ms ease",
              filter: online ? `drop-shadow(0 0 6px ${strokeColor}44)` : undefined,
            }}
          />
          {/* Min / Max scale labels */}
          <text x="16" y="88" className="fill-muted-foreground text-[9px] font-mono">
            0
          </text>
          <text x="144" y="88" textAnchor="end" className="fill-muted-foreground text-[9px] font-mono">
            {Math.round(safeMax)} kW
          </text>
        </svg>

        {/* Center live power readout */}
        <div className="pointer-events-none absolute inset-x-0 bottom-2 flex flex-col items-center justify-end text-center">
          <span className="text-[9px] font-semibold uppercase tracking-widest text-muted-foreground">
            Live Power
          </span>
          <span
            className={`font-mono text-lg font-extrabold leading-tight tabular-nums ${
              !online
                ? "text-muted-foreground"
                : ratio >= 0.8
                  ? "text-amber-500 dark:text-amber-400"
                  : "text-foreground"
            }`}
          >
            {online ? fmtPower(kw) : "0.0 kW"}
          </span>
        </div>
      </div>
    </div>
  );
}

function MeterEnergyCards({
  meters,
  plantTotalKwh,
}: {
  meters: MeterRow[];
  plantTotalKwh: number;
}) {
  if (meters.length === 0) {
    return (
      <EmptyState
        icon={SearchX}
        text="No meters match your search"
        height="h-[220px]"
      />
    );
  }

  const maxPlantKw = Math.max(
    50,
    ...meters.map((m) => (m.online ? (m.live.kw ?? 0) : 0))
  );

  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {meters.map((m) => {
        const kw = m.live.kw ?? 0;
        const share =
          plantTotalKwh > 0 ? (m.todayKwh / plantTotalKwh) * 100 : 0;
        const meterGaugeMax = Math.max(
          25,
          Math.min(maxPlantKw, Math.ceil((kw * 1.45) / 10) * 10 || 50)
        );

        return (
          <div
            key={m.id}
            className={`flex flex-col justify-between rounded-xl border bg-card/80 p-3.5 transition-all duration-200 hover:border-border hover:shadow-sm ${
              m.online ? "border-border/60" : "border-border/40 opacity-75"
            }`}
          >
            {/* Card Header */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold" title={m.assetName}>
                  {m.assetName}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {m.meterCode}
                  </span>
                  <AreaBadge code={m.areaCode} name={m.areaName} />
                </div>
              </div>
              <div className="shrink-0 pt-0.5">
                <OnlineDot online={m.online} />
              </div>
            </div>

            {/* Live Power Gauge */}
            <div className="my-2">
              <LivePowerGauge kw={kw} maxKw={meterGaugeMax} online={m.online} />
            </div>

            {/* Energy Today (di bawah Live Power) */}
            <div className="rounded-lg border border-border/50 bg-muted/30 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Energy Today
                </span>
                <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                  {share.toFixed(1)}% of plant
                </span>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className="font-mono text-base font-bold tabular-nums text-sky-600 dark:text-sky-400">
                  {fmtEnergy(m.todayKwh)}
                </span>
                <span className="truncate text-[10px] text-muted-foreground">
                  {GROUP_NAME.get(m.groupCode) ?? m.groupCode}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-sky-500 transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(share > 0 ? 4 : 0, share * 4))}%` }}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function RecentAlarmsList({ alarms }: { alarms: AlarmSummaryRow[] }) {
  if (alarms.length === 0) {
    return (
      <div className="flex h-[160px] flex-col items-center justify-center gap-2 text-emerald-600 dark:text-emerald-400">
        <CircleCheck className="size-6" />
        <span className="text-sm font-medium">No active alarms</span>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {alarms.slice(0, 6).map((alarm) => (
        <div
          key={alarm.id}
          className="flex items-start gap-3 rounded-lg border p-3"
        >
          <Badge className={`${SEVERITY_STYLES[alarm.severity] ?? SEVERITY_STYLES.info} shrink-0 uppercase`}>
            {alarm.severity}
          </Badge>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm">{alarm.message}</p>
            <p className="text-xs text-muted-foreground">
              {alarm.assetName ?? alarm.meterCode ?? "Plant"} · {agoLabel(alarm.occurredAt)}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

/* --------------------------------- main tab -------------------------------- */

export default function OverviewTab() {
  const { data, isPending, isError, error, refetch } = useOverview();
  const metersQuery = useMeters({}, 10000);
  const [meterSearch, setMeterSearch] = useState("");

  const trend = useMemo(
    () => (data?.powerTrend ?? []).map((p) => ({ time: timeLabel(p.time), kw: p.kw })),
    [data?.powerTrend]
  );
  const areaRows = useMemo(
    () => [...(data?.areaEnergy ?? [])].sort((a, b) => b.energyKwh - a.energyKwh),
    [data?.areaEnergy]
  );

  const plantMeterTotalKwh = useMemo(
    () => (metersQuery.data?.meters ?? []).reduce((sum, m) => sum + m.todayKwh, 0),
    [metersQuery.data?.meters]
  );
  const meterEnergyRows = useMemo(() => {
    const all = metersQuery.data?.meters ?? [];
    const q = meterSearch.trim().toLowerCase();
    const filtered = q
      ? all.filter(
          (m) =>
            m.meterCode.toLowerCase().includes(q) ||
            m.assetName.toLowerCase().includes(q) ||
            m.assetCode.toLowerCase().includes(q)
        )
      : all;
    return [...filtered].sort((a, b) => b.todayKwh - a.todayKwh);
  }, [metersQuery.data?.meters, meterSearch]);

  if (isPending) return <OverviewSkeleton />;
  if (isError || !data) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : undefined}
        onRetry={() => void refetch()}
      />
    );
  }

  const { kpis, pipeline } = data;
  const onlinePct = kpis.metersTotal > 0 ? (kpis.metersOnline / kpis.metersTotal) * 100 : 0;
  const alarmTone =
    kpis.criticalAlarms > 0
      ? ALARM_TONE.critical
      : kpis.activeAlarms > 0
        ? ALARM_TONE.active
        : ALARM_TONE.clear;
  const pf = kpis.avgPowerFactor;
  const pfBadge = pf === null ? null : pf >= 0.9 ? PF_BADGE.good : pf >= 0.8 ? PF_BADGE.warn : PF_BADGE.bad;
  const delta = kpis.livePowerDeltaPct;
  const messagesPerMin = Math.round(pipeline.completedLastHour / 60);

  return (
    <div className="space-y-4">
      {/* 1 — KPI row */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Live Plant Power" icon={Activity}>
          <div className="text-xl font-semibold tabular-nums tracking-tight lg:text-2xl">
            {fmtPower(kpis.livePowerKw)}
          </div>
          {delta !== null && (
            <span className="inline-flex items-center gap-1 rounded-full border bg-muted/50 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              {delta >= 0 ? (
                <TrendingUp className="size-3" />
              ) : (
                <TrendingDown className="size-3" />
              )}
              {Math.abs(delta).toFixed(1)}% vs prev
            </span>
          )}
        </KpiCard>

        <KpiCard label="Energy Today" icon={Zap}>
          <div className="text-xl font-semibold tabular-nums tracking-tight lg:text-2xl">
            {fmtEnergy(kpis.boundaryEnergyTodayKwh)}
          </div>
          <div className="text-xs text-muted-foreground">
            Yesterday {fmtEnergy(kpis.energyYesterdayKwh)}
          </div>
        </KpiCard>

        <KpiCard label="Avg Power Factor" icon={Gauge}>
          <div className="flex items-center gap-2">
            <span className="text-xl font-semibold tabular-nums tracking-tight lg:text-2xl">
              {pf === null ? "—" : pf.toFixed(3)}
            </span>
            {pfBadge && pf !== null && (
              <Badge className={`${pfBadge} shrink-0`}>
                {pf >= 0.9 ? "good" : pf >= 0.8 ? "fair" : "low"}
              </Badge>
            )}
          </div>
          <div className="text-xs text-muted-foreground">Target ≥ 0.900</div>
        </KpiCard>

        <KpiCard label="Meters Online" icon={Radio}>
          <div className="text-xl font-semibold tabular-nums tracking-tight lg:text-2xl">
            {kpis.metersOnline}
            <span className="text-base font-normal text-muted-foreground">
              /{kpis.metersTotal}
            </span>
          </div>
          <Progress
            value={onlinePct}
            className="h-1.5 bg-muted [&>div]:bg-emerald-500"
            aria-label="Meters online"
          />
        </KpiCard>

        <KpiCard label="Active Alarms" icon={TriangleAlert}>
          <div className="flex items-center gap-2">
            <span
              className={`text-xl font-semibold tabular-nums tracking-tight lg:text-2xl ${alarmTone.text}`}
            >
              {fmtInt(kpis.activeAlarms)}
            </span>
            <Badge className={`${alarmTone.badge} shrink-0`}>
              {kpis.criticalAlarms > 0
                ? `${kpis.criticalAlarms} critical`
                : kpis.activeAlarms > 0
                  ? "active"
                  : "all clear"}
            </Badge>
          </div>
          <div className="text-xs text-muted-foreground">
            {kpis.criticalAlarms > 0
              ? "Immediate attention required"
              : kpis.activeAlarms > 0
                ? "Warnings present"
                : "Everything nominal"}
          </div>
        </KpiCard>

        <KpiCard label="Messages / min" icon={MessageSquareShare}>
          <div className="text-xl font-semibold tabular-nums tracking-tight lg:text-2xl">
            {fmtInt(messagesPerMin)}
          </div>
          <div className="text-xs text-muted-foreground">
            ≈{Math.round(pipeline.avgLatencyMs)} ms avg latency
          </div>
        </KpiCard>
      </div>

      {/* 2 + 3 — live power trend & energy by area */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Live Power Trend</CardTitle>
            <CardDescription>Last 30 minutes · 1-min buckets</CardDescription>
          </CardHeader>
          <CardContent>
            <PowerTrendChart trend={trend} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Energy by Area</CardTitle>
            <CardDescription>Today · boundary meter basis</CardDescription>
          </CardHeader>
          <CardContent>
            <AreaEnergyList rows={areaRows} />
          </CardContent>
        </Card>
      </div>

      {/* 4 — total kWh per power/energy meter */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1.5">
              <CardTitle>Energy per Meter</CardTitle>
              <CardDescription>
                Total kWh today for each power / energy meter · plant sum{" "}
                <span className="font-medium text-foreground">
                  {fmtEnergy(plantMeterTotalKwh)}
                </span>{" "}
                across {metersQuery.data?.meters.length ?? 0} meters
              </CardDescription>
            </div>
            <Input
              value={meterSearch}
              onChange={(e) => setMeterSearch(e.target.value)}
              placeholder="Search meter or asset…"
              aria-label="Search meter energy list"
              className="w-full sm:w-64"
            />
          </div>
        </CardHeader>
        <CardContent>
          {metersQuery.isPending ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : metersQuery.isError ? (
            <div className="flex h-[180px] flex-col items-center justify-center gap-2 text-center">
              <TriangleAlert className="size-6 text-amber-500" />
              <p className="text-sm text-muted-foreground">
                Failed to load per-meter energy.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void metersQuery.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : (
            <div className="scrollbar-slim max-h-[540px] overflow-y-auto pr-1">
              <MeterEnergyCards
                meters={meterEnergyRows}
                plantTotalKwh={plantMeterTotalKwh}
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* 5 — top consumers */}
      <Card>
        <CardHeader>
          <CardTitle>Top Consumers</CardTitle>
          <CardDescription>Highest live power draw across the plant</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <TopConsumersTable rows={data.topConsumers.slice(0, 8)} />
        </CardContent>
      </Card>

      {/* 6 + 7 — recent alarms & messaging health */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Recent Alarms</CardTitle>
            <CardDescription>Latest alarms across all areas</CardDescription>
          </CardHeader>
          <CardContent>
            <RecentAlarmsList alarms={data.recentAlarms} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Messaging Health</CardTitle>
            <CardDescription>Dual-broker transport &amp; pipeline</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2.5">
              <HealthRow label="Mosquitto (OT)" status={data.messagingHealth.mosquitto} />
              <HealthRow label="Bridge" status={data.messagingHealth.bridge} />
              <HealthRow label="RabbitMQ (IT)" status={data.messagingHealth.rabbitmq} />
              <HealthRow label="Workers" status={data.messagingHealth.workers} />
            </div>
            <div className="grid grid-cols-3 gap-2 border-t pt-3 text-center">
              <div>
                <div className="text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {fmtInt(pipeline.completedLastHour)}
                </div>
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Completed
                </div>
              </div>
              <div>
                <div className="text-lg font-semibold tabular-nums text-red-600 dark:text-red-400">
                  {fmtInt(pipeline.rejectedLastHour)}
                </div>
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Rejected
                </div>
              </div>
              <div>
                <div className="text-lg font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  {fmtInt(pipeline.duplicatesLastHour)}
                </div>
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Duplicates
                </div>
              </div>
            </div>
            <p className="text-center text-[10px] text-muted-foreground">last hour</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
