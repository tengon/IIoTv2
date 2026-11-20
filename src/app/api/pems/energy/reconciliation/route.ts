import { NextResponse } from "next/server";
import { getReconciliationResponse } from "@/lib/pems/pems-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const range = url.searchParams.get("range") ?? "24h";
  return NextResponse.json(getReconciliationResponse(range));
}
