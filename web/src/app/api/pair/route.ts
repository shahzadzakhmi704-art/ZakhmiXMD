import { NextRequest, NextResponse } from "next/server";

const rateMap = new Map<string, number>();

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const prev = rateMap.get(ip) || 0;
  if (now - prev < 4000) {
    return NextResponse.json(
      { success: false, message: "Too many requests. Please wait a few seconds." },
      { status: 429 }
    );
  }
  rateMap.set(ip, now);

  const backendUrl = process.env.BOT_BACKEND_URL || process.env.BACKEND_URL || "";
  const apiKey = process.env.PAIRING_API_KEY || process.env.PAIR_API_KEY || "";

  if (!backendUrl) {
    return NextResponse.json(
      { success: false, message: "Backend URL is not configured on the server." },
      { status: 500 }
    );
  }

  try {
    const body = await req.json();
    const res = await fetch(`${backendUrl.replace(/\/+$/, "")}/api/pair`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKey ? { "x-api-key": apiKey } : {}),
      },
      body: JSON.stringify({
        phone: body?.phone || body?.phoneNumber || "",
        phoneNumber: body?.phoneNumber || body?.phone || "",
      }),
    });

    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to reach pairing backend.";
    return NextResponse.json({ success: false, message }, { status: 502 });
  }
}
