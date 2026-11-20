"use client";

import type { MeterRow } from "@/lib/pems/api-types";
import { cn } from "@/lib/utils";

function BoltIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M13.2 2.8 5.6 13h5.2l-1 8.2L18.4 10h-5.6l.4-7.2Z" />
    </svg>
  );
}

function PulseIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 12h4l2.2-6 4.1 12 2.4-6h6.3" />
    </svg>
  );
}

function SignalIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5.5 10.5a9.2 9.2 0 0 0 0 3M8.7 8a12.7 12.7 0 0 0 0 8M18.5 10.5a9.2 9.2 0 0 1 0 3M15.3 8a12.7 12.7 0 0 1 0 8M12 10.7v2.6" />
    </svg>
  );
}

export interface CardPowerModern01Props {
  meter: MeterRow;
  onClick?: () => void;
  className?: string;
}

export function CardPowerModern01({ meter, onClick, className }: CardPowerModern01Props) {
  const online = meter.online;
  const power = meter.live.kw ?? 0;
  const powerFactor = meter.live.pf ?? 0;
  const energy = meter.todayKwh ?? 0;

  // Convert L-N (v1/v2/v3 ~220-230V) to 3-phase Line-to-Line (L-L ~380-400V)
  const SQRT3 = 1.73205;
  const toLL = (v: number | null | undefined, fallback: number) => {
    const val = v ?? fallback;
    if (val <= 0) return 0;
    return val < 300 ? val * SQRT3 : val;
  };
  const vBase = meter.live.v1 ?? 220;
  const vRS = toLL(meter.live.v1, vBase);
  const vST = toLL(meter.live.v2, vBase);
  const vTR = toLL(meter.live.v3, vBase);

  // Per-phase currents (R, S, T)
  const fallbackI =
    online && vRS > 0 && powerFactor > 0
      ? (power * 1000) / (SQRT3 * vRS * powerFactor)
      : 0;
  const iR = meter.live.i1 ?? fallbackI;
  const iS = meter.live.i2 ?? fallbackI;
  const iT = meter.live.i3 ?? fallbackI;

  const isLowPf = online && powerFactor > 0 && powerFactor < 0.85;
  const isHighLoad = online && power >= 80;

  const phases = [
    {
      label: "R",
      title: "Phase R (Cokelat)",
      dotClass: "bg-[#8B4513] ring-1 ring-amber-700/60",
      textClass: "text-[#b45309] dark:text-[#d97706]",
      voltage: vRS,
      current: iR,
    },
    {
      label: "S",
      title: "Phase S (Hitam)",
      dotClass: "bg-neutral-950 ring-1 ring-slate-400/70",
      textClass: "text-neutral-900 dark:text-slate-200",
      voltage: vST,
      current: iS,
    },
    {
      label: "T",
      title: "Phase T (Abu-abu)",
      dotClass: "bg-slate-400 ring-1 ring-slate-300/60",
      textClass: "text-slate-500 dark:text-slate-400",
      voltage: vTR,
      current: iT,
    },
  ];

  return (
    <section
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      aria-label={`${meter.assetName} monitoring console`}
      className={cn(
        "group relative overflow-hidden rounded-xl border bg-gradient-to-b from-card via-card to-muted/30 p-3.5 shadow-sm transition-all duration-200",
        "dark:from-slate-950/95 dark:via-slate-900/90 dark:to-slate-950/95",
        online
          ? isLowPf
            ? "border-amber-500/35 hover:border-amber-400/60"
            : "border-cyan-500/25 hover:border-cyan-400/50 dark:border-cyan-500/20"
          : "border-border/50 opacity-80 hover:border-border",
        onClick && "cursor-pointer hover:-translate-y-0.5 hover:shadow-md",
        className
      )}
    >
      {/* 4 Industrial Corner Brackets */}
      <span className="pointer-events-none absolute left-1.5 top-1.5 h-2.5 w-2.5 border-l-2 border-t-2 border-cyan-500/60 rounded-tl-[2px]" />
      <span className="pointer-events-none absolute right-1.5 top-1.5 h-2.5 w-2.5 border-r-2 border-t-2 border-cyan-500/60 rounded-tr-[2px]" />
      <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-2.5 w-2.5 border-b-2 border-l-2 border-cyan-500/60 rounded-bl-[2px]" />
      <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-2.5 w-2.5 border-b-2 border-r-2 border-cyan-500/60 rounded-br-[2px]" />

      {/* Subtle Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-cyan-500/10 blur-2xl transition-opacity group-hover:opacity-100 opacity-60"
      />

      {/* Console Header */}
      <header className="relative flex items-start justify-between gap-2 pb-3">
        <div className="min-w-0">
          <h3
            className="truncate text-xs font-bold uppercase tracking-wider text-foreground"
            title={meter.assetName}
          >
            {meter.assetName}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
            <span className="font-mono font-medium text-cyan-600 dark:text-cyan-400">
              {meter.meterCode}
            </span>
            <span className="h-1 w-1 rounded-full bg-muted-foreground/50" />
            <span className="truncate rounded bg-muted/70 px-1.5 py-0.5 text-[10px] text-muted-foreground dark:bg-slate-800/80">
              {meter.areaName}
            </span>
          </div>
        </div>

        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide",
            online
              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "border-slate-500/30 bg-slate-500/10 text-slate-500 dark:text-slate-400"
          )}
        >
          <span className="relative flex h-2 w-2 items-center justify-center">
            {online && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            )}
            <span
              className={cn(
                "relative inline-flex h-1.5 w-1.5 rounded-full",
                online ? "bg-emerald-500" : "bg-slate-400"
              )}
            />
          </span>
          {online ? "Online" : "Standby"}
        </span>
      </header>

      {/* 2x2 Console Metric Grid */}
      <div className={cn("relative grid grid-cols-2 gap-2", !online && "opacity-70")}>
        {/* 1. Power Card */}
        <div
          className={cn(
            "flex flex-col justify-between rounded-lg border p-2.5 transition-colors",
            isHighLoad
              ? "border-amber-500/40 bg-amber-500/10"
              : "border-border/50 bg-muted/30 dark:border-slate-800/80 dark:bg-slate-900/70"
          )}
        >
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-amber-500/15 text-amber-500 dark:text-amber-400">
              <BoltIcon className="h-3 w-3" />
            </span>
            <span className="truncate">Power</span>
          </div>
          <div className="mt-2 flex items-baseline gap-1 leading-none">
            <strong className="font-mono text-base font-extrabold tabular-nums text-amber-600 dark:text-amber-400">
              {online ? power.toFixed(1) : "0.0"}
            </strong>
            <span className="text-[10px] font-medium text-muted-foreground">kW</span>
          </div>
        </div>

        {/* 2. Energy Today Card */}
        <div className="flex flex-col justify-between rounded-lg border border-border/50 bg-muted/30 p-2.5 dark:border-slate-800/80 dark:bg-slate-900/70">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
              <PulseIcon className="h-3 w-3" />
            </span>
            <span className="truncate">Energy Today</span>
          </div>
          <div className="mt-2 flex items-baseline gap-1 leading-none">
            <strong className="truncate font-mono text-base font-extrabold tabular-nums text-cyan-600 dark:text-cyan-400">
              {energy.toLocaleString("id-ID", { maximumFractionDigits: 1 })}
            </strong>
            <span className="text-[10px] font-medium text-muted-foreground">kWh</span>
          </div>
        </div>

        {/* 3. Voltage (L-L) Card — R: Cokelat, S: Hitam, T: Abu-abu */}
        <div className="relative overflow-hidden rounded-lg border border-border/50 bg-muted/30 p-2.5 dark:border-slate-800/80 dark:bg-slate-900/70">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-sky-500/15 text-sky-600 dark:text-sky-400">
              <PulseIcon className="h-3 w-3" />
            </span>
            <span className="truncate">Voltage (L-L)</span>
          </div>
          <div className="mt-1.5 space-y-1">
            {phases.map((p) => (
              <div key={p.label} className="flex items-center justify-between gap-1 text-[11px] leading-none" title={p.title}>
                <span className="inline-flex items-center gap-1.5">
                  <span className={cn("h-2 w-2 rounded-full shrink-0", p.dotClass)} />
                  <span className={cn("font-mono text-[10px] font-bold", p.textClass)}>{p.label}</span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                  {online ? p.voltage.toFixed(1) : "0.0"}
                  <span className="ml-0.5 text-[9px] font-normal text-muted-foreground">V</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 4. Arus per Phase Card — R: Cokelat, S: Hitam, T: Abu-abu */}
        <div className="rounded-lg border border-border/50 bg-muted/30 p-2.5 dark:border-slate-800/80 dark:bg-slate-900/70">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground">
            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <BoltIcon className="h-3 w-3" />
            </span>
            <span className="truncate">Arus per Phase</span>
          </div>
          <div className="mt-1.5 space-y-1">
            {phases.map((p) => (
              <div key={p.label} className="flex items-center justify-between gap-1 text-[11px] leading-none" title={p.title}>
                <span className="inline-flex items-center gap-1.5">
                  <span className={cn("h-2 w-2 rounded-full shrink-0", p.dotClass)} />
                  <span className={cn("font-mono text-[10px] font-bold", p.textClass)}>{p.label}</span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {online ? p.current.toFixed(1) : "0.0"}
                  <span className="ml-0.5 text-[9px] font-normal text-muted-foreground">A</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Console Footer */}
      <footer className="relative mt-3 flex items-center justify-between gap-2 border-t border-border/40 pt-2 text-[10px] font-mono text-muted-foreground dark:border-slate-800/80">
        <span
          className={cn(
            "shrink-0 font-semibold",
            !online
              ? "text-muted-foreground"
              : isLowPf
                ? "text-amber-500"
                : "text-emerald-600 dark:text-emerald-400"
          )}
        >
          PF: {online ? powerFactor.toFixed(3) : "0.000"}
        </span>
        <div className="flex flex-1 items-center justify-center gap-1 px-1" aria-hidden="true">
          <i className="h-px flex-1 bg-gradient-to-r from-transparent via-cyan-500/40 to-transparent" />
          <i className="h-1 w-1 rounded-full bg-cyan-500/60" />
          <i className="h-px flex-1 bg-gradient-to-r from-transparent via-cyan-500/40 to-transparent" />
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 text-cyan-600 dark:text-cyan-400">
          <SignalIcon className="h-3.5 w-3.5" />
          {meter.gatewayCode || "GW-BTG-01"}
        </span>
      </footer>
    </section>
  );
}
