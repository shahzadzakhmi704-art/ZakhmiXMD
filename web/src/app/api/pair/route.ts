import { NextRequest, NextResponse } from "next/server";

const rateMap = new Map<string, number>();

function getBackendBaseUrl() {
  return (
    process.env.BOT_BACKEND_URL ||
    process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_BOT_BACKEND_URL ||
    ""
  ).trim();
}

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const prev = rateMap.get(ip) || 0;

  if (now - prev < 4000) {
    return NextResponse.json(
      {
        success: false,
        message: "Too many requests. Please wait a few seconds.",
      },
      { status: 429 }
    );
  }
  rateMap.set(ip, now);

  const backendUrl = getBackendBaseUrl();
  const apiKey = (process.env.PAIRING_API_KEY || "").trim();

  if (!backendUrl) {
    return NextResponse.json(
      {
        success: false,
        message: "Backend URL is not configured on the server.",
      },
      { status: 500 }
    );
  }

  try {
    const body = await req.json();
    const targetUrl = `${backendUrl.replace(/\/+$/, "")}/api/pair`;

    const res = await fetch(targetUrl, {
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

    const text = await res.text();
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(text);
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid response from pairing backend.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json(data, { status: res.status });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to reach pairing backend.";
    return NextResponse.json({ success: false, message }, { status: 502 });
  }
}

export async function GET(req: NextRequest) {
  const phone = (req.nextUrl.searchParams.get("phone") || "").trim();
  const backendUrl = getBackendBaseUrl();
  const apiKey = (process.env.PAIRING_API_KEY || "").trim();

  if (!phone) {
    return NextResponse.json(
      { success: false, message: "Phone query parameter is required." },
      { status: 400 }
    );
  }

  if (!backendUrl) {
    return NextResponse.json(
      {
        success: false,
        message: "Backend URL is not configured on the server.",
      },
      { status: 500 }
    );
  }

  try {
    const base = backendUrl.replace(/\/+$/, "");
    const statusRes = await fetch(
      `${base}/api/session/status?phone=${encodeURIComponent(phone)}`,
      {
        headers: {
          ...(apiKey ? { "x-api-key": apiKey } : {}),
        },
      }
    );

    const data = await statusRes.json();
    return NextResponse.json(data, { status: statusRes.status });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to fetch session status from backend.";
    return NextResponse.json({ success: false, message }, { status: 502 });
  }
}
