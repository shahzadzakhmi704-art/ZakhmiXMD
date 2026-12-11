"use client";

import React, { useState } from "react";

const DP_URL =
  "https://raw.githubusercontent.com/shahzadzakhmi704-art/EMMYHENZ-V1/refs/heads/main/file_0000000059b481fabc23573e8a45dfd1.png";
const CHANNEL_URL = "https://whatsapp.com/channel/0029VbEKCPj0gcfIJkc5XE3Z";
const GITHUB_URL = "https://github.com/shahzadzakhmi704-art/ZakhmiXMD";
const BOT_API_URL = (process.env.NEXT_PUBLIC_BOT_API_URL || "").trim().replace(/\/+$/, "");
const PAIR_API_KEY = (process.env.NEXT_PUBLIC_PAIR_API_KEY || "").trim();

const FEATURES = [
  { name: "Ultimate Work", status: "Active" },
  { name: "Anti-Delete", status: "Active" },
  { name: "Runtime 24/7", status: "Active" },
  { name: "Downloader", status: "Active" },
  { name: "AI Chat", status: "Active" },
  { name: "Group Setting", status: "Active" },
  { name: "Auto Sticker", status: "Active" },
  { name: "Games", status: "Active" },
  { name: "Web Pairing", status: "Active" },
  { name: "Sticker Maker", status: "Active" },
];

const SERVERS = Array.from({ length: 50 }, (_, index) => {
  const num = index + 1;
  return {
    name: `Server ${num}`,
    load: "0/50",
    state: "Online",
  };
});

const GUIDE_STEPS = [
  {
    step: "1",
    title: "Select Server & Number",
    desc: "Choose Server 1 to Server 50 and enter your WhatsApp phone number including country code.",
    sample: "923001234567",
  },
  {
    step: "2",
    title: "Request Real Pairing Code",
    desc: "Tap Pair to send an authenticated request to your persistent Node.js bot backend.",
    sample: "/api/pair",
  },
  {
    step: "3",
    title: "Link on WhatsApp",
    desc: "Open WhatsApp -> Linked Devices -> Link a Device -> Link with phone number instead.",
    sample: "Linked Devices",
  },
  {
    step: "4",
    title: "Use Bot Commands",
    desc: "Once linked, send commands such as .menu or .me in WhatsApp.",
    sample: ".menu",
  },
];

export default function DashboardPage() {
  const [showIntro, setShowIntro] = useState(true);
  const [botName, setBotName] = useState("SHAHZAD ZAKHMI 007");
  const [editingName, setEditingName] = useState(false);
  const [selectedServer, setSelectedServer] = useState("Server 1");
  const [phone, setPhone] = useState("");
  const [isConnecting, setIsConnecting] = useState(false);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [reviewer, setReviewer] = useState("");
  const [reviewText, setReviewText] = useState("");
  const [reviews, setReviews] = useState<Array<{ name: string; rating: number; comment: string }>>([]);

  const normalizePhone = (input: string) => input.replace(/[^0-9]/g, "");

  const handlePairSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isConnecting) return;

    const normalizedPhone = normalizePhone(phone);
    setErrorMessage(null);
    setStatusMessage(null);
    setPairingCode(null);

    if (normalizedPhone.length < 8 || normalizedPhone.length > 15) {
      setErrorMessage("Enter a valid WhatsApp number with country code (8 to 15 digits, e.g. 923001234567).");
      return;
    }

    if (!BOT_API_URL) {
      setErrorMessage(
        "Backend URL is not configured. Set NEXT_PUBLIC_BOT_API_URL to your live Node.js bot server and redeploy."
      );
      return;
    }

    setIsConnecting(true);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (PAIR_API_KEY) {
        headers["x-api-key"] = PAIR_API_KEY;
      }

      const response = await fetch(`${BOT_API_URL}/api/pair`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          phoneNumber: normalizedPhone,
          server: selectedServer,
        }),
      });

      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setErrorMessage(
          payload?.error || payload?.message || `Pairing failed with status ${response.status}.`
        );
        return;
      }

      const realCode = typeof payload?.pairingCode === "string" ? payload.pairingCode.trim() : "";

      if (payload?.alreadyLinked) {
        setStatusMessage(payload?.message || "This WhatsApp session is already linked.");
        return;
      }

      if (!realCode) {
        setErrorMessage(
          payload?.error || "Backend did not return a pairing code. Check backend logs and WhatsApp status."
        );
        return;
      }

      setPairingCode(realCode);
      setStatusMessage(`Pairing code received for +${normalizedPhone} (${selectedServer}).`);
    } catch {
      setErrorMessage(
        "Unable to reach the bot backend server. Verify that the Node.js service is online and allows requests from this domain."
      );
    } finally {
      setIsConnecting(false);
    }
  };

  const handleCopy = (val: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(val).catch(() => {});
    }
    setCopiedText(val);
    setTimeout(() => setCopiedText(null), 1800);
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewText.trim()) return;
    setReviews((prev) => [
      { name: reviewer.trim() || "Anonymous", rating, comment: reviewText.trim() },
      ...prev,
    ]);
    setReviewer("");
    setReviewText("");
  };

  if (showIntro) {
    return (
      <main
        dir="ltr"
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
          background: "radial-gradient(circle at top, #133b24 0%, #070d0a 70%)",
          color: "#ecfdf5",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 420,
            textAlign: "center",
            padding: 28,
            borderRadius: 24,
            border: "1px solid rgba(52, 211, 153, 0.35)",
            backgroundColor: "rgba(10, 22, 16, 0.9)",
          }}
        >
          <p style={{ color: "#6ee7b7", marginTop: 0, fontWeight: 600 }}>Welcome to Shahzad MD</p>
          <h2 style={{ margin: "12px 0 24px", fontSize: 24, color: "#ffffff" }}>{botName}</h2>
          <button
            type="button"
            onClick={() => setShowIntro(false)}
            style={{
              padding: "12px 26px",
              borderRadius: 999,
              border: "none",
              background: "linear-gradient(90deg, #10b981, #22c55e)",
              color: "#04130b",
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            Skip &gt;&gt;
          </button>
        </div>
      </main>
    );
  }

  return (
    <main
      dir="ltr"
      style={{
        minHeight: "100vh",
        paddingBottom: 90,
        background: "linear-gradient(180deg, #07120c 0%, #060908 100%)",
        color: "#ecfdf5",
      }}
    >
      <div style={{ maxWidth: 640, margin: "0 auto", padding: 16 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "12px 14px",
            borderRadius: 16,
            backgroundColor: "#0c1b13",
            border: "1px solid #1b3b29",
            marginBottom: 16,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <img
              src={DP_URL}
              alt="Bot Logo"
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                objectFit: "cover",
                border: "1px solid #34d399",
              }}
            />
            <div>
              <div style={{ fontWeight: 800, fontSize: 15 }}>SHAHZAD MD</div>
              <div style={{ fontSize: 11, color: "#6ee7b7" }}>AI Assistant &amp; Bot Gateway</div>
            </div>
          </div>
          <a
            href={CHANNEL_URL}
            target="_blank"
            rel="noreferrer"
            style={{
              fontSize: 12,
              color: "#6ee7b7",
              textDecoration: "none",
              padding: "6px 10px",
              borderRadius: 8,
              border: "1px solid #1f4731",
            }}
          >
            Channel
          </a>
        </div>

        <section
          id="pair-section"
          style={{
            padding: 20,
            borderRadius: 20,
            backgroundColor: "#0b1912",
            border: "1px solid #1b3b29",
            marginBottom: 16,
            textAlign: "center",
          }}
        >
          <img
            src={DP_URL}
            alt="Shahzad Zakhmi 007"
            style={{
              width: 88,
              height: 88,
              borderRadius: "50%",
              objectFit: "cover",
              border: "3px solid #22c55e",
              marginBottom: 10,
            }}
          />

          {editingName ? (
            <div style={{ display: "flex", gap: 8, justifyContent: "center", marginBottom: 8 }}>
              <input
                value={botName}
                onChange={(e) => setBotName(e.target.value)}
                style={{
                  padding: "6px 10px",
                  borderRadius: 8,
                  border: "1px solid #22c55e",
                  backgroundColor: "#060d09",
                  color: "#fff",
                }}
              />
              <button
                type="button"
                onClick={() => setEditingName(false)}
                style={{
                  padding: "6px 12px",
                  borderRadius: 8,
                  border: "none",
                  backgroundColor: "#22c55e",
                  color: "#05140c",
                  fontWeight: 700,
                }}
              >
                Save
              </button>
            </div>
          ) : (
            <div>
              <h1 style={{ margin: 0, fontSize: 22, color: "#ffffff" }}>{botName}</h1>
              <button
                type="button"
                onClick={() => setEditingName(true)}
                style={{
                  marginTop: 4,
                  background: "transparent",
                  border: "none",
                  color: "#9ca3af",
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                Tap to edit name
              </button>
            </div>
          )}

          <p style={{ color: "#a7f3d0", fontSize: 14, marginTop: 8 }}>Generate Your Pairing Code</p>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "10px 12px",
              borderRadius: 12,
              backgroundColor: "#07100b",
              border: "1px solid #183424",
              marginBottom: 12,
              fontSize: 13,
            }}
          >
            <span>
              Selected Server: <strong>{selectedServer}</strong>
            </span>
            <select
              value={selectedServer}
              onChange={(e) => setSelectedServer(e.target.value)}
              disabled={isConnecting}
              style={{
                padding: "6px 10px",
                borderRadius: 8,
                backgroundColor: "#0f2419",
                color: "#ecfdf5",
                border: "1px solid #22c55e",
              }}
            >
              {SERVERS.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name} ({s.load})
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={handlePairSubmit} style={{ textAlign: "left" }}>
            <label style={{ display: "block", fontSize: 13, marginBottom: 6, color: "#d1fae5" }}>
              WhatsApp Number (with country code)
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="923001234567"
              disabled={isConnecting}
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "12px 14px",
                borderRadius: 12,
                border: "1px solid #224c35",
                backgroundColor: "#060d09",
                color: "#ffffff",
                fontSize: 15,
                marginBottom: 10,
              }}
            />

            <button
              type="submit"
              disabled={isConnecting}
              style={{
                width: "100%",
                padding: "12px 16px",
                borderRadius: 12,
                border: "none",
                background: "linear-gradient(90deg, #16a34a, #22c55e)",
                color: "#05140c",
                fontWeight: 800,
                fontSize: 15,
                cursor: isConnecting ? "not-allowed" : "pointer",
                opacity: isConnecting ? 0.8 : 1,
              }}
            >
              {isConnecting ? "Connecting..." : "Pair"}
            </button>
          </form>

          <div
            style={{
              marginTop: 12,
              padding: 14,
              borderRadius: 12,
              backgroundColor: "#07100b",
              border: "1px dashed #25573c",
            }}
          >
            {isConnecting ? (
              <div style={{ color: "#6ee7b7", fontSize: 14, fontWeight: 700 }}>Connecting...</div>
            ) : pairingCode ? (
              <div>
                <div style={{ fontSize: 12, color: "#6ee7b7" }}>Pairing Code</div>
                <div
                  style={{
                    fontSize: 24,
                    fontWeight: 900,
                    letterSpacing: 3,
                    color: "#4ade80",
                    margin: "4px 0",
                  }}
                >
                  {pairingCode}
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(pairingCode)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 8,
                    border: "1px solid #22c55e",
                    backgroundColor: "#0e2418",
                    color: "#ecfdf5",
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                >
                  {copiedText === pairingCode ? "Copied!" : "Copy Code"}
                </button>
                <p
                  style={{
                    fontSize: 12,
                    color: "#d1fae5",
                    marginTop: 10,
                    marginBottom: 0,
                  }}
                >
                  WhatsApp → Linked Devices → Link a Device → Link with phone number instead.
                </p>
              </div>
            ) : (
              <div style={{ color: "#9ca3af", fontSize: 13 }}>
                Enter a number and tap Pair to request a pairing code from the backend.
              </div>
            )}
          </div>

          {errorMessage && (
            <p
              role="alert"
              style={{
                fontSize: 12,
                color: "#fca5a5",
                backgroundColor: "rgba(127, 29, 29, 0.35)",
                border: "1px solid #ef4444",
                borderRadius: 10,
                padding: 10,
                marginTop: 10,
                marginBottom: 0,
              }}
            >
              {errorMessage}
            </p>
          )}

          {!errorMessage && statusMessage && (
            <p style={{ fontSize: 12, color: "#a7f3d0", marginTop: 10, marginBottom: 0 }}>
              {statusMessage}
            </p>
          )}

          <a
            href={CHANNEL_URL}
            target="_blank"
            rel="noreferrer"
            style={{
              display: "block",
              marginTop: 12,
              padding: "11px 14px",
              borderRadius: 12,
              backgroundColor: "#0e2619",
              border: "1px solid #22c55e",
              color: "#6ee7b7",
              textDecoration: "none",
              fontWeight: 700,
              fontSize: 14,
            }}
          >
            Join Our WhatsApp Channel
          </a>
        </section>

        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 10,
            marginBottom: 16,
          }}
        >
          <a
            href={CHANNEL_URL}
            target="_blank"
            rel="noreferrer"
            style={{
              padding: 12,
              borderRadius: 12,
              backgroundColor: "#0b1912",
              border: "1px solid #183424",
              color: "#ecfdf5",
              textDecoration: "none",
              textAlign: "center",
              fontSize: 13,
            }}
          >
            Channel
          </a>
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            style={{
              padding: 12,
              borderRadius: 12,
              backgroundColor: "#0b1912",
              border: "1px solid #183424",
              color: "#ecfdf5",
              textDecoration: "none",
              textAlign: "center",
              fontSize: 13,
            }}
          >
            GitHub
          </a>
          <a
            href="#guide-section"
            style={{
              padding: 12,
              borderRadius: 12,
              backgroundColor: "#0b1912",
              border: "1px solid #183424",
              color: "#ecfdf5",
              textDecoration: "none",
              textAlign: "center",
              fontSize: 13,
            }}
          >
            Guide
          </a>
        </section>

        <section
          id="features-section"
          style={{
            padding: 16,
            borderRadius: 18,
            backgroundColor: "#0b1912",
            border: "1px solid #183424",
            marginBottom: 16,
          }}
        >
          <h2 style={{ marginTop: 0, fontSize: 17, color: "#6ee7b7" }}>BOT FEATURES</h2>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {FEATURES.map((f) => (
              <div
                key={f.name}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "8px 10px",
                  borderRadius: 10,
                  backgroundColor: "#07100b",
                  border: "1px solid #152e20",
                  fontSize: 13,
                }}
              >
                <span>{f.name}</span>
                <span style={{ color: "#4ade80", fontWeight: 700, fontSize: 11 }}>{f.status}</span>
              </div>
            ))}
          </div>
        </section>

        <section
          id="servers-section"
          style={{
            padding: 16,
            borderRadius: 18,
            backgroundColor: "#0b1912",
            border: "1px solid #183424",
            marginBottom: 16,
          }}
        >
          <h2 style={{ marginTop: 0, fontSize: 17, color: "#6ee7b7" }}>Servers (1 - 50)</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {SERVERS.map((srv) => (
              <div
                key={srv.name}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "8px 12px",
                  borderRadius: 10,
                  backgroundColor: "#07100b",
                  border: "1px solid #152e20",
                  fontSize: 13,
                }}
              >
                <span>{srv.name}</span>
                <span>{srv.load}</span>
                <span style={{ color: "#4ade80", fontWeight: 700 }}>{srv.state}</span>
              </div>
            ))}
          </div>
        </section>

        <section
          id="guide-section"
          style={{
            padding: 16,
            borderRadius: 18,
            backgroundColor: "#0b1912",
            border: "1px solid #183424",
            marginBottom: 16,
          }}
        >
          <h2 style={{ marginTop: 0, fontSize: 17, color: "#6ee7b7" }}>How to use the bot</h2>
          {GUIDE_STEPS.map((g) => (
            <div
              key={g.step}
              style={{
                padding: 12,
                borderRadius: 12,
                backgroundColor: "#07100b",
                border: "1px solid #152e20",
                marginBottom: 10,
              }}
            >
              <div style={{ fontWeight: 700, color: "#ffffff", marginBottom: 4 }}>
                {g.step}. {g.title}
              </div>
              <p style={{ margin: "0 0 8px", fontSize: 13, color: "#cbd5e1" }}>{g.desc}</p>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <code style={{ fontSize: 12, color: "#6ee7b7" }}>{g.sample}</code>
                <button
                  type="button"
                  onClick={() => handleCopy(g.sample)}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 8,
                    border: "1px solid #22c55e",
                    backgroundColor: "#0e2418",
                    color: "#ecfdf5",
                    fontSize: 11,
                    cursor: "pointer",
                  }}
                >
                  {copiedText === g.sample ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          ))}
        </section>

        <section
          style={{
            padding: 16,
            borderRadius: 18,
            backgroundColor: "#0b1912",
            border: "1px solid #183424",
          }}
        >
          <h2 style={{ marginTop: 0, fontSize: 17, color: "#6ee7b7" }}>Reviews</h2>
          <form onSubmit={handleReviewSubmit}>
            <div style={{ marginBottom: 8, fontSize: 13 }}>
              Rating:{" "}
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: star <= rating ? "#facc15" : "#4b5563",
                    fontSize: 18,
                    cursor: "pointer",
                  }}
                >
                  ★
                </button>
              ))}
            </div>
            <input
              type="text"
              value={reviewer}
              onChange={(e) => setReviewer(e.target.value)}
              placeholder="Your name (optional)"
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: 10,
                borderRadius: 10,
                border: "1px solid #183424",
                backgroundColor: "#060d09",
                color: "#fff",
                marginBottom: 8,
              }}
            />
            <textarea
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="Write your review..."
              rows={3}
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: 10,
                borderRadius: 10,
                border: "1px solid #183424",
                backgroundColor: "#060d09",
                color: "#fff",
                marginBottom: 10,
              }}
            />
            <button
              type="submit"
              style={{
                width: "100%",
                padding: 11,
                borderRadius: 10,
                border: "none",
                backgroundColor: "#22c55e",
                color: "#05140c",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              Submit review
            </button>
          </form>

          {reviews.length === 0 ? (
            <p style={{ color: "#9ca3af", fontSize: 13, marginTop: 12 }}>
              No reviews yet. Be the first to review!
            </p>
          ) : (
            <div style={{ marginTop: 12 }}>
              {reviews.map((r, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: 10,
                    borderRadius: 10,
                    backgroundColor: "#07100b",
                    marginBottom: 8,
                    fontSize: 13,
                  }}
                >
                  <strong>{r.name}</strong> — {"★".repeat(r.rating)}
                  <p style={{ margin: "4px 0 0", color: "#cbd5e1" }}>{r.comment}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <nav
        style={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "space-around",
          padding: "10px 8px",
          backgroundColor: "#09150f",
          borderTop: "1px solid #1a3a28",
          fontSize: 12,
        }}
      >
        <a href="#pair-section" style={{ color: "#6ee7b7", textDecoration: "none" }}>
          Pair
        </a>
        <a href="#features-section" style={{ color: "#d1fae5", textDecoration: "none" }}>
          Features
        </a>
        <a href="#servers-section" style={{ color: "#d1fae5", textDecoration: "none" }}>
          Servers
        </a>
        <a href="#guide-section" style={{ color: "#d1fae5", textDecoration: "none" }}>
          Guide
        </a>
      </nav>
    </main>
  );
}
