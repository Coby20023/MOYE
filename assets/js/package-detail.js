(function () {
  "use strict";
  var params = new URLSearchParams(window.location.search);
  var id = params.get("id") || "";
  var container = document.getElementById("package-detail");

  function text(tag, className, value) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (value) node.textContent = value;
    return node;
  }

  function load() {
    var client = window.moyendaSupabase;
    var setting = Promise.resolve();
    if (client) {
      setting = client.from("site_settings").select("value").eq("key", "show_public_prices").maybeSingle()
        .then(function (setting) {
          if (!setting.error) window.MOYENDA_SHOW_PRICES =
            !setting.data || String(setting.data.value).toLowerCase() !== "false";
        });
    } else {
      window.MOYENDA_SHOW_PRICES = true;
    }
    setting.catch(function () { window.MOYENDA_SHOW_PRICES = true; }).then(fetchPackage);
  }

  function fetchPackage() {
    var client = window.moyendaSupabase;
    if (!client || !/^[0-9a-f-]{36}$/i.test(id)) {
      container.textContent = "";
      container.appendChild(text("p", "ig-notice", "This package could not be found."));
      return;
    }
    client.from("packages").select("*").eq("id", id).eq("status", "published").maybeSingle()
      .then(function (result) {
        if (result.error) throw result.error;
        if (!result.data) throw new Error("Package not found");
        var item = result.data;
        container.textContent = "";
        document.title = item.title + " | Moyenda Tour Guide";
        var grid = text("div", "grid-2");
        var picture = (window.moyendaResolveImage && window.moyendaResolveImage(item)) || "";
        if (picture) {
          var image = document.createElement("img");
          image.src = picture;
          image.alt = item.title;
          image.className = "card-img";
          image.style.cssText = "border-radius:16px;aspect-ratio:4/3;object-fit:cover";
          grid.appendChild(image);
        }
        var body = document.createElement("div");
        body.appendChild(text("span", "eyebrow", "Tour Package"));
        body.appendChild(text("h1", null, item.title));
        if (item.duration) body.appendChild(text("span", "tag", item.duration));
        if (item.summary) body.appendChild(text("p", "lead", item.summary));
        if (item.description) body.appendChild(text("p", null, item.description));
        if (Array.isArray(item.activities) && item.activities.length) body.appendChild(text("p", null, "Activities: " + item.activities.join(", ")));
        if (item.includes) body.appendChild(text("p", null, "Includes: " + item.includes));
        if (window.MOYENDA_SHOW_PRICES !== false && item.show_price !== false && item.price_text) {
          body.appendChild(text("p", null, "Price: " + item.price_text));
        } else if (!item.price_text) {
          body.appendChild(text("p", "form-note", "Price on request"));
        }
        var hiddenPrices = window.MOYENDA_SHOW_PRICES === false || item.show_price === false;
        var link = text("a", "btn " + (hiddenPrices ? "btn-gold" : "btn-green"),
          hiddenPrices ? "Request a Quote" : "Enquire About This Package");
        link.href = "contact.html?quote=1&type=package&id=" + encodeURIComponent(item.id) +
          "&item=" + encodeURIComponent(item.title);
        body.appendChild(link);
        grid.appendChild(body);
        container.appendChild(grid);
      })
      .catch(function () {
        container.textContent = "";
        container.appendChild(text("p", "ig-notice", "This package is unavailable or could not be loaded."));
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", load);
  else load();
})();
