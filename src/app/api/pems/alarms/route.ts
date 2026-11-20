import { NextResponse } from "next/server";
import { getAlarmsResponse } from "@/lib/pems/pems-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state") === "all" ? "all" : "active";
  return NextResponse.json(getAlarmsResponse(state));
}
