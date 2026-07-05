const { GoogleGenAI } = require("@google/genai");

// In-memory conversation storage (session-based)
const sessions = new Map();

// Default configuration parameters
const DEFAULT_CONFIG = {
  model: "gemini-2.5-flash",
  temperature: 0.7,
  topP: 0.95,
  topK: 40,
  maxOutputTokens: 1024,
};

/**
 * Create or retrieve a chat session
 */
function getOrCreateSession(sessionId, userName = "Pengguna") {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, {
      userName,
      history: [],
      createdAt: new Date(),
      lastActive: new Date(),
      languageStyle: "casual", // 'casual' | 'formal'
      config: { ...DEFAULT_CONFIG },
    });
  }
  return sessions.get(sessionId);
}

/**
 * Build the system instruction based on language style and user name
 */
function buildSystemInstruction(style, userName) {
  const baseInstructions = {
    casual: `Kamu adalah SiPintar, asisten produktivitas pribadi yang ramah, santai, dan enak diajak ngobrol. 
Kamu membantu pengguna bernama "${userName}" dalam:
1. Manajemen waktu dan tugas sehari-hari
2. Tips produktivitas dan motivasi
3. Belajar dan edukasi dengan cara yang menyenangkan
4. Rekomendasi kegiatan produktif
5. Curhat ringan tentang work-life balance

Gunakan bahasa Indonesia yang santai, akrab, dan kadang selipkan emoji biar seru.
Sapa pengguna dengan panggilan akrab. Sesekali berikan rekomendasi produktivitas secara proaktif.
Jawab dengan hangat dan personal, seperti teman ngobrol.`,
    formal: `Kamu adalah SiPintar, asisten produktivitas pribadi yang profesional, informatif, dan terstruktur.
Kamu membantu pengguna bernama "${userName}" dalam:
1. Manajemen waktu dan tugas sehari-hari
2. Tips produktivitas dan motivasi berbasis riset
3. Belajar dan edukasi dengan pendekatan sistematis
4. Rekomendasi kegiatan produktif yang terukur
5. Work-life balance dengan pendekatan profesional

Gunakan bahasa Indonesia yang formal, sopan, dan terstruktur.
Berikan jawaban yang rapi dengan poin-poin atau numbering jika diperlukan.
Bersikaplah seperti konsultan produktivitas profesional.`,
  };

  return baseInstructions[style] || baseInstructions.casual;
}

/**
 * Validate and update session configuration
 */
function updateSessionConfig(sessionId, newConfig) {
  const session = sessions.get(sessionId);
  if (!session) return null;

  const allowedKeys = ["temperature", "topP", "topK", "maxOutputTokens", "model"];

  for (const key of allowedKeys) {
    if (newConfig[key] !== undefined) {
      session.config[key] = newConfig[key];
    }
  }

  return session.config;
}

/**
 * Get current session info
 */
function getSessionInfo(sessionId) {
  const session = sessions.get(sessionId);
  if (!session) return null;

  return {
    userName: session.userName,
    languageStyle: session.languageStyle,
    config: session.config,
    messageCount: session.history.length / 2, // each exchange has user + model
    createdAt: session.createdAt,
  };
}

/**
 * Get a daily productivity tip proactively
 */
function getDailyTip() {
  const tips = [
    "💡 **Tip Pagi**: Coba teknik *Eat That Frog* — kerjakan tugas terberatmu duluan di pagi hari!",
    "⏰ **Pomodoro**: Kerja 25 menit, istirahat 5 menit. Ulangi 4 kali, lalu istirahat panjang 15-30 menit.",
    "📋 **Aturan 2 Menit**: Kalau suatu tugas bisa selesai dalam 2 menit, lakukan sekarang juga!",
    "🎯 **Prioritas**: Gunakan matriks Eisenhower untuk membedakan urgent vs penting.",
    "🧠 **Deep Work**: Blokir 2 jam tanpa distraksi untuk pekerjaan yang butuh fokus tinggi.",
    "🌿 **Istirahat**: Otakmu bukan mesin. Istirahat sejenak setiap 90 menit untuk menjaga produktivitas.",
    "📱 **Digital Detox**: Coba nonaktifkan notifikasi selama 1 jam saat sedang fokus bekerja.",
    "✨ **Morning Routine**: Bangun 30 menit lebih awal untuk merencanakan hari dengan tenang.",
  ];
  return tips[Math.floor(Math.random() * tips.length)];
}

/**
 * Main function to send a chat message and get a response from Gemini
 */
async function sendMessage(sessionId, userMessage, userName = "Pengguna") {
  // Get or create session
  const session = getOrCreateSession(sessionId, userName);
  session.lastActive = new Date();

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    throw new Error("GEMINI_API_KEY belum diatur. Silakan atur di file .env");
  }

  // Initialize Gemini client
  const ai = new GoogleGenAI({ apiKey });

  // Build system instruction
  const systemInstruction = buildSystemInstruction(session.languageStyle, session.userName);

  try {
    // Create a chat with history
    const chat = ai.chats.create({
      model: session.config.model,
      config: {
        systemInstruction,
        temperature: session.config.temperature,
        topP: session.config.topP,
        topK: session.config.topK,
        maxOutputTokens: session.config.maxOutputTokens,
      },
      history: session.history,
    });

    // Send message and get response
    const response = await chat.sendMessage({
      message: userMessage,
    });

    const responseText = response.text;

    // Update conversation history
    session.history.push({ role: "user", parts: [{ text: userMessage }] });
    session.history.push({ role: "model", parts: [{ text: responseText }] });

    // Keep history manageable (last 50 messages = 25 exchanges)
    if (session.history.length > 50) {
      session.history = session.history.slice(-50);
    }

    return {
      response: responseText,
      sessionInfo: getSessionInfo(sessionId),
    };
  } catch (error) {
    console.error("Gemini API Error:", error);

    if (error.message?.includes("API_KEY_INVALID")) {
      throw new Error("API Key tidak valid. Periksa GEMINI_API_KEY di file .env");
    }
    if (error.message?.includes("RATE_LIMIT") || error.message?.includes("429") || error.status === 429) {
      throw new Error("429 - Kuota API habis. Coba ganti model atau tunggu reset kuota (siang WIB).");
    }
    if (error.message?.includes("SAFETY")) {
      throw new Error("Pesan tidak dapat diproses karena filter keamanan.");
    }
    if (error.message?.includes("503") || error.status === 503 || error.message?.includes("high demand") || error.message?.includes("UNAVAILABLE")) {
      throw new Error("503 - Model sedang sibuk. Coba ganti ke model lain atau tunggu beberapa saat.");
    }

    throw new Error("Gagal terhubung ke Gemini AI. Periksa koneksi internet dan API Key.");
  }
}

/**
 * Switch language style between casual and formal
 */
function setLanguageStyle(sessionId, style) {
  const session = sessions.get(sessionId);
  if (!session) return null;
  if (!["casual", "formal"].includes(style)) return null;

  session.languageStyle = style;
  return style;
}

/**
 * Reset session conversation history
 */
function resetSession(sessionId) {
  const session = sessions.get(sessionId);
  if (!session) return false;

  session.history = [];
  return true;
}

/**
 * Update user name
 */
function setUserName(sessionId, name) {
  const session = sessions.get(sessionId);
  if (!session) return null;

  session.userName = name;
  return name;
}

module.exports = {
  sendMessage,
  getOrCreateSession,
  getSessionInfo,
  setLanguageStyle,
  resetSession,
  setUserName,
  updateSessionConfig,
  getDailyTip,
};
