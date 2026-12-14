async function startOrPairWhatsAppSession(phoneNumber, { wantCode = false } = {}) {
  const cleanNumber = normalizePhone(phoneNumber);
  if (cleanNumber.length < 8 || cleanNumber.length > 15) {
    throw new Error("Enter a valid WhatsApp phone number with country code (8 to 15 digits).");
  }

  if (wantCode) {
    const now = Date.now();
    const lastReq = pairRateLimit.get(cleanNumber) || 0;
    if (now - lastReq < 20000) {
      throw new Error("Please wait 20 seconds before requesting another pairing code.");
    }
    pairRateLimit.set(cleanNumber, now);
  }

  const baileys = require("@whiskeysockets/baileys");
  const makeWASocket = baileys.default || baileys.makeWASocket;
  const { useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason, Browsers } = baileys;

  const existing = activeSockets.get(cleanNumber);
  if (existing) {
    try {
      existing.ev.removeAllListeners();
      existing.end(undefined);
    } catch {}
    activeSockets.delete(cleanNumber);
    connectedNumbers.delete(cleanNumber);
  }

  const sessionDir = path.join(SESSIONS_ROOT, cleanNumber);
  if (wantCode) {
    fs.rmSync(sessionDir, { recursive: true, force: true });
  }
  fs.mkdirSync(sessionDir, { recursive: true });

  const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
  const { version } = await withTimeout(
    fetchLatestBaileysVersion(),
    12000,
    "WhatsApp version fetch timeout."
  );

  const browserTuple =
    typeof Browsers?.ubuntu === "function"
      ? Browsers.ubuntu("Chrome")
      : ["Ubuntu", "Chrome", "20.0.04"];

  const sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: false,
    browser: browserTuple,
    qrTimeout: 60000,
    connectTimeoutMs: 60000,
    defaultQueryTimeoutMs: 60000,
    markOnlineOnConnect: false,
    syncFullHistory: false,
  });

  activeSockets.set(cleanNumber, sock);
  await attachSocketEvents(sock, cleanNumber);
  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect } = update || {};
    if (connection === "open") {
      connectedNumbers.add(cleanNumber);
      lastConnectionError = null;
      console.log(`[ShahzadXMD] WhatsApp linked & open: +${cleanNumber}`);
    } else if (connection === "close") {
      connectedNumbers.delete(cleanNumber);
      if (activeSockets.get(cleanNumber) === sock) {
        activeSockets.delete(cleanNumber);
      }
      const statusCode =
        lastDisconnect?.error?.output?.statusCode || lastDisconnect?.error?.statusCode;
      lastConnectionError =
        lastDisconnect?.error?.message || `Disconnected (${statusCode || "unknown"})`;
      console.log(`[ShahzadXMD] Socket closed (+${cleanNumber}):`, lastConnectionError);

      if (statusCode !== DisconnectReason?.loggedOut && sock.authState?.creds?.registered) {
        setTimeout(() => {
          startOrPairWhatsAppSession(cleanNumber, { wantCode: false }).catch((err) => {
            lastConnectionError = err?.message || String(err);
          });
        }, 3000);
      }
    }
  });

  if (sock.authState?.creds?.registered) {
    return "ALREADY_CONNECTED";
  }
  if (!wantCode) {
    return "STARTED";
  }

  await sleep(2000);
  const rawCode = await withTimeout(
    sock.requestPairingCode(cleanNumber),
    20000,
    "Pairing code request timed out."
  );
  const cleanCode = String(rawCode || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
  if (!cleanCode) {
    throw new Error("WhatsApp did not return a pairing code.");
  }
  return cleanCode.length === 8 ? `${cleanCode.slice(0, 4)}-${cleanCode.slice(4)}` : cleanCode;
}
