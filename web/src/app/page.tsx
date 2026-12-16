"use client";

import React, { useEffect, useState } from "react";

interface SessionStatus {
  phone: string;
  status: string;
  connected: boolean;
  lastError?: string | null;
}

const OFFICIAL_CHANNEL_URL =
  "https://whatsapp.com/channel/0029Vb9kgmeld7nQ2BCcte22";

export default function HomePage() {
  const [countryCode, setCountryCode] = useState("92");
  const [phoneInput, setPhoneInput] = useState("");
  const [pairingCode, setPairingCode] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [activePhone, setActivePhone] = useState("");
  const [sessionState, setSessionState] = useState<SessionStatus | null>(null);

  const buildFullNumber = () => {
    const cc = countryCode.replace(/[^0-9]/g, "");
    const raw = phoneInput.replace(/[^0-9]/g, "");
    if (!raw) return "";
    if (raw.startsWith(cc) && raw.length >= 10) return raw;
    if (raw.startsWith("0") && raw.length >= 10) return cc + raw.slice(1);
    return cc + raw;
  };

  useEffect(() => {
    if (!activePhone) return;
    let cancelled = false;
    const startMs = Date.now();

    const interval = setInterval(async () => {
      if (cancelled) return;
      if (Date.now() - startMs > 90000) {
        clearInterval(interval);
        setStatusMessage(
          "Login verification timed out. Check WhatsApp Linked Devices."
        );
        return;
      }

      try {
        const backendBase = process.env.NEXT_PUBLIC_BOT_BACKEND_URL || "";
        const url = backendBase
          ? `${backendBase.replace(
              /\/+$/,
              ""
            )}/api/session/status?phone=${encodeURIComponent(activePhone)}`
          : `/api/pair?phone=${encodeURIComponent(activePhone)}`;
        const res = await fetch(url);
        if (!res.ok) return;
        const data = await res.json();

        if (data?.session) {
          setSessionState(data.session);
          if (data.session.connected) {
            setStatusMessage("WhatsApp account connected successfully.");
            setErrorMessage("");
            clearInterval(interval);
          } else if (data.session.status === "logged_out") {
            setErrorMessage("Session logged out. Generate a new pairing code.");
            clearInterval(interval);
          } else if (data.session.lastError) {
            setErrorMessage(data.session.lastError);
          }
        }
      } catch {
        // Ignore transient polling errors
      }
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activePhone]);

  const handleGenerate = async () => {
    setErrorMessage("");
    setStatusMessage("");
    setSessionState(null);

    const fullPhone = buildFullNumber();
    if (fullPhone.length < 8 || fullPhone.length > 15) {
      setErrorMessage("Please enter a valid phone number with country code.");
      return;
    }

    setLoading(true);
    try {
      const backendBase = process.env.NEXT_PUBLIC_BOT_BACKEND_URL || "";
      const endpoint = backendBase
        ? `${backendBase.replace(/\/+$/, "")}/api/pair`
        : "/api/pair";

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: fullPhone, phoneNumber: fullPhone }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMessage(data.message || "Failed to generate pairing code.");
      } else {
        setPairingCode(data.code || data.pairingCode || "");
        setActivePhone(fullPhone);
        setSessionState(
          data.session || {
            phone: fullPhone,
            status: "pairing_pending",
            connected: false,
          }
        );
        setStatusMessage(
          "Enter this code in WhatsApp Linked Devices. Waiting for connection..."
        );
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Network error while connecting."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-black text-green-300 font-mono">
      <div className="w-full max-w-md border border-green-500/40 rounded-2xl p-6 bg-zinc-950 shadow-lg">
        <h1 className="text-xl font-bold text-green-400">SHAHZAD ZAKHMI 007</h1>
        <p className="text-xs text-green-200/70 mt-1">
          WhatsApp Pairing & Live Status
        </p>

        <div className="flex gap-2 mt-4">
          <input
            type="text"
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
            className="w-20 px-3 py-2 rounded bg-black border border-green-500/40 text-green-300"
            aria-label="Country code"
          />
          <input
            type="tel"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="3256326517"
            className="flex-1 px-3 py-2 rounded bg-black border border-green-500/40 text-green-300"
            aria-label="Phone number"
          />
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading}
          className="w-full mt-3 py-2.5 rounded bg-green-500/20 border border-green-400 text-green-300 font-bold hover:bg-green-500/30 disabled:opacity-50"
        >
          {loading ? "Generating..." : "Generate Pairing Code"}
        </button>

        {pairingCode && (
          <div className="mt-4 p-3 rounded bg-black border border-green-500/40">
            <div className="text-xs text-green-200/70">Pairing Code:</div>
            <div className="text-2xl font-bold tracking-widest text-green-400 mt-1">
              {pairingCode}
            </div>
          </div>
        )}

        {sessionState && (
          <div className="mt-3 text-xs text-green-200">
            Status:{" "}
            <strong>
              {sessionState.connected
                ? "CONNECTED"
                : sessionState.status.toUpperCase()}
            </strong>
          </div>
        )}

        {statusMessage && (
          <div className="mt-2 text-xs text-green-300">{statusMessage}</div>
        )}
        {errorMessage && (
          <div className="mt-2 text-xs text-red-400">{errorMessage}</div>
        )}

        <div className="mt-4 pt-3 border-t border-green-500/20 text-xs text-green-200/80">
          Official Channel:{" "}
          <a
            href={OFFICIAL_CHANNEL_URL}
            target="_blank"
            rel="noreferrer"
            className="underline text-green-400"
          >
            {OFFICIAL_CHANNEL_URL}
          </a>
        </div>
      </div>
    </main>
  );
}
