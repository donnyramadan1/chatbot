// ==================== STATE ====================
let userName = "";
let sessionInfo = null;
let isProcessing = false;

// ==================== DOM REFS ====================
const welcomeModal = document.getElementById("welcomeModal");
const userNameInput = document.getElementById("userNameInput");
const startChatBtn = document.getElementById("startChatBtn");
const displayName = document.getElementById("displayName");
const userAvatar = document.getElementById("userAvatar");
const messagesContainer = document.getElementById("messagesContainer");
const messageInput = document.getElementById("messageInput");
const sendBtn = document.getElementById("sendBtn");
const loadingIndicator = document.getElementById("loadingIndicator");
const resetBtn = document.getElementById("resetBtn");
const tipBtn = document.getElementById("tipBtn");
const styleToggle = document.getElementById("styleToggle");
const temperatureSlider = document.getElementById("temperatureSlider");
const tempValue = document.getElementById("tempValue");
const maxTokensSlider = document.getElementById("maxTokensSlider");
const tokenValue = document.getElementById("tokenValue");
const menuToggle = document.getElementById("menuToggle");
const sidebar = document.getElementById("sidebar");
const configBtn = document.getElementById("configBtn");
const configPanel = document.getElementById("configPanel");
const applyConfigBtn = document.getElementById("applyConfigBtn");
const modelSelect = document.getElementById("modelSelect");
const headerModelSelect = document.getElementById("headerModelSelect");
const topPInput = document.getElementById("topPInput");
const topKInput = document.getElementById("topKInput");

// ==================== API HELPERS ====================
async function apiCall(endpoint, method = "GET", body = null) {
  const options = {
    method,
    headers: { "Content-Type": "application/json" },
  };
  if (body) options.body = JSON.stringify(body);

  const response = await fetch(endpoint, options);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Terjadi kesalahan pada server");
  }
  return data;
}

// ==================== CHAT FUNCTIONS ====================
async function sendMessage(text) {
  if (isProcessing || !text.trim()) return;

  isProcessing = true;
  sendBtn.disabled = true;

  // Add user message to chat
  addMessage(text, "user");
  messageInput.value = "";
  autoResizeInput();

  // Show loading
  loadingIndicator.classList.add("active");
  scrollToBottom();

  try {
    const result = await apiCall("/api/chat", "POST", {
      message: text,
      userName: userName,
    });

    sessionInfo = result.session;

    // Add bot response
    addMessage(result.response, "bot");
  } catch (error) {
    // Detect 429 quota errors and suggest switching models
    const isQuotaError = error.message.includes("429") || error.message.includes("kuota");
    
    let errorMsg;
    if (isQuotaError) {
      const currentModel = document.getElementById("modelSelect").value;
      errorMsg = `❌ **Kuota ${getModelLabel(currentModel)} habis!** 😅\n\n` +
        `Model ini mencapai batas harian gratis (reset ~siang WIB).\n` +
        `**Pilih model lain di bawah untuk lanjut ngobrol:**`;
      
      addMessage(errorMsg, "bot");
      
      // Add quick model switcher buttons directly in chat
      const lastMsg = messagesContainer.lastElementChild;
      if (lastMsg) {
        const contentArea = lastMsg.querySelector(".message-content");
        if (contentArea) {
          const switcher = addModelSwitcher(currentModel);
          contentArea.appendChild(switcher);
          scrollToBottom();
        }
      }
    } else {
      errorMsg = "❌ **Oops!** " + error.message + "\n\nCoba periksa:\n1. API Key sudah diatur di file `.env`?\n2. Koneksi internet aktif?\n3. Coba refresh halaman";
      addMessage(errorMsg, "bot");
    }
    console.error("Send message error:", error);
  } finally {
    loadingIndicator.classList.remove("active");
    isProcessing = false;
    sendBtn.disabled = false;
    messageInput.focus();
  }
}

function addMessage(text, role) {
  const div = document.createElement("div");
  div.className = `message ${role}`;

  const now = new Date();
  const timeStr = now.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (role === "bot") {
    div.innerHTML = `
      <div class="message-avatar">🤖</div>
      <div class="message-content">
        <div class="message-bubble">${formatMessage(text)}</div>
        <span class="message-time">${timeStr}</span>
      </div>
    `;
  } else {
    const avatar = getAvatarEmoji(userName);
    div.innerHTML = `
      <div class="message-avatar">${avatar}</div>
      <div class="message-content">
        <div class="message-bubble">${formatMessage(text)}</div>
        <span class="message-time">${timeStr}</span>
      </div>
    `;
  }

  messagesContainer.appendChild(div);
  scrollToBottom();
}

function formatMessage(text) {
  // Convert markdown-style formatting
  return text
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.*?)\*/g, "<em>$1</em>")
    .replace(/`(.*?)`/g, "<code>$1</code>")
    .replace(/\n/g, "<br />");
}

function getAvatarEmoji(name) {
  const firstChar = (name || "?").charAt(0).toUpperCase();
  const avatars = {
    A: "😎", B: "🦸", C: "🌟", D: "💪", E: "🧠", F: "🎯", G: "🚀",
    H: "💡", I: "🎨", J: "🔥", K: "👑", L: "⭐", M: "💎", N: "🌈",
    O: "🦉", P: "🎭", Q: "🎪", R: "🏆", S: "🦋", T: "🌺", U: "🦄",
    V: "🎵", W: "🌊", X: "❄️", Y: "🌙", Z: "⚡",
  };
  return avatars[firstChar] || "👤";
}

function scrollToBottom() {
  setTimeout(() => {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  }, 50);
}

// ==================== SESSION FUNCTIONS ====================
async function startSession(name) {
  userName = name.trim() || "Pengguna";
  displayName.textContent = userName;

  try {
    await apiCall("/api/chat/username", "POST", { userName });
    const sessionRes = await apiCall("/api/chat/session");
    sessionInfo = sessionRes.session;
    updateUIFromSession();
  } catch (error) {
    console.error("Session init error:", error);
  }

  welcomeModal.classList.add("hidden");
  messageInput.focus();
}

async function resetChat() {
  try {
    await apiCall("/api/chat/reset", "POST");
    // Keep only the welcome message
    while (messagesContainer.children.length > 1) {
      messagesContainer.removeChild(messagesContainer.lastChild);
    }
    // Clear user messages
    const userMessages = messagesContainer.querySelectorAll(".message.user");
    userMessages.forEach((msg) => msg.remove());
  } catch (error) {
    console.error("Reset error:", error);
  }
}

async function toggleStyle(style) {
  try {
    const result = await apiCall("/api/chat/style", "POST", { style });
    // Update toggle buttons
    document.querySelectorAll(".toggle-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.style === style);
    });

    // Show notification
    if (result.message) {
      showNotification(result.message);
    }
  } catch (error) {
    console.error("Style toggle error:", error);
  }
}

async function getDailyTip() {
  try {
    const result = await apiCall("/api/chat/tip");
    addMessage("📌 **Tip Produktivitas Hari Ini**\n\n" + result.tip, "bot");
  } catch (error) {
    console.error("Tip error:", error);
  }
}

async function updateConfig(params) {
  try {
    const result = await apiCall("/api/chat/config", "POST", params);
    if (result.message) {
      showNotification(result.message);
    }
    return result;
  } catch (error) {
    console.error("Config update error:", error);
    throw error;
  }
}

/**
 * Quick switch model directly from chat (no config panel needed)
 */
async function quickSwitchModel(modelId) {
  if (isProcessing) return;
  
  const modelLabel = getModelLabel(modelId);
  
  try {
    // Update model via API
    await updateConfig({ model: modelId });
    
    // Sync both model select dropdowns
    syncModelSelects(modelId);
    
    showNotification(`✅ Model diganti ke ${modelLabel}`);
    
    // Auto-retry sending the last message if there was one
    const allUserMsgs = messagesContainer.querySelectorAll(".message.user");
    const lastUserMsg = allUserMsgs[allUserMsgs.length - 1];
    if (lastUserMsg) {
      const lastTextEl = lastUserMsg.querySelector(".message-bubble");
      if (lastTextEl) {
        const text = lastTextEl.textContent || "";
        // Only retry if the last bot message has a model switcher
        const allBotMsgs = messagesContainer.querySelectorAll(".message.bot");
        const lastBot = allBotMsgs[allBotMsgs.length - 1];
        if (lastBot && lastBot.querySelector(".model-switcher")) {
          // Remove the duplicate user message before retrying
          lastUserMsg.remove();
          showNotification("🔄 Mencoba kirim ulang dengan model baru...");
          setTimeout(() => sendMessage(text), 800);
        }
      }
    }
  } catch (error) {
    console.error("Quick switch error:", error);
    showNotification("❌ Gagal mengganti model: " + error.message);
  }
}

function getModelLabel(modelId) {
  const labels = {
    "gemini-2.5-flash": "Gemini 2.5 Flash",
    "gemini-2.5-flash-lite": "Gemini 2.5 Flash Lite",
    "gemini-2.5-pro": "Gemini 2.5 Pro",
    "gemini-3.5-flash": "Gemini 3.5 Flash",
    "gemini-3.1-flash-lite": "Gemini 3.1 Flash Lite",
  };
  return labels[modelId] || modelId;
}

const QUICK_MODELS = [
  { id: "gemini-2.5-flash-lite", label: "2.5 Lite", icon: "🔋", desc: "Paling hemat" },
  { id: "gemini-2.5-pro", label: "2.5 Pro", icon: "💎", desc: "Kualitas terbaik" },
  { id: "gemini-3.5-flash", label: "3.5 Flash", icon: "🚀", desc: "Paling canggih" },
];

/**
 * Add quick model-switching buttons to the chat
 */
function addModelSwitcher(currentModel) {
  const container = document.createElement("div");
  container.className = "model-switcher";
  
  let html = `
    <div class="model-switcher-header">
      <span>🔀 Ganti model sekarang:</span>
    </div>
    <div class="model-switcher-buttons">
  `;
  
  for (const model of QUICK_MODELS) {
    const isActive = model.id === currentModel;
    html += `
      <button class="model-switch-btn ${isActive ? "active" : ""}" 
              data-model="${model.id}" 
              ${isActive ? "disabled" : ""}
              title="${model.desc}">
        <span class="model-switch-icon">${model.icon}</span>
        <span class="model-switch-label">${model.label}</span>
        <span class="model-switch-desc">${model.desc}</span>
      </button>
    `;
  }
  
  html += `</div>`;
  
  container.innerHTML = html;
  
  // Attach click handlers
  container.querySelectorAll(".model-switch-btn:not(.active):not(:disabled)").forEach(btn => {
    btn.addEventListener("click", () => {
      const modelId = btn.dataset.model;
      // Disable all buttons during switch
      container.querySelectorAll(".model-switch-btn").forEach(b => b.disabled = true);
      quickSwitchModel(modelId);
    });
  });
  
  return container;
}

function updateUIFromSession() {
  if (!sessionInfo) return;

  // Update style toggle
  const style = sessionInfo.languageStyle || "casual";
  document.querySelectorAll(".toggle-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.style === style);
  });

  // Update sliders and model
  if (sessionInfo.config) {
    temperatureSlider.value = sessionInfo.config.temperature || 0.7;
    tempValue.textContent = sessionInfo.config.temperature || 0.7;
    maxTokensSlider.value = sessionInfo.config.maxOutputTokens || 1024;
    tokenValue.textContent = sessionInfo.config.maxOutputTokens || 1024;
    if (sessionInfo.config.model) {
      syncModelSelects(sessionInfo.config.model);
    }
  }
}

// ==================== UI HELPERS ====================
function showNotification(message) {
  // Remove existing notification
  const existing = document.querySelector(".notification");
  if (existing) existing.remove();

  const div = document.createElement("div");
  div.className = "notification";
  div.textContent = message;
  div.style.cssText = `
    position: fixed;
    bottom: 100px;
    left: 50%;
    transform: translateX(-50%);
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    padding: 12px 24px;
    border-radius: var(--radius);
    color: var(--text-primary);
    font-size: 14px;
    z-index: 999;
    animation: slideUp 0.3s ease;
    box-shadow: 0 8px 32px rgba(0,0,0,0.4);
    backdrop-filter: blur(12px);
  `;

  document.body.appendChild(div);
  setTimeout(() => {
    div.style.opacity = "0";
    div.style.transition = "opacity 0.3s ease";
    setTimeout(() => div.remove(), 300);
  }, 2500);
}

function autoResizeInput() {
  messageInput.style.height = "auto";
  messageInput.style.height = Math.min(messageInput.scrollHeight, 120) + "px";
}

// ==================== EVENT LISTENERS ====================

// Welcome modal
startChatBtn.addEventListener("click", () => {
  const name = userNameInput.value.trim() || "Teman";
  startSession(name);
});

userNameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    const name = userNameInput.value.trim() || "Teman";
    startSession(name);
  }
});

// Send message
sendBtn.addEventListener("click", () => {
  sendMessage(messageInput.value);
});

messageInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage(messageInput.value);
  }
});

messageInput.addEventListener("input", () => {
  autoResizeInput();
  sendBtn.disabled = !messageInput.value.trim();
});

// Reset chat
resetBtn.addEventListener("click", () => {
  if (confirm("Yakin ingin mereset percakapan?")) {
    resetChat();
  }
});

// Daily tip
tipBtn.addEventListener("click", getDailyTip);

// Style toggle
styleToggle.addEventListener("click", (e) => {
  const btn = e.target.closest(".toggle-btn");
  if (!btn || btn.classList.contains("active")) return;
  toggleStyle(btn.dataset.style);
});

// Temperature slider
temperatureSlider.addEventListener("input", () => {
  const val = parseFloat(temperatureSlider.value).toFixed(1);
  tempValue.textContent = val;
});

temperatureSlider.addEventListener("change", () => {
  updateConfig({ temperature: parseFloat(temperatureSlider.value) });
});

// Max tokens slider
maxTokensSlider.addEventListener("input", () => {
  tokenValue.textContent = maxTokensSlider.value;
});

maxTokensSlider.addEventListener("change", () => {
  updateConfig({ maxOutputTokens: parseInt(maxTokensSlider.value) });
});

// Mobile menu toggle
menuToggle.addEventListener("click", () => {
  sidebar.classList.toggle("open");
});

// Close sidebar when clicking outside on mobile
document.addEventListener("click", (e) => {
  if (window.innerWidth <= 768) {
    if (!sidebar.contains(e.target) && !menuToggle.contains(e.target)) {
      sidebar.classList.remove("open");
    }
  }
});

// Config panel toggle
configBtn.addEventListener("click", () => {
  configPanel.classList.toggle("open");
});

/**
 * Sync both model selects (header & config panel)
 */
function syncModelSelects(modelId) {
  modelSelect.value = modelId;
  headerModelSelect.value = modelId;
}

// Header model selector — switch model immediately on change
headerModelSelect.addEventListener("change", () => {
  const modelId = headerModelSelect.value;
  syncModelSelects(modelId);
  quickSwitchModel(modelId);
});

// Apply config
applyConfigBtn.addEventListener("click", () => {
  const config = {
    temperature: parseFloat(temperatureSlider.value),
    maxOutputTokens: parseInt(maxTokensSlider.value),
    topP: parseFloat(topPInput.value),
    topK: parseInt(topKInput.value),
    model: modelSelect.value,
  };
  updateConfig(config);
  configPanel.classList.remove("open");
  syncModelSelects(modelSelect.value);
  showNotification("Konfigurasi AI berhasil diterapkan ✅");
});

// ==================== INIT ====================
// Focus username input on load
setTimeout(() => userNameInput.focus(), 500);
