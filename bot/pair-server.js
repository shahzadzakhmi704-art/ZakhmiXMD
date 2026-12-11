const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 8080;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// اپنا اصل پیرنگ فنکشن یہاں جوڑیں
// مثال: async function generateRealPairingCode(phoneNumber) { ... }
async function generatePairingCode(phoneNumber) {
  const cleanNumber = phoneNumber.replace(/[^0-9]/g, '');
  if (!cleanNumber || cleanNumber.length < 8) {
    throw new Error('براہ کرم ملک کے کوڈ کے ساتھ درست فون نمبر درج کریں۔');
  }

  // یہاں اپنا اصلی Baileys / WhatsApp pairing logic لگائیں
  // فی الحال ڈیمو کے لیے 8 حروف کا کوڈ بنایا جا رہا ہے
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

app.post('/api/pair', async (req, res) => {
  try {
    const { phone } = req.body;
    const code = await generatePairingCode(phone || '');
    return res.json({
      success: true,
      code,
      message: 'پیرنگ کوڈ کامیابی سے تیار ہو گیا ہے۔'
    });
  } catch (err) {
    return res.status(400).json({
      success: false,
      message: err.message || 'کوڈ بنانے میں مسئلہ پیش آیا۔'
    });
  }
});

app.get('/', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html lang="ur" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ZakhmiXMD — Pairing Code Generator</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-1: #070913;
      --bg-2: #10162b;
      --card: rgba(18, 24, 46, 0.78);
      --border: rgba(255, 255, 255, 0.12);
      --text: #f5f7ff;
      --muted: #9aa5c4;
      --accent-1: #7c5cff;
      --accent-2: #00d4ff;
      --success: #1fd18b;
      --danger: #ff5c77;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      min-height: 100vh;
      font-family: 'Plus Jakarta Sans', 'Noto Nastaliq Urdu', sans-serif;
      background:
        radial-gradient(circle at 15% 20%, rgba(124, 92, 255, 0.28), transparent 40%),
        radial-gradient(circle at 85% 80%, rgba(0, 212, 255, 0.22), transparent 42%),
        linear-gradient(160deg, var(--bg-1), var(--bg-2));
      color: var(--text);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      overflow-x: hidden;
    }

    .orb {
      position: fixed;
      border-radius: 50%;
      filter: blur(70px);
      pointer-events: none;
      z-index: 0;
      animation: floatOrb 8s ease-in-out infinite alternate;
    }

    .orb-1 {
      width: 240px;
      height: 240px;
      background: rgba(124, 92, 255, 0.25);
      top: -40px;
      right: -40px;
    }

    .orb-2 {
      width: 260px;
      height: 260px;
      background: rgba(0, 212, 255, 0.2);
      bottom: -60px;
      left: -50px;
      animation-delay: 2s;
    }

    @keyframes floatOrb {
      from { transform: translateY(0px) scale(1); }
      to { transform: translateY(18px) scale(1.08); }
    }

    .container {
      position: relative;
      z-index: 1;
      width: 100%;
      max-width: 450px;
      background: var(--card);
      backdrop-filter: blur(22px);
      -webkit-backdrop-filter: blur(22px);
      border: 1px solid var(--border);
      border-radius: 26px;
      padding: 28px 24px;
      box-shadow: 0 24px 70px rgba(0, 0, 0, 0.55);
    }

    .badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 14px;
      border-radius: 999px;
      background: rgba(124, 92, 255, 0.16);
      border: 1px solid rgba(124, 92, 255, 0.35);
      font-size: 12px;
      font-weight: 700;
      color: #d9d0ff;
      margin-bottom:
