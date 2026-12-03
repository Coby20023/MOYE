const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const failures = [];

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(function (entry) {
    const full = path.join(dir, entry.name);
    if (entry.name === ".git" || entry.name === "node_modules") return [];
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const files = walk(root);
const jsFiles = files.filter(function (file) { return file.endsWith(".js"); });
const cssFiles = files.filter(function (file) { return file.endsWith(".css"); });

jsFiles.forEach(function (file) {
  try {
    new vm.Script(fs.readFileSync(file, "utf8"), { filename: file });
  } catch (error) {
    failures.push(file + ": " + error.message);
  }
});

const htmlFiles = files.filter(function (file) { return file.endsWith(".html"); });
htmlFiles.forEach(function (file) {
  const html = fs.readFileSync(file, "utf8");
  const scriptSrcs = (html.match(/<script[^>]+src="([^"]+)"/gi) || [])
    .map(function (match) { return match.match(/src="([^"]+)"/)[1].split(/[?#]/)[0]; })
    .filter(function (ref) { return !/^(https?:|\/\/)/.test(ref); });
  const duplicateScripts = scriptSrcs.filter(function (ref, index) { return scriptSrcs.indexOf(ref) !== index; });
  duplicateScripts.forEach(function (ref) {
    failures.push(file + ": duplicate script reference " + ref);
  });
  const refs = html.match(/(?:src|href)="([^"]+)"/g) || [];
  refs.forEach(function (match) {
    const ref = match.replace(/^(?:src|href)="/, "").replace(/"$/, "").split(/[?#]/)[0];
    if (!ref || /^(https?:|mailto:|tel:|#|javascript:)/.test(ref)) return;
    const target = path.resolve(path.dirname(file), ref);
    if (!fs.existsSync(target)) {
      failures.push(file + ": missing local reference " + ref);
    }
  });
});

htmlFiles.forEach(function (file) {
  const html = fs.readFileSync(file, "utf8");
  const cssRefs = (html.match(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/gi) || [])
    .map(function (match) { return match.match(/href="([^"]+)"/)[1].split(/[?#]/)[0]; })
    .filter(function (ref) { return !/^(https?:|\/\/)/.test(ref); });
  cssRefs.forEach(function (ref) {
    const target = path.resolve(path.dirname(file), ref);
    if (!fs.existsSync(target)) failures.push(file + ": missing stylesheet reference " + ref);
  });
});

const required = [
  "supabase/migrations/004_core_features.sql",
  "supabase/migrations/005_analytics.sql",
  "supabase/migrations/006_business_management.sql",
  "supabase/migrations/007_ai_assistant.sql",
  "assets/js/admin.js",
  "assets/js/main.js",
  "assets/js/package-detail.js",
  "assets/js/ai-guide.js",
  "netlify/functions/ai-guide.js"
];
required.forEach(function (file) {
  if (!fs.existsSync(path.join(root, file))) failures.push("missing required file: " + file);
});

if (failures.length) {
  console.error("Static audit failed:");
  failures.forEach(function (failure) { console.error("- " + failure); });
  process.exit(1);
}
console.log("Static audit passed: " + jsFiles.length + " JavaScript files and " +
  htmlFiles.length + " HTML files, " + cssFiles.length + " CSS files and local references checked.");
