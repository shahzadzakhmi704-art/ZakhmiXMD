"use client";

import React, { useState } from "react";

const DP_URL =
  "https://raw.githubusercontent.com/shahzadzakhmi704-art/EMMYHENZ-V1/refs/heads/main/file_0000000059b481fabc23573e8a45dfd1.png";
const CHANNEL_URL = "https://whatsapp.com/channel/0029VbEKCPj0gcfIJkc5XE3Z";

const TUTORIALS = [
  {
    cmd: ".menu / .m",
    desc: "Displays the main bot menu, live stats, uptime, mode, and official channel link.",
    usage: "Type .m or .menu in chat.",
    perm: "All users (subject to Public/Private mode)",
    toggle: "Direct command (no ON/OFF toggle required)",
    videoUrl: "",
  },
  {
    cmd: ".me",
    desc: "Sends Urdu poetry and optional voice output when enabled.",
    usage: "Type .me; enable voice with .mevoice on.",
    perm: "User / Owner",
    toggle: ".me on / .me off and .mevoice on / .mevoice off",
    videoUrl: "",
  },
  {
    cmd: ".kickall",
    desc: "Previews member count first, asks for confirmation, and excludes group admins and the owner.",
    usage: "Run .kickall first, then .kickall confirm or .kickall cancel.",
    perm: "Owner only (admins and owner remain protected)",
    toggle: "Two-step confirmation flow",
    videoUrl: "",
  },
];

export default function DashboardPage() {
  const [phoneNumber, setPhoneNumber] = useState("");
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    "Backend pairing service not connected yet. Connect your Node.js bot backend to generate live WhatsApp pairing codes."
  );

  const handleRequestPairing = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = phoneNumber.replace(/[^0-9]/g, "");
    if (cleaned.length < 8) {
      setStatusMessage("Please enter a valid WhatsApp number with country code (e.g. 923001234567).");
      return;
    }

    setPairingCode(null);
    setStatusMessage(
      `Ready to pair +${cleaned}: Connect your live bot backend endpoint (POST /api/pair) with your WhatsApp socket/session handler to receive a real pairing code.`
    );
  };

  return (
    <main style={{ maxWidth: 920, margin: "0 auto", padding: 20 }}>
      <header
        style={{
          border: "1px solid #8b5cf6",
          borderRadius: 16,
          padding: 20,
          backgroundColor: "#140c29",
          marginBottom: 24,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <img
            src={DP_URL}
            alt="Shahzad Zakhmi 007 DP"
            style={{
              width: 76,
              height: 76,
              borderRadius: "50%",
              objectFit: "cover",
              border: "2px solid #facc15",
            }}
          />
          <div>
            <h1 style={{ margin: 0, color: "#facc15" }}>Shahzad Zakhmi 007</h1>
            <p style={{ margin: "4px 0" }}>Dashboard: Shahzad MD | Owner: Shahzad MD</p>
            <a href={CHANNEL_URL} target="_blank" rel="noreferrer" style={{ color: "#c084fc" }}>
              Open Official WhatsApp Channel
            </a>
          </div>
        </div>
      </header>

      <section
        style={{
          border: "1px solid #8b5cf6",
          borderRadius: 16,
          padding: 20,
          backgroundColor: "#140c29",
          marginBottom: 24,
        }}
      >
        <h2 style={{ marginTop: 0, color: "#facc15" }}>WhatsApp Pairing Code</h2>
        <p style={{ color: "#e9d5ff", marginTop: 0 }}>
          Enter your WhatsApp phone number with country code to link your session through the bot backend.
        </p>

        <form onSubmit={handleRequestPairing} style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input
            type="text"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            placeholder="e.g. 923001234567"
            style={{
              flex: "1 1 240px",
              padding: "10px 14px",
              borderRadius: 10,
              border: "1px solid #6d28d9",
              backgroundColor: "#090612",
              color: "#ffffff",
            }}
          />
          <button
            type="submit"
            style={{
              padding: "10px 18px",
              borderRadius: 10,
              border: "none",
              backgroundColor: "#facc15",
              color: "#090612",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Generate Pairing Code
          </button>
        </form>

        {pairingCode && (
          <div style={{ marginTop: 14, fontSize: 22, fontWeight: 700, color: "#4ade80" }}>
            Code: {pairingCode}
          </div>
        )}

        <p style={{ color: "#cbd5e1", marginTop: 12, marginBottom: 0 }}>{statusMessage}</p>
      </section>

      <section>
        <h2 style={{ color: "#facc15" }}>Command Tutorials</h2>
        {TUTORIALS.map((item) => (
          <div
            key={item.cmd}
            style={{
              border: "1px solid #3b2667",
              borderRadius: 12,
              padding: 16,
              backgroundColor: "#120b24",
              marginBottom: 14,
            }}
          >
            <h3 style={{ marginTop: 0, color: "#e9d5ff" }}>{item.cmd}</h3>
            <p>
              <strong>What it does:</strong> {item.desc}
            </p>
            <p>
              <strong>How to use:</strong> {item.usage}
            </p>
            <p>
              <strong>Permissions:</strong> {item.perm}
            </p>
            <p>
              <strong>ON/OFF:</strong> {item.toggle}
            </p>
            {item.videoUrl ? (
              <a href={item.videoUrl} target="_blank" rel="noreferrer" style={{ color: "#facc15" }}>
                Watch Tutorial Video
              </a>
            ) : (
              <p style={{ color: "#cbd5e1", marginBottom: 0 }}>
                <strong>Text Guide:</strong> No tutorial video is linked for this command yet; follow the text instructions above.
              </p>
            )}
          </div>
        ))}
      </section>
    </main>
  );
}
