/* MOYENDA AI GUIDE: chat widget. Injected on every public page.
   Talks only to the server function (/api/ai-guide). No keys live here.
   Replies are inserted as text (textContent), never as HTML. */
(function () {
  "use strict";

  var ENDPOINT = window.moyendaApiUrl("/api/ai-guide");
  /* Static hosting has no server for a private AI key, so by default the guide answers in the browser
     from published Supabase data (assets/js/ai-local.js). With MOYENDA_API_ENABLED the server route is used. */
  var USE_LOCAL = window.MOYENDA_API_ENABLED !== true;
  if (USE_LOCAL) {
    var localScript = document.createElement("script");
    localScript.src = "assets/js/ai-local.js?v=1";
    localScript.async = false;
    document.head.appendChild(localScript);
  }
  var CONV_KEY = "moyendaAiConversation";
  var TOKEN_KEY = "moyendaAiConversationToken";
  var HISTORY_KEY = "moyendaAiHistory";
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var css = [
    ".ai-fab{position:fixed;right:20px;bottom:88px;z-index:110;display:flex;align-items:center;justify-content:center;gap:10px;",
    "background:#EB2F33;color:#fff;border:0;border-radius:50%;width:60px;height:60px;padding:0;font:700 15px/1 system-ui,sans-serif;",
    "cursor:pointer;box-shadow:0 14px 30px rgba(235,47,51,.4);transition:transform .25s}",
    "@media (hover:hover){.ai-fab:hover{transform:translateY(-3px)}}",
    ".ai-fab:focus-visible{outline:3px solid #2C99D6;outline-offset:3px}",
    ".ai-panel{position:fixed;right:20px;bottom:90px;z-index:111;width:min(380px,calc(100vw - 40px));height:min(560px,70vh);",
    "background:#fff;border-radius:18px;box-shadow:0 24px 60px rgba(14,27,44,.28);display:none;flex-direction:column;overflow:hidden;font-family:system-ui,sans-serif}",
    ".ai-panel.open{display:flex}",
    ".ai-head{background:#0E1B2C;color:#fff;padding:16px 18px;display:flex;justify-content:space-between;align-items:center}",
    ".ai-head strong{font-size:15px;letter-spacing:.02em}",
    ".ai-head small{display:block;color:#AFC2D6;font-size:12px;margin-top:2px}",
    ".ai-close{background:none;border:0;color:#fff;font-size:24px;cursor:pointer;line-height:1}",
    ".ai-actions{display:flex;gap:6px;align-items:center}",
    ".ai-clear,.ai-retry{background:#1D2D42;border:1px solid #52627A;color:#fff;border-radius:8px;padding:6px 8px;font-size:11px;cursor:pointer}",
    ".ai-log{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px;background:#F8FAFC}",
    ".ai-msg{max-width:86%;padding:10px 14px;border-radius:14px;font-size:14.5px;line-height:1.5;white-space:pre-wrap;color:#0E1B2C}",
    ".chat-action{color:#1C6F9E;font-weight:700;text-decoration:underline}",
    ".ai-meta{display:block;font-size:10.5px;opacity:.72;margin-top:5px}",
    ".ai-msg.user{align-self:flex-end;background:#2C99D6;color:#fff;border-bottom-right-radius:4px}",
    ".ai-msg.bot{align-self:flex-start;background:#fff;border:1px solid #E2E8F0;border-bottom-left-radius:4px}",
    ".ai-msg.error{background:#FDECEC;border-color:#F5B5B6;color:#7A1412}",
    ".ai-chips{display:flex;flex-wrap:wrap;gap:8px;padding:0 16px 10px;background:#F8FAFC}",
    ".ai-chips button{border:1.5px solid #2C99D6;background:#fff;color:#1C6F9E;border-radius:999px;padding:7px 12px;font:600 12.5px system-ui,sans-serif;cursor:pointer}",
    ".ai-chips button:hover{background:#E6F3FB}",
    ".ai-form{display:flex;gap:8px;padding:12px;border-top:1px solid #E2E8F0;background:#fff}",
    ".ai-form input{flex:1;border:1.5px solid #E2E8F0;border-radius:12px;padding:11px 13px;font:15px system-ui,sans-serif;color:#0E1B2C}",
    ".ai-form input:focus{outline:none;border-color:#2C99D6;box-shadow:0 0 0 4px rgba(44,153,214,.18)}",
    ".ai-form button{background:#EB2F33;color:#fff;border:0;border-radius:12px;padding:0 16px;font:700 14px system-ui,sans-serif;cursor:pointer}",
    ".ai-form button:disabled{opacity:.55;cursor:default}",
    ".ai-typing{color:#55627A;font-size:13px;font-style:italic}",
    "@media (max-width:1000px){.ai-fab{bottom:88px}.ai-panel{bottom:156px}}",
    "@media (prefers-reduced-motion:reduce){.ai-fab{transition:none}}"
  ].join("");

  var suggestions = [
    "Explore Malawi",
    "Find a safari",
    "Discover hiking adventures",
    "Help me plan a trip",
    "Request a quotation",
    "How do I book?",
    "Talk to Moyenda"
  ];

  var conversationId = null;
  var conversationToken = null;
  try {
    conversationId = sessionStorage.getItem(CONV_KEY);
    conversationToken = sessionStorage.getItem(TOKEN_KEY);
  } catch (e) {}

  var fab, panel, log, form, input, sendBtn, chips;
  var lastSentMessage = "";

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function addMessage(role, text, timestamp) {
    var m = el("div", "ai-msg " + role);
    if (role.indexOf("bot") === 0) {
      var parts = String(text || "").split(/\[\[contact\]\]/gi);
      parts.forEach(function (part, index) {
        var safeText = part
          .replace(/contact\.html/gi, "our contact form")
          .replace(/contact page/gi, "contact form")
          .replace(/\bguess\b/gi, "estimate")
          .replace(/\[\[|\]\]/g, "");
        if (safeText) m.appendChild(document.createTextNode(safeText));
        if (index < parts.length - 1) {
          var contact = document.createElement("a");
          contact.href = "contact.html";
          contact.className = "chat-action";
          contact.textContent = "Contact our team";
          m.appendChild(contact);
        }
      });
    } else {
      m.textContent = text;
    }
    if (timestamp !== false) {
      var meta = el("small", "ai-meta");
      meta.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      m.appendChild(meta);
    }
    log.appendChild(m);
    log.scrollTop = log.scrollHeight;
    return m;
  }

  function setBusy(busy) {
    sendBtn.disabled = busy;
    input.disabled = busy;
  }

  function saveHistory(role, text) {
    try {
      var history = JSON.parse(sessionStorage.getItem(HISTORY_KEY) || "[]");
      if (!Array.isArray(history)) history = [];
      history.push({ role: role, text: text, at: new Date().toISOString() });
      sessionStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-20)));
    } catch (e) {}
  }

  function restoreHistory() {
    try {
      var history = JSON.parse(sessionStorage.getItem(HISTORY_KEY) || "[]");
      if (!Array.isArray(history) || !history.length) return;
      history.slice(-20).forEach(function (item) {
        if (item && (item.role === "user" || item.role === "bot") && typeof item.text === "string") {
          addMessage(item.role === "bot" ? "bot" : "user", item.text, false);
        }
      });
    } catch (e) {}
  }

  function send(text) {
    text = (text || "").trim();
    if (!text) return;
    lastSentMessage = text;
    if (chips) chips.remove();
    chips = null;
    addMessage("user", text);
    saveHistory("user", text);
    input.value = "";
    setBusy(true);
    var typing = el("div", "ai-typing", "MOYENDA AI GUIDE is checking our guide...");
    log.appendChild(typing);
    log.scrollTop = log.scrollHeight;

    var request = USE_LOCAL ? (function () {
      if (!window.MoyendaLocalGuide) return Promise.reject(new Error("Guide engine not loaded"));
      return window.MoyendaLocalGuide.answer(text).then(function (answerText) {
        return { ok: true, status: 200, json: function () { return Promise.resolve({ answer: answerText }); } };
      });
    })() : fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: text,
        conversationId: conversationId,
        conversationToken: conversationToken,
        pagePath: window.location.pathname
      })
    });
    request
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          return { ok: res.ok, data: data };
        });
      })
      .then(function (r) {
        typing.remove();
        if (!r.ok) {
          addMessage("bot error", r.data.error || "The guide is unavailable right now. Please try again shortly.");
          return;
        }
        conversationId = r.data.conversationId || conversationId;
        conversationToken = r.data.conversationToken || conversationToken;
        try {
          if (conversationId) sessionStorage.setItem(CONV_KEY, conversationId);
          if (conversationToken) sessionStorage.setItem(TOKEN_KEY, conversationToken);
        } catch (e) {}
        addMessage("bot", r.data.answer);
        saveHistory("bot", r.data.answer);
      })
      .catch(function () {
        typing.remove();
        var errorMessage = addMessage("bot error", "Connection problem. Please check your internet and try again.");
        var retry = el("button", "ai-retry", "Retry");
        retry.type = "button";
        retry.addEventListener("click", function () {
          errorMessage.remove();
          if (lastSentMessage) send(lastSentMessage);
        });
        errorMessage.appendChild(retry);
      })
      .finally(function () {
        setBusy(false);
        input.focus();
      });
  }

  function toggle(open) {
    var isOpen = typeof open === "boolean" ? open : !panel.classList.contains("open");
    panel.classList.toggle("open", isOpen);
    fab.setAttribute("aria-expanded", isOpen ? "true" : "false");
    if (isOpen) input.focus();
  }

  function clearConversation() {
    if (!window.confirm("Clear this chat history?")) return;
    conversationId = null;
    conversationToken = null;
    try {
      sessionStorage.removeItem(CONV_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(HISTORY_KEY);
    } catch (e) {}
    if (window.MoyendaLocalGuide) window.MoyendaLocalGuide.reset();
    log.textContent = "";
    addMessage("bot", "Chat cleared. How can I help you plan a Moyenda experience?");
  }

  function build() {
    var style = el("style");
    style.textContent = css;
    document.head.appendChild(style);

    fab = el("button", "ai-fab");
    fab.setAttribute("aria-expanded", "false");
    fab.setAttribute("aria-controls", "ai-panel");
    fab.setAttribute("aria-label", "Ask MOYENDA AI GUIDE");
    fab.innerHTML = '<img src="assets/images/ai-guide-bot.jpeg" alt="" aria-hidden="true" width="44" height="44" style="width:44px;height:44px;border-radius:50%;object-fit:cover;background:#fff">';
    fab.addEventListener("click", function () { toggle(); });

    panel = el("div", "ai-panel");
    panel.id = "ai-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "MOYENDA AI GUIDE");

    var head = el("div", "ai-head");
    var title = el("div");
    title.appendChild(el("strong", null, "MOYENDA AI GUIDE"));
    title.appendChild(el("small", null, "Answers from our published tour information"));
    var close = el("button", "ai-close", "\u00D7");
    close.setAttribute("aria-label", "Close guide");
    close.addEventListener("click", function () { toggle(false); });
    var actions = el("div", "ai-actions");
    var clear = el("button", "ai-clear", "Clear");
    clear.type = "button";
    clear.setAttribute("aria-label", "Clear conversation");
    clear.addEventListener("click", clearConversation);
    actions.appendChild(clear);
    head.appendChild(title);
    actions.appendChild(close);
    head.appendChild(actions);

    log = el("div", "ai-log");
    log.setAttribute("aria-live", "polite");
    var hasHistory = false;
    try { hasHistory = Boolean((sessionStorage.getItem(HISTORY_KEY) || "").length); } catch (e) {}
    if (hasHistory) restoreHistory();
    else addMessage("bot", "Hello. I can help with our tours, destinations, what to pack and how to book. What would you like to know?");

    chips = el("div", "ai-chips");
    suggestions.forEach(function (s) {
      var b = el("button", null, s);
      b.type = "button";
      b.addEventListener("click", function () { send(s); });
      chips.appendChild(b);
    });

    form = el("form", "ai-form");
    form.setAttribute("autocomplete", "off");
    input = el("input");
    input.type = "text";
    input.maxLength = 500;
    input.placeholder = "Ask a question...";
    input.setAttribute("aria-label", "Your question");
    sendBtn = el("button", null, "Send");
    sendBtn.type = "submit";
    form.appendChild(input);
    form.appendChild(sendBtn);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      send(input.value);
    });

    panel.appendChild(head);
    panel.appendChild(log);
    panel.appendChild(chips);
    panel.appendChild(form);

    document.body.appendChild(panel);
    document.body.appendChild(fab);

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && panel.classList.contains("open")) toggle(false);
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    var client = window.moyendaSupabase;
    if (!client) {
      build();
      return;
    }
    try {
      client.from("site_settings").select("value").eq("key", "chatbot_enabled").maybeSingle()
        .then(function (result) {
          if (result.error || !result.data || String(result.data.value).toLowerCase() !== "false") build();
        })
        .catch(build);
    } catch (e) {
      build();
    }
  });
})();
