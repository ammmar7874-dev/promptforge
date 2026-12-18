import { NextResponse } from "next/server";
import { SEED_PROMPTS } from "@/lib/forge";
export function GET(req: Request) {
  const tag = new URL(req.url).searchParams.get("tag");
  const list = tag ? SEED_PROMPTS.filter((p) => p.tags.includes(tag)) : SEED_PROMPTS;
  return NextResponse.json({ count: list.length, prompts: list });
}
