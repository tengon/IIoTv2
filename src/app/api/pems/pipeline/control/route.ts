import { NextResponse } from "next/server";
import { controlPipeline } from "@/lib/pems/pems-store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.json();
  return NextResponse.json(controlPipeline(body));
}
