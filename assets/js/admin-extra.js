/* Moyenda admin enhancements: section search, CSV export and refresh.
   This file extends the existing admin.js interface; it does not access or change the database. */
(function () {
  "use strict";

  function addEnhancements() {
    var api = window.moyendaAdmin;
    if (!api || !Array.isArray(api.TABS) || api.__extrasInstalled) return false;
    api.__extrasInstalled = true;

    api.TABS.forEach(function (tab) {
      if (!tab || typeof tab.render !== "function" || tab.__extrasWrapped) return;
      if (tab.id === "overview" || tab.id === "visitors") return; /* dashboards have their own layout */
      tab.__extrasWrapped = true;
      var originalRender = tab.render;

      tab.render = function (content) {
        var result = originalRender.apply(this, arguments);

        return Promise.resolve(result).then(function (value) {
          if (!content || !content.querySelector ||
              content.querySelector(".moyenda-extra-toolbar")) return value;

          if (!content.querySelector("table") &&
              !content.querySelector(".stat-grid")) return value;

          var toolbar = document.createElement("div");
          toolbar.className = "moyenda-extra-toolbar";
          toolbar.style.cssText =
            "display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:12px 0 16px;padding:12px;border:1px solid var(--line,#ddd);border-radius:12px;background:var(--surface,#fff)";

          var search = document.createElement("input");
          search.type = "search";
          search.placeholder = "Search this section...";
          search.setAttribute("aria-label", "Search this section");
          search.style.cssText =
            "flex:1;min-width:180px;max-width:420px;padding:10px 12px;border:1px solid var(--line,#ccc);border-radius:8px;font:inherit";

          var count = document.createElement("span");
          count.className = "moyenda-search-count";
          count.style.cssText = "font-size:13px;color:var(--muted,#666)";

          var exportButton = document.createElement("button");
          exportButton.type = "button";
          exportButton.textContent = "Export CSV";
          exportButton.className = "mini";

          var refreshButton = document.createElement("button");
          refreshButton.type = "button";
          refreshButton.textContent = "Refresh section";
          refreshButton.className = "mini";

          toolbar.appendChild(search);
          toolbar.appendChild(count);

          if (content.querySelector("table")) {
            toolbar.appendChild(exportButton);
          }

          toolbar.appendChild(refreshButton);

          var firstHeading = content.querySelector("h2");

          if (firstHeading && firstHeading.parentNode) {
            firstHeading.parentNode.insertBefore(
              toolbar,
              firstHeading.nextSibling
            );
          } else {
            content.insertBefore(toolbar, content.firstChild);
          }

          function getRows() {
            return Array.prototype.slice.call(
              content.querySelectorAll("table tbody tr")
            );
          }

          function updateSearch() {
            var rows = getRows();
            var term = search.value.trim().toLocaleLowerCase();
            var shown = 0;

            rows.forEach(function (row) {
              var matches =
                !term ||
                (row.textContent || "")
                  .toLocaleLowerCase()
                  .indexOf(term) !== -1;

              row.hidden = !matches;

              if (matches) shown++;
            });

            count.textContent = rows.length
              ? shown + " of " + rows.length + " rows"
              : "No rows";
          }

          search.addEventListener("input", updateSearch);
          updateSearch();

          exportButton.addEventListener("click", function () {
            var table = content.querySelector("table");
            if (!table) return;

            var lines = [];

            Array.prototype.slice.call(
              table.querySelectorAll("tr")
            ).forEach(function (row) {
              var cells = Array.prototype.slice.call(row.children);

              var values = cells.map(function (cell) {
                if (cell.querySelector("button")) {
                  var clone = cell.cloneNode(true);

                  clone.querySelectorAll(
                    "button,input,select,textarea"
                  ).forEach(function (node) {
                    node.remove();
                  });

                  return clone.textContent.trim();
                }

                var control = cell.querySelector(
                  "input,select,textarea"
                );

                return control
                  ? control.value || ""
                  : (cell.textContent || "").trim();
              });

              lines.push(
                values.map(function (value) {
                  return '"' +
                    String(value)
                      .replace(/"/g, '""')
                      .replace(/\r?\n/g, " ") +
                    '"';
                }).join(",")
              );
            });

            var blob = new Blob(
              ["\uFEFF" + lines.join("\r\n")],
              { type: "text/csv;charset=utf-8;" }
            );

            var url = URL.createObjectURL(blob);
            var link = document.createElement("a");

            link.href = url;
            link.download =
              "moyenda-" +
              String(tab.id || "section").replace(
                /[^a-z0-9_-]/gi,
                "-"
              ) +
              ".csv";

            document.body.appendChild(link);
            link.click();
            link.remove();

            URL.revokeObjectURL(url);
          });

          refreshButton.addEventListener("click", function () {
            refreshButton.disabled = true;
            refreshButton.textContent = "Refreshing...";

            if (typeof api.showTab === "function") {
              api.showTab(tab.id);
            }

            window.setTimeout(function () {
              refreshButton.disabled = false;
              refreshButton.textContent = "Refresh section";
            }, 900);
          });

          return value;
        });
      };
    });

    return true;
  }

  if (!addEnhancements()) {
    window.setTimeout(addEnhancements, 0);
  }
})();
