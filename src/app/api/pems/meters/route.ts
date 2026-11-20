import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getMetersResponse } from "@/lib/pems/pems-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const search = url.searchParams.get("search") ?? undefined;
  const area = url.searchParams.get("area") ?? undefined;
  const online = url.searchParams.get("online") ?? undefined;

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

  return NextResponse.json(getMetersResponse({ search, area, online, activeDeviceIds }));
}
