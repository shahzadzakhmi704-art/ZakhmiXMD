import React from "react";

const DP_URL =
  "https://raw.githubusercontent.com/shahzadzakhmi704-art/EMMYHENZ-V1/refs/heads/main/file_0000000059b481fabc23573e8a45dfd1.png";
const CHANNEL_URL = "https://whatsapp.com/channel/0029VbEKCPj0gcfIJkc5XE3Z";

const TUTORIALS = [
  {
    cmd: ".menu / .m",
    desc: "مین مینو اور اسٹیٹس دکھاتا ہے۔",
    usage: ".m یا .menu لکھیں۔",
    perm: "سب کے لیے (موڈ کے مطابق)",
    toggle: "ڈائریکٹ کمانڈ ہے (ON/OFF درکار نہیں)",
    videoUrl: "",
  },
  {
    cmd: ".me",
    desc: "اردو شاعری اور اختیاری وائس میسج بھیجتا ہے۔",
    usage: ".me لکھیں؛ وائس کے لیے .mevoice on کریں۔",
    perm: "یوزر / اونر",
    toggle: ".me on / .me off اور .mevoice on / .mevoice off",
    videoUrl: "",
  },
  {
    cmd: ".kickall",
    desc: "پہلے تعداد دکھا کر تصدیق مانگتا ہے اور صرف عام ممبران پر کارروائی کرتا ہے۔",
    usage: "پہلے .kickall پھر .kickall confirm یا .kickall cancel",
    perm: "صرف Owner (ایڈمنز اور اونر محفوظ رہتے ہیں)",
    toggle: "کنفرمیشن کے ساتھ محفوظ طریقہ",
    videoUrl: "",
  },
];

export default function DashboardPage() {
  return (
    <main style={{ maxWidth: 900, margin: "0 auto", padding: 20 }}>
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
            <h1 style={{ margin: 0, color: "#facc15" }}>👑 Shahzad Zakhmi 007</h1>
            <p style={{ margin: "4px 0" }}>Dashboard: Shahzad MD | Owner: Shahzad MD</p>
            <a href={CHANNEL_URL} target="_blank" rel="noreferrer" style={{ color: "#c084fc" }}>
              Official WhatsApp Channel کھولیں
            </a>
          </div>
        </div>
      </header>

      <section>
        <h2 style={{ color: "#facc15" }}>🎥 Command Tutorials</h2>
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
            <p><strong>کام:</strong> {item.desc}</p>
            <p><strong>طریقہ:</strong> {item.usage}</p>
            <p><strong>پرمیشن:</strong> {item.perm}</p>
            <p><strong>ON/OFF:</strong> {item.toggle}</p>
            {item.videoUrl ? (
              <a href={item.videoUrl} target="_blank" rel="noreferrer" style={{ color: "#facc15" }}>
                Watch Tutorial Video
              </a>
            ) : (
              <p style={{ color: "#cbd5e1", marginBottom: 0 }}>
                <strong>ٹیوٹوریل گائیڈ (متن):</strong> اس کمانڈ کی ابھی الگ ویڈیو لنک سیٹ نہیں ہے، اوپر دیا گیا تحریری طریقہ استعمال کریں۔
              </p>
            )}
          </div>
        ))}
      </section>
    </main>
  );
}
