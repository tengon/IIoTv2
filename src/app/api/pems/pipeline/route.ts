import { NextResponse } from "next/server";
import { getPipelineResponse } from "@/lib/pems/pems-store";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(getPipelineResponse());
}
