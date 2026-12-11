import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawPhone = String(body?.phone || "");
    const server = String(body?.server || "Server 1");
    const digits = rawPhone.replace(/[^0-9]/g, "");

    if (digits.length < 8) {
      return NextResponse.json(
        { error: "Please enter a valid WhatsApp number with country code." },
        { status: 400 }
      );
    }

    const externalSocketUrl = (process.env.WHATSAPP_SOCKET_API_URL || "")
      .trim()
      .replace(/\/+$/, "");

    if (externalSocketUrl) {
      const upstream = await fetch(`${externalSocketUrl}/pair`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: digits, server }),
      });
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(data, { status: upstream.status });
    }

    return NextResponse.json(
      {
        ok: false,
        phone: digits,
        server,
        error:
          "Vercel runs serverless functions and cannot hold a live WhatsApp socket on its own. Connect a live WhatsApp socket URL (WHATSAPP_SOCKET_API_URL) to receive real WhatsApp pairing codes.",
      },
      { status: 501 }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to process pairing request on Vercel." },
      { status: 500 }
    );
  }
}
