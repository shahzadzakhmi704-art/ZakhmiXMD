import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawPhone = String(body?.phoneNumber || body?.phone || "");
    const server = String(body?.server || "Server 1");
    const digits = rawPhone.replace(/[^0-9]/g, "");

    if (digits.length < 8 || digits.length > 15) {
      return NextResponse.json(
        { error: "Please enter a valid WhatsApp number with country code (8 to 15 digits)." },
        { status: 400 }
      );
    }

    const backendUrl = (process.env.WHATSAPP_SOCKET_API_URL || process.env.BOT_API_URL || "")
      .trim()
      .replace(/\/+$/, "");

    if (!backendUrl) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Backend URL is not configured. Set WHATSAPP_SOCKET_API_URL or BOT_API_URL to your persistent Node.js server.",
        },
        { status: 501 }
      );
    }

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const apiKey = (process.env.PAIR_API_KEY || "").trim();
    if (apiKey) headers["x-api-key"] = apiKey;

    const upstream = await fetch(`${backendUrl}/api/pair`, {
      method: "POST",
      headers,
      body: JSON.stringify({ phone: digits, phoneNumber: digits, server }),
    });

    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json(
      { error: "Unable to process pairing request." },
      { status: 500 }
    );
  }
}
