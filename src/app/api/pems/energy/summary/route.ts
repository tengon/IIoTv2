import { NextResponse } from "next/server";
import { getEnergySummaryResponse } from "@/lib/pems/pems-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const b = url.searchParams.get("bucket");
  const bucket = b === "15m" || b === "1d" ? b : "1h";
  return NextResponse.json(getEnergySummaryResponse(bucket));
}
