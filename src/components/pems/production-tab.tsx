"use client";

// POEMS PEMS — Production tab: line output, Specific Energy Consumption (SEC), MES ingest simulator.

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { RefreshCw } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useIngestProduction, useProduction } from "@/components/pems/use-pems-data";
import { fmtEnergy, fmtInt, fmtNum, timeLabel } from "@/lib/pems/format";

function LoadingState() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-16 w-full" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-64" />
        ))}
      </div>
    </div>
  );
}

export default function ProductionTab() {
  const { data, isPending, isError } = useProduction();
  const ingest = useIngestProduction();
  const [ingested, setIngested] = useState(false);

  if (isPending) return <LoadingState />;

  if (isError) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          Failed to load production data. Retrying automatically…
        </CardContent>
      </Card>
    );
  }

  if (!data) {
    return (
      <Card>
        <CardContent className="p-10 text-center text-sm text-muted-foreground">
          No production data available yet.
        </CardContent>
      </Card>
    );
  }

  const uom = data.lines[0]?.uom ?? "units";

  return (
    <div className="space-y-4">
      {/* Header */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="rounded-md border px-3 py-1.5">
            <span className="text-xs text-muted-foreground">Today good output</span>
            <div className="text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {fmtInt(data.totals.todayGood)}{" "}
              <span className="text-xs font-normal text-muted-foreground">{uom}</span>
            </div>
          </div>
          <div className="rounded-md border px-3 py-1.5">
            <span className="text-xs text-muted-foreground">Rejects</span>
            <div className="text-lg font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {fmtInt(data.totals.todayReject)}
            </div>
          </div>
          <div className="rounded-md border px-3 py-1.5">
            <span className="text-xs text-muted-foreground">Avg SEC</span>
            <div className="text-lg font-semibold tabular-nums">
              {data.totals.avgSec === null ? "—" : fmtNum(data.totals.avgSec, 3)}
              <span className="ml-1 text-xs font-normal text-muted-foreground">kWh/unit</span>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-3">
            {ingested && ingest.isSuccess ? (
              <span className="text-xs text-emerald-600 dark:text-emerald-400">MES event ingested ✓</span>
            ) : null}
            {ingest.isError ? (
              <span className="text-xs text-red-600 dark:text-red-400">Ingest failed — retry</span>
            ) : null}
            <Button
              className="bg-sky-600 text-white hover:bg-sky-500"
              size="sm"
              disabled={ingest.isPending}
              onClick={() => {
                setIngested(true);
                ingest.mutate(undefined);
              }}
            >
              <RefreshCw className={`size-4 ${ingest.isPending ? "animate-spin" : ""}`} />
              Simulate MES event
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Lines grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {data.lines.map((line) => (
          <Card key={line.id}>
            <CardContent className="space-y-3 p-4">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-semibold text-sky-300">
                  {line.lineCode}
                </span>
                <span className="truncate text-sm font-medium">{line.name}</span>
                <Badge variant="outline" className="ml-auto shrink-0 text-xs text-muted-foreground">
                  {line.areaName}
                </Badge>
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <div className="truncate text-xs text-muted-foreground">
                  {line.productName} · {line.uom}
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                    {line.sec === null ? "—" : fmtNum(line.sec, 3)}
                  </span>
                  <span className="text-xs text-muted-foreground">kWh/unit</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-md bg-muted/50 px-2 py-1.5">
                  <div className="text-muted-foreground">Energy</div>
                  <div className="font-medium tabular-nums">{fmtEnergy(line.energyKwh)}</div>
                </div>
                <div className="rounded-md bg-muted/50 px-2 py-1.5">
                  <div className="text-muted-foreground">Good</div>
                  <div className="font-medium tabular-nums">{fmtInt(line.todayGood)}</div>
                </div>
                <div className="rounded-md bg-muted/50 px-2 py-1.5">
                  <div className="text-muted-foreground">Reject</div>
                  <div className="font-medium tabular-nums">{fmtInt(line.todayReject)}</div>
                </div>
              </div>

              {/* Shift totals */}
              <div className="flex flex-wrap gap-1.5">
                {line.shiftTotals.map((s) => (
                  <Badge
                    key={s.shift}
                    variant="outline"
                    className="px-1.5 py-0 text-[10px] tabular-nums text-muted-foreground"
                  >
                    {s.shift} · {fmtInt(s.good)}
                  </Badge>
                ))}
              </div>

              {/* Mini hourly chart */}
              {line.hourly.length > 0 ? (
                <ResponsiveContainer width="100%" height={80}>
                  <BarChart data={line.hourly} margin={{ top: 2, right: 0, left: 0, bottom: 0 }} barCategoryGap={1}>
                    <XAxis
                      dataKey="time"
                      tickFormatter={timeLabel}
                      tick={{ fontSize: 9, fill: "var(--muted-foreground)" }}
                      stroke="var(--border)"
                      tickLine={false}
                      interval="preserveStartEnd"
                    />
                    <YAxis hide />
                    <ChartTooltip
                      formatter={(value, name) => [fmtInt(typeof value === "number" ? value : null), String(name)]}
                      labelFormatter={(l) => timeLabel(String(l))}
                      contentStyle={{
                        background: "var(--popover)",
                        border: "1px solid var(--border)",
                        borderRadius: 8,
                        fontSize: 12,
                        color: "var(--popover-foreground)",
                      }}
                    />
                    <Bar dataKey="good" stackId="h" fill="#38BDF8" />
                    <Bar dataKey="reject" stackId="h" fill="#DC2626" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-20 items-center justify-center text-xs text-muted-foreground">
                  No hourly data yet.
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Note */}
      {data.note ? <p className="text-xs text-muted-foreground">{data.note}</p> : null}
    </div>
  );
}
