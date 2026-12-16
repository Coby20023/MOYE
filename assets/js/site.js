/* Public-site features backed by Supabase: editable settings, tour guides, Rate Us / reviews,
   destination details and the dynamic destination list in the booking form.
   All database text is inserted with textContent (never as HTML). */
(function () {
  "use strict";

  var client = window.moyendaSupabase;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function safeImg(url) { return window.moyendaSafeImageUrl && window.moyendaSafeImageUrl(url) ? url : ""; }
  function httpsUrl(v) { return typeof v === "string" && /^https:\/\/[^\s"'<>]+$/i.test(v); }
  function fmtDate(iso) {
    var d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }
  function starText(n) {
    n = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
    return "\u2605\u2605\u2605\u2605\u2605".slice(0, n) + "\u2606\u2606\u2606\u2606\u2606".slice(0, 5 - n);
  }

  /* ---------------- Editable settings: logo, social links, footer, contact, accent colour ---------------- */
  /* Founder profile on the About page: name, title, photo and biography from Business settings. */
  function applyFounder(s) {
    var name = String(s.founder_name || "").trim();
    var title = String(s.founder_title || "").trim();
    if (name) {
      Array.prototype.forEach.call(document.querySelectorAll("[data-founder-name]"), function (e) { e.textContent = name; });
    }
    if (name || title) {
      var caption = [name, title].filter(Boolean).join(" \u00B7 ");
      Array.prototype.forEach.call(document.querySelectorAll("[data-founder-caption]"), function (e) { e.textContent = caption; });
    }
    var photo = safeImg(s.founder_photo_url);
    if (photo) {
      Array.prototype.forEach.call(document.querySelectorAll("[data-founder-photo]"), function (img) {
        img.src = photo;
        if (name) img.alt = name + (title ? ", " + title : "");
      });
    }
    var box = document.querySelector("[data-founder-bio]");
    if (box && s.founder_bio) {
      box.textContent = "";
      String(s.founder_bio).split(/\n\s*\n/).forEach(function (para) {
        para = para.trim();
        if (!para) return;
        var p = document.createElement("p");
        p.style.marginTop = "16px";
        p.textContent = para;
        box.appendChild(p);
      });
    }
  }

  function applySettings() {
    return client.from("site_settings").select("key,value").then(function (result) {
      if (result.error) throw result.error;
      var s = {};
      (result.data || []).forEach(function (row) { if (String(row.key).indexOf("bg_") !== 0 && row.value) s[row.key] = row.value; });

      var logo = safeImg(s.logo_url);
      if (logo) {
        Array.prototype.forEach.call(document.querySelectorAll('img[src$="moyenda-logo.jpg"]'), function (img) { img.src = logo; });
      }
      applyFounder(s);
      var hero = safeImg(s.home_hero_url);
      var heroImg = document.querySelector(".hero img.bg");
      if (hero && heroImg) heroImg.src = hero;

      var socials = { instagram: s.instagram_url, facebook: s.facebook_url, x: s.x_url };
      Object.keys(socials).forEach(function (name) {
        if (!httpsUrl(socials[name])) return;
        var re = name === "x" ? /^X:/i : new RegExp("^" + name, "i");
        Array.prototype.forEach.call(document.querySelectorAll(".socials a"), function (a) {
          if (re.test(a.getAttribute("aria-label") || "")) a.href = socials[name];
        });
      });
      if (/^\d{7,15}$/.test(s.whatsapp_number || "")) {
        Array.prototype.forEach.call(document.querySelectorAll('a[href^="https://wa.me/"]'), function (a) {
          a.href = "https://wa.me/" + s.whatsapp_number;
        });
      }
      if (s.business_email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.business_email)) {
        Array.prototype.forEach.call(document.querySelectorAll('footer a[href^="mailto:"]'), function (a) {
          a.href = "mailto:" + s.business_email; a.textContent = s.business_email;
        });
      }
      if (s.business_phone && /^[+\d][\d\s()+-]{5,}$/.test(s.business_phone)) {
        Array.prototype.forEach.call(document.querySelectorAll('footer a[href^="tel:"]'), function (a) {
          a.href = "tel:" + s.business_phone.replace(/[^\d+]/g, ""); a.textContent = s.business_phone;
        });
      }
      if (s.footer_text) {
        var blurb = document.querySelector("footer .footer-grid > div:first-child > p");
        if (blurb) blurb.textContent = s.footer_text;
      }
      if (/^#[0-9a-f]{6}$/i.test(s.accent_color || "")) document.documentElement.style.setProperty("--accent", s.accent_color);
    });
  }

  /* ---------------- Tour guides ---------------- */
  function renderGuides(container) {
    return client.from("public_tour_guides").select("*").order("sort_order", { ascending: true }).then(function (result) {
      if (result.error) throw result.error;
      container.textContent = "";
      if (!result.data || !result.data.length) {
        container.appendChild(el("p", "form-note center", "Our guide profiles will appear here soon."));
        return;
      }
      var grid = el("div", "grid-3");
      result.data.forEach(function (g) {
        var card = el("article", "card guide-card");
        var pic = safeImg(g.photo_url);
        if (pic) {
          var img = el("img", "card-img"); img.src = pic; img.alt = "Portrait of " + g.full_name; img.loading = "lazy"; img.decoding = "async";
          card.appendChild(img);
        }
        var body = el("div", "card-body");
        body.appendChild(el("h3", null, g.full_name));
        body.appendChild(el("span", "tag", g.availability === "available" ? "Available" : "Currently unavailable"));
        if (g.bio) body.appendChild(el("p", null, g.bio));
        if (g.experience) body.appendChild(el("p", "form-note", "Experience: " + g.experience));
        var skills = [].concat(g.specialisations || []);
        if (skills.length) { var row = el("div"); skills.forEach(function (t) { row.appendChild(el("span", "tag", t)); }); body.appendChild(row); }
        if ((g.languages || []).length) body.appendChild(el("p", "form-note", "Languages: " + g.languages.join(", ")));
        if (g.public_contact) body.appendChild(el("p", "form-note", g.public_contact));
        card.appendChild(body);
        grid.appendChild(card);
      });
      container.appendChild(grid);
    });
  }

  /* ---------------- Rate Us + approved reviews ---------------- */
  function mountRateUs(root) {
    root.textContent = "";
    var summary = el("div", "rate-summary");
    summary.setAttribute("aria-live", "polite");
    var list = el("div", "grid-3 rate-list");
    var formWrap = el("div", "rate-form-wrap");
    root.appendChild(summary); root.appendChild(list); root.appendChild(formWrap);

    function loadStats() {
      return client.rpc("review_stats").then(function (r) {
        if (r.error) throw r.error;
        var row = Array.isArray(r.data) ? r.data[0] : r.data;
        summary.textContent = "";
        if (!row || !Number(row.total)) { summary.appendChild(el("p", "form-note center", "No reviews yet. Be the first to rate us!")); return; }
        var big = el("div", "rate-big");
        big.appendChild(el("strong", null, Number(row.average).toFixed(1)));
        var s = el("span", "rate-stars", starText(row.average)); s.setAttribute("aria-hidden", "true");
        big.appendChild(s);
        big.appendChild(el("span", null, "average from " + row.total + " review" + (Number(row.total) === 1 ? "" : "s")));
        big.setAttribute("aria-label", "Average rating " + Number(row.average).toFixed(1) + " out of 5 from " + row.total + " reviews");
        summary.appendChild(big);
      });
    }
    function loadList() {
      return client.from("reviews").select("rating,title,body,reviewer_name,created_at,featured")
        .eq("status", "approved").order("featured", { ascending: false }).order("created_at", { ascending: false }).limit(12)
        .then(function (r) {
          if (r.error) throw r.error;
          list.textContent = "";
          (r.data || []).forEach(function (rv) {
            var card = el("article", "card review-card");
            var body = el("div", "card-body");
            var top = el("div", "review-top");
            var st = el("span", "rate-stars", starText(rv.rating)); st.setAttribute("role", "img"); st.setAttribute("aria-label", rv.rating + " out of 5 stars");
            top.appendChild(st);
            if (rv.featured) top.appendChild(el("span", "tag", "Featured"));
            body.appendChild(top);
            if (rv.title) body.appendChild(el("h3", null, rv.title));
            if (rv.body) body.appendChild(el("p", null, rv.body));
            body.appendChild(el("p", "form-note", (rv.reviewer_name || "Guest") + (rv.created_at ? " \u00B7 " + fmtDate(rv.created_at) : "")));
            card.appendChild(body);
            list.appendChild(card);
          });
        });
    }
    function refresh() {
      return Promise.all([loadStats(), loadList()]).catch(function (error) {
        console.error("Could not load reviews", error);
        summary.textContent = "";
        summary.appendChild(el("p", "form-note center", "Reviews could not be loaded right now."));
      });
    }

    /* The form */
    var form = el("form", "form rate-form");
    form.setAttribute("novalidate", "");
    form.appendChild(el("h3", null, "Rate your experience"));
    var hp = el("p"); hp.style.display = "none";
    var hpInput = el("input"); hpInput.name = "website"; hpInput.tabIndex = -1; hpInput.autocomplete = "off";
    hp.appendChild(hpInput); form.appendChild(hp);

    var fieldset = el("fieldset", "rate-stars-input");
    fieldset.appendChild(el("legend", null, "Your rating *"));
    var picked = 0;
    var starButtons = [];
    function paint(n) { starButtons.forEach(function (b, i) { b.classList.toggle("on", i < n); b.setAttribute("aria-checked", String(i + 1 === picked)); }); }
    for (var i = 1; i <= 5; i++) {
      (function (value) {
        var b = el("button", "star-btn", "\u2605");
        b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", "false");
        b.setAttribute("aria-label", value + " star" + (value === 1 ? "" : "s"));
        b.addEventListener("click", function () { picked = value; paint(value); });
        b.addEventListener("mouseenter", function () { paint(value); });
        b.addEventListener("mouseleave", function () { paint(picked); });
        b.addEventListener("focus", function () { paint(Math.max(picked, value)); });
        starButtons.push(b); fieldset.appendChild(b);
      })(i);
    }
    fieldset.setAttribute("role", "radiogroup");
    form.appendChild(fieldset);

    function field(labelText, node) {
      var l = el("label"); l.appendChild(document.createTextNode(labelText)); l.appendChild(node);
      var err = el("span", "error"); l.appendChild(err); form.appendChild(l); return err;
    }
    var name = el("input"); name.type = "text"; name.name = "reviewer_name"; name.maxLength = 80; name.autocomplete = "name";
    var nameErr = field("Your name *", name);
    var title = el("input"); title.type = "text"; title.name = "title"; title.maxLength = 160;
    field("Review title (optional)", title);
    var text = el("textarea"); text.name = "body"; text.maxLength = 2000; text.rows = 4;
    var textErr = field("Your review *", text);

    var notice = el("div", "notice"); notice.setAttribute("role", "status"); notice.setAttribute("aria-live", "polite");
    var submit = el("button", "btn btn-green", "Submit rating"); submit.type = "submit";
    form.appendChild(submit); form.appendChild(notice);
    formWrap.appendChild(form);
    var opened = Date.now();

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      nameErr.textContent = ""; textErr.textContent = "";
      notice.className = "notice show";
      if (hpInput.value) { notice.textContent = "This review could not be submitted."; return; }
      var n = name.value.trim(), b = text.value.trim();
      var bad = false;
      if (!picked) { notice.textContent = "Please choose a star rating from 1 to 5."; bad = true; }
      if (n.length < 2) { nameErr.textContent = "Please enter your name (at least 2 characters)."; bad = true; }
      if (b.length < 5) { textErr.textContent = "Please write a short review (at least 5 characters)."; bad = true; }
      if (bad) { if (picked) notice.textContent = "Please fix the highlighted fields."; return; }
      if (Date.now() - opened < 3000) { notice.textContent = "Please take a moment to finish your review, then submit again."; return; }
      var last = 0;
      try { last = Number(sessionStorage.getItem("moyendaReviewAt") || 0); } catch (e) { last = 0; }
      if (Date.now() - last < 60000) { notice.textContent = "You have just submitted a review. Please wait a minute before sending another."; return; }

      submit.disabled = true; notice.textContent = "Submitting your review\u2026";
      client.from("reviews").insert({ reviewer_name: n, rating: picked, title: title.value.trim() || null, body: b })
        .then(function (r) {
          if (r.error) throw r.error;
          try { sessionStorage.setItem("moyendaReviewAt", String(Date.now())); } catch (e) { /* storage unavailable: server-side throttle still applies */ }
          form.reset(); picked = 0; paint(0); opened = Date.now();
          notice.className = "notice show ok";
          notice.textContent = "Thank you! Your review was received and will appear once our team has approved it.";
        })
        .catch(function (error) {
          notice.className = "notice show";
          notice.textContent = "Your review could not be submitted. " + (error && error.message ? error.message : "Please try again.");
        })
        .then(function () { submit.disabled = false; });
    });

    return refresh();
  }

  /* ---------------- Destination details dialog ---------------- */
  function openDestination(slug) {
    return client.from("destinations").select("name,slug,location,category,tags,summary,description,card_image_url,featured_image_url,gallery_urls,image_path")
      .eq("status", "published").eq("slug", slug).maybeSingle().then(function (r) {
        if (r.error) throw r.error;
        if (!r.data) return;
        var d = r.data;
        var previous = document.activeElement;
        var overlay = el("div", "dest-modal");
        overlay.setAttribute("role", "dialog"); overlay.setAttribute("aria-modal", "true"); overlay.setAttribute("aria-label", d.name);
        var box = el("div", "dest-modal-box");
        var close = el("button", "dest-modal-close", "\u00D7"); close.type = "button"; close.setAttribute("aria-label", "Close");
        box.appendChild(close);
        var main = safeImg(d.featured_image_url) || safeImg(d.card_image_url) || (/^assets\/images\//.test(d.image_path || "") ? d.image_path : "");
        if (main) { var im = el("img", "dest-modal-img"); im.src = main; im.alt = d.name; box.appendChild(im); }
        var body = el("div", "dest-modal-body");
        body.appendChild(el("h2", null, d.name));
        var meta = [d.location, d.category].concat(d.tags || []).filter(Boolean);
        if (meta.length) { var row = el("div"); meta.forEach(function (t) { row.appendChild(el("span", "tag", t)); }); body.appendChild(row); }
        if (d.summary) body.appendChild(el("p", "lead", d.summary));
        if (d.description) body.appendChild(el("p", null, d.description));
        var extra = (d.gallery_urls || []).filter(safeImg);
        if (extra.length) {
          var g = el("div", "dest-modal-gallery");
          extra.forEach(function (u) { var x = el("img"); x.src = u; x.alt = d.name + " photo"; x.loading = "lazy"; g.appendChild(x); });
          body.appendChild(g);
        }
        var book = el("a", "btn btn-gold", "Plan a trip here"); book.href = "contact.html?destination=" + encodeURIComponent(d.name);
        body.appendChild(book);
        box.appendChild(body); overlay.appendChild(box); document.body.appendChild(overlay);
        document.body.style.overflow = "hidden";
        function shut() {
          overlay.remove(); document.body.style.overflow = "";
          document.removeEventListener("keydown", onKey);
          if (history.replaceState && /[?&]d=/.test(location.search)) history.replaceState(null, "", location.pathname);
          if (previous && previous.focus) previous.focus();
        }
        function onKey(e) { if (e.key === "Escape") shut(); }
        close.addEventListener("click", shut);
        overlay.addEventListener("click", function (e) { if (e.target === overlay) shut(); });
        document.addEventListener("keydown", onKey);
        close.focus();
      });
  }

  /* Booking form: destination choices come from the database when destinations are published. */
  function fillBookingDestinations() {
    var select = document.querySelector('#booking-form select[name="destination"]');
    if (!select) return Promise.resolve();
    return client.from("destinations").select("name").eq("status", "published").order("sort_order", { ascending: true }).then(function (r) {
      if (r.error || !r.data || !r.data.length) return;
      var keep = Array.prototype.filter.call(select.options, function (o) { return o.value === "" || /other|not sure/i.test(o.textContent); });
      var first = keep.filter(function (o) { return o.value === ""; })[0];
      var last = keep.filter(function (o) { return o.value !== ""; })[0];
      select.textContent = "";
      if (first) select.appendChild(first);
      r.data.forEach(function (d) { var o = el("option", null, d.name); o.value = d.name; select.appendChild(o); });
      if (last) select.appendChild(last);
      var wanted = new URLSearchParams(location.search).get("destination");
      if (wanted) Array.prototype.forEach.call(select.options, function (o) { if (o.value === wanted) select.value = wanted; });
    });
  }

  /* Activities page: published activities from the admin replace the default cards. */
  function activityBlock(row, index) {
    var block = el("div", "activity" + (index % 2 ? " reverse" : ""));
    var src = (window.moyendaResolveImage ? window.moyendaResolveImage(row) : "") || safeImg(row.featured_image_url);
    if (src) {
      var img = el("img", "activity-img");
      img.src = src; img.alt = row.name || ""; img.loading = "lazy";
      block.appendChild(img);
    }
    var body = el("div");
    body.appendChild(el("span", "eyebrow", "Activity " + (index + 1)));
    body.appendChild(el("h2", null, row.name || ""));
    if (row.summary) body.appendChild(el("p", null, row.summary));
    else if (row.description) body.appendChild(el("p", null, row.description));
    if (Array.isArray(row.tags) && row.tags.length) {
      var tags = el("div", "destinations");
      row.tags.forEach(function (tag) { tags.appendChild(el("span", "tag", tag)); });
      body.appendChild(tags);
    }
    var cta = el("a", "btn btn-green", "Enquire About This Tour");
    cta.href = "contact.html?activity=" + encodeURIComponent(row.name || "");
    body.appendChild(cta);
    block.appendChild(body);
    return block;
  }

  function applyActivities() {
    var old = Array.prototype.slice.call(document.querySelectorAll(".activity, [data-activities-loading]"));
    var loading = document.querySelector("[data-activities-loading]");
    if (!client) {
      if (loading) loading.textContent = "Activities are unavailable right now.";
      return Promise.resolve();
    }
    if (!old.length) return Promise.resolve();
    return client.from("activities")
      .select("name,slug,category,summary,description,tags,card_image_url,featured_image_url,image_url,image_path,sort_order,featured")
      .eq("status", "published").order("sort_order", { ascending: true })
      .then(function (result) {
        if (result.error) throw result.error;
        var rows = result.data || [];
        if (!rows.length) {
          if (loading) loading.textContent = "Activities will be published here soon.";
          return;
        }
        var holder = el("div");
        holder.setAttribute("data-activities-list", "");
        rows.forEach(function (row, i) { holder.appendChild(activityBlock(row, i)); });
        old[0].parentNode.insertBefore(holder, old[0]);
        old.forEach(function (node) { if (node.parentNode) node.parentNode.removeChild(node); });
      });
  }

  function start() {
    applyActivities().catch(function (e) {
      console.warn("Activities not applied:", e && e.message);
      var loading = document.querySelector("[data-activities-loading]");
      if (loading) loading.textContent = "Activities are unavailable right now.";
    });
    if (!client) return;
    applySettings().catch(function (e) { console.warn("Settings not applied:", e && e.message); });
    var guides = document.querySelector("[data-guides]");
    if (guides) renderGuides(guides).catch(function (e) {
      console.error("Guides failed", e); guides.textContent = ""; guides.appendChild(el("p", "form-note center", "Guide profiles could not be loaded right now."));
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-rate-us]"), function (root) { mountRateUs(root); });
    fillBookingDestinations().catch(function (e) { console.warn("Destination list not loaded:", e && e.message); });

    if (document.querySelector('[data-home-list="destinations"]') || /destinations\.html$/.test(location.pathname)) {
      document.addEventListener("click", function (event) {
        var a = event.target.closest && event.target.closest("a[data-dest]");
        if (!a) return;
        event.preventDefault();
        openDestination(a.getAttribute("data-dest")).catch(function (e) { console.error(e); });
      });
      var wanted = new URLSearchParams(location.search).get("d");
      if (wanted && /^[a-z0-9-]{3,120}$/.test(wanted)) openDestination(wanted).catch(function (e) { console.error(e); });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
