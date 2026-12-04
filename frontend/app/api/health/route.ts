import { NextResponse } from "next/server";
import { createClient } from "@backend/supabase/server";

export async function GET() {
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  if (!configured) {
    return NextResponse.json(
      { ok: false, supabase: "unconfigured" },
      { status: 503 }
    );
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from("v_public_business_profile")
      .select("id")
      .limit(1);

    if (error) {
      return NextResponse.json(
        { ok: false, supabase: "unreachable" },
        { status: 503 }
      );
    }

    return NextResponse.json({ ok: true, supabase: "connected" });
  } catch {
    return NextResponse.json(
      { ok: false, supabase: "error" },
      { status: 503 }
    );
  }
}
