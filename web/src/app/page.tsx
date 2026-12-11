"use client";

import React, { useState } from "react";

const DP_URL =
  "https://raw.githubusercontent.com/shahzadzakhmi704-art/EMMYHENZ-V1/refs/heads/main/file_0000000059b481fabc23573e8a45dfd1.png";
const CHANNEL_URL = "https://whatsapp.com/channel/0029VbEKCPj0gcfIJkc5XE3Z";
const GITHUB_URL = "https://github.com/shahzadzakhmi704-art/ZakhmiXMD";
const BOT_API_URL = (process.env.NEXT_PUBLIC_BOT_API_URL || "").trim().replace(/\/+$/, "");

const FEATURES = [
  { name: "Ultimate Work", status: "Active" },
  { name: "Anti-Delete", status: "Active" },
  { name: "24/7 Runtime", status: "Active" },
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
    title: "Host the Node.js Bot Backend",
    desc: "Deploy the bot/ folder on a continuous Node.js host (such as Render or Railway) and set NEXT_PUBLIC_BOT_API_URL in Vercel.",
    sample: "NEXT_PUBLIC_BOT_API_URL=https://your-bot-server.onrender.com",
  },
  {
    step: "2",
    title: "Request Real Pairing Code",
    desc: "Choose Server 1 to Server 50, enter your WhatsApp number with country code, and click Generate Pair Code.",
    sample: "923001234567",
  },
  {
    step: "3",
    title: "Link on WhatsApp",
    desc: "Open WhatsApp > Linked Devices > Link with phone number instead, and enter the code returned by your backend.",
    sample: ".menu",
  },
  {
    step: "4",
    title: "Use Bot Commands",
    desc: "Once linked, test commands like .menu, .me, or .kickall in WhatsApp.",
    sample: ".me",
  },
];

export default function DashboardPage() {
  const [showIntro, setShowIntro] = useState(true);
  const [botName, setBotName] = useState("SHAHZAD ZAKHMI 007");
  const [editingName, setEditingName] = useState(false);
  const [selectedServer, setSelectedServer] = useState("Server 1");
  const [phone, setPhone] = useState("");
  const [loadingPair, setLoadingPair] = useState(false);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [pairNotice, setPairNotice] = useState(
    BOT_API_URL
      ? `Connected API target: ${BOT_API_URL}`
      : "Set NEXT_PUBLIC_BOT_API_URL in Vercel to your live Node.js bot server for real pairing codes."
  );
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [reviewer, setReviewer] = useState("");
  const [reviewText, setReviewText] = useState("");
  const [reviews, setReviews] = useState<Array<{ name: string; rating: number; comment: string }>>([]);

  const handleGenerateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = phone.replace(/[^0-9]/g, "");
    if (clean.length < 8) {
      setPairingCode(null);
      setPairNotice("Please enter a valid WhatsApp number with country code (e.g. 923001234567).");
      return;
    }

    if (!BOT_API_URL) {
      setPairingCode(null);
      setPairNotice(
        "Real pairing requires a live Node.js bot backend. Add NEXT_PUBLIC_BOT_API_URL in Vercel Environment Variables and redeploy."
      );
      return;
    }

    setLoadingPair(true);
    setPairingCode(null);
    setPairNotice(`Requesting pairing code for +${clean} via ${selectedServer}...`);

    try {
      const response = await fetch(`${BOT_API_URL}/pair`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: clean,
          server: selectedServer,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setPairNotice(data.error || `Backend responded with status ${response.status}.`);
        return;
      }

      const code = data.code || data.pairingCode || "";
      if (!code) {
        setPairNotice(data.message || "Backend responded, but no pairing code was returned.");
        return;
      }

      setPairingCode(String(code));
      setPairNotice(`Pairing code ready for +${clean} on ${selectedServer}. Enter it in WhatsApp.`);
    } catch {
      setPairNotice(
        "Could not reach the bot backend server. Make sure your Node.js server is running and CORS is enabled."
      );
    } finally {
      setLoadingPair(false);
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
      {
        name: reviewer.trim() || "Anonymous",
        rating,
        comment: reviewText.trim(),
      },
      ...prev,
    ]);
    setReviewer("");
    setReviewText("");
  };

  if (showIntro) {
    return (
      <main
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
          <h2 style={{ margin: "12px 0 24px", fontSize: 24, color: "#ffffff" }}>
            {botName}
          </h2>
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
              <div style={{ fontSize: 11, color: "#6ee7b7" }}>AI Assistant &amp; Cloud Gateway</div>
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
            <span>Selected Server: <strong>{selectedServer}</strong></span>
            <select
              value={selectedServer}
              onChange={(e) => setSelectedServer(e.target.value)}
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

          <form onSubmit={handleGenerateCode} style={{ textAlign: "left" }}>
            <label style={{ display: "block", fontSize: 13, marginBottom: 6, color: "#d1fae5" }}>
              WhatsApp Number
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="923001234567"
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
              disabled={loadingPair}
              style={{
                width: "100%",
                padding: "12px 16px",
                borderRadius: 12,
                border: "none",
                background: "linear-gradient(90deg, #16a34a, #22c55e)",
                color: "#05140c",
                fontWeight: 800,
                fontSize: 15,
                cursor: "pointer",
              }}
            >
              {loadingPair ? "Requesting Code..." : "Generate Pair Code"}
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
            {pairingCode ? (
              <div>
                <div style={{ fontSize: 12, color: "#6ee7b7" }}>Pairing Code</div>
                <div style={{ fontSize: 24, fontWeight: 900, letterSpacing: 3, color: "#4ade80", margin: "4px 0" }}>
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
              </div>
            ) : (
              <div style={{ color: "#9ca3af", fontSize: 13 }}>Your pairing code will appear here</div>
            )}
          </div>

          <p style={{ fontSize: 12, color: "#a7f3d0", marginTop: 10, marginBottom: 0 }}>{pairNotice}</p>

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
