/* Moyenda image uploader: drag-and-drop / click-to-select, previews, validation, progress,
   replace/remove, multiple files. Uploads to the existing Supabase Storage bucket and returns public URLs.
   Nothing is deleted from Storage by this component: removing or replacing an image only changes
   which URL the database record points to, so an existing image is never lost by accident. */
(function () {
  "use strict";

  var ALLOWED = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };
  var MAX_BYTES = 5 * 1024 * 1024;   /* matches the bucket's file_size_limit */
  var MAX_EDGE = 2200;               /* larger photos are scaled down before upload (faster pages) */

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function niceSize(bytes) {
    return bytes > 1048576 ? (bytes / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB";
  }

  function safeName(name) {
    return String(name || "image").toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "").slice(0, 50) || "image";
  }

  function validate(file) {
    if (!file) return "No file selected.";
    if (!ALLOWED[file.type]) return "\u201C" + file.name + "\u201D is not supported. Use JPG, PNG, WebP or AVIF.";
    if (file.size > MAX_BYTES) return "\u201C" + file.name + "\u201D is " + niceSize(file.size) + ". The limit is 5 MB.";
    if (file.size === 0) return "\u201C" + file.name + "\u201D is empty.";
    return "";
  }

  /* Scale very large photos down. Returns the original file when scaling is not possible or not smaller. */
  function optimise(file) {
    if (file.type === "image/avif" || !window.createImageBitmap || !window.HTMLCanvasElement) return Promise.resolve(file);
    return window.createImageBitmap(file).then(function (bitmap) {
      var scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
      if (scale >= 1) { if (bitmap.close) bitmap.close(); return file; }
      var canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      if (bitmap.close) bitmap.close();
      return new Promise(function (resolve) {
        canvas.toBlob(function (blob) {
          resolve(blob && blob.size < file.size ? blob : file);
        }, file.type === "image/png" ? "image/png" : file.type, 0.86);
      });
    }).catch(function (error) {
      console.warn("Image optimisation skipped:", error);
      return file;
    });
  }

  /* options: client, bucket, folder, multiple, max, label, hint, value (url | url[]), onChange */
  function create(options) {
    var client = options.client;
    var multiple = Boolean(options.multiple);
    var maxFiles = options.max || (multiple ? 12 : 1);
    var existing = [];                 /* [{ url }] already saved */
    var pending = [];                  /* [{ file, preview, name, size }] chosen, not uploaded yet */
    var removed = [];                  /* urls the user removed (still recoverable until save) */
    var busy = false;

    var initial = options.value;
    if (typeof initial === "string" && initial) existing = [{ url: initial }];
    else if (Array.isArray(initial)) existing = initial.filter(Boolean).map(function (url) { return { url: url }; });

    var root = el("div", "uploader");
    var title = el("span", "uploader-label", options.label || "Image");
    root.appendChild(title);

    var zone = el("div", "uploader-zone");
    zone.tabIndex = 0;
    zone.setAttribute("role", "button");
    zone.setAttribute("aria-label", (options.label || "Image") + ": drop an image here or press Enter to choose");
    var zoneIcon = el("div", "uploader-icon", "\u2B06");
    zoneIcon.setAttribute("aria-hidden", "true");
    zone.appendChild(zoneIcon);
    zone.appendChild(el("strong", null, multiple ? "Drag images here or click to choose" : "Drag an image here or click to choose"));
    zone.appendChild(el("span", "uploader-hint", options.hint || "JPG, PNG or WebP \u00B7 max 5 MB" + (multiple ? " each \u00B7 up to " + maxFiles : "")));
    var input = el("input");
    input.type = "file";
    input.accept = "image/jpeg,image/png,image/webp,image/avif";
    input.multiple = multiple;
    input.hidden = true;
    zone.appendChild(input);
    root.appendChild(zone);

    var list = el("div", "uploader-list");
    root.appendChild(list);
    var bar = el("div", "uploader-progress");
    bar.hidden = true;
    var fill = el("div", "uploader-progress-fill");
    bar.appendChild(fill);
    root.appendChild(bar);
    var status = el("div", "uploader-status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    root.appendChild(status);

    function say(text, kind) {
      status.className = "uploader-status" + (kind ? " " + kind : "");
      status.textContent = text || "";
    }

    function changed() { render(); if (typeof options.onChange === "function") options.onChange(api); }

    function total() { return existing.length + pending.length; }

    function addFiles(fileList) {
      if (busy) return;
      var files = Array.prototype.slice.call(fileList || []);
      var problems = [];
      files.forEach(function (file) {
        var problem = validate(file);
        if (problem) return problems.push(problem);
        if (!multiple) {
          /* Replace: the old image is only unlinked on save and can be restored with "Undo". */
          pending.forEach(function (item) { URL.revokeObjectURL(item.preview); });
          pending = [];
          existing.forEach(function (item) { removed.push(item.url); });
          existing = [];
        } else if (total() >= maxFiles) {
          return problems.push("You can add up to " + maxFiles + " images here.");
        }
        pending.push({ file: file, preview: URL.createObjectURL(file), name: file.name, size: file.size });
      });
      if (problems.length) say(problems.join(" "), "err");
      else say(files.length ? (multiple ? files.length + " image(s) ready. They upload when you save." : "Image ready. It uploads when you save.") : "", "");
      changed();
    }

    zone.addEventListener("click", function (event) { if (event.target !== input) input.click(); });
    zone.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); input.click(); }
    });
    input.addEventListener("change", function () { addFiles(input.files); input.value = ""; });
    ["dragenter", "dragover"].forEach(function (name) {
      zone.addEventListener(name, function (event) { event.preventDefault(); zone.classList.add("drag"); });
    });
    ["dragleave", "drop"].forEach(function (name) {
      zone.addEventListener(name, function (event) { event.preventDefault(); zone.classList.remove("drag"); });
    });
    zone.addEventListener("drop", function (event) {
      var dropped = event.dataTransfer && event.dataTransfer.files;
      if (dropped && dropped.length) addFiles(dropped);
      else say("Drop image files from your computer.", "err");
    });

    function thumb(src, label, badge, actions) {
      var card = el("figure", "uploader-item");
      var img = el("img");
      img.src = src; img.alt = label; img.loading = "lazy";
      img.addEventListener("error", function () { card.classList.add("broken"); img.alt = "Image could not be loaded"; });
      card.appendChild(img);
      var caption = el("figcaption");
      caption.appendChild(el("span", "uploader-badge" + (badge === "New" ? " new" : ""), badge));
      caption.appendChild(el("span", "uploader-name", label));
      var row = el("div", "uploader-actions");
      actions.forEach(function (action) {
        var button = el("button", "mini" + (action.danger ? " danger" : ""), action.text);
        button.type = "button";
        button.addEventListener("click", function (event) { event.stopPropagation(); if (!busy) action.run(); });
        row.appendChild(button);
      });
      caption.appendChild(row);
      card.appendChild(caption);
      return card;
    }

    function render() {
      list.textContent = "";
      existing.forEach(function (item, index) {
        var actions = [{ text: "Remove", danger: true, run: function () {
          removed.push(item.url); existing.splice(index, 1); say("Image removed. It is only unlinked when you save; use Undo to bring it back.", ""); changed();
        } }];
        if (!multiple) actions.unshift({ text: "Replace", run: function () { input.click(); } });
        list.appendChild(thumb(item.url, "Current image", "Saved", actions));
      });
      pending.forEach(function (item, index) {
        list.appendChild(thumb(item.preview, item.name + " (" + niceSize(item.size) + ")", "New", [
          { text: "Remove", danger: true, run: function () {
            URL.revokeObjectURL(item.preview); pending.splice(index, 1); changed();
          } }
        ]));
      });
      if (removed.length) {
        var undo = el("button", "mini", "Undo removal (" + removed.length + ")");
        undo.type = "button";
        undo.addEventListener("click", function () {
          if (!multiple) { pending.forEach(function (item) { URL.revokeObjectURL(item.preview); }); pending = []; }
          removed.splice(0).forEach(function (url) { existing.push({ url: url }); });
          say("", ""); changed();
        });
        list.appendChild(undo);
      }
      zone.classList.toggle("has-image", total() > 0);
    }

    function publicUrl(path) {
      return client.storage.from(options.bucket).getPublicUrl(path).data.publicUrl;
    }

    /* Real byte-level progress through XHR; falls back to the client's own upload call. */
    function sendFile(path, blob, type, onProgress) {
      var base = String(window.MOYENDA_SUPABASE_URL || "").replace(/\/+$/, "");
      return client.auth.getSession().then(function (result) {
        var token = result.data && result.data.session ? result.data.session.access_token : null;
        if (!token) throw new Error("Your session has expired. Please sign in again.");
        return new Promise(function (resolve, reject) {
          var xhr = new XMLHttpRequest();
          xhr.open("POST", base + "/storage/v1/object/" + encodeURIComponent(options.bucket) + "/" + path.split("/").map(encodeURIComponent).join("/"));
          xhr.setRequestHeader("apikey", window.MOYENDA_SUPABASE_KEY);
          xhr.setRequestHeader("Authorization", "Bearer " + token);
          xhr.setRequestHeader("x-upsert", "false");
          xhr.setRequestHeader("cache-control", "max-age=31536000");
          xhr.setRequestHeader("Content-Type", type);
          xhr.upload.onprogress = function (event) { if (event.lengthComputable) onProgress(event.loaded / event.total); };
          xhr.onerror = function () { reject(new Error("Network error while uploading. Check your connection and try again.")); };
          xhr.ontimeout = function () { reject(new Error("The upload timed out. Try a smaller image or a better connection.")); };
          xhr.timeout = 120000;
          xhr.onload = function () {
            if (xhr.status >= 200 && xhr.status < 300) return resolve(path);
            var message = "Upload failed (" + xhr.status + ").";
            try { var body = JSON.parse(xhr.responseText); message = body.message || body.error || message; } catch (e) { /* non-JSON error body: keep the status message */ }
            if (xhr.status === 401 || xhr.status === 403) message = "You do not have permission to upload images. (" + message + ")";
            reject(new Error(message));
          };
          xhr.send(blob);
        });
      });
    }

    /* Uploads everything chosen. Resolves with the final value: a URL (or null) for single, an array for multiple.
       Files that already uploaded are kept, so a retry after a later database error never uploads twice. */
    function commit() {
      if (busy) return Promise.reject(new Error("An upload is already running."));
      busy = true;
      root.classList.add("busy");
      bar.hidden = false;
      fill.style.width = "0%";
      var count = pending.length;
      var done = 0;
      var queue = pending.slice();
      say(count ? "Uploading " + count + " image" + (count === 1 ? "" : "s") + "\u2026" : "", "");

      function next() {
        var item = queue.shift();
        if (!item) return Promise.resolve();
        return optimise(item.file).then(function (blob) {
          var type = blob.type || item.file.type;
          var path = options.folder + "/" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8) + "-" +
            safeName(item.name) + "." + ALLOWED[type];
          return sendFile(path, blob, type, function (fraction) {
            fill.style.width = Math.round(((done + fraction) / count) * 100) + "%";
          }).then(function () {
            done += 1;
            existing.push({ url: publicUrl(path), path: path });
            URL.revokeObjectURL(item.preview);
            pending.splice(pending.indexOf(item), 1);
            fill.style.width = Math.round((done / count) * 100) + "%";
            render();
          });
        }).then(next);
      }

      return next().then(function () {
        busy = false; root.classList.remove("busy");
        setTimeout(function () { bar.hidden = true; }, 600);
        if (count) say(count + " image" + (count === 1 ? "" : "s") + " uploaded.", "ok");
        removed = [];
        var urls = existing.map(function (item) { return item.url; });
        render();
        return multiple ? urls : (urls[0] || null);
      }).catch(function (error) {
        busy = false; root.classList.remove("busy"); bar.hidden = true;
        say("Upload failed: " + (error && error.message ? error.message : "unknown error") + " Your existing images were not changed.", "err");
        render();
        throw error;
      });
    }

    var api = {
      element: root,
      hasPending: function () { return pending.length > 0; },
      isBusy: function () { return busy; },
      isDirty: function () { return pending.length > 0 || removed.length > 0; },
      /* Current value without uploading (existing images only). */
      value: function () {
        var urls = existing.map(function (item) { return item.url; });
        return multiple ? urls : (urls[0] || null);
      },
      commit: commit,
      setValue: function (value) {
        existing = (Array.isArray(value) ? value : (value ? [value] : [])).filter(Boolean).map(function (url) { return { url: url }; });
        pending.forEach(function (item) { URL.revokeObjectURL(item.preview); });
        pending = []; removed = []; say("", ""); render();
      },
      say: say
    };

    render();
    return api;
  }

  window.MoyendaUploader = { create: create, validate: validate, allowedTypes: Object.keys(ALLOWED), maxBytes: MAX_BYTES };
})();
