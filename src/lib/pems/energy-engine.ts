// POEMS PEMS — Telemetry & Energy Calculation Engine

import { ENERGY_CONFIG } from "./constants";

export interface PowerSample {
  ts: number;
  activePowerKw: number;
}

export interface ReadingInput {
  ts: number;
  energyImportKwh: number | null | undefined;
  quality: "good" | "uncertain" | "bad" | "stale";
}

export interface EnergyIntervalResult {
  intervalStart: number;
  intervalEnd: number;
  durationSeconds: number;
  energyMeterKwh: number | null;
  energyPowerIntegratedKwh: number | null;
  energySelectedKwh: number | null;
  reconciliationDeltaKwh: number | null;
  reconciliationDeltaPct: number | null;
  calculationMethod: "meter_delta" | "power_integral" | "meter_delta_validated";
  dataQuality: "good" | "uncertain" | "bad" | "estimated";
  meterResetDetected: boolean;
}

export function computeEnergyInterval(
  previous: ReadingInput | null,
  current: ReadingInput,
  powerSamples: PowerSample[],
  options?: { rolloverGuardKwh?: number }
): EnergyIntervalResult {
  const rolloverGuard = options?.rolloverGuardKwh ?? ENERGY_CONFIG.rolloverGuardKwh;
  const start = previous?.ts ?? current.ts;
  const end = current.ts;
  const durationSeconds = Math.max(1, Math.round((end - start) / 1000));

  let energyMeterKwh: number | null = null;
  let meterResetDetected = false;
  let meterDeltaValid = false;

  if (
    previous &&
    previous.energyImportKwh !== null &&
    previous.energyImportKwh !== undefined &&
    current.energyImportKwh !== null &&
    current.energyImportKwh !== undefined &&
    previous.quality === "good" &&
    current.quality === "good"
  ) {
    const delta = current.energyImportKwh - previous.energyImportKwh;
    if (delta <= rolloverGuard) {
      meterResetDetected = true;
      energyMeterKwh = null;
    } else if (delta < 0) {
      energyMeterKwh = 0;
      meterDeltaValid = false;
    } else {
      energyMeterKwh = delta;
      meterDeltaValid = true;
    }
  }

  let energyPowerIntegratedKwh: number | null = null;
  const samples = powerSamples
    .filter((s) => s.ts >= start && s.ts <= end && Number.isFinite(s.activePowerKw) && s.activePowerKw >= 0)
    .sort((a, b) => a.ts - b.ts);
  if (samples.length >= 2) {
    let integralKws = 0;
    for (let i = 1; i < samples.length; i++) {
      const dtSeconds = (samples[i].ts - samples[i - 1].ts) / 1000;
      if (dtSeconds <= 0 || dtSeconds > 15 * 60) continue;
      integralKws += ((samples[i - 1].activePowerKw + samples[i].activePowerKw) / 2) * dtSeconds;
    }
    energyPowerIntegratedKwh = integralKws / 3600;
  }

  let reconciliationDeltaKwh: number | null = null;
  let reconciliationDeltaPct: number | null = null;
  if (energyMeterKwh !== null && energyPowerIntegratedKwh !== null) {
    reconciliationDeltaKwh = energyMeterKwh - energyPowerIntegratedKwh;
    reconciliationDeltaPct =
      (100 * Math.abs(reconciliationDeltaKwh)) /
      Math.max(Math.abs(energyMeterKwh), ENERGY_CONFIG.epsilonKwh);
  }

  let energySelectedKwh: number | null;
  let calculationMethod: EnergyIntervalResult["calculationMethod"];
  let dataQuality: EnergyIntervalResult["dataQuality"];

  if (meterDeltaValid) {
    energySelectedKwh = energyMeterKwh;
    calculationMethod = "meter_delta_validated";
    dataQuality =
      reconciliationDeltaPct !== null && reconciliationDeltaPct > ENERGY_CONFIG.reconciliationTolerancePct
        ? "uncertain"
        : "good";
  } else if (meterResetDetected) {
    energySelectedKwh = energyPowerIntegratedKwh;
    calculationMethod = "power_integral";
    dataQuality = "estimated";
  } else if (energyPowerIntegratedKwh !== null) {
    energySelectedKwh = energyPowerIntegratedKwh;
    calculationMethod = "power_integral";
    dataQuality = "estimated";
  } else {
    energySelectedKwh = null;
    calculationMethod = "meter_delta";
    dataQuality = "bad";
  }

  return {
    intervalStart: start,
    intervalEnd: end,
    durationSeconds,
    energyMeterKwh,
    energyPowerIntegratedKwh,
    energySelectedKwh,
    reconciliationDeltaKwh,
    reconciliationDeltaPct,
    calculationMethod,
    dataQuality,
    meterResetDetected,
  };
}
