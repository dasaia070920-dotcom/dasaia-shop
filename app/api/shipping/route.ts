import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from("shipping_countries")
    .select(
      "code,name,enabled,shipping_cents,free_from_cents,delivery_min,delivery_max"
    )
    .eq("enabled", true)
    .eq("code", "ES")
    .order("name");

  if (error) {
    return NextResponse.json(
      { error: "No se pudieron consultar los envios." },
      { status: 503 }
    );
  }

  return NextResponse.json(data || [], {
    headers: {
      "Cache-Control": "no-store"
    }
  });
}