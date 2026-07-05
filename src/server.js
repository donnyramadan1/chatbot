require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const crypto = require("crypto");
const geminiChat = require("./gemini-chat");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

// Store session IDs mapped to IPs (simplified)
const ipSessionMap = new Map();

function getOrCreateSessionId(ip) {
  if (!ipSessionMap.has(ip)) {
    ipSessionMap.set(ip, crypto.randomUUID());
  }
  return ipSessionMap.get(ip);
}

// ==================== API ROUTES ====================

/**
 * POST /api/chat
 * Send a message to the chatbot
 * Body: { message: string, userName?: string }
 */
app.post("/api/chat", async (req, res) => {
  try {
    const { message, userName } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ error: "Pesan tidak boleh kosong" });
    }

    const sessionId = getOrCreateSessionId(req.ip);
    const result = await geminiChat.sendMessage(sessionId, message, userName);

    res.json({
      success: true,
      response: result.response,
      session: result.sessionInfo,
    });
  } catch (error) {
    console.error("Chat error:", error.message);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * POST /api/chat/reset
 * Reset the conversation history
 */
app.post("/api/chat/reset", (req, res) => {
  const sessionId = getOrCreateSessionId(req.ip);
  geminiChat.resetSession(sessionId);
  res.json({ success: true, message: "Percakapan telah direset" });
});

/**
 * POST /api/chat/style
 * Set language style (casual/formal)
 * Body: { style: 'casual' | 'formal' }
 */
app.post("/api/chat/style", (req, res) => {
  const { style } = req.body;
  if (!["casual", "formal"].includes(style)) {
    return res.status(400).json({ error: "Style harus 'casual' atau 'formal'" });
  }

  const sessionId = getOrCreateSessionId(req.ip);
  const result = geminiChat.setLanguageStyle(sessionId, style);
  res.json({
    success: true,
    languageStyle: result,
    message: `Gaya bahasa diubah ke mode ${style === "casual" ? "Santai 🎉" : "Formal 📋"}`,
  });
});

/**
 * POST /api/chat/username
 * Set user name
 * Body: { userName: string }
 */
app.post("/api/chat/username", (req, res) => {
  const { userName } = req.body;
  if (!userName || !userName.trim()) {
    return res.status(400).json({ error: "Nama tidak boleh kosong" });
  }

  const sessionId = getOrCreateSessionId(req.ip);
  const result = geminiChat.setUserName(sessionId, userName);
  res.json({
    success: true,
    userName: result,
    message: `Halo ${userName}! Senang bertemu denganmu 😊`,
  });
});

/**
 * GET /api/chat/session
 * Get current session info
 */
app.get("/api/chat/session", (req, res) => {
  const sessionId = getOrCreateSessionId(req.ip);
  const info = geminiChat.getSessionInfo(sessionId);
  res.json({
    success: true,
    session: info,
  });
});

/**
 * GET /api/chat/tip
 * Get daily productivity tip
 */
app.get("/api/chat/tip", (req, res) => {
  const tip = geminiChat.getDailyTip();
  res.json({ success: true, tip });
});

/**
 * POST /api/chat/config
 * Update session configuration parameters
 * Body: { temperature?: number, topP?: number, topK?: number, maxOutputTokens?: number }
 */
app.post("/api/chat/config", (req, res) => {
  const allowedConfigs = ["temperature", "topP", "topK", "maxOutputTokens", "model"];
  const updates = {};

  for (const key of allowedConfigs) {
    if (req.body[key] !== undefined) {
      updates[key] = req.body[key];
    }
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: "Tidak ada parameter yang valid untuk diubah" });
  }

  const sessionId = getOrCreateSessionId(req.ip);
  const config = geminiChat.updateSessionConfig(sessionId, updates);
  res.json({
    success: true,
    config,
    message: "Konfigurasi berhasil diperbarui",
  });
});

// Serve the main HTML page for all other routes (Express 5 compatible catch-all)
app.use((req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

// Start server
app.listen(PORT, "0.0.0.0", () => {
  console.log(`
╔══════════════════════════════════════════════╗
║         🤖 SiPintar - AI Chatbot            ║
║     Asisten Produktivitas Pribadimu          ║
╠══════════════════════════════════════════════╣
║  Server running on: http://localhost:${PORT}  ║
║  Powered by Gemini AI                        ║
╚══════════════════════════════════════════════╝
  `);
});
