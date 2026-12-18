import { NextResponse } from "next/server";
export function GET() {
  return NextResponse.json({ status: "ok", service: "promptforge", mode: "free-live+byok+demo", time: new Date().toISOString() });
}
