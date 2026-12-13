const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);
const API = "/api/frontend";
const SAVED_KEY = "nova-saved-chats";

const CHIPS = [
  ["code", "Write Code", "Help me write code that "],
  ["book-open", "Learn Something", "Teach me about "],
  ["lightbulb", "Generate Ideas", "Give me ideas for "],
  ["file-search", "Analyze Documents", "Analyze this document: "],
  ["puzzle", "Solve Problems", "Help me solve this problem: "],
  ["compass", "Explore AI", "What can you help me with?"]
];
const TOOLS = [
  ["message-circle", "AI Chat", ""],
  ["code", "Code Assistant", "Review this code: "],
  ["image", "Image Generation", "Create an image of "],
  ["search", "Research Assistant", "Research this topic: "],
  ["file-text", "Document Analysis", "Summarize this document: "],
  ["graduation-cap", "Learning Assistant", "Quiz me on "]
];

const input = $("#input");
let chats = [];
let currentId = null;
let view = "all";
let savedChats = readSavedChats();
let isSending = false;
let loadingChatId = null;
let authMode = "login";
let authStep = "email";
let currentUser = null;

function readSavedChats() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED_KEY));
    return new Set(Array.isArray(saved) ? saved : []);
  } catch {
    return new Set();
  }
}

function saveSavedChats() {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify([...savedChats]));
  } catch {
    toast("Could not save your saved-chat settings.");
  }
}

async function request(path, options = {}) {
  const response = await fetch(path.startsWith("/api/auth/")
    ? path
    : `${API}${path}`, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options
  });
  let data;
  try {
    data = await response.json();
  } catch {
    data = {};
  }
  if (!response.ok) {
    const error = new Error(data.message || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return data;
}

function showAuth(mode = "login") {
  setAuthMode(mode);
  $("#authScreen").hidden = false;
  $("#email").focus();
}

function showDashboard(user) {
  currentUser = user;
  $("#authScreen").hidden = true;
  const fullName = user.fullName || user.FullName;
  const name = [fullName?.firstName, fullName?.lastName].filter(Boolean).join(" ") || user.email;
  $("#userName").textContent = name;
  $("#userEmail").textContent = user.email;
  const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  $$(".user-avatar").forEach((avatar) => { avatar.textContent = initials || "AI"; });
  $("#guestActions").hidden = true;
  $("#userMenu").hidden = false;
  loadChats();
}

function showGuest() {
  currentUser = null;
  chats = [];
  currentId = null;
  loadingChatId = null;
  $("#userName").textContent = "Guest";
  $("#userEmail").textContent = "Sign in to use AI";
  $$(".user-avatar").forEach((avatar) => { avatar.textContent = "GU"; });
  $("#guestActions").hidden = false;
  $("#userMenu").hidden = true;
  render();
}

function setAuthMode(mode) {
  authMode = mode;
  authStep = "email";
  const registering = mode === "register";
  $("#authTitle").textContent = registering ? "Create your account" : "Welcome back";
  $("#authCopy").textContent = registering
    ? "Create an account to save your conversations."
    : "Sign in to pick up where you left off.";
  $("#authSubmit").textContent = registering ? "Email me a code" : "Email me a code";
  $("#nameField").hidden = !registering;
  $("#fullName").required = registering;
  $("#email").disabled = false;
  $("#otpCode").value = "";
  $("#otpCode").required = false;
  $("#codeField").hidden = true;
  $("#codeActions").hidden = true;
  $("#loginTab").classList.toggle("active", !registering);
  $("#registerTab").classList.toggle("active", registering);
  $("#loginTab").setAttribute("aria-selected", String(!registering));
  $("#registerTab").setAttribute("aria-selected", String(registering));
  $("#authError").hidden = true;
}

async function submitAuth(event) {
  event.preventDefault();
  const submit = $("#authSubmit");
  const error = $("#authError");
  error.hidden = true;
  submit.disabled = true;
  try {
    const payload = {
      email: $("#email").value.trim(),
      purpose: authMode
    };
    if (authStep === "email") {
      if (authMode === "register") {
        if ($("#fullName").value.trim().split(/\s+/).length < 2) {
          throw new Error("Enter both your first and last name.");
        }
        payload.fullName = $("#fullName").value.trim();
      }
      const data = await request("/api/auth/send-otp", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      authStep = "code";
      $("#authTitle").textContent = "Check your email";
      $("#authCopy").textContent = data.message;
      $("#email").disabled = true;
      $("#otpCode").required = true;
      $("#codeField").hidden = false;
      $("#codeActions").hidden = false;
      $("#authSubmit").textContent = authMode === "register" ? "Verify & create account" : "Verify & sign in";
      $("#otpCode").focus();
    } else {
      payload.code = $("#otpCode").value.trim();
      const data = await request("/api/auth/verify-otp", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      showDashboard(data);
      $("#authForm").reset();
    }
  } catch (err) {
    error.textContent = err.message;
    error.hidden = false;
  } finally {
    submit.disabled = false;
  }
}

async function resendOtp() {
  const payload = {
    email: $("#email").value.trim(),
    purpose: authMode
  };
  if (authMode === "register") payload.fullName = $("#fullName").value.trim();
  $("#authError").hidden = true;
  $("#resendCode").disabled = true;
  try {
    const data = await request("/api/auth/send-otp", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    $("#authCopy").textContent = data.message;
  } catch (error) {
    $("#authError").textContent = error.message;
    $("#authError").hidden = false;
  } finally {
    $("#resendCode").disabled = false;
  }
}

function editAuthEmail() {
  authStep = "email";
  $("#authTitle").textContent = authMode === "register" ? "Create your account" : "Welcome back";
  $("#authCopy").textContent = authMode === "register"
    ? "Create an account to save your conversations."
    : "Sign in to pick up where you left off.";
  $("#authSubmit").textContent = "Email me a code";
  $("#email").disabled = false;
  $("#otpCode").required = false;
  $("#codeField").hidden = true;
  $("#codeActions").hidden = true;
  $("#authError").hidden = true;
  $("#email").focus();
}

function chatId(chat) {
  return String(chat._id || chat.id);
}

async function loadChats() {
  if (!currentUser) {
    chats = [];
    render();
    return;
  }
  try {
    const data = await request("/chats");
    chats = (data.chats || []).map((chat) => ({
      ...chat,
      saved: savedChats.has(String(chat._id)),
      messages: []
    }));
    currentId = null;
    loadingChatId = null;
    render();
  } catch (error) {
    if (error.status === 401) {
      showGuest();
      toast("Your session expired. Sign in to view your conversations.");
    }
    else toast(error.message);
  }
}

/* ---------- Rendering ---------- */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
function icon(name) {
  const node = document.createElement("i");
  node.dataset.lucide = name;
  return node;
}
function drawIcons() { window.lucide?.createIcons(); }

function iconButton(name, label, onClick, className = "") {
  const button = el("button", className);
  button.setAttribute("aria-label", label);
  button.append(icon(name));
  button.onclick = onClick;
  return button;
}

function render() {
  const chat = chats.find((item) => chatId(item) === currentId);
  $("#welcome").hidden = !!chat;
  $("#messages").replaceChildren(
    ...(chat?.messages || []).map((message) => {
      const role = message.role === "user" ? "user-msg" : "bot-msg";
      return el("div", `msg ${role}`, message.content || message.text);
    })
  );
  $("#scroll").scrollTop = chat ? $("#scroll").scrollHeight : 0;
  renderList();
}

function renderList() {
  $("#listTitle").textContent = { all: "Recent Chats", saved: "Saved Chats", history: "History" }[view];
  const list = view === "saved" ? chats.filter((chat) => chat.saved) : chats;
  const visible = view === "all" ? list.slice(0, 8) : list;

  const items = visible.map((chat) => {
    const id = chatId(chat);
    const li = el("li", id === currentId ? "active" : "");
    const open = el("button", "open-chat");
    open.append(el("span", "", chat.title));
    open.onclick = () => selectChat(id);
    const star = iconButton("bookmark", chat.saved ? "Unsave chat" : "Save chat", () => {
      chat.saved = !chat.saved;
      if (chat.saved) savedChats.add(id);
      else savedChats.delete(id);
      saveSavedChats();
      renderList();
    }, chat.saved ? "mini on" : "mini");
    const remove = iconButton("trash-2", "Delete chat", async () => {
      try {
        await request(`/chats/${encodeURIComponent(id)}`, { method: "DELETE" });
        chats = chats.filter((item) => chatId(item) !== id);
        savedChats.delete(id);
        saveSavedChats();
        if (currentId === id) currentId = null;
        render();
      } catch (error) {
        if (error.status === 401) {
          showGuest();
          showAuth("login");
        }
        toast(error.message);
      }
    }, "mini");
    li.append(open, star, remove);
    return li;
  });
  const emptyText = !currentUser
    ? "Sign in to view your chats"
    : view === "saved" ? "No saved chats yet" : "No chats here yet";
  $("#recent").replaceChildren(...(items.length ? items : [el("li", "empty", emptyText)]));
  drawIcons();
}

async function selectChat(id) {
  if (!currentUser) {
    showAuth("login");
    return;
  }
  currentId = id;
  const chat = chats.find((item) => chatId(item) === id);
  if (!chat) return;
  loadingChatId = id;
  chat.messages = [];
  render();
  closeSidebar();
  try {
    const data = await request(`/chats/${encodeURIComponent(id)}/messages`);
    if (currentId !== id) return;
    chat.messages = data.messages || [];
    render();
  } catch (error) {
    if (error.status === 401) {
      showGuest();
      toast("Your session expired. Sign in to view this conversation.");
    }
    else toast(error.message);
  } finally {
    if (loadingChatId === id) {
      loadingChatId = null;
      resize();
    }
  }
}

/* ---------- Messaging ---------- */
async function send() {
  const text = input.value.trim();
  if (!text || isSending) return;
  if (!currentUser) {
    showAuth("login");
    return;
  }
  if (loadingChatId) {
    toast("Loading this conversation. Please try again in a moment.");
    return;
  }
  isSending = true;
  $("#send").disabled = true;
  let chat = chats.find((item) => chatId(item) === currentId);

  try {
    if (!chat) {
      const data = await request("/chats", {
        method: "POST",
        body: JSON.stringify({ title: text.slice(0, 60) })
      });
      chat = { ...data.chat, saved: false, messages: [] };
      chats.unshift(chat);
      currentId = chatId(chat);
    }

    chat.messages.push({ role: "user", content: text });
    input.value = "";
    $("#files").replaceChildren();
    resize();
    render();
    const data = await request(`/chats/${encodeURIComponent(chatId(chat))}/messages`, {
      method: "POST",
      body: JSON.stringify({ content: text })
    });
    chat.messages.push(data.message);
    chat.lastActivity = new Date().toISOString();
    chats.sort((first, second) => new Date(second.lastActivity || 0) - new Date(first.lastActivity || 0));
    render();
  } catch (error) {
    if (error.status === 401) {
      showGuest();
      showAuth("login");
    }
    toast(error.message);
  } finally {
    isSending = false;
    resize();
  }
}

function resize() {
  input.style.height = "auto";
  input.style.height = `${input.scrollHeight}px`;
  $("#send").disabled = !input.value.trim() || isSending || !!loadingChatId;
}
function fill(text) { input.value = text; resize(); input.focus(); }

/* ---------- UI helpers ---------- */
let toastTimer;
function toast(message) {
  $("#toast").textContent = message;
  $("#toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 3500);
}
function closeMenus() { $$(".menu").forEach((menu) => menu.classList.remove("open")); }
function closeSidebar() {
  $("#sidebar").classList.remove("open");
  $("#overlay").classList.remove("open");
}

function buildButtons(target, list) {
  list.forEach(([iconName, label, prompt]) => {
    const button = el("button");
    button.append(icon(iconName), label);
    button.onclick = () => fill(prompt);
    $(target).append(button);
  });
}

const ACTIONS = {
  chat: () => render(),
  dashboard: () => toast("Dashboard is not available yet."),
  projects: () => toast("Projects are not available yet."),
  help: () => toast("Enter sends a message; Shift + Enter adds a new line."),
  profile: () => toast("Your account is shown in the sidebar."),
  settings: () => toast("Settings are not available yet."),
  signout: async () => {
    try {
      await request("/logout", { method: "POST" });
      showGuest();
    } catch (error) {
      toast(error.message);
    }
  },
  explore: () => {
    const tools = $("#toolsSection");
    tools.classList.remove("flash");
    void tools.offsetWidth;
    tools.classList.add("flash");
  }
};

/* ---------- Events ---------- */
$("#loginTab").onclick = () => setAuthMode("login");
$("#registerTab").onclick = () => setAuthMode("register");
$("#signInBtn").onclick = () => showAuth("login");
$("#registerBtn").onclick = () => showAuth("register");
$("#closeAuth").onclick = () => { $("#authScreen").hidden = true; };
$("#authScreen").onclick = (event) => {
  if (event.target === $("#authScreen")) $("#authScreen").hidden = true;
};
$("#authForm").addEventListener("submit", submitAuth);
$("#resendCode").onclick = resendOtp;
$("#editEmail").onclick = editAuthEmail;
document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-menu]");
  const menu = trigger && document.getElementById(trigger.dataset.menu);
  const wasOpen = menu?.classList.contains("open");
  closeMenus();
  if (menu && !wasOpen) menu.classList.add("open");

  const target = event.target.closest("[data-action], [data-view], [data-prompt]");
  if (!target) return;
  const { action, view: nextView, prompt } = target.dataset;
  if (nextView) {
    view = nextView;
    $$("[data-view]").forEach((button) => button.classList.toggle("active", button === target));
    renderList();
    return;
  }
  if (prompt) fill(prompt);
  if (action) { ACTIONS[action](); closeSidebar(); }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeMenus();
    closeSidebar();
    $("#authScreen").hidden = true;
  }
});
input.addEventListener("input", resize);
input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    send();
  }
});
$("#send").onclick = send;
$("#newChat").onclick = () => {
  currentId = null;
  loadingChatId = null;
  fill("");
  $("#files").replaceChildren();
  render();
  closeSidebar();
};
$("#menuBtn").onclick = () => {
  $("#sidebar").classList.toggle("open");
  $("#overlay").classList.toggle("open");
};
$("#overlay").onclick = closeSidebar;
$("#attach").onclick = () => toast("File uploads are not available yet.");

/* ---------- Start ---------- */
buildButtons("#chips", CHIPS);
buildButtons("#toolGrid", TOOLS);
resize();
render();
request("/me")
  .then(showDashboard)
  .catch((error) => {
    if (error.status !== 401) toast(error.message);
    showGuest();
  });
