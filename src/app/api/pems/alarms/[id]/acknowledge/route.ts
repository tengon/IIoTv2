import { NextResponse } from "next/server";
import { acknowledgePemsAlarm } from "@/lib/pems/pems-store";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return NextResponse.json(acknowledgePemsAlarm(id));
}
