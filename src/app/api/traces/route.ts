import { NextResponse } from "next/server";
import { SEED_TRACES } from "@/lib/forge";
export function GET(req: Request) {
  const status = new URL(req.url).searchParams.get("status");
  const model = new URL(req.url).searchParams.get("model");
  const list = SEED_TRACES.filter((t) => (!status || t.status === status) && (!model || t.model === model));
  return NextResponse.json({ count: list.length, traces: list });
}
