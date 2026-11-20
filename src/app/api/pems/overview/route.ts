import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOverviewResponse } from "@/lib/pems/pems-store";

export const dynamic = "force-dynamic";

export async function GET() {
  let activeDeviceIds: Set<string> | null = null;
  try {
    const dbMeters = await db.device.findMany({
      where: { deviceType: "Energy Meter" },
      select: { deviceId: true },
    });
    activeDeviceIds = new Set(dbMeters.map((d) => d.deviceId));
  } catch {
    activeDeviceIds = null;
  }

  return NextResponse.json(getOverviewResponse(activeDeviceIds));
}
