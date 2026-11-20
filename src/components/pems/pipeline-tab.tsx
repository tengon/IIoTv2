"use client";

// POEMS PEMS — Dual-broker messaging observability tab.
// Mosquitto (OT) → Bridge → RabbitMQ (IT) → Workers. Polls /api/pipeline every 4s.

import { Fragment, useMemo } from "react";
import {
  Activity,
  ArrowLeftRight,
  ChevronRight,
  Database,
  Inbox,
  Play,
  Server,
  Square,
  TriangleAlert,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { usePipeline, usePipelineControl } from "@/components/pems/use-pems-data";
import { agoLabel, fmtInt } from "@/lib/pems/format";

/* ---------------------------------- atoms --------------------------------- */

function trunc(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

/** "2026-11-09T15:24:03+07:00" -> "15:24:03" */
function hhmmss(iso: string): string {
  return iso.length >= 19 ? iso.slice(11, 19) : iso;
}

function stageLabel(stage: string): string {
  const map: Record<string, string> = {
    mqtt_received: "MQTT received",
    bridge_validated: "Bridge validated",
    amqp_confirmed: "AMQP confirmed",
    consumed: "Consumed",
    persisted: "Persisted",
  };
  return map[stage] ?? stage.replace(/_/g, " ");
}

const STATUS_BADGE: Record<string, string> = {
  completed:
    "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-900",
  rejected:
    "bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-900",
  duplicate:
    "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900",
};

function latencyClass(ms: number | null): string {
  if (ms === null) return "text-muted-foreground";
  if (ms < 20) return "text-emerald-600 dark:text-emerald-400";
  if (ms < 50) return "text-amber-600 dark:text-amber-400";
  return "text-red-600 dark:text-red-400";
}

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 px-2.5 py-1 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </span>
  );
}

/* --------------------------------- flow node -------------------------------- */

const FLOW_STAGES: Array<{ icon: LucideIcon; name: string; sub: string }> = [
  { icon: Zap, name: "Power Meters", sub: "Modbus TCP" },
  { icon: Server, name: "Mosquitto MQTT", sub: ":8883 · QoS 1" },
  { icon: ArrowLeftRight, name: "Bridge", sub: "validate + normalize" },
  { icon: Inbox, name: "RabbitMQ", sub: "pems.telemetry · publisher confirms" },
  { icon: Database, name: "Worker", sub: "q.telemetry.ingest → TimescaleDB" },
];

function FlowDiagram({ counts }: { counts: Array<number | undefined> }) {
  return (
    <div className="flex items-stretch gap-1 overflow-x-auto pb-1">
      {FLOW_STAGES.map((stage, i) => {
        const Icon = stage.icon;
        const count = counts[i];
        return (
          <Fragment key={stage.name}>
            {i > 0 && (
              <div className="flex items-center px-0.5" aria-hidden="true">
                <ChevronRight className="size-5 shrink-0 animate-pulse text-muted-foreground/50" />
              </div>
            )}
            <div className="flex min-w-[132px] flex-1 flex-col items-center gap-1 rounded-lg border bg-muted/30 p-3 text-center">
              <span className="flex size-8 items-center justify-center rounded-md bg-sky-500/15 text-sky-300">
                <Icon className="size-4" />
              </span>
              <span className="text-sm font-medium leading-tight">{stage.name}</span>
              <span className="text-[11px] leading-tight text-muted-foreground">
                {stage.sub}
              </span>
              <span className="mt-1 text-base font-semibold tabular-nums text-sky-300">
                {count === undefined ? "—" : fmtInt(count)}
              </span>
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}

/* ---------------------------------- config --------------------------------- */

function ConfigGroup({ title, rows }: { title: string; rows: Array<[string, string]> }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <dl className="grid grid-cols-[130px_1fr] gap-x-4 gap-y-1.5 sm:grid-cols-[170px_1fr]">
        {rows.map(([key, value]) => (
          <Fragment key={key}>
            <dt className="text-sm text-muted-foreground">{key}</dt>
            <dd className="break-all font-mono text-xs leading-5">{value}</dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}

/* --------------------------------- skeletons -------------------------------- */

function PipelineSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Skeleton className="h-6 w-72" />
        <Skeleton className="h-6 w-20 rounded-full" />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Skeleton className="h-7 w-24 rounded-full" />
          <Skeleton className="h-7 w-24 rounded-full" />
          <Skeleton className="h-8 w-28 rounded-full" />
          <Skeleton className="h-8 w-20 rounded-md" />
        </div>
      </div>
      <Skeleton className="h-[190px]" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Skeleton className="h-[260px]" />
        <Skeleton className="h-[260px]" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Skeleton className="h-[240px]" />
        <Skeleton className="h-[240px]" />
      </div>
      <Skeleton className="h-[360px]" />
    </div>
  );
}

function ErrorState({ message, onRetry }: { message?: string; onRetry: () => void }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
        <TriangleAlert className="size-8 text-amber-500" />
        <div>
          <p className="font-medium">Failed to load pipeline</p>
          <p className="text-sm text-muted-foreground">
            {message ?? "The pipeline API did not respond."}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </CardContent>
    </Card>
  );
}

/* --------------------------------- main tab -------------------------------- */

export default function PipelineTab() {
  const { data, isPending, isError, error, refetch } = usePipeline();
  const control = usePipelineControl();

  const stageCounts = useMemo(
    () => (data?.stageFlow ?? []).map((s) => s.count),
    [data?.stageFlow]
  );
  const maxStageCount = useMemo(
    () => Math.max(1, ...(data?.stageFlow ?? []).map((s) => s.count)),
    [data?.stageFlow]
  );

  if (isPending) return <PipelineSkeleton />;
  if (isError || !data) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : undefined}
        onRetry={() => void refetch()}
      />
    );
  }

  const sim = data.simulator;
  const busy = control.isPending;
  const toggleRun = () => control.mutate({ action: sim.running ? "stop" : "start" });
  const setAnomalies = (next: boolean) =>
    control.mutate({ action: sim.running ? "start" : "stop", anomalies: next });

  return (
    <div className="space-y-4">
      {/* 1 — header row: title, status badge, controls, stat chips */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <h2 className="text-base font-semibold lg:text-lg">
            Dual Broker Pipeline — Mosquitto (OT) → Bridge → RabbitMQ (IT) → Workers
          </h2>
          {sim.running ? (
            <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-900">
              <span className="relative flex size-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
              </span>
              Live
            </Badge>
          ) : (
            <Badge className="bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-900">
              <span className="size-2 rounded-full bg-red-500" />
              Stopped
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Chip label="Ticks" value={fmtInt(sim.tickCount)} />
          <Chip label="Msgs sent" value={fmtInt(sim.messagesSent)} />
          <Chip label="Meters" value={fmtInt(sim.meterCount)} />
          <Chip label="Tick" value={`${Math.round(sim.lastTickDurationMs)} ms`} />
          <label className="ml-1 flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <Switch
              checked={sim.anomaliesEnabled}
              onCheckedChange={setAnomalies}
              disabled={busy}
              aria-label="Toggle field anomalies"
            />
            Field anomalies
          </label>
          {sim.running ? (
            <Button variant="outline" size="sm" onClick={toggleRun} disabled={busy}>
              <Square className="size-3.5" />
              Stop
            </Button>
          ) : (
            <Button size="sm" onClick={toggleRun} disabled={busy}>
              <Play className="size-3.5" />
              Start
            </Button>
          )}
        </div>
      </div>

      {/* 2 — flow diagram */}
      <Card>
        <CardHeader>
          <CardTitle>Message Flow</CardTitle>
          <CardDescription>
            End-to-end pipeline path · counts refresh every 4 s
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FlowDiagram counts={stageCounts} />
        </CardContent>
      </Card>

      {/* 3 + 4 — stage funnel & AMQP topology */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Stage Funnel</CardTitle>
            <CardDescription>Messages passing each stage · last hour</CardDescription>
          </CardHeader>
          <CardContent>
            {data.stageFlow.length === 0 ? (
              <div className="flex h-[160px] flex-col items-center justify-center gap-2 text-muted-foreground">
                <Activity className="size-6 opacity-60" />
                <span className="text-sm">Waiting for telemetry…</span>
              </div>
            ) : (
              <div className="space-y-3">
                {data.stageFlow.map((stage) => (
                  <div key={stage.stage} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium">{stageLabel(stage.stage)}</span>
                      <span className="tabular-nums text-muted-foreground">
                        {fmtInt(stage.count)}
                      </span>
                    </div>
                    <Progress
                      value={(stage.count / maxStageCount) * 100}
                      className="h-2 bg-muted [&>div]:bg-sky-400"
                      aria-label={stageLabel(stage.stage)}
                    />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>AMQP Topology</CardTitle>
            <CardDescription>Exchanges, queues and dead-letter paths</CardDescription>
          </CardHeader>
          <CardContent>
            {data.topology.exchanges.length === 0 ? (
              <div className="flex h-[160px] flex-col items-center justify-center gap-2 text-muted-foreground">
                <Inbox className="size-6 opacity-60" />
                <span className="text-sm">No exchanges declared</span>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Exchange</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Routing Key</TableHead>
                    <TableHead>Queue</TableHead>
                    <TableHead>DLQ</TableHead>
                    <TableHead className="text-right">Pub / 1h</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.topology.exchanges.map((ex) => {
                    const main = ex.name === "pems.telemetry";
                    return (
                      <TableRow key={ex.name}>
                        <TableCell
                          className={`font-mono text-xs ${
                            main ? "border-l-2 border-l-sky-400 font-semibold" : ""
                          }`}
                        >
                          {ex.name}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {ex.type}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {ex.routingKey}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{ex.queue}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {ex.dlq}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {fmtInt(ex.publishedLastHour)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 5 — broker config */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Broker Config</CardTitle>
            <CardDescription>Mosquitto · RabbitMQ · Bridge settings</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ConfigGroup
              title="Mosquitto (OT)"
              rows={[
                ["listener", data.brokerConfig.mosquitto.listener],
                ["qos", String(data.brokerConfig.mosquitto.qos)],
                ["persistence", data.brokerConfig.mosquitto.persistence],
                ["acl", data.brokerConfig.mosquitto.acl],
              ]}
            />
            <Separator />
            <ConfigGroup
              title="RabbitMQ (IT)"
              rows={[
                ["vhost", data.brokerConfig.rabbitmq.vhost],
                ["publisherConfirms", String(data.brokerConfig.rabbitmq.publisherConfirms)],
                ["persistent", String(data.brokerConfig.rabbitmq.persistent)],
                ["prefetch", String(data.brokerConfig.rabbitmq.prefetch)],
              ]}
            />
            <Separator />
            <ConfigGroup
              title="Bridge"
              rows={[
                ["subscription", data.brokerConfig.bridge.subscription],
                ["clientId", data.brokerConfig.bridge.clientId],
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pipeline Stats</CardTitle>
            <CardDescription>Hourly throughput &amp; latency snapshot</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-lg border bg-muted/30 p-3">
                <div className="text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {fmtInt(data.stats.consumed)}
                </div>
                <div className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                  Consumed
                </div>
              </div>
              <div className="rounded-lg border bg-muted/30 p-3">
                <div className="text-xl font-semibold tabular-nums text-red-600 dark:text-red-400">
                  {fmtInt(data.stats.rejected)}
                </div>
                <div className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                  Rejected
                </div>
              </div>
              <div className="rounded-lg border bg-muted/30 p-3">
                <div className="text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  {fmtInt(data.stats.duplicates)}
                </div>
                <div className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                  Duplicates
                </div>
              </div>
            </div>
            <Separator />
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">MQTT received / 1h</dt>
              <dd className="text-right font-mono text-xs tabular-nums">
                {fmtInt(data.stats.mqttReceivedLastHour)}
              </dd>
              <dt className="text-muted-foreground">Bridge validated</dt>
              <dd className="text-right font-mono text-xs tabular-nums">
                {fmtInt(data.stats.bridgeValidated)}
              </dd>
              <dt className="text-muted-foreground">AMQP confirmed</dt>
              <dd className="text-right font-mono text-xs tabular-nums">
                {fmtInt(data.stats.amqpConfirmed)}
              </dd>
              <dt className="text-muted-foreground">Persisted</dt>
              <dd className="text-right font-mono text-xs tabular-nums">
                {fmtInt(data.stats.persisted)}
              </dd>
              <dt className="text-muted-foreground">Avg bridge latency</dt>
              <dd className="text-right font-mono text-xs tabular-nums">
                {data.stats.avgBridgeLatencyMs === null
                  ? "—"
                  : `${Math.round(data.stats.avgBridgeLatencyMs)} ms`}
              </dd>
              <dt className="text-muted-foreground">Avg end-to-end latency</dt>
              <dd className={`text-right font-mono text-xs tabular-nums ${latencyClass(data.stats.avgEndToEndLatencyMs)}`}>
                {data.stats.avgEndToEndLatencyMs === null
                  ? "—"
                  : `${Math.round(data.stats.avgEndToEndLatencyMs)} ms`}
              </dd>
              <dt className="text-muted-foreground">DLQ total</dt>
              <dd className="text-right font-mono text-xs tabular-nums">
                {fmtInt(data.stats.dlqTotal)}
              </dd>
            </dl>
          </CardContent>
        </Card>
      </div>

      {/* 6 — live message log */}
      <Card>
        <CardHeader>
          <CardTitle>Live Message Log</CardTitle>
          <CardDescription>
            First 25 of {fmtInt(data.messages.length)} recent messages
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.messages.length === 0 ? (
            <div className="flex h-[200px] flex-col items-center justify-center gap-2 text-muted-foreground">
              <Server className="size-6 opacity-60" />
              <span className="text-sm">Waiting for telemetry…</span>
            </div>
          ) : (
            <div className="max-h-[420px] overflow-y-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="sticky top-0 z-10 bg-card">Time</TableHead>
                    <TableHead className="sticky top-0 z-10 bg-card">Message ID</TableHead>
                    <TableHead className="sticky top-0 z-10 bg-card">Meter</TableHead>
                    <TableHead className="sticky top-0 z-10 bg-card">Topic</TableHead>
                    <TableHead className="sticky top-0 z-10 bg-card text-right">Size</TableHead>
                    <TableHead className="sticky top-0 z-10 bg-card text-right">
                      Latency
                    </TableHead>
                    <TableHead className="sticky top-0 z-10 bg-card">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.messages.slice(0, 25).map((m) => {
                    const badge = STATUS_BADGE[m.status] ?? STATUS_BADGE.duplicate;
                    const statusEl = (
                      <Badge className={`${badge} uppercase`}>{m.status}</Badge>
                    );
                    return (
                      <TableRow key={m.id}>
                        <TableCell>
                          <div className="font-mono text-xs tabular-nums">
                            {hhmmss(m.mqttReceivedAt)}
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            {agoLabel(m.mqttReceivedAt)}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {trunc(m.messageId, 14)}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {m.meterCode ?? "—"}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {trunc(m.topic, 28)}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums">
                          {fmtInt(m.sizeBytes)} B
                        </TableCell>
                        <TableCell
                          className={`text-right text-xs font-medium tabular-nums ${latencyClass(m.latencyMs)}`}
                        >
                          {m.latencyMs === null ? "—" : `${Math.round(m.latencyMs)} ms`}
                        </TableCell>
                        <TableCell>
                          {m.status === "rejected" && m.rejectReason ? (
                            <Tooltip>
                              <TooltipTrigger asChild>{statusEl}</TooltipTrigger>
                              <TooltipContent className="max-w-[280px]">
                                <p className="font-semibold">Rejected</p>
                                <p>{m.rejectReason}</p>
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            statusEl
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            At-least-once delivery — duplicates deduplicated by (tenant_id, message_id)
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
