import { NextResponse } from "next/server";
import { ingestProductionEvent } from "@/lib/pems/pems-store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let lineCode: string | undefined;
  try {
    const body = await request.json();
    lineCode = body?.lineCode;
  } catch {
    // ignore
  }
  return NextResponse.json(ingestProductionEvent(lineCode));
}
