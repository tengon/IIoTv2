import { NextResponse } from "next/server";
import { getMeterDetailResponse } from "@/lib/pems/pems-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const url = new URL(request.url);
  const range = url.searchParams.get("range") ?? "6h";
  const detail = getMeterDetailResponse(id, range);
  if (!detail) {
    return NextResponse.json({ error: "Meter not found" }, { status: 404 });
  }
  return NextResponse.json(detail);
}
