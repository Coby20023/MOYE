/* Instagram connection panel for the admin dashboard.
   Connect, sync, refresh the token and disconnect from the admin page.
   Loaded after admin.js. Secrets are stored in Supabase (owner-only) and never shown on the public site. */
(function () {
  "use strict";

  var GRAPH = "https://graph.facebook.com/v21.0/";
  var MEDIA_FIELDS = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp";

  function db() { return window.moyendaSupabase; }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function fmt(value) { return value ? new Date(value).toLocaleString() : "Not yet"; }

  function errorText(error, fallback) {
    return error && error.message ? error.message : fallback;
  }

  function expiryFrom(seconds) {
    var n = Number(seconds);
    return n > 0 ? new Date(Date.now() + n * 1000).toISOString() : null;
  }

  /* Calls the Meta Graph API from the owner's browser. */
  function graph(path, params) {
    var url = new URL(GRAPH + path);
    Object.keys(params).forEach(function (key) { url.searchParams.set(key, params[key]); });
    return fetch(url.toString()).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (body) {
        if (!response.ok || body.error) {
          var err = new Error(body.error && body.error.message ? body.error.message : "Instagram request failed (" + response.status + ").");
          err.code = body.error ? body.error.code : null;
          throw err;
        }
        return body;
      });
    }, function () {
      throw new Error("The browser could not reach Meta (graph.facebook.com). Check your internet connection, then try again.");
    });
  }

  function rpc(name, args) {
    return db().rpc(name, args).then(function (result) {
      if (result.error) throw result.error;
      return result.data;
    });
  }

  /* Exchange a short-lived token, find the linked Instagram account, save everything. */
  function connect(appId, appSecret, shortToken, setMessage) {
    setMessage("Exchanging the token with Meta...");
    return graph("oauth/access_token", {
      grant_type: "fb_exchange_token",
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: shortToken
    }).then(function (exchange) {
      setMessage("Finding your Instagram account...");
      return graph("me/accounts", {
        fields: "name,instagram_business_account{id,username}",
        access_token: exchange.access_token
      }).then(function (pages) {
        var page = (pages.data || []).filter(function (p) { return p.instagram_business_account; })[0];
        if (!page) {
          throw new Error("No Instagram Business or Creator account is linked to a Facebook Page for this login. Link it in Meta Business Suite, then try again.");
        }
        return rpc("instagram_save_connection", {
          p_app_id: appId,
          p_app_secret: appSecret,
          p_access_token: exchange.access_token,
          p_expires_at: expiryFrom(exchange.expires_in),
          p_ig_user_id: page.instagram_business_account.id,
          p_ig_username: page.instagram_business_account.username || null,
          p_page_id: page.id
        });
      });
    });
  }

  /* Fetch the latest posts with the stored token and save them for the public page. */
  function syncNow(setMessage) {
    setMessage("Syncing posts...");
    return rpc("instagram_get_credentials").then(function (rows) {
      var c = rows && rows[0];
      if (!c || !c.access_token || !c.ig_user_id) throw new Error("Instagram is not connected yet. Connect it first.");
      return graph(c.ig_user_id + "/media", {
        fields: MEDIA_FIELDS,
        limit: "25",
        access_token: c.access_token
      }).then(function (body) {
        return rpc("instagram_save_media", { p_items: body.data || [] }).then(function (saved) {
          return rpc("instagram_record_sync", {
            p_ok: true, p_error: null, p_error_code: null, p_count: saved
          }).then(function () { return saved; });
        });
      });
    }).catch(function (err) {
      return rpc("instagram_record_sync", {
        p_ok: false,
        p_error: errorText(err, "Sync failed."),
        p_error_code: err && err.code ? Number(err.code) : null,
        p_count: 0
      }).catch(function () { /* status could not be saved; the error below is still shown */ })
        .then(function () { throw err; });
    });
  }

  /* Extends the stored token for another ~60 days. Works only while the current token is still valid. */
  function refreshToken(setMessage) {
    setMessage("Refreshing the token...");
    return rpc("instagram_get_credentials").then(function (rows) {
      var c = rows && rows[0];
      if (!c || !c.access_token) throw new Error("Connect Instagram first.");
      return graph("oauth/access_token", {
        grant_type: "fb_exchange_token",
        client_id: c.app_id,
        client_secret: c.app_secret,
        fb_exchange_token: c.access_token
      }).then(function (exchange) {
        return rpc("instagram_save_connection", {
          p_app_id: c.app_id,
          p_app_secret: c.app_secret,
          p_access_token: exchange.access_token,
          p_expires_at: expiryFrom(exchange.expires_in),
          p_ig_user_id: c.ig_user_id,
          p_ig_username: c.ig_username,
          p_page_id: c.page_id
        });
      });
    });
  }

  function loadStatus(table) {
    return db().from("instagram_sync_status").select("*").eq("id", 1).maybeSingle().then(function (result) {
      if (result.error) throw result.error;
      var s = result.data || {};
      var rows = [
        ["Instagram username", s.ig_username ? "@" + s.ig_username : "Not connected"],
        ["Instagram account ID", s.ig_user_id || "-"],
        ["Facebook Page ID", s.page_id || "-"],
        ["Token status", s.token_status || "unknown"],
        ["Token expires", fmt(s.token_expires_at)],
        ["Last successful sync", fmt(s.last_success_at)],
        ["Last attempt", fmt(s.last_attempt_at)],
        ["Posts stored", String(s.posts_stored || 0)],
        ["Last error", s.last_error ? (s.last_error_code ? "Code " + s.last_error_code + ": " : "") + s.last_error : "None"]
      ];
      table.textContent = "";
      var body = el("tbody");
      rows.forEach(function (pair) {
        var tr = el("tr");
        tr.appendChild(el("th", null, pair[0]));
        tr.appendChild(el("td", null, pair[1]));
        body.appendChild(tr);
      });
      table.appendChild(body);
      return s;
    });
  }

  function field(labelText, type, name, placeholder) {
    var label = el("label", null, labelText);
    var input = el("input");
    input.type = type;
    input.name = name;
    input.required = true;
    input.autocomplete = "off";
    if (placeholder) input.placeholder = placeholder;
    label.appendChild(input);
    return label;
  }

  function render(content) {
    content.textContent = "";
    var wrap = el("div", "ig-panel");
    content.appendChild(wrap);

    wrap.appendChild(el("h2", null, "Instagram"));
    wrap.appendChild(el("p", "form-note",
      "Connect your Instagram account here. The App Secret and access token are saved in the database and are never shown on the public website."));

    var msg = el("div", "admin-msg");
    wrap.appendChild(msg);
    var setMessage = function (text, kind) {
      msg.className = "admin-msg" + (kind ? " " + kind : "");
      msg.textContent = text;
    };

    wrap.appendChild(el("h3", null, "Connected account"));
    var table = el("table");
    wrap.appendChild(table);

    var actions = el("div");
    actions.style.margin = "16px 0";
    var syncBtn = el("button", "btn btn-green", "Sync now");
    var refreshBtn = el("button", "mini", "Refresh token");
    var disconnectBtn = el("button", "mini", "Disconnect");
    [syncBtn, refreshBtn, disconnectBtn].forEach(function (b) { b.type = "button"; b.style.marginRight = "10px"; actions.appendChild(b); });
    wrap.appendChild(actions);

    function busy(on) { [syncBtn, refreshBtn, disconnectBtn].forEach(function (b) { b.disabled = on; }); }
    function run(job, done) {
      busy(true);
      job().then(function (result) {
        return loadStatus(table).then(function () { busy(false); if (done) done(result); });
      }).catch(function (err) {
        busy(false);
        setMessage(errorText(err, "Something went wrong."), "err");
        loadStatus(table).catch(function () {});
      });
    }

    syncBtn.addEventListener("click", function () {
      run(function () { return syncNow(setMessage); }, function (count) {
        setMessage("Sync complete. " + count + " post(s) are stored and shown on the Instagram page.", "ok");
      });
    });
    refreshBtn.addEventListener("click", function () {
      run(function () { return refreshToken(setMessage); }, function () {
        setMessage("Token refreshed. It is valid for about 60 more days.", "ok");
      });
    });
    disconnectBtn.addEventListener("click", function () {
      if (!window.confirm("Disconnect Instagram? The stored token and secret are deleted and the Instagram page will be cleared.")) return;
      run(function () { return rpc("instagram_disconnect"); }, function () {
        setMessage("Instagram is disconnected.", "ok");
      });
    });

    wrap.appendChild(el("h3", null, "Connect or change the account"));
    wrap.appendChild(el("p", "form-note",
      "1. At developers.facebook.com, open your app and copy the App ID and App Secret (App settings > Basic). " +
      "2. In Graph API Explorer, pick your app, add the permissions instagram_basic, pages_show_list and pages_read_engagement, and click Generate Access Token. " +
      "3. Paste the three values below and press Connect. Your Instagram account must be Business or Creator and linked to a Facebook Page."));

    var form = el("form", "admin-form");
    form.appendChild(field("Meta App ID", "text", "app_id"));
    form.appendChild(field("Meta App Secret", "password", "app_secret"));
    form.appendChild(field("Access token from Graph API Explorer", "password", "short_token"));
    var submit = el("button", "btn btn-gold", "Connect Instagram");
    submit.type = "submit";
    submit.style.marginTop = "14px";
    form.appendChild(submit);
    wrap.appendChild(form);

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var appId = form.elements.namedItem("app_id").value.trim();
      var appSecret = form.elements.namedItem("app_secret").value.trim();
      var shortToken = form.elements.namedItem("short_token").value.trim();
      if (!/^[0-9]{5,30}$/.test(appId)) { setMessage("The Meta App ID should be numbers only.", "err"); return; }
      if (appSecret.length < 10 || shortToken.length < 20) { setMessage("Check the App Secret and the access token.", "err"); return; }
      submit.disabled = true;
      connect(appId, appSecret, shortToken, setMessage)
        .then(function () { return syncNow(setMessage); })
        .then(function (count) {
          form.elements.namedItem("app_secret").value = "";
          form.elements.namedItem("short_token").value = "";
          setMessage("Connected. " + count + " post(s) synced.", "ok");
        })
        .catch(function (err) { setMessage(errorText(err, "Connection failed."), "err"); })
        .then(function () { submit.disabled = false; return loadStatus(table); })
        .catch(function () {});
    });

    loadStatus(table).catch(function (err) { setMessage(errorText(err, "Could not load the Instagram status."), "err"); });
  }

  /* admin.js draws the old status-only page inside #content. Replace it with this panel. */
  var content = document.getElementById("content");
  if (!content || !db()) return;
  var replacing = false;
  new MutationObserver(function () {
    if (replacing) return;
    var heading = content.querySelector("h2");
    if (heading && heading.textContent === "Instagram synchronisation") {
      replacing = true;
      render(content);
      replacing = false;
    }
  }).observe(content, { childList: true });
})();
