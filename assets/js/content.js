/* Renders published Supabase content. Uses textContent only (no HTML from the database).
   Empty and error states say so plainly. Nothing is invented on the client. */
(function () {
  "use strict";

  var showPrices = true;
  function loadPriceSetting() {
    var client = window.moyendaSupabase;
    if (!client) return Promise.resolve();
    return client.from("site_settings").select("value").eq("key", "show_public_prices").maybeSingle()
      .then(function (result) {
        if (!result.error) showPrices = !result.data || String(result.data.value).toLowerCase() !== "false";
      });
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null && text !== "") n.textContent = text;
    return n;
  }

  function notice(title, body) {
    var box = el("div", "ig-notice");
    box.setAttribute("role", "status");
    box.appendChild(el("strong", null, title));
    box.appendChild(el("span", null, body));
    return box;
  }

  function fmt(iso) {
    var d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  }

  function localImage(container, path, alt) {
    if (typeof path !== "string" ||
        !/^assets\/images\/[A-Za-z0-9][A-Za-z0-9._-]{0,180}\.(?:avif|gif|jpe?g|png|svg|webp)$/i.test(path) ||
        path.indexOf("..") !== -1) return;
    var image = el("img", "card-img");
    image.src = path;
    image.alt = alt || "";
    image.loading = "lazy";
    image.decoding = "async";
    container.appendChild(image);
  }

  function emptyState(container, what) {
    container.textContent = "";
    container.appendChild(notice(
      "Coming soon",
      what + " will be published here once the details have been confirmed with Moyenda Tour Guide. " +
      "For current information, please contact us."
    ));
    container.appendChild(el("p", "center", ""));
    var a = el("a", "btn btn-gold", "Contact Us");
    a.href = "contact.html";
    container.appendChild(a);
  }

  function errorState(container) {
    container.textContent = "";
    container.appendChild(notice("Temporarily unavailable", "This content could not be loaded. Please check back shortly."));
  }

  var destinationNames = {};

  function packageCard(p) {
    var card = el("article", "card reveal in");
    var pic = (window.moyendaResolveImage && window.moyendaResolveImage(p)) || "";
    if (pic) {
      var img = el("img", "card-img");
      img.src = pic; img.alt = p.title || ""; img.loading = "lazy"; img.decoding = "async";
      card.appendChild(img);
    }
    var body = el("div", "card-body");
    body.appendChild(el("h3", null, p.title));
    if (p.duration) body.appendChild(el("span", "tag", p.duration));
    if (p.destination_id && destinationNames[p.destination_id]) body.appendChild(el("span", "tag", destinationNames[p.destination_id]));
    if (p.summary) body.appendChild(el("p", null, p.summary));
    if (Array.isArray(p.activities) && p.activities.length) body.appendChild(el("p", "form-note", "Activities: " + p.activities.join(", ")));
    if (p.includes) body.appendChild(el("p", "form-note", "Includes: " + p.includes));
    if (showPrices && p.show_price !== false && p.price_text) body.appendChild(el("p", null, "Price: " + p.price_text));
    else if (!p.price_text) body.appendChild(el("p", "form-note", "Price on request"));
    var priceVisible = showPrices && p.show_price !== false;
    var btn = el("a", "btn btn-gold", priceVisible ? "Enquire About This Package" : "Request a Quote");
    btn.href = priceVisible ? "package-detail.html?id=" + encodeURIComponent(p.id) :
      "contact.html?quote=1&type=package&id=" + encodeURIComponent(p.id) + "&item=" + encodeURIComponent(p.title);
    body.appendChild(btn);
    card.appendChild(body);
    return card;
  }

  function accommodationCard(a) {
    var card = el("article", "card reveal in");
    var apic = (window.moyendaResolveImage && window.moyendaResolveImage(a)) || "";
    if (apic) {
      var aimg = el("img", "card-img");
      aimg.src = apic; aimg.alt = a.name || ""; aimg.loading = "lazy"; aimg.decoding = "async";
      card.appendChild(aimg);
    }
    var body = el("div", "card-body");
    body.appendChild(el("h3", null, a.name));
    if (a.location) body.appendChild(el("span", "tag", a.location));
    if (a.description) body.appendChild(el("p", null, a.description));
    if (showPrices && a.price_text) body.appendChild(el("p", null, "Price: " + a.price_text));
    if (a.contact_note) body.appendChild(el("p", "form-note", a.contact_note));
    var btn = el("a", "btn btn-" + (showPrices ? "green" : "gold"), showPrices ? "Ask About This Accommodation" : "Request a Quote");
    btn.href = "contact.html?quote=1&type=accommodation&id=" + encodeURIComponent(a.id) + "&item=" + encodeURIComponent(a.name);
    body.appendChild(btn);
    card.appendChild(body);
    return card;
  }

  function blogCard(p) {
    var card = el("article", "card reveal in");
    var imageUrl = (window.moyendaResolveImage && window.moyendaResolveImage(p)) || "";
    if (imageUrl) {
      var image = el("img", "card-img");
      image.src = imageUrl;
      image.alt = p.title || "";
      image.loading = "lazy";
      image.decoding = "async";
      card.appendChild(image);
    }
    var body = el("div", "card-body");
    if (p.published_at) body.appendChild(el("span", "tag", fmt(p.published_at)));
    body.appendChild(el("h3", null, p.title));
    if (p.author_name) body.appendChild(el("p", "form-note", "By " + p.author_name));
    if (p.excerpt) body.appendChild(el("p", null, p.excerpt));
    var a = el("a", "card-link", "Read article \u2192");
    a.href = "article.html?slug=" + encodeURIComponent(p.slug);
    body.appendChild(a);
    card.appendChild(body);
    return card;
  }

  function renderList(container, type, emptyLabel, build) {
    container.textContent = "";
    container.appendChild(el("p", "form-note", "Loading..."));
    var client = window.moyendaSupabase;
    if (!client) return errorState(container);
    var table = type === "blog" ? "blog_posts" : type;
    var query = client.from(table).select("*").eq("status", "published");
    query = type === "blog" ?
      query.order("published_at", { ascending: false }) :
      query.order("sort_order", { ascending: true });
    query.then(function (result) {
        container.textContent = "";
        if (result.error) throw result.error;
        if (!result.data || !result.data.length) return emptyState(container, emptyLabel);
        var lookup = type === "packages" ?
          client.from("destinations").select("id,name").eq("status", "published").then(function (d) {
            (d.data || []).forEach(function (row) { destinationNames[row.id] = row.name; });
          }, function () {}) : Promise.resolve();
        return lookup.then(function () {
          var grid = el("div", "grid-3");
          result.data.forEach(function (item) { grid.appendChild(build(item)); });
          container.appendChild(grid);
        });
      })
      .catch(function (error) {
        console.error("Could not load published " + type + " from Supabase.", error);
        errorState(container);
      });
  }

  function renderArticle(container) {
    var slug = new URLSearchParams(window.location.search).get("slug") || "";
    if (!/^[a-z0-9-]{3,120}$/.test(slug)) return emptyState(container, "This article");
    var client = window.moyendaSupabase;
    if (!client) return errorState(container);
    client.from("blog_posts").select("slug,title,excerpt,body,published_at,image_url,author_name")
      .eq("status", "published").eq("slug", slug).maybeSingle()
      .then(function (result) {
        container.textContent = "";
        if (result.error) throw result.error;
        if (!result.data) return emptyState(container, "This article");
        var item = result.data;
        document.title = item.title + " | Moyenda Tour Guide";
        container.appendChild(el("h1", null, item.title));
        if (item.published_at) container.appendChild(el("p", "form-note", fmt(item.published_at)));
        if (item.author_name) container.appendChild(el("p", "form-note", "By " + item.author_name));
        var imageUrl = (window.moyendaResolveImage && window.moyendaResolveImage(item)) || "";
        if (imageUrl) {
          var image = el("img", "card-img");
          image.src = imageUrl;
          image.alt = item.title || "";
          image.loading = "lazy";
          image.decoding = "async";
          image.style.margin = "24px 0";
          image.style.borderRadius = "16px";
          container.appendChild(image);
        }
        if (item.excerpt) container.appendChild(el("p", "lead", item.excerpt));
        (item.body || "").split(/\n{2,}/).forEach(function (para) {
          if (para.trim()) container.appendChild(el("p", null, para.trim()));
        });
      })
      .catch(function (error) {
        console.error("Could not load the published article from Supabase.", error);
        errorState(container);
      });
  }

  function start() {
    loadPriceSetting().catch(function () {}).then(function () {
      document.querySelectorAll("[data-content]").forEach(function (container) {
        var type = container.getAttribute("data-content");
        if (type === "packages") renderList(container, "packages", "Tour packages", packageCard);
        else if (type === "accommodation") renderList(container, "accommodation", "Accommodation listings", accommodationCard);
        else if (type === "blog") renderList(container, "blog", "Travel articles", blogCard);
        else if (type === "article") renderArticle(container);
      });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
