import { NextResponse } from "next/server";
import { seedEvalHistory, SEED_DATASETS } from "@/lib/forge";
export function GET(req: Request) {
  const promptId = new URL(req.url).searchParams.get("promptId");
  const runs = seedEvalHistory().filter((r) => !promptId || r.promptId === promptId);
  return NextResponse.json({
    count: runs.length,
    datasets: SEED_DATASETS.map((d) => ({ id: d.id, name: d.name, promptId: d.promptId, cases: d.cases.length })),
    runs: runs.map(({ results, ...r }) => ({ ...r, cases: results.length })),
  });
}
