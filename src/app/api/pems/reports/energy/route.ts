import { NextResponse } from "next/server";
import { generateEnergyReport, type EnergyReportPeriod } from "@/lib/pems/pems-store";

export const dynamic = "force-dynamic";

const VALID_PERIODS: EnergyReportPeriod[] = ["daily", "weekly", "monthly", "range"];

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const period: EnergyReportPeriod = VALID_PERIODS.includes(body?.period) ? body.period : "daily";

  return NextResponse.json(
    generateEnergyReport({
      period,
      date: typeof body?.date === "string" ? body.date : undefined,
      from: typeof body?.from === "string" ? body.from : undefined,
      to: typeof body?.to === "string" ? body.to : undefined,
    })
  );
}
