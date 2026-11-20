import { NextResponse } from "next/server";
import { getAssetsResponse } from "@/lib/pems/pems-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const search = url.searchParams.get("search") ?? undefined;
  const area = url.searchParams.get("area") ?? undefined;
  const status = url.searchParams.get("status") ?? undefined;
  const type = url.searchParams.get("type") ?? undefined;
  return NextResponse.json(getAssetsResponse({ search, area, status, type }));
}
