"use client";

// POEMS PEMS — Alarms tab: alarm & event center with acknowledge workflow.

import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAckAlarm, useAlarms, type AlarmsResponse } from "@/components/pems/use-pems-data";
import { SEVERITY_STYLES, dateTimeLabel, fmtNum } from "@/lib/pems/format";

type AlarmRow = AlarmsResponse["alarms"][number];

function StatTile({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: "red" | "orange" | "amber" | "emerald";
}) {
  const tones: Record<string, string> = {
    red: "text-red-600 dark:text-red-400",
    orange: "text-orange-600 dark:text-orange-400",
    amber: "text-amber-600 dark:text-amber-400",
    emerald: "text-emerald-600 dark:text-emerald-400",
  };
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
        <div className={`mt-1 text-2xl font-semibold tabular-nums ${tone ? tones[tone] : "text-foreground"}`}>
          {value.toLocaleString("en-US")}
        </div>
      </CardContent>
    </Card>
  );
}

function LoadingState() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
      <Skeleton className="h-[420px] w-full" />
    </div>
  );
}

export default function AlarmsTab() {
  const [state, setState] = useState<"active" | "all">("active");
  const [severity, setSeverity] = useState<string>("all");

  const { data, isPending, isError } = useAlarms(state);
  const ack = useAckAlarm();

  const alarms: AlarmRow[] = useMemo(() => {
    const list = data?.alarms ?? [];
    return severity === "all" ? list : list.filter((a) => a.severity === severity);
  }, [data?.alarms, severity]);

  if (isPending) return <LoadingState />;

  if (isError) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          Failed to load alarms. Retrying automatically…
        </CardContent>
      </Card>
    );
  }

  if (!data) {
    return (
      <Card>
        <CardContent className="p-10 text-center text-sm text-muted-foreground">
          No alarm data available yet.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Stats strip */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Active" value={data.stats.active} />
        <StatTile label="Critical" value={data.stats.critical} tone="red" />
        <StatTile label="Major" value={data.stats.major} tone="orange" />
        <StatTile label="Minor" value={data.stats.minor} tone="amber" />
        <StatTile label="Today" value={data.stats.today} />
        <StatTile label="Acknowledged" value={data.stats.acknowledged} tone="emerald" />
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={state}
          onValueChange={(v) => {
            if (v === "active" || v === "all") setState(v);
          }}
        >
          <ToggleGroupItem value="active">Active</ToggleGroupItem>
          <ToggleGroupItem value="all">All</ToggleGroupItem>
        </ToggleGroup>
        <Select value={severity} onValueChange={setSeverity}>
          <SelectTrigger size="sm" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All severities</SelectItem>
            <SelectItem value="critical">Critical</SelectItem>
            <SelectItem value="major">Major</SelectItem>
            <SelectItem value="minor">Minor</SelectItem>
          </SelectContent>
        </Select>
        <span className="ml-auto text-xs text-muted-foreground">
          {alarms.length} alarm{alarms.length === 1 ? "" : "s"} shown
        </span>
      </div>

      {/* Alarm table */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Alarm &amp; Event Log</CardTitle>
          <CardDescription>
            {state === "active" ? "Currently active (not cleared) alarms" : "All alarms including cleared history"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {alarms.length === 0 ? (
            <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">
              No alarms match the current filters. 🎉
            </div>
          ) : (
            <div className="max-h-[560px] overflow-y-auto rounded-md border">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-card">
                  <TableRow>
                    <TableHead className="w-24">Severity</TableHead>
                    <TableHead>Message</TableHead>
                    <TableHead className="w-44">Asset</TableHead>
                    <TableHead className="w-36">Observed</TableHead>
                    <TableHead className="w-32">Occurred</TableHead>
                    <TableHead className="w-40 text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {alarms.map((a) => {
                    const cleared = a.clearedAt !== null;
                    const acked = a.acknowledgedAt !== null;
                    const isAcking = ack.isPending && ack.variables === a.id;
                    return (
                      <TableRow key={a.id}>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={SEVERITY_STYLES[a.severity] ?? SEVERITY_STYLES.info}
                          >
                            {a.severity}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-md whitespace-normal break-words text-sm">
                          {a.message}
                        </TableCell>
                        <TableCell>
                          <div className="truncate text-sm">{a.assetName ?? "—"}</div>
                          {a.meterCode ? (
                            <div className="font-mono text-xs text-muted-foreground">{a.meterCode}</div>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <div className="tabular-nums">
                            {a.observedValue === null ? "—" : fmtNum(a.observedValue, 2)}
                          </div>
                          {a.parameterCode ? (
                            <div className="font-mono text-xs text-muted-foreground">{a.parameterCode}</div>
                          ) : null}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                          {dateTimeLabel(a.occurredAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          {cleared ? (
                            <Badge
                              variant="outline"
                              className="border-stone-200 bg-stone-100 text-stone-600 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-400"
                            >
                              cleared
                            </Badge>
                          ) : acked ? (
                            <Badge
                              variant="outline"
                              className="border-emerald-200 text-emerald-700 dark:border-emerald-900 dark:text-emerald-400"
                            >
                              acked
                            </Badge>
                          ) : (
                            <span className="inline-flex items-center justify-end gap-2">
                              <span className="flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                                <span className="size-2 animate-pulse rounded-full bg-red-500" />
                                active
                              </span>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isAcking}
                                onClick={() => ack.mutate(a.id)}
                              >
                                {isAcking ? "Acking…" : "Acknowledge"}
                              </Button>
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
