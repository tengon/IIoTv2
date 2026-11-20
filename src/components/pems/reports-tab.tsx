"use client";

// POEMS PEMS — Reports tab: on-demand energy report generation + CSV export.
// Filter: Hari (daily) · Minggu (weekly) · Bulan (monthly) · Date Range.

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  FileBarChart,
  FileDown,
  Loader2,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { downloadCsv, useGenerateReport, type EnergyReportRequest } from "@/components/pems/use-pems-data";
import { SEVERITY_STYLES, dateTimeLabel, fmtEnergy, fmtInt, fmtNum, fmtPower } from "@/lib/pems/format";
import type { ReportResponse } from "@/lib/pems/api-types";

type Report = ReportResponse["report"];
type Period = EnergyReportRequest["period"];

const MONTHS_ID = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const DAY_MS = 86_400_000;

function todayJakarta(): string {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}

function shiftDays(ymd: string, days: number): string {
  const t = Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)));
  return new Date(t + days * DAY_MS).toISOString().slice(0, 10);
}

function weekRange(ymd: string): { from: string; to: string } {
  const t = Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)));
  const dow = (new Date(t).getUTCDay() + 6) % 7; // Monday = 0
  const from = new Date(t - dow * DAY_MS).toISOString().slice(0, 10);
  return { from, to: shiftDays(from, 6) };
}

function shortDate(ymd: string): string {
  const m = Number(ymd.slice(5, 7)) - 1;
  return `${Number(ymd.slice(8, 10))} ${MONTHS_ID[m].slice(0, 3)} ${ymd.slice(0, 4)}`;
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-md border px-3 py-2">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-xl font-semibold tabular-nums">{value}</div>
      {hint ? <div className="text-[11px] text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

export default function ReportsTab() {
  const today = todayJakarta();
  const [period, setPeriod] = useState<Period>("daily");
  const [dayDate, setDayDate] = useState(today);
  const [weekDate, setWeekDate] = useState(today);
  const [monthIdx, setMonthIdx] = useState(String(Number(today.slice(5, 7)) - 1));
  const [year, setYear] = useState(today.slice(0, 4));
  const [rangeFrom, setRangeFrom] = useState(shiftDays(today, -6));
  const [rangeTo, setRangeTo] = useState(today);

  const gen = useGenerateReport();
  const report: Report | undefined = gen.data?.report;
  const csv: string | undefined = gen.data?.csv;

  const yearOptions = useMemo(() => {
    const y = Number(today.slice(0, 4));
    return [y - 2, y - 1, y, y + 1].map(String);
  }, [today]);

  const week = weekRange(weekDate);
  const rangeInvalid = period === "range" && rangeFrom > rangeTo;

  const periodSummary =
    period === "daily"
      ? shortDate(dayDate)
      : period === "weekly"
        ? `${shortDate(week.from)} – ${shortDate(week.to)}`
        : period === "monthly"
          ? `${MONTHS_ID[Number(monthIdx)]} ${year}`
          : `${shortDate(rangeFrom)} – ${shortDate(rangeTo)}`;

  const buildRequest = (): EnergyReportRequest => {
    if (period === "daily") return { period, date: dayDate };
    if (period === "weekly") return { period, date: weekDate };
    if (period === "monthly") return { period, date: `${year}-${String(Number(monthIdx) + 1).padStart(2, "0")}-01` };
    return { period, from: rangeFrom, to: rangeTo };
  };

  const chartData = useMemo(
    () =>
      (report?.dailyBreakdown ?? []).map((d) => ({
        label: report && report.dailyBreakdown && report.dailyBreakdown.length > 14 ? d.date.slice(8, 10) : `${d.dayName.slice(0, 3)} ${d.date.slice(8, 10)}`,
        date: d.date,
        kwh: d.energyKwh,
        peak: d.peakKw,
        isWeekend: d.isWeekend,
        isFuture: d.isFuture,
      })),
    [report]
  );

  return (
    <div className="space-y-4">
      {/* Filter card */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-medium">Filter Periode Laporan</div>
              <div className="text-xs text-muted-foreground">
                Ringkasan energi, produksi &amp; rekonsiliasi berdasarkan Hari, Minggu, Bulan atau rentang tanggal
              </div>
            </div>
            <Badge variant="outline" className="gap-1 font-mono text-[11px]">
              <CalendarRange className="size-3" />
              {periodSummary}
            </Badge>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-muted-foreground">Tipe Periode</div>
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                value={period}
                onValueChange={(v) => {
                  if (v === "daily" || v === "weekly" || v === "monthly" || v === "range") setPeriod(v);
                }}
              >
                <ToggleGroupItem value="daily" className="px-3 text-xs">Hari</ToggleGroupItem>
                <ToggleGroupItem value="weekly" className="px-3 text-xs">Minggu</ToggleGroupItem>
                <ToggleGroupItem value="monthly" className="px-3 text-xs">Bulan</ToggleGroupItem>
                <ToggleGroupItem value="range" className="px-3 text-xs">Date Range</ToggleGroupItem>
              </ToggleGroup>
            </div>

            {period === "daily" && (
              <div className="w-44 space-y-1">
                <div className="text-[11px] font-medium text-muted-foreground">Tanggal</div>
                <Input type="date" className="h-8 text-xs" value={dayDate} max={today} onChange={(e) => setDayDate(e.target.value || today)} />
              </div>
            )}

            {period === "weekly" && (
              <div className="flex items-end gap-2">
                <div className="w-44 space-y-1">
                  <div className="text-[11px] font-medium text-muted-foreground">Pilih tanggal dalam minggu</div>
                  <Input type="date" className="h-8 text-xs" value={weekDate} max={today} onChange={(e) => setWeekDate(e.target.value || today)} />
                </div>
                <span className="pb-2 text-[11px] text-muted-foreground">
                  Senin {shortDate(week.from)} – Minggu {shortDate(week.to)}
                </span>
              </div>
            )}

            {period === "monthly" && (
              <div className="flex items-end gap-2">
                <div className="w-36 space-y-1">
                  <div className="text-[11px] font-medium text-muted-foreground">Bulan</div>
                  <Select value={monthIdx} onValueChange={setMonthIdx}>
                    <SelectTrigger className="h-8 w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MONTHS_ID.map((m, i) => (
                        <SelectItem key={m} value={String(i)}>{m}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="w-24 space-y-1">
                  <div className="text-[11px] font-medium text-muted-foreground">Tahun</div>
                  <Select value={year} onValueChange={setYear}>
                    <SelectTrigger className="h-8 w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {yearOptions.map((y) => (
                        <SelectItem key={y} value={y}>{y}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {period === "range" && (
              <div className="flex flex-wrap items-end gap-2">
                <div className="w-40 space-y-1">
                  <div className="text-[11px] font-medium text-muted-foreground">Dari Tanggal</div>
                  <Input type="date" className="h-8 text-xs" value={rangeFrom} max={today} onChange={(e) => setRangeFrom(e.target.value || today)} />
                </div>
                <span className="pb-2 text-xs text-muted-foreground">s/d</span>
                <div className="w-40 space-y-1">
                  <div className="text-[11px] font-medium text-muted-foreground">Sampai Tanggal</div>
                  <Input type="date" className="h-8 text-xs" value={rangeTo} max={today} onChange={(e) => setRangeTo(e.target.value || today)} />
                </div>
                <div className="flex items-center gap-1 pb-0.5">
                  {[
                    { label: "7H", days: 6 },
                    { label: "14H", days: 13 },
                    { label: "30H", days: 29 },
                    { label: "90H", days: 89 },
                  ].map((q) => (
                    <Button
                      key={q.label}
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-[11px]"
                      onClick={() => {
                        setRangeTo(today);
                        setRangeFrom(shiftDays(today, -q.days));
                      }}
                    >
                      {q.label}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <Button
              className="ml-auto bg-sky-600 text-white hover:bg-sky-500"
              size="sm"
              disabled={gen.isPending || rangeInvalid}
              onClick={() => gen.mutate(buildRequest())}
            >
              {gen.isPending ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />}
              {gen.isPending ? "Generating…" : "Generate Report"}
            </Button>
          </div>

          {rangeInvalid ? (
            <p className="text-xs text-red-600 dark:text-red-400">Tanggal awal tidak boleh melebihi tanggal akhir.</p>
          ) : null}
          {gen.isError ? (
            <p className="text-xs text-red-600 dark:text-red-400">Generation failed — try again</p>
          ) : null}
        </CardContent>
      </Card>

      {/* Empty state */}
      {!report ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-12 text-center">
            <FileBarChart className="size-10 text-stone-400 dark:text-stone-600" />
            <p className="max-w-sm text-sm text-muted-foreground">
              Generate a report to view energy, production and reconciliation summaries
            </p>
          </CardContent>
        </Card>
      ) : (
        /* Report view */
        <Card>
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <CardTitle className="text-base">{report.periodLabel}</CardTitle>
              <span className="text-xs text-muted-foreground">
                {report.site} · generated {dateTimeLabel(report.generatedAt)}
              </span>
            </div>
            <CardDescription className="flex items-center gap-1.5">
              <CalendarDays className="size-3.5" />
              {report.fromDate && report.toDate
                ? report.fromDate === report.toDate
                  ? shortDate(report.fromDate)
                  : `${shortDate(report.fromDate)} – ${shortDate(report.toDate)} (${report.days} hari)`
                : `Period: ${report.period}`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Energy summary tiles */}
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              <Tile label="Boundary Energy" value={fmtEnergy(report.energy.boundaryKwh)} />
              <Tile label="Upstream Energy" value={fmtEnergy(report.energy.upstreamKwh)} />
              <Tile label="Avg Power" value={fmtPower(report.energy.avgKw)} />
              <Tile label="Peak Demand" value={fmtPower(report.energy.peakKw)} />
            </div>

            {/* Daily breakdown */}
            {chartData.length > 1 ? (
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Tren Konsumsi Harian</h3>
                  <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1"><span className="size-2 rounded-sm bg-sky-400" /> Hari kerja</span>
                    <span className="flex items-center gap-1"><span className="size-2 rounded-sm bg-amber-400" /> Akhir pekan</span>
                  </div>
                </div>
                <div className="h-56 w-full rounded-md border p-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} tickLine={false} interval="preserveStartEnd" />
                      <YAxis tick={{ fontSize: 10 }} tickLine={false} width={55} />
                      <Tooltip
                        formatter={(v: number) => [fmtEnergy(v), "Energy"]}
                        labelFormatter={(_, p) => {
                          const row = p?.[0]?.payload as { date?: string } | undefined;
                          return row?.date ? shortDate(row.date) : "";
                        }}
                        contentStyle={{ fontSize: 12 }}
                      />
                      <Bar dataKey="kwh" radius={[3, 3, 0, 0]}>
                        {chartData.map((d) => (
                          <Cell key={d.date} fill={d.isFuture ? "rgba(148,163,184,0.3)" : d.isWeekend ? "#fbbf24" : "#38bdf8"} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-3 max-h-64 overflow-auto rounded-md border">
                  <Table>
                    <TableHeader className="sticky top-0 z-10 bg-card">
                      <TableRow>
                        <TableHead>Tanggal</TableHead>
                        <TableHead>Hari</TableHead>
                        <TableHead className="text-right">Energy</TableHead>
                        <TableHead className="text-right">Peak Demand</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(report.dailyBreakdown ?? []).map((d) => (
                        <TableRow key={d.date} className={d.isFuture ? "opacity-50" : undefined}>
                          <TableCell className="font-mono text-xs">{d.date}</TableCell>
                          <TableCell className={d.isWeekend ? "text-amber-600 dark:text-amber-400" : undefined}>{d.dayName}</TableCell>
                          <TableCell className="text-right tabular-nums">{d.isFuture ? "—" : fmtEnergy(d.energyKwh)}</TableCell>
                          <TableCell className="text-right tabular-nums">{d.isFuture ? "—" : fmtPower(d.peakKw)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ) : null}

            {/* By area */}
            <div>
              <h3 className="mb-2 text-sm font-semibold">Energy by Area</h3>
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Area</TableHead>
                      <TableHead className="text-right">Energy</TableHead>
                      <TableHead className="w-40">Share</TableHead>
                      <TableHead className="w-16 text-right">%</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.byArea.map((a) => (
                      <TableRow key={a.name}>
                        <TableCell>{a.name}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmtEnergy(a.energyKwh)}</TableCell>
                        <TableCell>
                          <Progress
                            value={a.pct}
                            className="h-2 bg-sky-500/15 [&_[data-slot=progress-indicator]]:bg-sky-400"
                            aria-label={`${a.name} share`}
                          />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{fmtNum(a.pct, 1)}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* Top meters */}
            <div>
              <h3 className="mb-2 text-sm font-semibold">Top Meters</h3>
              <div className="max-h-72 overflow-y-auto overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-card">
                    <TableRow>
                      <TableHead>Meter</TableHead>
                      <TableHead>Asset</TableHead>
                      <TableHead>Area</TableHead>
                      <TableHead className="text-right">Energy</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.byMeter.map((m) => (
                      <TableRow key={m.meterCode}>
                        <TableCell className="font-mono text-xs">{m.meterCode}</TableCell>
                        <TableCell className="max-w-48 truncate">{m.assetName}</TableCell>
                        <TableCell className="max-w-32 truncate text-muted-foreground">{m.areaName}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmtEnergy(m.energyKwh)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>

            <Separator />

            {/* Production block */}
            {report.production ? (
              <div>
                <h3 className="mb-2 text-sm font-semibold">Production</h3>
                <div className="mb-3 flex items-baseline gap-2">
                  <span className="text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {fmtInt(report.production.goodTotal)}
                  </span>
                  <span className="text-xs text-muted-foreground">good units total ({report.production.uom})</span>
                </div>
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Line</TableHead>
                        <TableHead className="text-right">SEC</TableHead>
                        <TableHead className="text-right">UoM</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.production.secByLine.map((l) => (
                        <TableRow key={l.line}>
                          <TableCell className="font-mono text-xs text-sky-300">
                            {l.line}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                            {l.sec === null ? "—" : fmtNum(l.sec, 3)}
                          </TableCell>
                          <TableCell className="text-right text-xs text-muted-foreground">{l.uom}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ) : null}

            {/* Reconciliation */}
            <div className="flex flex-wrap items-center gap-x-8 gap-y-2 rounded-md border p-3">
              <div>
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Meter kWh</div>
                <div className="text-lg font-semibold tabular-nums">{fmtEnergy(report.reconciliation.meterKwh)}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Power kWh</div>
                <div className="text-lg font-semibold tabular-nums">{fmtEnergy(report.reconciliation.powerKwh)}</div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-wide text-muted-foreground">Delta</span>
                <Badge
                  variant="outline"
                  className={
                    report.reconciliation.withinTolerance
                      ? "border-emerald-200 bg-emerald-100 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300"
                      : "border-red-200 bg-red-100 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                  }
                >
                  {report.reconciliation.deltaPct === null
                    ? "n/a"
                    : `${fmtNum(report.reconciliation.deltaPct, 2)}%`}
                </Badge>
                {report.reconciliation.withinTolerance ? (
                  <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertTriangle className="size-4 text-red-600 dark:text-red-400" />
                )}
              </div>
            </div>

            {/* Alarms summary */}
            <div>
              <h3 className="mb-2 text-sm font-semibold">Alarms Summary</h3>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="tabular-nums">
                  {fmtInt(report.alarms.total)} total
                </Badge>
                {Object.entries(report.alarms.bySeverity).map(([sev, count]) => (
                  <Badge
                    key={sev}
                    variant="outline"
                    className={`${SEVERITY_STYLES[sev] ?? SEVERITY_STYLES.info} tabular-nums`}
                  >
                    {sev}: {fmtInt(count)}
                  </Badge>
                ))}
              </div>
              <ul className="space-y-1.5">
                {report.alarms.topAlarms.slice(0, 5).map((a, i) => (
                  <li key={`${a.occurredAt}-${i}`} className="flex items-center gap-2 text-sm">
                    <Badge
                      variant="outline"
                      className={`${SEVERITY_STYLES[a.severity] ?? SEVERITY_STYLES.info} shrink-0`}
                    >
                      {a.severity}
                    </Badge>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">{a.message}</span>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {dateTimeLabel(a.occurredAt)}
                    </span>
                  </li>
                ))}
                {report.alarms.topAlarms.length === 0 ? (
                  <li className="text-xs text-muted-foreground">No alarms in this period. 🎉</li>
                ) : null}
              </ul>
            </div>

            <div className="flex justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  csv &&
                  downloadCsv(
                    `poems-energy-report-${report.period}-${report.fromDate ?? ""}${report.toDate && report.toDate !== report.fromDate ? `_${report.toDate}` : ""}.csv`,
                    csv
                  )
                }
                disabled={!csv}
              >
                <FileDown className="size-4" />
                Download CSV
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
