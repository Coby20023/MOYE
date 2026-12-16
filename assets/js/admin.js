/* Supabase Auth and RLS-protected admin tools for the static site. */
(function () {
  "use strict";

  var client = window.moyendaSupabase;
  var state = { role: null, email: null };
  var storageBucket = "moyenda-gallery";
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function errorText(error) {
    return error && error.message ? error.message : "The request failed.";
  }

  function showLogin(message) {
    state.role = null;
    state.email = null;
    $("app-view").classList.add("hidden");
    $("login-view").classList.remove("hidden");
    $("login-msg").textContent = message || "";
  }

  function showApp(user, role) {
    state.role = role;
    state.email = user.email || "";
    $("who").textContent = state.email + " \u00B7 " + role;
    $("login-view").classList.add("hidden");
    $("app-view").classList.remove("hidden");
    showTab("overview");
    refreshBadges();
  }

  function verifyAdmin(session) {
    if (!session || !session.user) return Promise.reject(new Error("Please sign in again."));
    return client.from("admin_users").select("role")
      .eq("user_id", session.user.id).maybeSingle()
      .then(function (result) {
        if (result.error) throw result.error;
        if (!result.data || ["owner", "editor", "viewer"].indexOf(result.data.role) === -1) {
          return client.auth.signOut().then(function () {
            throw new Error("This Supabase account does not have an approved admin role.");
          });
        }
        showApp(session.user, result.data.role);
      });
  }

  $("login-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var form = event.currentTarget;
    var button = form.querySelector('button[type="submit"]');
    var email = form.elements.namedItem("email").value.trim();
    var password = form.elements.namedItem("password").value;
    $("login-msg").textContent = "";
    if (!client) {
      $("login-msg").textContent = window.moyendaSupabaseConfigError ?
        errorText(window.moyendaSupabaseConfigError) :
        "Supabase is not configured. Set the project URL and public key in assets/js/app.js.";
      return;
    }
    button.disabled = true;
    client.auth.signInWithPassword({ email: email, password: password })
      .then(function (result) {
        if (result.error) throw result.error;
        form.elements.namedItem("password").value = "";
        return verifyAdmin(result.data.session);
      })
      .catch(function (error) {
        $("login-msg").textContent = errorText(error);
      })
      .then(function () { button.disabled = false; });
  });

  $("logout").addEventListener("click", function () {
    if (!client) return showLogin("Supabase is not configured.");
    client.auth.signOut().then(function (result) {
      if (result.error) throw result.error;
      showLogin("You have signed out.");
    }).catch(function (error) {
      $("content").prepend(el("p", "admin-msg err", "Sign-out failed: " + errorText(error)));
    });
  });

  /* ---- Icons (inline SVG, no external files) ---- */
  var ICON_PATHS = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
    chart: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    box: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    bed: '<path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    compass: '<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36z"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
    text: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
    palette: '<circle cx="13.5" cy="6.5" r=".6"/><circle cx="17.5" cy="10.5" r=".6"/><circle cx="8.5" cy="7.5" r=".6"/><circle cx="6.5" cy="12.5" r=".6"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.5-.7 1.5-1.5 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.8.7-1.5 1.5-1.5H16c3.3 0 6-2.7 6-6 0-4.9-4.5-8.8-10-8.8z"/>',
    news: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8M15 18h-5M10 6h8v4h-8z"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/>',
    alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    camera: '<rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><path d="M17.5 6.5h.01"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>'
  };

  function icon(name) {
    return '<svg class="ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON_PATHS[name] || "") + "</svg>";
  }

  var SPECS = {
    packages: {
      label: "Package",
      columns: ["title", "duration", "price_text", "status"],
      fields: { title: "text", summary: "long", description: "long", duration: "text", price_text: "text", show_price: "bool", destination_id: "ref:destinations", activities: "array", includes: "long", status: "enum:draft,published", sort_order: "int" },
      labels: { price_text: "price (shown exactly as typed)", show_price: "Show this package's price publicly", destination_id: "destination", activities: "activities included" },
      defaults: { show_price: true },
      images: [{ field: "image_url", legacy: "image_path", label: "Package image", folder: "packages" }],
      help: "1. Enter a title (package links use an automatic record ID, so no slug is needed). 2. Add a description and duration. 3. Price is optional; blank means on request. 4. Optionally pick a destination and activities. 5. Upload an image if you have one. 6. Set status to published when it is ready.",
      order: "sort_order", reorder: true
    },
    accommodation: {
      label: "Accommodation",
      columns: ["name", "location", "price_text", "status"],
      fields: { name: "text", location: "text", description: "long", price_text: "text", contact_note: "text", status: "enum:draft,published", sort_order: "int" },
      images: [{ field: "image_url", legacy: "image_path", label: "Accommodation image", folder: "accommodation" }],
      order: "sort_order", reorder: true
    },
    destinations: {
      label: "Destination",
      columns: ["name", "location", "category", "featured", "status"],
      fields: { name: "text", slug: "text", location: "text", category: "text", tags: "array", summary: "long", description: "long", featured: "bool", status: "enum:draft,published", sort_order: "int" },
      labels: { slug: "slug (web address, lowercase letters, numbers and hyphens)", tags: "tags / activities shown on the card", featured: "Featured destination" },
      images: [
        { field: "card_image_url", legacy: "image_path", label: "Card background image (the picture behind this destination's card)", folder: "destinations" },
        { field: "featured_image_url", label: "Featured image (large picture when a visitor opens the destination)", folder: "destinations" },
        { field: "gallery_urls", multiple: true, label: "More destination images (optional)", folder: "destinations" }
      ],
      help: "Publish or unpublish, reorder with the arrows, and edit a destination's card picture separately from its other images. Changes appear on the public Destinations page as soon as you save.",
      order: "sort_order", reorder: true
    },
    activities: {
      label: "Activity",
      columns: ["name", "category", "featured", "status"],
      fields: { name: "text", slug: "text", category: "text", tags: "array", summary: "long", description: "long", featured: "bool", status: "enum:draft,published", sort_order: "int" },
      labels: { slug: "slug (web address, lowercase letters, numbers and hyphens)", tags: "tags shown on the card (separate with commas)", featured: "Featured activity" },
      images: [
        { field: "card_image_url", legacy: "image_path", label: "Card image (the picture on the activity card)", folder: "activities" },
        { field: "featured_image_url", label: "Featured image (large picture on the activities page)", folder: "activities" },
        { field: "gallery_urls", multiple: true, label: "More activity images (optional)", folder: "activities" }
      ],
      help: "Edit an activity's name, description, tags and pictures. Published activities replace the default cards on the Activities page as soon as you save.",
      order: "sort_order", reorder: true
    },
    gallery_items: {
      label: "Gallery item",
      columns: ["title", "category", "status", "sort_order"],
      fields: { title: "text", alt_text: "text", description: "long", category: "text", status: "enum:draft,published", sort_order: "int" },
      labels: { alt_text: "image description (alt text)", description: "caption" },
      images: [{ field: "image_url", legacy: "gallery", label: "Gallery image(s). When adding new items you can drop several images at once.", folder: "gallery" }],
      order: "sort_order", reorder: true
    },
    website_content: {
      label: "Homepage text",
      columns: ["content_key", "status"],
      fields: { content_key: "enum:intro_title,intro_description,hero_eyebrow,contact_prompt", value: "long", status: "enum:draft,published" },
      order: "created_at"
    },
    blog_posts: {
      label: "Story",
      listLabel: "Stories",
      columns: ["title", "slug", "status", "published_at"],
      fields: { title: "text", slug: "text", excerpt: "long", author_name: "text", body: "long", status: "enum:draft,published", published_at: "timestamp" },
      labels: { slug: "slug (generated from the title; lowercase and hyphenated)", author_name: "author name (optional)", body: "story body (max 30,000 characters)" },
      images: [{ field: "image_url", label: "Story cover image", folder: "stories" }],
      help: "The slug is generated from the title. Add an optional excerpt, author name, and cover image; keep the story body under 30,000 characters.",
      order: "created_at"
    },
    faq_entries: {
      label: "FAQ entry",
      columns: ["question", "category", "status"],
      fields: { category: "enum:about,hiking,safaris,destinations,tour_preparation,bookings,travel_information,safety,wildlife,customer_support", question: "long", answer: "long", status: "enum:draft,approved,retired" },
      order: "created_at"
    },
    customers: {
      label: "Customer",
      columns: ["full_name", "email", "phone", "country"],
      fields: { full_name: "text", email: "text", phone: "text", country: "text", notes: "long" },
      order: "full_name"
    },
    tour_guides: {
      label: "Tour guide",
      columns: ["full_name", "is_public", "status", "phone"],
      fields: { full_name: "text", bio: "long", experience: "long", specialisations: "array", languages: "array", phone: "text", email: "text", public_contact: "text", status: "enum:available,unavailable,inactive", is_public: "bool", sort_order: "int" },
      labels: { phone: "private phone (admin only)", email: "private email (admin only)", public_contact: "contact line shown publicly (optional)", status: "availability", is_public: "Show this guide on the public website" },
      images: [{ field: "photo_url", label: "Profile picture", folder: "guides" }],
      help: "Phone and email are private. Only the profile picture, biography, experience, specialisations, languages, availability and the optional public contact line are shown on the website, and only for guides marked public.",
      order: "sort_order", reorder: true
    },
    vehicles: {
      label: "Vehicle",
      columns: ["name", "registration_number", "vehicle_type", "passenger_capacity", "status"],
      fields: { name: "text", registration_number: "text", vehicle_type: "text", passenger_capacity: "int", driver_name: "text", driver_phone: "text", status: "enum:available,assigned,maintenance,inactive", maintenance_notes: "long" },
      order: "name"
    },
    payments: {
      label: "Payment",
      columns: ["payment_date", "booking_id", "amount", "payment_method", "payment_type", "transaction_reference"],
      fields: { booking_id: "text", amount: "decimal", payment_date: "date", payment_method: "text", transaction_reference: "text", payment_type: "enum:deposit,partial,final,refund", refunded_from: "text", internal_note: "long" },
      order: "payment_date"
    },
    tour_assignments: {
      label: "Tour assignment",
      columns: ["booking_id", "guide_id", "vehicle_id", "start_at", "end_at"],
      fields: { booking_id: "text", guide_id: "text", vehicle_id: "text", start_at: "timestamp", end_at: "timestamp", notes: "long" },
      order: "start_at"
    },

    expenses: {
      label: "Expense",
      columns: ["expense_date", "category", "description", "amount", "supplier", "payment_method"],
      fields: { expense_date: "date", category: "text", description: "text", amount: "decimal", payment_method: "text", supplier: "text", receipt_path: "text", internal_note: "long" },
      order: "expense_date"
    },
    reviews: {
      label: "Review",
      columns: ["rating", "title", "status", "created_at"],
      fields: { reviewer_name: "text", rating: "int", title: "text", body: "long", featured: "bool", status: "enum:pending,approved,rejected" },
      order: "created_at",
      allowCreate: false
    },
    campaigns: {
      label: "Campaign",
      columns: ["name", "promo_code", "discount_percent", "status", "starts_at", "ends_at"],
      fields: { name: "text", description: "long", promo_code: "text", discount_percent: "decimal", starts_at: "timestamp", ends_at: "timestamp", status: "enum:draft,active,paused,ended" },
      order: "created_at"
    },
    quotations: {
      label: "Quotation",
      columns: ["quotation_number", "subtotal", "discount", "tax", "total", "valid_until", "status"],
      fields: { customer_id: "text", quotation_request_id: "text", quotation_number: "text", package_id: "text", accommodation_id: "text", subtotal: "decimal", discount: "decimal", tax: "decimal", total: "decimal", valid_until: "date", status: "enum:draft,sent,accepted,rejected,expired,cancelled", terms: "long", internal_note: "long" },
      order: "created_at"
    },
    notifications: {
      label: "Notification",
      columns: ["created_at", "type", "title", "message", "read_at"],
      fields: { type: "text", title: "text", message: "long", reference_table: "text", reference_id: "text", read_at: "timestamp" },
      order: "created_at"
    },
    activity_logs: {
      label: "Activity log",
      columns: ["created_at", "action", "entity_type", "entity_id", "details"],
      fields: {},
      order: "created_at"
    },
    ai_knowledge: {
      label: "AI knowledge",
      columns: ["title", "category", "status", "updated_at"],
      fields: { title: "text", category: "enum:company,packages,destinations,activities,accommodation,booking,quotation,payment,contact,travel,policy,other", content: "long", status: "enum:draft,approved,disabled" },
      order: "updated_at"
    },
    ai_settings: {
      label: "AI setting",
      columns: ["key", "value", "updated_at"],
      fields: { key: "text", value: "long" },
      order: "key"
    }
  };

  var TABS = [
    { id: "overview", label: "Overview", icon: icon("dashboard"), render: renderOverview },
    { id: "visitors", label: "Visitors", icon: icon("chart"), render: renderVisitors },
    { id: "bookings", label: "Bookings", icon: icon("calendar"), render: renderBookings },
    { id: "inquiries", label: "Customer inquiries", icon: icon("mail"), render: renderInquiries },
    { id: "quotations", label: "Quotation requests", icon: icon("file"), render: renderQuotations },
    { id: "customers", label: "Customers", icon: icon("users"), render: function (c) { return renderContent(c, "customers"); } },
    { id: "calendar", label: "Tour calendar", icon: icon("calendar"), render: renderCalendar },
    { id: "assignments", label: "Guide and vehicle assignments", icon: icon("users"), render: renderAssignments },
    { id: "guides", label: "Tour guides", icon: icon("users"), render: function (c) { return renderContent(c, "tour_guides"); } },
    { id: "vehicles", label: "Transport", icon: icon("bed"), render: function (c) { return renderContent(c, "vehicles"); } },
    { id: "payments", label: "Payments", icon: icon("box"), render: function (c) { return renderContent(c, "payments"); } },
    { id: "expenses", label: "Expenses", icon: icon("file"), render: function (c) { return renderContent(c, "expenses"); } },
    { id: "financials", label: "Financial reports", icon: icon("chart"), render: renderFinancials },
    { id: "quotes", label: "Formal quotations", icon: icon("file"), render: function (c) { return renderContent(c, "quotations"); } },
    { id: "reviews", label: "Reviews", icon: icon("help"), render: renderReviews },
    { id: "campaigns", label: "Marketing", icon: icon("globe"), render: function (c) { return renderContent(c, "campaigns"); } },
    { id: "notifications", label: "Notifications", icon: icon("alert"), render: function (c) { return renderContent(c, "notifications"); } },
    { id: "activity-logs", label: "Activity logs", icon: icon("clock"), render: function (c) { return renderReadOnlyLogs(c); } },
    { id: "staff", label: "Staff and permissions", icon: icon("users"), render: renderStaff },
    { id: "documents", label: "Documents", icon: icon("file"), render: renderDocuments },
    { id: "packages", label: "Packages", icon: icon("box"), render: function (c) { return renderContent(c, "packages"); } },
    { id: "accommodation", label: "Accommodation", icon: icon("bed"), render: function (c) { return renderContent(c, "accommodation"); } },
    { id: "destinations", label: "Destinations", icon: icon("pin"), render: function (c) { return renderContent(c, "destinations"); } },
    { id: "activities", label: "Activities", icon: icon("compass"), render: function (c) { return renderContent(c, "activities"); } },
    { id: "gallery", label: "Gallery", icon: icon("image"), render: function (c) { return renderContent(c, "gallery_items"); } },
    { id: "website-content", label: "Website content", icon: icon("text"), render: function (c) { return renderContent(c, "website_content"); } },
    { id: "backgrounds", label: "Page backgrounds", icon: icon("palette"), render: renderBackgrounds },
    { id: "stories", label: "Stories", icon: icon("news"), render: function (c) { return renderContent(c, "blog_posts"); } },
    { id: "faq", label: "FAQ approval", icon: icon("help"), render: function (c) { return renderContent(c, "faq_entries"); } },
    { id: "unanswered", label: "Unanswered", icon: icon("alert"), render: renderUnanswered },
    { id: "conversations", label: "Conversations", icon: icon("chat"), render: renderConversations },
    { id: "ai-knowledge", label: "AI knowledge", icon: icon("text"), render: function (c) { return renderContent(c, "ai_knowledge"); } },
    { id: "ai-settings", label: "AI configuration", icon: icon("settings"), render: function (c) { return renderContent(c, "ai_settings"); } },
    { id: "sync", label: "Instagram", icon: icon("camera"), render: renderSync },
    { id: "settings", label: "Business settings", icon: icon("settings"), render: renderSettings }
  ];

  window.moyendaAdmin = {
    client: client, el: el, TABS: TABS, state: state, errorText: errorText, showTab: showTab,
    canWrite: canWrite, headRow: headRow, cell: cell, wrap: wrap, count: count, current: "overview"
  };

  function renderNav(activeId) {
    var nav = $("tabs");
    nav.textContent = "";
    TABS.forEach(function (item) {
      var button = el("button", item.id === activeId ? "active" : "", item.label);
      if (item.icon) button.insertAdjacentHTML("afterbegin", item.icon);
      if (item.badge) button.appendChild(el("span", "badge", String(item.badge)));
      button.type = "button";
      button.setAttribute("aria-current", item.id === activeId ? "page" : "false");
      button.addEventListener("click", function () { showTab(item.id); });
      nav.appendChild(button);
    });
    var active = nav.querySelector("button.active");
    if (active && active.scrollIntoView) active.scrollIntoView({ block: "nearest", inline: "center" });
  }

  /* Red counters on the tabs that need attention (new bookings, inquiries, open questions). */
  function refreshBadges() {
    Promise.all([
      count("bookings", [["status", "requested"]]),
      count("customer_inquiries", [["status", "new"]]),
      count("unanswered_questions", [["status", "open"]]),
      count("quotation_requests", [["status", "pending"]])
    ]).then(function (values) {
      var map = { bookings: values[0], inquiries: values[1], unanswered: values[2], quotations: values[3] };
      TABS.forEach(function (tab) { tab.badge = map[tab.id] || 0; });
      renderNav(window.moyendaAdmin.current);
    }).catch(function () {});
  }

  function showTab(id) {
    var tab = TABS.filter(function (item) { return item.id === id; })[0] || TABS[0];
    window.moyendaAdmin.current = tab.id;
    renderNav(tab.id);
    var content = $("content");
    content.textContent = "Loading...";
    Promise.resolve(tab.render(content)).catch(function (error) {
      content.textContent = "";
      content.appendChild(el("p", "admin-msg err", "Could not load this section: " + errorText(error)));
    });
  }

  function count(table, filters) {
    var query = client.from(table).select("id", { count: "exact", head: true });
    (filters || []).forEach(function (filter) { query = query.eq(filter[0], filter[1]); });
    return query.then(function (result) {
      if (result.error) throw result.error;
      return result.count || 0;
    });
  }

  /* ---- Overview and Visitors ---- */
  var VISITOR_DAYS = 30;

  function loadSummary(days) {
    return client.rpc("analytics_summary", { p_days: days }).then(function (result) {
      if (result.error) return { error: result.error };
      return { data: result.data };
    });
  }

  function fmt(number) {
    return Number(number || 0).toLocaleString();
  }

  function fmtDay(value) {
    var date = new Date(String(value) + "T00:00:00");
    return isNaN(date) ? String(value) : date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  }

  function pageName(key) {
    var found = BG_PAGES.filter(function (pair) { return pair[0] === key; })[0];
    return found && key !== "all" ? found[1] : key;
  }

  function sentence(text) {
    text = String(text || "");
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function setupNotice(error) {
    var box = el("div", "notice");
    box.appendChild(el("strong", null, "Visitor tracking is not set up yet."));
    box.appendChild(el("p", null, "Run supabase/migrations/005_analytics.sql in the Supabase SQL Editor, then reload this page. Visits appear after people open public pages."));
    if (error && error.message) box.appendChild(el("small", null, "Details: " + error.message));
    return box;
  }

  function statCard(iconName, label, value, tone, tabId) {
    var card = el(tabId ? "button" : "div", "dash-card tone-" + (tone || "green"));
    if (tabId) {
      card.type = "button";
      card.addEventListener("click", function () { showTab(tabId); });
    }
    var badge = el("span", "dash-ico");
    badge.innerHTML = icon(iconName);
    var body = el("span", "dash-body");
    body.appendChild(el("strong", null, fmt(value)));
    body.appendChild(el("span", "dash-label", label));
    card.appendChild(badge);
    card.appendChild(body);
    return card;
  }

  function panel(title, iconName) {
    var box = el("section", "dash-panel");
    var head = el("h3", "dash-panel-title");
    if (iconName) { var holder = el("span", "dash-panel-ico"); holder.innerHTML = icon(iconName); head.appendChild(holder); }
    head.appendChild(document.createTextNode(title));
    box.appendChild(head);
    return box;
  }

  function dayChart(daily) {
    var max = 1;
    daily.forEach(function (day) { if (day.views > max) max = day.views; });
    var chart = el("div", "daychart");
    var bars = el("div", "daybars");
    daily.forEach(function (day) {
      var col = el("div", "daycol");
      col.title = fmtDay(day.day) + ": " + fmt(day.views) + " page views, " + fmt(day.visitors) + " visitors";
      var bar = el("span", "daybar");
      bar.style.height = (day.views ? Math.max(4, Math.round(day.views / max * 100)) : 1) + "%";
      col.appendChild(bar);
      bars.appendChild(col);
    });
    chart.appendChild(bars);
    if (daily.length) {
      var axis = el("div", "dayaxis");
      axis.appendChild(el("span", null, fmtDay(daily[0].day)));
      if (daily.length > 2) axis.appendChild(el("span", null, fmtDay(daily[Math.floor(daily.length / 2)].day)));
      axis.appendChild(el("span", null, fmtDay(daily[daily.length - 1].day)));
      chart.appendChild(axis);
    }
    return chart;
  }

  function bookingChart(rows) {
    var days = [];
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    for (var i = 13; i >= 0; i--) {
      var date = new Date(today);
      date.setDate(today.getDate() - i);
      days.push({ day: date.toISOString().slice(0, 10), views: 0 });
    }
    var lookup = {};
    days.forEach(function (day) { lookup[day.day] = day; });
    (rows || []).forEach(function (row) {
      var key = String(row.created_at || "").slice(0, 10);
      if (lookup[key]) lookup[key].views++;
    });
    return dayChart(days.map(function (day) {
      return { day: day.day, views: day.views, visitors: day.views };
    }));
  }

  function barList(title, iconName, rows, total, labelFn) {
    var box = panel(title, iconName);
    if (!rows || !rows.length) {
      box.appendChild(el("p", "form-note", "No data yet."));
      return box;
    }
    var max = rows[0].views || 1;
    var list = el("ul", "barlist");
    rows.slice(0, 8).forEach(function (row) {
      var item = el("li");
      var top = el("div", "barlist-top");
      top.appendChild(el("span", "barlist-name", labelFn ? labelFn(row) : row.name));
      var share = total ? Math.round(row.views / total * 100) : 0;
      top.appendChild(el("span", "barlist-num", fmt(row.views) + " \u00B7 " + share + "%"));
      item.appendChild(top);
      var track = el("div", "barlist-track");
      var fill = el("span", "barlist-fill");
      fill.style.width = Math.max(3, Math.round(row.views / max * 100)) + "%";
      track.appendChild(fill);
      item.appendChild(track);
      list.appendChild(item);
    });
    box.appendChild(list);
    return box;
  }

  function where(row) {
    var parts = [];
    if (row.city) parts.push(row.city);
    if (row.country) parts.push(row.country);
    return parts.length ? parts.join(", ") : "Unknown";
  }

  function pill(status) {
    return el("span", "pill pill-" + String(status || "").replace(/[^a-z]/g, ""), sentence(status));
  }

  function miniTable(headers, rows) {
    var table = el("table", "mini-table");
    table.appendChild(headRow(headers));
    var body = el("tbody");
    rows.forEach(function (cells) {
      var tr = el("tr");
      cells.forEach(function (value) {
        if (value && value.nodeType) { var td = el("td"); td.appendChild(value); tr.appendChild(td); }
        else tr.appendChild(cell(value));
      });
      body.appendChild(tr);
    });
    table.appendChild(body);
    return wrap(table);
  }

  function renderOverview(content) {
    return Promise.all([
      count("bookings"),
      count("bookings", [["status", "requested"]]),
      count("bookings", [["status", "confirmed"]]),
      count("bookings", [["status", "paid"]]),
      count("customer_inquiries", [["status", "new"]]),
      count("customer_inquiries"),
      count("unanswered_questions", [["status", "open"]]),
      count("conversations"),
      count("packages", [["status", "published"]]),
      count("faq_entries", [["status", "approved"]]),
      loadSummary(14),
      client.from("bookings").select("created_at,full_name,activity,destination,status").order("created_at", { ascending: false }).limit(5),
      client.from("customer_inquiries").select("created_at,name,subject,status").order("created_at", { ascending: false }).limit(5),
      client.from("bookings").select("created_at,email,phone").order("created_at", { ascending: false }).limit(1000),
      client.from("customer_inquiries").select("email,phone").limit(1000),
      client.from("bookings").select("created_at,full_name,activity,destination,status,tour_date").gte("tour_date", new Date().toISOString().slice(0, 10)).in("status", ["confirmed", "paid"]).order("tour_date", { ascending: true }).limit(5),
      client.from("bookings").select("created_at").gte("created_at", new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()).order("created_at", { ascending: true }).limit(1000),
      count("destinations"),
      count("destinations", [["status", "published"]]),
      count("packages"),
      count("tour_guides"),
      client.from("reviews").select("rating,status").limit(2000)
    ]).then(function (v) {
      var summary = v[10];
      content.textContent = "";

      var head = el("div", "dash-head");
      var titles = el("div");
      titles.appendChild(el("h2", null, "Welcome back"));
      titles.appendChild(el("p", "form-note", new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })));
      head.appendChild(titles);
      content.appendChild(head);

      var cards = el("div", "dash-cards");
      if (summary.data) {
        cards.appendChild(statCard("eye", "Page views today", summary.data.today_views, "blue", "visitors"));
        cards.appendChild(statCard("users", "Visitors (14 days)", summary.data.unique_visitors, "purple", "visitors"));
      }
      cards.appendChild(statCard("calendar", "Total bookings", v[0], "gold", "bookings"));
      cards.appendChild(statCard("clock", "New booking requests", v[1], "gold", "bookings"));
      cards.appendChild(statCard("calendar", "Confirmed bookings", v[2], "green", "bookings"));
      cards.appendChild(statCard("bed", "Paid bookings", v[3], "blue", "bookings"));
      cards.appendChild(statCard("mail", "New inquiries", v[4], "red", "inquiries"));
      cards.appendChild(statCard("users", "Total inquiries", v[5], "purple", "inquiries"));
      cards.appendChild(statCard("alert", "Open unanswered questions", v[6], "red", "unanswered"));
      cards.appendChild(statCard("chat", "AI guide conversations", v[7], "blue", "conversations"));
      cards.appendChild(statCard("box", "Published packages", v[8], "green", "packages"));
      cards.appendChild(statCard("pin", "Destinations (" + v[18] + " published)", v[17], "green", "destinations"));
      cards.appendChild(statCard("box", "Tour packages (all)", v[19], "gold", "packages"));
      cards.appendChild(statCard("users", "Tour guides", v[20], "purple", "guides"));
      var reviewRows = (v[21] && v[21].data) || [];
      var approvedReviews = reviewRows.filter(function (r) { return r.status === "approved"; });
      var averageRating = approvedReviews.length ? (approvedReviews.reduce(function (t, r) { return t + Number(r.rating || 0); }, 0) / approvedReviews.length).toFixed(1) : "\u2014";
      cards.appendChild(statCard("help", "Reviews (" + reviewRows.filter(function (r) { return r.status === "pending"; }).length + " waiting)", reviewRows.length, "blue", "reviews"));
      cards.appendChild(statCard("chart", "Average rating", averageRating + (approvedReviews.length ? " / 5" : ""), "gold", "reviews"));

      var customerKeys = {};
      (v[13].data || []).forEach(function (row) {
        if (row.email) customerKeys["e:" + row.email.toLowerCase()] = true;
        if (row.phone) customerKeys["p:" + row.phone] = true;
      });
      (v[14].data || []).forEach(function (row) {
        if (row.email) customerKeys["e:" + row.email.toLowerCase()] = true;
        if (row.phone) customerKeys["p:" + row.phone] = true;
      });
      cards.appendChild(statCard("users", "Known customer contacts", Object.keys(customerKeys).length, "purple", "inquiries"));
      content.appendChild(cards);

      var chartPanel = panel("Booking requests, last 14 days", "chart");
      var bookingTrendRows = v[16].data || [];
      if (bookingTrendRows.length) chartPanel.appendChild(bookingChart(bookingTrendRows));
      else chartPanel.appendChild(el("p", "form-note", "No booking requests in the last 14 days."));
      content.appendChild(chartPanel);

      var visitorPanel = panel("Website traffic, last 14 days", "eye");
      if (summary.data) {
        visitorPanel.appendChild(dayChart(summary.data.daily || []));
        var more = el("button", "mini", "See full visitor report");
        more.type = "button";
        more.addEventListener("click", function () { showTab("visitors"); });
        visitorPanel.appendChild(more);
      } else {
        visitorPanel.appendChild(setupNotice(summary.error));
      }
      content.appendChild(visitorPanel);

      var columns = el("div", "dash-cols");

      var bookingPanel = panel("Latest booking requests", "calendar");
      var bookingRows = v[11].data || [];
      if (!bookingRows.length) bookingPanel.appendChild(el("p", "form-note", "No booking requests yet."));
      else bookingPanel.appendChild(miniTable(["Received", "Name", "Trip", "Status"], bookingRows.map(function (row) {
        return [new Date(row.created_at).toLocaleDateString(), row.full_name,
          (row.activity || "") + (row.destination ? " / " + row.destination : ""), pill(row.status)];
      })));
      columns.appendChild(bookingPanel);

      var inquiryPanel = panel("Latest customer inquiries", "mail");
      var inquiryRows = v[12].data || [];
      if (!inquiryRows.length) inquiryPanel.appendChild(el("p", "form-note", "No customer inquiries yet."));
      else inquiryPanel.appendChild(miniTable(["Received", "Name", "Subject", "Status"], inquiryRows.map(function (row) {
        return [new Date(row.created_at).toLocaleDateString(), row.name, row.subject, pill(row.status)];
      })));
      columns.appendChild(inquiryPanel);

      content.appendChild(columns);

      var upcomingPanel = panel("Upcoming confirmed and paid tours", "calendar");
      var upcomingRows = v[15].data || [];
      if (!upcomingRows.length) upcomingPanel.appendChild(el("p", "form-note", "No upcoming tours scheduled."));
      else upcomingPanel.appendChild(miniTable(["Date", "Guest", "Tour", "Status"], upcomingRows.map(function (row) {
        return [row.tour_date || "Flexible", row.full_name,
          (row.activity || "") + (row.destination ? " / " + row.destination : ""), pill(row.status)];
      })));
      content.appendChild(upcomingPanel);
    });
  }

  function renderVisitors(content) {
    return loadSummary(VISITOR_DAYS).then(function (summary) {
      content.textContent = "";
      var head = el("div", "dash-head");
      head.appendChild(el("h2", null, "Visitors"));
      var range = el("select", "range-select");
      range.setAttribute("aria-label", "Report period");
      [[7, "Last 7 days"], [30, "Last 30 days"], [90, "Last 90 days"], [365, "Last 12 months"]].forEach(function (pair) {
        var option = el("option", null, pair[1]);
        option.value = String(pair[0]);
        if (pair[0] === VISITOR_DAYS) option.selected = true;
        range.appendChild(option);
      });
      range.addEventListener("change", function () { VISITOR_DAYS = Number(range.value); showTab("visitors"); });
      head.appendChild(range);
      content.appendChild(head);

      if (!summary.data) { content.appendChild(setupNotice(summary.error)); return; }
      var d = summary.data;

      content.appendChild(el("p", "form-note", "Anonymous counts only. Each browser is counted once per page per visit. Location is country and city, taken from the visitor's connection; no IP address is stored. Browsers with Do Not Track are not counted."));

      var cards = el("div", "dash-cards");
      cards.appendChild(statCard("eye", "Page views", d.total_views, "blue"));
      cards.appendChild(statCard("users", "Unique visitors", d.unique_visitors, "purple"));
      cards.appendChild(statCard("clock", "Page views today", d.today_views, "gold"));
      cards.appendChild(statCard("globe", "Countries", (d.countries || []).filter(function (c) { return c.name !== "Unknown"; }).length, "green"));
      cards.appendChild(statCard("chart", "All-time page views", d.all_time_views, "red"));
      content.appendChild(cards);

      if (!d.total_views) {
        content.appendChild(el("p", "notice", "No visits recorded in this period yet. Open a public page (not the admin) in a normal browser window and check back."));
      }

      var chartPanel = panel("Page views per day", "chart");
      chartPanel.appendChild(dayChart(d.daily || []));
      content.appendChild(chartPanel);

      var grid = el("div", "dash-cols");
      grid.appendChild(barList("Top countries", "globe", d.countries, d.total_views));
      grid.appendChild(barList("Top cities", "pin", d.cities, d.total_views, function (row) {
        return row.name + (row.country && row.name !== "Unknown" ? ", " + row.country : "");
      }));
      grid.appendChild(barList("Most visited pages", "file", d.pages, d.total_views, function (row) { return pageName(row.name); }));
      grid.appendChild(barList("Devices", "phone", d.devices, d.total_views, function (row) { return sentence(row.name); }));
      grid.appendChild(barList("Where visitors came from", "link", d.referrers, d.total_views));
      content.appendChild(grid);

      var recent = panel("Latest visits", "clock");
      if (!(d.recent || []).length) recent.appendChild(el("p", "form-note", "No visits yet."));
      else recent.appendChild(miniTable(["When", "Page", "Location", "Device"], d.recent.map(function (row) {
        return [new Date(row.created_at).toLocaleString(), pageName(row.page), where(row), sentence(row.device)];
      })));
      content.appendChild(recent);
    });
  }

  function fetchRows(table, order) {
    var query = client.from(table).select("*");
    if (order) query = query.order(order, { ascending: order === "sort_order" });
    else query = query.order("created_at", { ascending: false });
    return query.limit(300).then(function (result) {
      if (result.error) throw result.error;
      return result.data || [];
    });
  }

  function renderBookings(content) {
    return Promise.all([fetchRows("bookings"), fetchRows("payments", "payment_date")]).then(function (values) {
      var rows = values[0];
      var totals = {};
      values[1].forEach(function (payment) {
        totals[payment.booking_id] = (totals[payment.booking_id] || 0) +
          (payment.payment_type === "refund" ? -Number(payment.amount || 0) : Number(payment.amount || 0));
      });
      content.textContent = "";
      content.appendChild(el("h2", null, "Booking requests"));
      content.appendChild(el("p", "form-note", "Payment status is derived from recorded payment entries. Changing the booking stage does not record money."));
      if (!rows.length) return content.appendChild(el("p", null, "No booking requests yet."));
      var table = el("table");
      table.appendChild(headRow(["Received", "Name", "Contact", "Activity / destination", "Date / people", "Status", "Payment", "Agreed", "Deposit target", "Outstanding", "Internal note", ""]));
      var body = el("tbody");
      rows.forEach(function (row) {
        var tr = el("tr");
        tr.dataset.status = row.status;
        tr.dataset.search = [row.full_name, row.email, row.phone, row.activity, row.destination, row.tour_date, row.message].join(" ").toLowerCase();
        tr.appendChild(cell(new Date(row.created_at).toLocaleString()));
        tr.appendChild(cell(row.full_name));
        tr.appendChild(cell(row.email + " \u00B7 " + row.phone));
        tr.appendChild(cell((row.activity || "") + (row.destination ? " / " + row.destination : "")));
        tr.appendChild(cell((row.tour_date || "Flexible") + " \u00B7 " + row.participants + " people"));
        var status = statusSelect(["requested", "under_review", "quotation_sent", "confirmed", "deposit_paid", "fully_paid", "tour_in_progress", "tour_completed", "cancelled", "rejected", "contacted", "paid"], row.status);
        status.disabled = !canWrite();
        var statusCell = el("td"); statusCell.appendChild(status); tr.appendChild(statusCell);
        var paymentCell = el("td");
        paymentCell.appendChild(el("span", "badge", row.payment_status || "unpaid"));
        tr.appendChild(paymentCell);
        var agreed = el("input"); agreed.type = "number"; agreed.step = "0.01"; agreed.min = "0"; agreed.value = row.agreed_amount || ""; agreed.disabled = !canWrite();
        tr.appendChild(el("td")); tr.lastChild.appendChild(agreed);
        var deposit = el("input"); deposit.type = "number"; deposit.step = "0.01"; deposit.min = "0"; deposit.value = row.deposit_amount || ""; deposit.disabled = !canWrite();
        tr.appendChild(el("td")); tr.lastChild.appendChild(deposit);
        var agreedValue = Number(agreed.value || 0);
        var paidValue = totals[row.id] || 0;
        tr.appendChild(cell(row.agreed_amount === null || row.agreed_amount === undefined ? "—" :
          Math.max(agreedValue - paidValue, 0).toFixed(2)));
        var note = el("input"); note.type = "text"; note.value = row.internal_note || ""; note.maxLength = 2000; note.disabled = !canWrite();
        var noteCell = el("td"); noteCell.appendChild(note); tr.appendChild(noteCell);
        var save = el("button", "mini", "Save"); save.type = "button"; save.hidden = !canWrite();
        save.addEventListener("click", function () {
          var agreedAmount = agreed.value === "" ? null : Number(agreed.value);
          var depositAmount = deposit.value === "" ? null : Number(deposit.value);
          patch("bookings", row.id, {
            status: status.value,
            agreed_amount: agreedAmount,
            deposit_amount: depositAmount,
            internal_note: note.value || null
          }, save);
        });
        var actionCell = el("td"); actionCell.appendChild(save);
        [["Confirm", "confirmed", ""], ["Reject", "rejected", "danger"], ["Cancel", "cancelled", "danger"]].forEach(function (quick) {
          var button = el("button", "mini " + quick[2], quick[0]); button.type = "button";
          button.hidden = !canWrite() || row.status === quick[1];
          button.setAttribute("aria-label", quick[0] + " booking from " + row.full_name);
          button.addEventListener("click", function () {
            if (quick[1] !== "confirmed" && !window.confirm(quick[0] + " this booking request from " + row.full_name + "?")) return;
            status.value = quick[1];
            patch("bookings", row.id, { status: quick[1], internal_note: note.value || null }, button);
            tr.dataset.status = quick[1];
          });
          actionCell.appendChild(button);
        });
        tr.appendChild(actionCell);
        body.appendChild(tr);
      });
      table.appendChild(body);
      content.appendChild(filterBar(["requested", "under_review", "quotation_sent", "confirmed", "deposit_paid", "fully_paid", "tour_in_progress", "tour_completed", "cancelled", "rejected", "contacted", "paid"], body, "bookings"));
      content.appendChild(wrap(table));
    });
  }


  /* Search + status filter for tables whose <tr> carry data-search and data-status. */
  function filterBar(statuses, tbody, noun) {
    var bar = el("div", "filter-bar");
    var search = el("input"); search.type = "search"; search.placeholder = "Search " + noun + "\u2026";
    search.setAttribute("aria-label", "Search " + noun);
    var select = el("select"); select.setAttribute("aria-label", "Filter by status");
    var all = el("option", null, "All statuses"); all.value = ""; select.appendChild(all);
    statuses.forEach(function (status) { var o = el("option", null, status.replace(/_/g, " ")); o.value = status; select.appendChild(o); });
    var countNode = el("span", "form-note");
    function apply() {
      var needle = search.value.trim().toLowerCase();
      var shown = 0;
      Array.prototype.forEach.call(tbody.children, function (tr) {
        var ok = (!select.value || tr.dataset.status === select.value) && (!needle || (tr.dataset.search || "").indexOf(needle) !== -1);
        tr.hidden = !ok;
        if (ok) shown += 1;
      });
      countNode.textContent = shown + " of " + tbody.children.length + " shown";
    }
    search.addEventListener("input", apply);
    select.addEventListener("change", apply);
    bar.appendChild(search); bar.appendChild(select); bar.appendChild(countNode);
    window.setTimeout(apply, 0);
    return bar;
  }

  function stars(rating) {
    var n = Math.max(0, Math.min(5, Number(rating) || 0));
    return "\u2605\u2605\u2605\u2605\u2605".slice(0, n) + "\u2606\u2606\u2606\u2606\u2606".slice(0, 5 - n);
  }

  function renderReviews(content) {
    return fetchRows("reviews").then(function (rows) {
      content.textContent = "";
      content.appendChild(el("h2", null, "Customer reviews"));
      content.appendChild(el("p", "form-note", "Only approved reviews appear on the website. Featured reviews are shown first."));
      var approved = rows.filter(function (r) { return r.status === "approved"; });
      var pending = rows.filter(function (r) { return r.status === "pending"; });
      var avg = function (list) { return list.length ? (list.reduce(function (t, r) { return t + Number(r.rating || 0); }, 0) / list.length).toFixed(1) : "\u2014"; };
      var cards = el("div", "dash-cards");
      cards.appendChild(statCard("help", "Total reviews", rows.length, "blue"));
      cards.appendChild(statCard("alert", "Waiting for approval", pending.length, "gold"));
      cards.appendChild(statCard("eye", "Approved (public)", approved.length, "green"));
      cards.appendChild(statCard("chart", "Average (approved)", avg(approved), "purple"));
      cards.appendChild(statCard("chart", "Average (all)", avg(rows), "blue"));
      content.appendChild(cards);
      if (!rows.length) return content.appendChild(el("p", null, "No reviews yet."));

      var table = el("table");
      table.appendChild(headRow(["Date", "Reviewer", "Rating", "Review", "Status", "Featured", "Actions"]));
      var body = el("tbody");
      rows.forEach(function (row) {
        var tr = el("tr");
        tr.dataset.status = row.status;
        tr.dataset.search = [row.reviewer_name, row.title, row.body].join(" ").toLowerCase();
        tr.appendChild(cell(new Date(row.created_at).toLocaleDateString()));
        tr.appendChild(cell(row.reviewer_name || "Anonymous"));
        var ratingCell = cell(stars(row.rating) + " (" + row.rating + ")");
        ratingCell.setAttribute("aria-label", row.rating + " out of 5");
        tr.appendChild(ratingCell);
        var text = el("td");
        if (row.title) text.appendChild(el("strong", null, row.title + " "));
        text.appendChild(document.createTextNode(row.body || ""));
        tr.appendChild(text);
        var statusCell = el("td"); statusCell.appendChild(el("span", "badge " + row.status, row.status)); tr.appendChild(statusCell);
        tr.appendChild(cell(row.featured ? "\u2605 Featured" : "\u2014"));
        var actions = el("div", "row-actions");
        function update(changes, button) {
          button.disabled = true;
          client.from("reviews").update(changes).eq("id", row.id).then(function (result) {
            if (result.error) throw result.error;
            refreshBadges();
            showTab("reviews");
          }).catch(function (error) { button.disabled = false; window.alert(errorText(error)); });
        }
        if (canWrite()) {
          if (row.status !== "approved") {
            var approve = el("button", "mini", "Approve"); approve.type = "button";
            approve.addEventListener("click", function () { update({ status: "approved" }, approve); });
            actions.appendChild(approve);
          }
          if (row.status !== "rejected") {
            var reject = el("button", "mini danger", "Reject"); reject.type = "button";
            reject.addEventListener("click", function () { update({ status: "rejected", featured: false }, reject); });
            actions.appendChild(reject);
          }
          if (row.status === "approved") {
            var feature = el("button", "mini", row.featured ? "Unfeature" : "Feature"); feature.type = "button";
            feature.addEventListener("click", function () { update({ featured: !row.featured }, feature); });
            actions.appendChild(feature);
          }
        }
        if (state.role === "owner") {
          var remove = el("button", "mini danger", "Delete"); remove.type = "button";
          remove.addEventListener("click", function () { deleteRow("reviews", row); });
          actions.appendChild(remove);
        }
        var actionCell = el("td"); actionCell.appendChild(actions); tr.appendChild(actionCell);
        body.appendChild(tr);
      });
      table.appendChild(body);
      content.appendChild(filterBar(["pending", "approved", "rejected"], body, "reviews"));
      content.appendChild(wrap(table));
    });
  }

  function renderInquiries(content) {
    return fetchRows("customer_inquiries").then(function (rows) {
      content.textContent = "";
      content.appendChild(el("h2", null, "Customer inquiries"));
      if (!rows.length) return content.appendChild(el("p", null, "No customer inquiries yet."));
      var table = el("table");
      table.appendChild(headRow(["Received", "Name", "Contact", "Subject", "Message", "Status", "Internal note", ""]));
      var body = el("tbody");
      rows.forEach(function (row) {
        var tr = el("tr");
        tr.dataset.status = row.status;
        tr.dataset.search = [row.name, row.email, row.phone, row.subject, row.message].join(" ").toLowerCase();
        tr.appendChild(cell(new Date(row.created_at).toLocaleString()));
        tr.appendChild(cell(row.name));
        tr.appendChild(cell(row.email + (row.phone ? " \u00B7 " + row.phone : "")));
        tr.appendChild(cell(row.subject));
        tr.appendChild(cell(row.message));
        var status = statusSelect(["new", "replied", "closed"], row.status);
        status.disabled = !canWrite();
        var statusCell = el("td"); statusCell.appendChild(status); tr.appendChild(statusCell);
        var note = el("input"); note.type = "text"; note.value = row.internal_note || ""; note.maxLength = 2000; note.disabled = !canWrite();
        var noteCell = el("td"); noteCell.appendChild(note); tr.appendChild(noteCell);
        var save = el("button", "mini", "Save"); save.type = "button"; save.hidden = !canWrite();
        save.addEventListener("click", function () {
          patch("customer_inquiries", row.id, { status: status.value, internal_note: note.value || null }, save);
        });
        var resolve = el("button", "mini", "Mark resolved"); resolve.type = "button"; resolve.hidden = !canWrite() || row.status === "closed";
        resolve.addEventListener("click", function () {
          status.value = "closed";
          tr.dataset.status = "closed";
          patch("customer_inquiries", row.id, { status: "closed", internal_note: note.value || null }, resolve);
        });
        var actionCell = el("td"); actionCell.appendChild(save); actionCell.appendChild(resolve); tr.appendChild(actionCell);
        body.appendChild(tr);
      });
      table.appendChild(body);
      content.appendChild(el("p", "form-note", "Status \u201Cclosed\u201D means the inquiry is resolved."));
      content.appendChild(filterBar(["new", "replied", "closed"], body, "inquiries"));
      content.appendChild(wrap(table));
    });
  }

  function renderQuotations(content) {
    return fetchRows("quotation_requests").then(function (rows) {
      content.textContent = "";
      content.appendChild(el("h2", null, "Quotation requests"));
      content.appendChild(el("p", "form-note", "Package and accommodation quotation enquiries submitted by public visitors."));
      if (!rows.length) return content.appendChild(el("p", null, "No quotation requests yet."));
      var table = el("table");
      table.appendChild(headRow(["Received", "Customer", "Contact", "Selection", "Date / people", "Requirements", "Status", "Internal note", ""]));
      var body = el("tbody");
      rows.forEach(function (row) {
        var tr = el("tr");
        tr.appendChild(cell(new Date(row.created_at).toLocaleString()));
        tr.appendChild(cell(row.full_name));
        tr.appendChild(cell(row.email + " \u00B7 " + row.phone));
        tr.appendChild(cell((row.item_type || "custom") + (row.item_name ? " / " + row.item_name : "")));
        tr.appendChild(cell((row.preferred_date || "Flexible") + " \u00B7 " + row.people + " people"));
        tr.appendChild(cell(row.requirements || "\u2014"));
        var status = statusSelect(["pending", "under_review", "quote_sent", "completed", "cancelled"], row.status);
        status.disabled = !canWrite();
        var statusCell = el("td"); statusCell.appendChild(status); tr.appendChild(statusCell);
        var note = el("input"); note.type = "text"; note.value = row.internal_note || ""; note.maxLength = 2000; note.disabled = !canWrite();
        var noteCell = el("td"); noteCell.appendChild(note); tr.appendChild(noteCell);
        var save = el("button", "mini", "Save"); save.type = "button"; save.hidden = !canWrite();
        save.addEventListener("click", function () {
          patch("quotation_requests", row.id, { status: status.value, internal_note: note.value || null }, save);
        });
        var actionCell = el("td"); actionCell.appendChild(save); tr.appendChild(actionCell);
        body.appendChild(tr);
      });
      table.appendChild(body);
      content.appendChild(wrap(table));
    });
  }

  /* ---------------------------------------------------------------------------
     Content lists + editor (destinations, packages, guides, gallery, ...)
     Image fields use the shared drag-and-drop uploader (assets/js/uploader.js).
     --------------------------------------------------------------------------- */
  function currentTab() { return window.moyendaAdmin.current; }

  var PUBLIC_PATH_MARKER = "/storage/v1/object/public/" + storageBucket + "/";

  function storagePathFromUrl(url) {
    if (typeof url !== "string") return null;
    var at = url.indexOf(PUBLIC_PATH_MARKER);
    return at === -1 ? null : decodeURIComponent(url.slice(at + PUBLIC_PATH_MARKER.length).split("?")[0]);
  }

  function publicUrlFor(path) {
    return client.storage.from(storageBucket).getPublicUrl(path).data.publicUrl;
  }

  /* The picture a row currently shows publicly (uploaded URL first, then older storage/asset paths). */
  function rowImage(spec, row) {
    if (!row) return "";
    var fields = (spec.images || []).map(function (image) { return image.field; });
    for (var i = 0; i < fields.length; i++) {
      var value = row[fields[i]];
      if (typeof value === "string" && value) return value;
      if (Array.isArray(value) && value[0]) return value[0];
    }
    if (row.storage_path) return publicUrlFor(row.storage_path);
    if (row.image_path) return row.image_path;
    return "";
  }

  function loadRefs(spec) {
    var refs = {};
    var jobs = Object.keys(spec.fields).filter(function (name) { return /^ref:/.test(spec.fields[name]); }).map(function (name) {
      var table = spec.fields[name].slice(4);
      var labelColumn = table === "destinations" ? "name" : "title";
      return client.from(table).select("id," + labelColumn).order("created_at", { ascending: true }).limit(500).then(function (result) {
        if (result.error) throw result.error;
        refs[name] = (result.data || []).map(function (item) { return { id: item.id, label: item.name || item.title || item.id }; });
      });
    });
    return Promise.all(jobs).then(function () { return refs; });
  }

  function reorder(tableName, rows, index, direction) {
    var target = index + direction;
    if (target < 0 || target >= rows.length) return Promise.resolve();
    var ordered = rows.slice();
    var moved = ordered.splice(index, 1)[0];
    ordered.splice(target, 0, moved);
    var jobs = [];
    ordered.forEach(function (item, position) {
      var wanted = (position + 1) * 10;
      if (Number(item.sort_order) !== wanted) {
        jobs.push(client.from(tableName).update({ sort_order: wanted }).eq("id", item.id).then(function (result) {
          if (result.error) throw result.error;
        }));
      }
    });
    return Promise.all(jobs);
  }

  function renderContent(content, tableName) {
    var spec = SPECS[tableName];
    return fetchRows(tableName, spec.order).then(function (rows) {
      content.textContent = "";
      var header = el("div", "row-actions");
      header.style.justifyContent = "space-between";
      header.style.alignItems = "center";
      header.appendChild(el("h2", null, spec.listLabel || spec.label + "s"));
      if (canWrite() && spec.allowCreate !== false) {
        var add = el("button", "btn btn-green", "New " + spec.label.toLowerCase());
        add.type = "button";
        add.addEventListener("click", function () { editor(content, tableName, null); });
        header.appendChild(add);
      }
      content.appendChild(header);
      if (spec.help) content.appendChild(el("p", "form-note", spec.help));
      if (!rows.length) {
        content.appendChild(el("p", null, "Nothing here yet."));
        return;
      }
      var canReorder = canWrite() && Boolean(spec.reorder) && rows.length > 1;
      var table = el("table");
      table.appendChild(headRow((spec.images ? ["Image"] : []).concat(spec.columns.filter(function (c) { return c !== "image_path"; }), ["Actions"])));
      var body = el("tbody");
      rows.forEach(function (row, index) {
        var tr = el("tr");
        if (spec.images) {
          var imageCell = el("td");
          var source = rowImage(spec, row);
          if (source) {
            var thumbImg = el("img", "admin-thumb");
            thumbImg.src = source; thumbImg.alt = ""; thumbImg.loading = "lazy";
            imageCell.appendChild(thumbImg);
          } else {
            imageCell.appendChild(el("span", "form-note", "No image"));
          }
          tr.appendChild(imageCell);
        }
        spec.columns.filter(function (c) { return c !== "image_path"; }).forEach(function (column) {
          var value = row[column];
          var shown = value === null || value === undefined || value === "" ? "\u2014" :
            (typeof value === "boolean" ? (value ? "Yes" : "No") :
            (Array.isArray(value) ? value.join(", ") :
            (column.indexOf("_at") !== -1 ? new Date(value).toLocaleDateString() : String(value))));
          tr.appendChild(cell(shown));
        });
        var actions = el("div", "row-actions");
        if (canReorder) {
          var up = el("button", "mini", "\u2191"); up.type = "button"; up.title = "Move up"; up.setAttribute("aria-label", "Move up");
          up.disabled = index === 0;
          up.addEventListener("click", function () {
            reorder(tableName, rows, index, -1).then(function () { showTab(currentTab(tableName)); }).catch(function (e) { window.alert(errorText(e)); });
          });
          var down = el("button", "mini", "\u2193"); down.type = "button"; down.title = "Move down"; down.setAttribute("aria-label", "Move down");
          down.disabled = index === rows.length - 1;
          down.addEventListener("click", function () {
            reorder(tableName, rows, index, 1).then(function () { showTab(currentTab(tableName)); }).catch(function (e) { window.alert(errorText(e)); });
          });
          actions.appendChild(up); actions.appendChild(down);
        }
        if (canWrite() && (row.status === "draft" || row.status === "published") && spec.fields.status) {
          var toggle = el("button", "mini", row.status === "published" ? "Unpublish" : "Publish"); toggle.type = "button";
          toggle.addEventListener("click", function () {
            var patchBody = { status: row.status === "published" ? "draft" : "published" };
            if (tableName === "blog_posts" && patchBody.status === "published" && !row.published_at) patchBody.published_at = new Date().toISOString();
            if (Object.prototype.hasOwnProperty.call(row, "updated_at")) patchBody.updated_at = new Date().toISOString();
            toggle.disabled = true;
            client.from(tableName).update(patchBody).eq("id", row.id).then(function (result) {
              if (result.error) throw result.error;
              showTab(currentTab(tableName));
            }).catch(function (e) { toggle.disabled = false; window.alert(errorText(e)); });
          });
          actions.appendChild(toggle);
        }
        if (canWrite()) {
          var edit = el("button", "mini", "Edit"); edit.type = "button";
          edit.addEventListener("click", function () { editor(content, tableName, row); });
          actions.appendChild(edit);
        }
        if (state.role === "owner") {
          var remove = el("button", "mini danger", "Delete"); remove.type = "button";
          remove.addEventListener("click", function () { deleteRow(tableName, row); });
          actions.appendChild(remove);
        }
        var actionCell = el("td"); actionCell.appendChild(actions); tr.appendChild(actionCell);
        body.appendChild(tr);
      });
      table.appendChild(body);
      content.appendChild(wrap(table));
    });
  }

  function editor(content, tableName, row) {
    var spec = SPECS[tableName];
    loadRefs(spec).then(function (refs) { buildEditor(content, tableName, row, refs); }).catch(function (error) {
      content.textContent = "";
      content.appendChild(el("p", "admin-msg err", "Could not open the editor: " + errorText(error)));
    });
  }

  function buildEditor(content, tableName, row, refs) {
    var spec = SPECS[tableName];
    content.textContent = "";
    content.appendChild(el("h2", null, (row ? "Edit " : "New ") + spec.label.toLowerCase()));
    if (spec.help) content.appendChild(el("p", "form-note", spec.help));
    var form = el("form", "admin-form");
    var grid = el("div", "field-grid");
    var uploaders = {};
    var limits = { body: 30000, description: 5000, answer: 4000, value: 5000, summary: 400, excerpt: 400, question: 400, includes: 2000, bio: 3000 };

    Object.keys(spec.fields).forEach(function (name) {
      var type = spec.fields[name];
      var label = el("label", type === "long" ? "full" : "");
      var caption = (spec.labels && spec.labels[name]) || name.replace(/_/g, " ");
      var input;
      var value = row && row[name] !== null && row[name] !== undefined ? row[name] : "";
      if (type === "bool") {
        label.className = "switch-row full";
        input = el("input"); input.type = "checkbox"; input.checked = row ? Boolean(row[name]) : Boolean(spec.defaults && spec.defaults[name]);
        input.name = name;
        label.appendChild(input);
        label.appendChild(el("span", null, caption));
        grid.appendChild(label);
        return;
      }
      label.appendChild(document.createTextNode(caption));
      if (type === "long") {
        input = el("textarea");
        input.value = value;
        input.maxLength = limits[name] || 2000;
        if (tableName === "blog_posts" && name === "body") input.rows = 16;
      } else if (type.indexOf("enum:") === 0) {
        input = el("select");
        type.slice(5).split(",").forEach(function (option) {
          var optionNode = el("option", null, option);
          optionNode.value = option;
          if (option === value) optionNode.selected = true;
          input.appendChild(optionNode);
        });
      } else if (type.indexOf("ref:") === 0) {
        input = el("select");
        var none = el("option", null, "\u2014 None \u2014"); none.value = ""; input.appendChild(none);
        (refs[name] || []).forEach(function (option) {
          var node = el("option", null, option.label); node.value = option.id;
          if (option.id === value) node.selected = true;
          input.appendChild(node);
        });
      } else if (type === "int") {
        input = el("input"); input.type = "number"; input.value = value === "" ? "0" : value;
        input.min = "0"; input.step = "1";
      } else if (type === "decimal") {
        input = el("input"); input.type = "number"; input.step = "0.01"; input.min = "0"; input.value = value;
      } else if (type === "array") {
        input = el("input"); input.type = "text";
        input.value = Array.isArray(value) ? value.join(", ") : value;
        input.placeholder = "Separate values with commas";
      } else if (type === "timestamp") {
        input = el("input"); input.type = "datetime-local"; input.value = value ? toLocalInput(value) : "";
      } else if (type === "date") {
        input = el("input"); input.type = "date"; input.value = value ? String(value).slice(0, 10) : "";
      } else {
        input = el("input"); input.type = "text"; input.value = value;
        var textLimits = {
          title: tableName === "packages" ? 160 : 200,
          name: 160, slug: 120, author_name: 120, duration: 120,
          price_text: 160, summary: 400, excerpt: 400
        };
        input.maxLength = textLimits[name] || 300;
      }
      input.name = name;
      if (["title", "name", "content_key", "value", "question", "answer", "alt_text"].indexOf(name) !== -1) input.required = true;
      if (name === "title" || name === "name") input.minLength = 2;
      var requiredFields = {
        payments: ["booking_id", "amount", "payment_date", "payment_method"],
        expenses: ["expense_date", "category", "description", "amount"],
        tour_assignments: ["booking_id"],
        vehicles: ["registration_number"],
        tour_guides: ["full_name"],
        reviews: ["rating"]
      }[tableName] || [];
      if (requiredFields.indexOf(name) !== -1) input.required = true;
      if ((tableName === "payments" || tableName === "expenses") && name === "amount") input.min = "0.01";
      if (name === "rating") { input.min = "1"; input.max = "5"; }
      label.appendChild(input);
      if (tableName === "blog_posts" && name === "body") {
        var counter = el("span", "form-note", input.value.length + " / 30000 characters");
        counter.setAttribute("aria-live", "polite");
        input.addEventListener("input", function () {
          counter.textContent = input.value.length + " / 30000 characters";
        });
        label.appendChild(counter);
      }
      grid.appendChild(label);
    });

    /* Image upload areas (drag and drop, preview, replace, remove) */
    (spec.images || []).forEach(function (image) {
      var holder = el("div", "full");
      var current;
      if (image.multiple) current = row && Array.isArray(row[image.field]) ? row[image.field] : [];
      else {
        current = row && row[image.field] ? row[image.field] : null;
        if (!current && row && image.legacy) {
          if (image.legacy === "gallery") current = row.storage_path ? publicUrlFor(row.storage_path) : (row.image_path || null);
          else current = row[image.legacy] || null;
        }
      }
      var galleryCreate = tableName === "gallery_items" && !row;
      uploaders[image.field] = window.MoyendaUploader.create({
        client: client, bucket: storageBucket, folder: image.folder,
        multiple: Boolean(image.multiple) || galleryCreate, label: image.label,
        hint: image.hint, value: current
      });
      holder.appendChild(uploaders[image.field].element);
      grid.appendChild(holder);
    });

    form.appendChild(grid);
    var message = el("div", "admin-msg");
    message.setAttribute("role", "status");
    var save = el("button", "btn btn-gold", "Save"); save.type = "submit"; save.style.marginTop = "18px";
    var cancel = el("button", "mini", "Cancel"); cancel.type = "button"; cancel.style.marginLeft = "10px";
    cancel.addEventListener("click", function () {
      var dirty = Object.keys(uploaders).some(function (key) { return uploaders[key].isDirty(); });
      if (dirty && !window.confirm("Discard your unsaved image changes?")) return;
      showTab(currentTab(tableName));
    });
    form.appendChild(save); form.appendChild(cancel); form.appendChild(message);

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!form.reportValidity()) return;
      var body = {};
      Object.keys(spec.fields).forEach(function (name) {
        var input = form.elements.namedItem(name);
        var type = spec.fields[name];
        if (type === "bool") { body[name] = input.checked; return; }
        var value = input.value.trim();
        if (type === "int") body[name] = value === "" ? 0 : Number(value);
        else if (type === "timestamp") body[name] = value ? new Date(value).toISOString() : null;
        else if (type === "date") body[name] = value || null;
        else if (type === "array") body[name] = value ? value.split(",").map(function (item) { return item.trim(); }).filter(Boolean) : [];
        else body[name] = value === "" ? null : value;
      });
      if (tableName === "packages" && Array.isArray(body.activities) &&
          (body.activities.length > 25 || body.activities.some(function (item) { return item.length > 100; }))) {
        message.className = "admin-msg err";
        message.textContent = "Activities must have no more than 25 entries, with each entry 100 characters or fewer.";
        return;
      }
      if (Object.prototype.hasOwnProperty.call(body, "slug")) {
        body.slug = slugify(body.slug || body.name || body.title || "");
        if (!/^[a-z0-9-]{3,120}$/.test(body.slug)) {
          message.className = "admin-msg err";
          message.textContent = "The slug must be 3–120 characters using lowercase letters, numbers, and hyphens. Add a longer title or name.";
          return;
        }
      }
      if (tableName === "blog_posts" && body.status === "published" && !body.published_at) body.published_at = new Date().toISOString();
      if (row && Object.prototype.hasOwnProperty.call(row, "updated_at")) body.updated_at = new Date().toISOString();
      save.disabled = true;
      cancel.disabled = true;
      message.className = "admin-msg";
      message.textContent = Object.keys(uploaders).some(function (key) { return uploaders[key].hasPending(); }) ? "Uploading images\u2026" : "Saving\u2026";
      saveRecord(tableName, row, body, uploaders)
        .then(function () {
          message.className = "admin-msg ok";
          message.textContent = body.status === "draft" ? "Saved as a draft. Publish it when it is ready for the public website." :
            "Saved successfully. Published content appears on the public website.";
          setTimeout(function () {
            /* only return to the list if the admin is still looking at this form */
            if (document.body.contains(form)) showTab(currentTab(tableName));
          }, 700);
        })
        .catch(function (error) {
          message.className = "admin-msg err";
          var fixHint = tableName === "blog_posts" || tableName === "destinations" || tableName === "activities" ?
            " Check the required title/name, lowercase slug (3–120 characters), and the field length limits shown in the form." :
            (tableName === "packages" ? " Check that the title is 2–160 characters and any optional description, duration, price, activities, or image is within its limit." :
            " Check required fields and the length limits shown in the form.");
          message.textContent = errorText(error) + fixHint +
            (Object.keys(uploaders).length ? " Nothing was lost: your existing images are unchanged." : "");
          save.disabled = false;
          cancel.disabled = false;
        });
    });
    var nameField = form.elements.namedItem("name") || form.elements.namedItem("title");
    var slugField = form.elements.namedItem("slug");
    var statusField = form.elements.namedItem("status");
    var publishedAtField = form.elements.namedItem("published_at");
    if (statusField && publishedAtField && statusField.value === "published" && !publishedAtField.value) {
      publishedAtField.value = toLocalInput(new Date().toISOString());
    }
    if (statusField && publishedAtField) {
      statusField.addEventListener("change", function () {
        if (statusField.value === "published" && !publishedAtField.value) {
          publishedAtField.value = toLocalInput(new Date().toISOString());
        }
      });
    }
    if (nameField && slugField && !slugField.value) {
      nameField.addEventListener("input", function () {
        if (!slugField.dataset.edited) slugField.value = slugify(nameField.value);
      });
      slugField.addEventListener("input", function () { slugField.dataset.edited = "1"; });
    }
    content.appendChild(form);
  }

  function slugify(text) {
    return String(text || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/['\u2019]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 120)
      .replace(/-+$/g, "");
  }

  /* Uploads pending images first, then writes the record. If an upload fails, the record is not touched. */
  function saveRecord(tableName, row, body, uploaders) {
    var spec = SPECS[tableName];
    var imageSpecs = spec.images || [];
    var fields = Object.keys(uploaders);
    return fields.reduce(function (chain, field) {
      return chain.then(function (results) {
        return uploaders[field].commit().then(function (value) { results[field] = value; return results; });
      });
    }, Promise.resolve({})).then(function (results) {
      var creates = [];
      imageSpecs.forEach(function (image) {
        var value = results[image.field];
        var legacyHadImage = row && image.legacy && image.legacy !== "gallery" && row[image.legacy];
        if (image.multiple) { body[image.field] = value || []; return; }
        if (tableName === "gallery_items" && !row) {
          creates = Array.isArray(value) ? value : (value ? [value] : []);
          return;
        }
        if (typeof value === "string" && /^https:\/\//i.test(value)) {
          body[image.field] = value;
        } else if (!value) {
          body[image.field] = null;
          if (legacyHadImage) body[image.legacy] = null;                         /* the user removed the old picture */
          if (tableName === "gallery_items" && row) { body.image_path = null; body.storage_path = null; }
        }
        /* value is an older assets/ path that was left alone: keep the legacy column as it is */
      });
      if (tableName === "gallery_items") {
        if (row) {
          var hasImage = body.image_url || (row.image_path && body.image_path !== null) || (row.storage_path && body.storage_path !== null);
          if (!hasImage) throw new Error("A gallery item needs an image. Add one before saving.");
          if (body.image_url) { body.image_path = null; body.storage_path = null; }
        } else {
          if (!creates.length) throw new Error("Add at least one image for the gallery.");
        }
      }
      if (tableName === "gallery_items" && !row) {
        var rows = creates.map(function (url, index) {
          var copy = {};
          Object.keys(body).forEach(function (k) { copy[k] = body[k]; });
          copy.image_url = url;
          if (creates.length > 1 && copy.title) copy.title = copy.title + " " + (index + 1);
          if (!copy.alt_text) copy.alt_text = copy.title;
          copy.sort_order = Number(body.sort_order || 0) + index;
          return copy;
        });
        return client.from(tableName).insert(rows).then(function (result) { if (result.error) throw result.error; });
      }
      var query = row ? client.from(tableName).update(body).eq("id", row.id) : client.from(tableName).insert(body);
      return query.then(function (result) { if (result.error) throw result.error; });
    });
  }

  function deleteRow(tableName, row) {
    var spec = SPECS[tableName];
    if (!window.confirm("Delete this " + spec.label.toLowerCase() + " permanently? This cannot be undone.")) return;
    client.from(tableName).delete().eq("id", row.id).then(function (result) {
      if (result.error) throw result.error;
      var paths = [];
      if (row.storage_path) paths.push(row.storage_path);
      (spec.images || []).forEach(function (image) {
        [].concat(row[image.field] || []).forEach(function (url) {
          var path = storagePathFromUrl(url);
          if (path) paths.push(path);
        });
      });
      if (!paths.length) return;
      return client.storage.from(storageBucket).remove(paths).then(function (storageResult) {
        if (storageResult.error) throw new Error("The record was deleted, but its stored image(s) could not be removed: " + errorText(storageResult.error));
      });
    }).then(function () {
      showTab(currentTab(tableName));
    }).catch(function (error) {
      window.alert(errorText(error));
      showTab(currentTab(tableName));
    });
  }

  function renderUnanswered(content) {
    return fetchRows("unanswered_questions").then(function (rows) {
      content.textContent = "";
      content.appendChild(el("h2", null, "Unanswered questions"));
      content.appendChild(el("p", "form-note", "Questions escalated by the optional AI guide. Add a verified FAQ entry, then mark the question answered."));
      if (!rows.length) return content.appendChild(el("p", null, "No unanswered questions yet."));
      var table = el("table");
      table.appendChild(headRow(["Received", "Question", "Status", "Internal note", ""]));
      var body = el("tbody");
      rows.forEach(function (row) {
        var tr = el("tr");
        tr.appendChild(cell(new Date(row.created_at).toLocaleString()));
        tr.appendChild(cell(row.question));
        var status = statusSelect(["open", "escalated", "answered", "dismissed"], row.status);
        status.disabled = !canWrite();
        var statusCell = el("td"); statusCell.appendChild(status); tr.appendChild(statusCell);
        var note = el("input"); note.type = "text"; note.value = row.admin_notes || ""; note.maxLength = 2000; note.disabled = !canWrite();
        var noteCell = el("td"); noteCell.appendChild(note); tr.appendChild(noteCell);
        var save = el("button", "mini", "Save"); save.type = "button"; save.hidden = !canWrite();
        save.addEventListener("click", function () { patch("unanswered_questions", row.id, { status: status.value, admin_notes: note.value || null }, save); });
        var actionCell = el("td"); actionCell.appendChild(save); tr.appendChild(actionCell);
        body.appendChild(tr);
      });
      table.appendChild(body);
      content.appendChild(wrap(table));
    });
  }

  function renderConversations(content) {
    return fetchRows("conversations").then(function (rows) {
      content.textContent = "";
      content.appendChild(el("h2", null, "Conversations"));
      content.appendChild(el("p", "form-note", "Most recent first. Message text remains restricted to authenticated administrators."));
      if (!rows.length) return content.appendChild(el("p", null, "No conversations yet."));
      var search = el("input");
      search.type = "search";
      search.placeholder = "Search conversation IDs or pages";
      search.setAttribute("aria-label", "Search conversations");
      search.style.marginBottom = "12px";
      content.appendChild(search);
      var table = el("table");
      table.appendChild(headRow(["Started", "Page", "Conversation ID"]));
      var body = el("tbody");
      function renderRows(filtered) {
        body.textContent = "";
        filtered.slice(0, 100).forEach(function (row) {
        var tr = el("tr");
        tr.appendChild(cell(new Date(row.created_at).toLocaleString()));
        tr.appendChild(cell(row.page_path || "\u2014"));
        var idCell = el("td");
        var view = el("button", "mini", "View messages");
        view.type = "button";
        view.disabled = !row.id;
        view.addEventListener("click", function () {
          client.from("messages").select("role,content,created_at,escalated").eq("conversation_id", row.id).order("created_at", { ascending: true }).limit(200)
            .then(function (result) {
              if (result.error) throw result.error;
              content.textContent = "";
              content.appendChild(el("h2", null, "Conversation messages"));
              content.appendChild(el("p", "form-note", "Private administrator view. Customer personal text must not be shared publicly."));
              var back = el("button", "mini", "Back to conversations"); back.type = "button";
              back.addEventListener("click", function () { showTab("conversations"); });
              content.appendChild(back);
              if (!result.data || !result.data.length) {
                content.appendChild(el("p", null, "No messages have been stored for this conversation."));
                return;
              }
              result.data.forEach(function (message) {
                var item = el("div", "admin-msg");
                item.textContent = (message.role === "assistant" ? "Assistant" : "Visitor") + " · " +
                  new Date(message.created_at).toLocaleString() + "\n" + (message.content || "");
                content.appendChild(item);
              });
            }).catch(function (error) {
              content.appendChild(el("p", "admin-msg err", errorText(error)));
            });
        });
        idCell.appendChild(view);
        tr.appendChild(idCell);
        body.appendChild(tr);
        });
      }
      renderRows(rows);
      search.addEventListener("input", function () {
        var term = search.value.trim().toLowerCase();
        renderRows(rows.filter(function (row) {
          return !term || String(row.id || "").toLowerCase().indexOf(term) !== -1 ||
            String(row.page_path || "").toLowerCase().indexOf(term) !== -1;
        }));
      });
      table.appendChild(body);
      content.appendChild(wrap(table));
    });
  }

  function renderAssignments(content) {
    return Promise.all([fetchRows("bookings"), fetchRows("tour_assignments"), fetchRows("tour_guides"), fetchRows("vehicles")]).then(function (values) {
      var bookings = values[0];
      var assignments = values[1];
      var guides = values[2];
      var vehicles = values[3];
      content.textContent = "";
      content.appendChild(el("h2", null, "Guide and vehicle assignments"));
      content.appendChild(el("p", "form-note", "Assign each booking once. The database rejects overlapping guide or vehicle time slots."));
      if (!canWrite()) return content.appendChild(el("p", null, "Your role can view assignments but cannot change them."));
      if (!bookings.length) return content.appendChild(el("p", null, "Create a booking before assigning a tour."));
      var form = el("form", "admin-form");
      var grid = el("div", "field-grid");
      function addSelect(labelText, name, rows, textFor, allowEmpty) {
        var label = el("label");
        label.appendChild(document.createTextNode(labelText));
        var select = el("select");
        if (allowEmpty) {
          var empty = el("option", null, "Unassigned"); empty.value = ""; select.appendChild(empty);
        }
        rows.forEach(function (item) {
          var option = el("option", null, textFor(item)); option.value = item.id; select.appendChild(option);
        });
        select.name = name; label.appendChild(select); grid.appendChild(label); return select;
      }
      var booking = addSelect("Booking", "booking_id", bookings, function (item) {
        return item.tour_date + " · " + item.full_name + " · " + item.activity;
      }, false);
      var guide = addSelect("Tour guide", "guide_id", guides.filter(function (item) { return item.status === "available"; }), function (item) { return item.full_name; }, true);
      var vehicle = addSelect("Vehicle", "vehicle_id", vehicles.filter(function (item) { return item.status === "available"; }), function (item) { return item.name + " · " + item.registration_number; }, true);
      function addDate(labelText, name) {
        var label = el("label"); label.appendChild(document.createTextNode(labelText));
        var input = el("input"); input.type = "datetime-local"; input.name = name; label.appendChild(input); grid.appendChild(label); return input;
      }
      var start = addDate("Start time", "start_at");
      var end = addDate("End time", "end_at");
      var noteLabel = el("label", "full"); noteLabel.appendChild(document.createTextNode("Internal notes"));
      var note = el("textarea"); note.name = "notes"; note.maxLength = 2000; noteLabel.appendChild(note); grid.appendChild(noteLabel);
      form.appendChild(grid);
      var save = el("button", "btn btn-gold", "Save assignment"); save.type = "submit"; form.appendChild(save);
      var message = el("div", "admin-msg"); form.appendChild(message);
      function loadAssignment() {
        var current = assignments.filter(function (item) { return item.booking_id === booking.value; })[0];
        guide.value = current && current.guide_id || "";
        vehicle.value = current && current.vehicle_id || "";
        start.value = current && current.start_at ? toLocalInput(current.start_at) : "";
        end.value = current && current.end_at ? toLocalInput(current.end_at) : "";
        note.value = current && current.notes || "";
      }
      booking.addEventListener("change", loadAssignment);
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        if (start.value && end.value && new Date(end.value) <= new Date(start.value)) {
          message.className = "admin-msg err"; message.textContent = "End time must be after the start time."; return;
        }
        var existing = assignments.filter(function (item) { return item.booking_id === booking.value; })[0];
        var payload = {
          booking_id: booking.value, guide_id: guide.value || null, vehicle_id: vehicle.value || null,
          start_at: start.value ? new Date(start.value).toISOString() : null,
          end_at: end.value ? new Date(end.value).toISOString() : null, notes: note.value || null
        };
        save.disabled = true;
        client.from("tour_assignments").upsert(payload, { onConflict: "booking_id" }).then(function (result) {
          if (result.error) throw result.error;
          showTab("assignments");
        }).catch(function (error) {
          message.className = "admin-msg err"; message.textContent = errorText(error); save.disabled = false;
        });
      });
      content.appendChild(form);
      loadAssignment();
    }).catch(function (error) {
      content.textContent = ""; content.appendChild(el("p", "admin-msg err", errorText(error)));
    });
  }

  function renderCalendar(content) {
    return Promise.all([
      fetchRows("bookings"),
      fetchRows("tour_assignments"),
      fetchRows("tour_guides"),
      fetchRows("vehicles")
    ]).then(function (values) {
      var bookings = values[0];
      var assignments = values[1];
      var guides = values[2];
      var vehicles = values[3];
      content.textContent = "";
      content.appendChild(el("h2", null, "Tour calendar"));
      content.appendChild(el("p", "form-note", "Upcoming tours and guide/vehicle assignments."));
      if (canWrite()) {
        var assign = el("button", "btn btn-green", "Manage assignments"); assign.type = "button";
        assign.addEventListener("click", function () { showTab("assignments"); });
        content.appendChild(assign);
      }
      var guideNames = {};
      var vehicleNames = {};
      guides.forEach(function (item) { guideNames[item.id] = item.full_name; });
      vehicles.forEach(function (item) { vehicleNames[item.id] = item.name; });
      var upcoming = bookings.filter(function (row) {
        return row.tour_date && row.status !== "cancelled";
      }).sort(function (a, b) { return String(a.tour_date).localeCompare(String(b.tour_date)); });
      if (!upcoming.length) return content.appendChild(el("p", null, "No scheduled tours yet."));
      var table = el("table");
      table.appendChild(headRow(["Start", "End", "Guest", "Activity", "Status", "Guide", "Vehicle"]));
      var body = el("tbody");
      upcoming.forEach(function (row) {
        var assignment = assignments.filter(function (item) { return item.booking_id === row.id; })[0];
        var tr = el("tr");
        tr.appendChild(cell(row.tour_date));
        tr.appendChild(cell(row.end_date || "\u2014"));
        tr.appendChild(cell(row.full_name));
        tr.appendChild(cell(row.activity));
        tr.appendChild(cell(pill(row.status)));
        tr.appendChild(cell(assignment && assignment.guide_id ? (guideNames[assignment.guide_id] || "Unassigned guide") : "\u2014"));
        tr.appendChild(cell(assignment && assignment.vehicle_id ? (vehicleNames[assignment.vehicle_id] || "Unassigned vehicle") : "\u2014"));
        body.appendChild(tr);
      });
      table.appendChild(body);
      content.appendChild(wrap(table));
    });
  }

  function renderFinancials(content) {
    return Promise.all([
      fetchRows("payments"),
      fetchRows("expenses")
    ]).then(function (values) {
      var payments = values[0];
      var expenses = values[1];
      var received = 0;
      var refunds = 0;
      payments.forEach(function (row) {
        var amount = Number(row.amount || 0);
        if (row.payment_type === "refund") refunds += amount;
        else received += amount;
      });
      var spent = expenses.reduce(function (sum, row) { return sum + Number(row.amount || 0); }, 0);
      content.textContent = "";
      content.appendChild(el("h2", null, "Financial reports"));
      var cards = el("div", "dash-cards");
      cards.appendChild(statCard("box", "Revenue received", received.toFixed(2), "green"));
      cards.appendChild(statCard("file", "Refunds", refunds.toFixed(2), "red"));
      cards.appendChild(statCard("file", "Total expenses", spent.toFixed(2), "gold"));
      cards.appendChild(statCard("chart", "Net result", (received - refunds - spent).toFixed(2), "blue"));
      content.appendChild(cards);
      var exportRows = [["Type", "Date", "Amount", "Reference"]];
      payments.forEach(function (row) {
        exportRows.push(["Payment", row.payment_date, row.amount, row.transaction_reference || ""]);
      });
      expenses.forEach(function (row) {
        exportRows.push(["Expense", row.expense_date, "-" + row.amount, row.category]);
      });
      var exportButton = el("button", "mini", "Download CSV");
      exportButton.type = "button";
      exportButton.addEventListener("click", function () {
        downloadCsv("moyenda-financial-report.csv", exportRows);
      });
      content.appendChild(exportButton);
    });
  }

  function downloadCsv(filename, rows) {
    var csv = rows.map(function (row) {
      return row.map(function (value) {
        return '"' + String(value == null ? "" : value).replace(/"/g, '""') + '"';
      }).join(",");
    }).join("\r\n");
    var blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = el("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function renderReadOnlyLogs(content) {
    return fetchRows("activity_logs").then(function (rows) {
      content.textContent = "";
      content.appendChild(el("h2", null, "Activity logs"));
      content.appendChild(el("p", "form-note", "Append-only security and administration events."));
      if (!rows.length) return content.appendChild(el("p", null, "No activity logs yet."));
      var table = el("table");
      table.appendChild(headRow(["Time", "Action", "Entity", "Record", "Details"]));
      var body = el("tbody");
      rows.slice(0, 300).forEach(function (row) {
        var tr = el("tr");
        tr.appendChild(cell(new Date(row.created_at).toLocaleString()));
        tr.appendChild(cell(row.action));
        tr.appendChild(cell(row.entity_type));
        tr.appendChild(cell(row.entity_id || "\u2014"));
        tr.appendChild(cell(row.details ? JSON.stringify(row.details) : "\u2014"));
        body.appendChild(tr);
      });
      table.appendChild(body);
      content.appendChild(wrap(table));
    });
  }

  function renderStaff(content) {
    return client.from("admin_users").select("user_id,role,created_at").then(function (result) {
      if (result.error) throw result.error;
      content.textContent = "";
      content.appendChild(el("h2", null, "Staff and permissions"));
      content.appendChild(el("p", "form-note", "Existing Supabase Auth users must be invited or created in Supabase first. Roles are owner, editor or viewer."));
      var rows = result.data || [];
      if (!rows.length) return content.appendChild(el("p", null, "No staff roles configured."));
      var table = el("table");
      table.appendChild(headRow(["User ID", "Role", "Created", ""]));
      var body = el("tbody");
      rows.forEach(function (row) {
        var tr = el("tr");
        tr.appendChild(cell(row.user_id));
        var role = statusSelect(["owner", "editor", "viewer"], row.role);
        role.disabled = state.role !== "owner";
        var roleCell = el("td"); roleCell.appendChild(role); tr.appendChild(roleCell);
        tr.appendChild(cell(row.created_at ? new Date(row.created_at).toLocaleDateString() : "\u2014"));
        var save = el("button", "mini", "Save"); save.type = "button"; save.hidden = state.role !== "owner";
        save.addEventListener("click", function () {
          save.disabled = true;
          client.from("admin_users").update({ role: role.value }).eq("user_id", row.user_id)
            .then(function (response) {
              if (response.error) throw response.error;
              save.textContent = "Saved";
              window.setTimeout(function () { save.textContent = "Save"; save.disabled = false; }, 1200);
            })
            .catch(function (error) { save.disabled = false; window.alert(errorText(error)); });
        });
        var action = el("td"); action.appendChild(save); tr.appendChild(action);
        body.appendChild(tr);
      });
      table.appendChild(body);
      content.appendChild(wrap(table));
    });
  }

  function renderDocuments(content) {
    content.textContent = "";
    content.appendChild(el("h2", null, "Documents"));
    content.appendChild(el("p", "form-note", "Print branded quotations, booking summaries and financial reports using the browser print dialog."));
    var cards = el("div", "dash-cards");
    [
      ["Quotation", "printDocument", "quotations"],
      ["Booking confirmation", "printDocument", "booking"],
      ["Invoice / payment report", "printDocument", "invoice"],
      ["Tour summary", "printDocument", "tour"]
    ].forEach(function (pair) {
      var card = el("button", "dash-card tone-green");
      card.type = "button";
      card.innerHTML = '<span class="dash-ico">' + icon("file") + '</span><span class="dash-body"><strong>' + pair[0] + '</strong><span class="dash-label">Open printable document</span></span>';
      card.addEventListener("click", function () { openPrintDocument(pair[2]); });
      cards.appendChild(card);
    });
    content.appendChild(cards);
  }

  function openPrintDocument(kind) {
    var titles = { quotations: "Quotations", booking: "Booking Confirmations", invoice: "Invoices and Payments", tour: "Tour Summaries" };
    var tableName = kind === "quotations" ? "quotations" : (kind === "invoice" ? "payments" : "bookings");
    fetchRows(tableName).then(function (rows) {
      var win = window.open("", "_blank", "noopener,noreferrer");
      if (!win) return window.alert("Allow pop-ups to print documents.");
      var html = '<!doctype html><html><head><title>Moyenda Tour Guide - ' + titles[kind] +
        '</title><style>body{font-family:Arial,sans-serif;color:#172923;padding:32px}h1{color:#075c46}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ddd;padding:8px;text-align:left;font-size:12px}@media print{button{display:none}}</style></head><body><h1>Moyenda Tour Guide</h1><h2>' +
        titles[kind] + '</h2><table><thead><tr>';
      var keys = rows.length ? Object.keys(rows[0]).filter(function (key) { return key !== "internal_note"; }).slice(0, 10) : ["No records"];
      keys.forEach(function (key) { html += "<th>" + key.replace(/_/g, " ") + "</th>"; });
      html += "</tr></thead><tbody>";
      rows.slice(0, 500).forEach(function (row) {
        html += "<tr>";
        keys.forEach(function (key) { html += "<td>" + String(row[key] == null ? "" : row[key]).replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</td>"; });
        html += "</tr>";
      });
      html += '</tbody></table><button onclick="window.print()">Print / Save PDF</button></body></html>';
      win.document.open();
      win.document.write(html);
      win.document.close();
    }).catch(function (error) { window.alert(errorText(error)); });
  }

  function instagramRequest(functionName, payload) {
    return client.auth.getSession().then(function (sessionResult) {
      if (sessionResult.error) throw sessionResult.error;
      var session = sessionResult.data && sessionResult.data.session;
      if (!session || !session.access_token) throw new Error("Your admin session expired. Sign in again.");
      return fetch(window.MOYENDA_EDGE_FUNCTIONS_URL + "/" + functionName, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": window.MOYENDA_SUPABASE_KEY,
          "Authorization": "Bearer " + session.access_token
        },
        body: JSON.stringify(payload)
      }).then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (data) {
          if (!response.ok) throw new Error(data.error || "Instagram request failed (" + response.status + ").");
          return data;
        });
      });
    });
  }

  function toBase64(bytes) {
    var binary = "";
    new Uint8Array(bytes).forEach(function (byte) { binary += String.fromCharCode(byte); });
    return window.btoa(binary);
  }

  function encryptInstagramCredentials(publicJwk, credentials) {
    if (!window.crypto || !window.crypto.subtle) return Promise.reject(new Error("Secure encryption is not available in this browser. Use a current browser over HTTPS."));
    var iv = window.crypto.getRandomValues(new Uint8Array(12));
    return window.crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"])
      .then(function (aesKey) {
        return Promise.all([
          window.crypto.subtle.exportKey("raw", aesKey),
          window.crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, aesKey, new TextEncoder().encode(JSON.stringify(credentials)))
        ]);
      }).then(function (parts) {
        return window.crypto.subtle.importKey("jwk", publicJwk, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"])
          .then(function (rsaKey) {
            return window.crypto.subtle.encrypt({ name: "RSA-OAEP" }, rsaKey, parts[0]).then(function (wrappedKey) {
              return {
                encrypted_key: toBase64(wrappedKey),
                iv: toBase64(iv),
                ciphertext: toBase64(parts[1])
              };
            });
          });
      });
  }

  function renderSync(content) {
    return Promise.all([
      client.from("instagram_sync_status").select("*").eq("id", 1).maybeSingle(),
      client.from("instagram_media").select("id", { count: "exact", head: true })
    ]).then(function (results) {
      if (results[0].error) throw results[0].error;
      if (results[1].error) throw results[1].error;
      var status = results[0].data || {};
      var postCount = results[1].count === null ? Number(status.posts_stored || 0) : results[1].count;
      content.textContent = "";
      content.appendChild(el("h2", null, "Instagram"));

      var connected = Boolean(status.ig_account_id || status.account_username);
      var rows = [
        ["Connected account", status.account_username ? "@" + status.account_username : (connected ? "Connected" : "Not connected")],
        ["Last sync", status.last_synced_at || status.last_success_at ? new Date(status.last_synced_at || status.last_success_at).toLocaleString() : "Not yet"],
        ["Posts stored", String(postCount)],
        ["Token expires", status.token_expires_at ? new Date(status.token_expires_at).toLocaleString() : "Not available"],
        ["Token status", status.token_status || "unknown"],
        ["Last error", status.last_error ? (status.last_error_code ? "Code " + status.last_error_code + ": " : "") + status.last_error : "None"]
      ];
      var table = el("table"); var body = el("tbody");
      rows.forEach(function (pair) {
        var tr = el("tr"); tr.appendChild(cell(pair[0])); tr.appendChild(cell(pair[1])); body.appendChild(tr);
      });
      table.appendChild(body); content.appendChild(wrap(table));
      var message = el("div", "admin-msg");
      message.setAttribute("role", "status");
      content.appendChild(message);

      if (status.token_status === "expired") {
        content.appendChild(el("p", "admin-msg err", "Instagram access has expired. Refresh the token or reconnect the account before the next sync."));
      }

      if (!connected) {
        content.appendChild(el("h3", null, "Connect Instagram"));
        var help = el("p", "form-note");
        help.textContent = "In Meta for Developers, create or select your app and generate a short-lived User Access Token in Graph API Explorer. Grant instagram_basic, pages_show_list, and pages_read_engagement; add instagram_manage_insights only if you use insights.";
        content.appendChild(help);
        var links = el("p", "form-note");
        var dashboard = el("a", null, "Meta developer dashboard");
        dashboard.href = "https://developers.facebook.com/apps/";
        dashboard.target = "_blank"; dashboard.rel = "noopener";
        var explorer = el("a", null, "Graph API Explorer");
        explorer.href = "https://developers.facebook.com/tools/explorer/";
        explorer.target = "_blank"; explorer.rel = "noopener";
        links.appendChild(dashboard);
        links.appendChild(document.createTextNode(" \u00B7 "));
        links.appendChild(explorer);
        content.appendChild(links);
        if (!canWrite()) {
          content.appendChild(el("p", "form-note", "Only an owner or editor can connect Instagram."));
          return;
        }

        var form = el("form", "admin-form");
        form.noValidate = true;
        var grid = el("div", "field-grid");
        var appId = el("input"); appId.name = "app_id"; appId.required = true; appId.maxLength = 30; appId.inputMode = "numeric";
        var appSecret = el("input"); appSecret.name = "app_secret"; appSecret.type = "password"; appSecret.required = true; appSecret.maxLength = 256; appSecret.autocomplete = "off";
        var token = el("input"); token.name = "short_token"; token.type = "password"; token.required = true; token.maxLength = 2048; token.autocomplete = "off";
        [
          ["Meta App ID", appId],
          ["Meta App Secret", appSecret],
          ["Short-lived User Access Token", token]
        ].forEach(function (field) {
          var label = el("label", "full");
          label.appendChild(document.createTextNode(field[0]));
          label.appendChild(field[1]);
          grid.appendChild(label);
        });
        form.appendChild(grid);
        var connect = el("button", "btn btn-gold", "Connect Instagram");
        connect.type = "submit";
        var cancel = el("button", "mini", "Clear fields");
        cancel.type = "reset"; cancel.style.marginLeft = "10px";
        form.appendChild(connect); form.appendChild(cancel); form.appendChild(message);
        form.addEventListener("submit", function (event) {
          event.preventDefault();
          var appIdValue = appId.value.trim();
          var appSecretValue = appSecret.value;
          var tokenValue = token.value.trim();
          if (!/^[0-9]{5,30}$/.test(appIdValue)) {
            message.className = "admin-msg err";
            message.textContent = "Meta App ID must contain 5–30 digits.";
            return;
          }
          if (appSecretValue.length < 16 || appSecretValue.length > 256 || tokenValue.length < 20 || tokenValue.length > 2048) {
            message.className = "admin-msg err";
            message.textContent = "Check that the App Secret and short-lived token are complete and within their length limits.";
            return;
          }
          connect.disabled = true;
          message.className = "admin-msg";
          message.textContent = "Preparing a secure connection\u2026";
          instagramRequest("instagram-connect", { action: "prepare" })
            .then(function (prepared) {
              return encryptInstagramCredentials(prepared.public_key, {
                app_id: appIdValue,
                app_secret: appSecretValue,
                short_token: tokenValue
              }).then(function (encrypted) {
                appSecret.value = "";
                token.value = "";
                return instagramRequest("instagram-connect", {
                  action: "connect",
                  session_id: prepared.session_id,
                  encrypted_key: encrypted.encrypted_key,
                  iv: encrypted.iv,
                  ciphertext: encrypted.ciphertext
                });
              });
            }).then(function (result) {
              message.className = "admin-msg ok";
              message.textContent = "Instagram connected as @" + result.username + ". " + result.posts_saved + " posts saved.";
              window.setTimeout(function () { showTab("sync"); }, 1100);
            }).catch(function (error) {
              message.className = "admin-msg err";
              message.textContent = "Could not connect Instagram. " + errorText(error) + " Confirm the App ID, App Secret, token, linked Facebook Page, and permissions.";
              connect.disabled = false;
            });
        });
        content.appendChild(form);
        return;
      }

      if (!canWrite()) return;
      var actions = el("div", "row-actions");
      [
        ["Sync now", function (button) {
          button.disabled = true;
          message.className = "admin-msg"; message.textContent = "Synchronising\u2026";
          instagramRequest("instagram-sync", {}).then(function (result) {
            message.className = "admin-msg ok";
            message.textContent = result.posts_saved + " Instagram posts saved.";
            window.setTimeout(function () { showTab("sync"); }, 900);
          }).catch(function (error) {
            message.className = "admin-msg err"; message.textContent = "Sync failed. " + errorText(error); button.disabled = false;
          });
        }],
        ["Refresh token", function (button) {
          button.disabled = true;
          message.className = "admin-msg"; message.textContent = "Refreshing token and syncing posts\u2026";
          instagramRequest("instagram-connect", { action: "refresh" }).then(function (result) {
            message.className = "admin-msg ok";
            message.textContent = "Token refreshed. " + result.posts_saved + " posts saved.";
            window.setTimeout(function () { showTab("sync"); }, 900);
          }).catch(function (error) {
            message.className = "admin-msg err"; message.textContent = "Token refresh failed. " + errorText(error); button.disabled = false;
          });
        }],
        ["Disconnect", function (button) {
          if (!window.confirm("Disconnect Instagram and remove the saved token and App Secret?")) return;
          button.disabled = true;
          instagramRequest("instagram-connect", { action: "disconnect" }).then(function () {
            showTab("sync");
          }).catch(function (error) {
            message.className = "admin-msg err"; message.textContent = "Disconnect failed. " + errorText(error); button.disabled = false;
          });
        }]
      ].forEach(function (action) {
        var button = el("button", action[0] === "Disconnect" ? "mini danger" : "mini", action[0]);
        button.type = "button";
        button.addEventListener("click", function () { action[1](button); });
        actions.appendChild(button);
      });
      content.appendChild(actions);
    });
  }

  function renderSettings(content) {
    return client.from("site_settings").select("key,value").then(function (result) {
      if (result.error) throw result.error;
      content.textContent = "";
      content.appendChild(el("h2", null, "Website settings"));
      content.appendChild(el("p", "form-note", "These values are public on the website. Do not enter passwords, tokens or other secrets."));
      var current = {};
      (result.data || []).forEach(function (row) { current[row.key] = row.value; });
      var form = el("form", "admin-form");

      function group(title) {
        form.appendChild(el("h3", "settings-group", title));
        var grid = el("div", "field-grid");
        form.appendChild(grid);
        return grid;
      }
      var textKeys = [];
      function textField(grid, key, label, options) {
        options = options || {};
        var holder = el("label", options.full ? "full" : "");
        holder.appendChild(document.createTextNode(label));
        var input = el(options.multiline ? "textarea" : "input"); input.name = key; input.value = current[key] || ""; input.maxLength = options.max || 300;
        if (options.type) input.type = options.type;
        if (options.placeholder) input.placeholder = options.placeholder;
        input.disabled = !canWrite();
        holder.appendChild(input); grid.appendChild(holder);
        textKeys.push(key);
      }

      var contact = group("Contact details");
      textField(contact, "business_email", "Business email", { type: "email" });
      textField(contact, "business_phone", "Phone");
      textField(contact, "whatsapp_number", "WhatsApp number (digits only, with country code)");
      textField(contact, "business_address", "Address / location", { full: true });

      var brand = group("Branding and footer");
      textField(brand, "site_name", "Website name");
      textField(brand, "tagline", "Tagline");
      textField(brand, "accent_color", "Accent colour (hex, optional, e.g. #EB2F33)", { placeholder: "#EB2F33" });
      textField(brand, "footer_text", "Footer text", { full: true, max: 300 });

      var founder = group("Founder profile (shown on the About page)");
      textField(founder, "founder_name", "Founder name");
      textField(founder, "founder_title", "Title (e.g. Founder and Tour Guide)");
      textField(founder, "founder_bio", "Biography (leave a blank line between paragraphs)", { full: true, multiline: true, max: 2500 });
      var social = group("Social media links (full https:// addresses)");
      textField(social, "instagram_url", "Instagram", { placeholder: "https://www.instagram.com/..." });
      textField(social, "facebook_url", "Facebook", { placeholder: "https://www.facebook.com/..." });
      textField(social, "x_url", "X (Twitter)");
      textField(social, "tiktok_url", "TikTok");
      textField(social, "youtube_url", "YouTube");

      form.appendChild(el("h3", "settings-group", "Website images"));



      var logoUp = window.MoyendaUploader.create({
        client: client, bucket: storageBucket, folder: "site", label: "Website logo",
        hint: "Square or wide logo. JPG, PNG or WebP \u00B7 max 5 MB", value: current.logo_url || null
      });
      var heroUp = window.MoyendaUploader.create({
        client: client, bucket: storageBucket, folder: "site", label: "Homepage hero image (the large photo at the top of the home page)",
        value: current.home_hero_url || null
      });
      form.appendChild(logoUp.element);
      form.appendChild(heroUp.element);
      var founderUp = window.MoyendaUploader.create({
        client: client, bucket: storageBucket, folder: "site", label: "Founder photo",
        hint: "Portrait photo. JPG, PNG or WebP \u00B7 max 5 MB", value: current.founder_photo_url || null
      });
      form.appendChild(founderUp.element);

      var priceRow = el("label", "full");
      priceRow.className = "switch-row";
      var priceToggle = el("input"); priceToggle.type = "checkbox"; priceToggle.name = "show_public_prices";
      priceToggle.checked = String(current.show_public_prices || "true").toLowerCase() !== "false";
      priceToggle.disabled = !canWrite();
      var priceText = el("span");
      priceText.textContent = priceToggle.checked ? "Show public prices" : "Hide public prices";
      priceToggle.addEventListener("change", function () {
        priceText.textContent = priceToggle.checked ? "Show public prices" : "Hide public prices";
      });
      priceRow.appendChild(priceToggle);
      priceRow.appendChild(priceText);
      form.appendChild(priceRow);
      form.appendChild(el("p", "form-note", "Homepage headings and intro text are edited under \u201CWebsite content\u201D."));

      var message = el("div", "admin-msg");
      message.setAttribute("role", "status");
      var save = el("button", "btn btn-gold", "Save settings"); save.type = "submit"; save.style.marginTop = "18px"; save.disabled = !canWrite();
      form.appendChild(save); form.appendChild(message);

      function upsert(key, value) {
        /* An empty value is stored as "" (works for editors and owners; the site treats "" as not set). */
        return client.from("site_settings").upsert({ key: key, value: value || "", updated_at: new Date().toISOString() }, { onConflict: "key" })
          .then(function (r) { if (r.error) throw r.error; });
      }

      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var problems = [];
        ["instagram_url", "facebook_url", "x_url", "tiktok_url", "youtube_url"].forEach(function (key) {
          var value = form.elements.namedItem(key).value.trim();
          if (value && !/^https:\/\/[^\s]+$/i.test(value)) problems.push(key.replace("_url", "") + " link must start with https://");
        });
        var accent = form.elements.namedItem("accent_color").value.trim();
        if (accent && !/^#[0-9a-f]{6}$/i.test(accent)) problems.push("Accent colour must look like #EB2F33");
        var wa = form.elements.namedItem("whatsapp_number").value.trim();
        if (wa && !/^\d{7,15}$/.test(wa)) problems.push("WhatsApp number must be digits only, 7 to 15 digits");
        if (problems.length) { message.className = "admin-msg err"; message.textContent = problems.join(". ") + "."; return; }
        save.disabled = true;
        message.className = "admin-msg";
        message.textContent = logoUp.hasPending() || heroUp.hasPending() || founderUp.hasPending() ? "Uploading images\u2026" : "Saving\u2026";
        Promise.all([logoUp.commit(), heroUp.commit(), founderUp.commit()]).then(function (urls) {
          var jobs = textKeys.map(function (key) { return upsert(key, form.elements.namedItem(key).value.trim()); });
          jobs.push(upsert("logo_url", urls[0]));
          jobs.push(upsert("home_hero_url", urls[1]));
          jobs.push(upsert("founder_photo_url", urls[2]));
          jobs.push(upsert("show_public_prices", priceToggle.checked ? "true" : "false"));
          return Promise.all(jobs);
        }).then(function () {
          message.className = "admin-msg ok"; message.textContent = "Settings saved. The public website uses them on the next page load.";
        }).catch(function (error) {
          message.className = "admin-msg err"; message.textContent = errorText(error);
        }).then(function () { save.disabled = !canWrite(); });
      });
      content.appendChild(form);
    });
  }

  /* ---- Page backgrounds: stored in site_settings as bg_<page> (JSON text) ---- */
  var BG_PAGES = [
    ["all", "All pages (default)"], ["index", "Home"], ["about", "About"], ["activities", "Activities"],
    ["destinations", "Destinations"], ["packages", "Packages"], ["accommodation", "Accommodation"],
    ["gallery", "Gallery"], ["blog", "Blog"], ["article", "Blog article"], ["contact", "Contact"],
    ["hiking", "Hiking"], ["game-drive", "Game drive"], ["lake-malawi", "Lake Malawi"],
    ["instagram", "Instagram"], ["privacy", "Privacy"], ["terms", "Terms"], ["404", "404 page"]
  ];
  var BG_IMAGE_RE = /^assets\/images\/[A-Za-z0-9][A-Za-z0-9._-]{0,180}\.(?:avif|gif|jpe?g|png|svg|webp)$/i;

  function parseBg(value) {
    if (value && typeof value === "object") return value;
    try { return JSON.parse(value) || {}; } catch (e) { return {}; }
  }

  function saveBg(key, data) {
    return client.from("site_settings").upsert({
      key: "bg_" + key, value: JSON.stringify(data), updated_at: new Date().toISOString()
    }, { onConflict: "key" }).then(function (r) { if (r.error) throw r.error; });
  }

  function renderBackgrounds(content) {
    var keys = BG_PAGES.map(function (page) { return "bg_" + page[0]; });
    return client.from("site_settings").select("key,value").in("key", keys).then(function (result) {
      if (result.error) throw result.error;
      var saved = {};
      (result.data || []).forEach(function (row) { saved[row.key] = parseBg(row.value); });
      content.textContent = "";
      content.appendChild(el("h2", null, "Page backgrounds"));
      content.appendChild(el("p", "form-note", "Set a colour and/or image for each page. A page's own setting overrides \"All pages\". Images: JPEG, PNG, WebP or AVIF, max 5 MB."));
      BG_PAGES.forEach(function (page) {
        content.appendChild(backgroundRow(page[0], page[1], saved["bg_" + page[0]] || {}));
      });
    });
  }

  function backgroundRow(key, label, current) {
    var box = el("div");
    box.style.cssText = "border:1.5px solid var(--line);border-radius:12px;padding:16px;margin-top:14px";
    box.appendChild(el("strong", null, label));
    if (key !== "all") {
      var open = el("a", "card-link", "  Open page \u2197");
      open.href = key + ".html"; open.target = "_blank"; open.rel = "noopener";
      box.appendChild(open);
    }
    var form = el("div", "admin-form");
    var grid = el("div", "field-grid");

    var colorLabel = el("label");
    colorLabel.appendChild(document.createTextNode("Background colour"));
    var color = el("input"); color.type = "color";
    color.value = /^#[0-9a-f]{6}$/i.test(current.color || "") ? current.color : "#ffffff";
    colorLabel.appendChild(color);
    grid.appendChild(colorLabel);

    var useLabel = el("label");
    useLabel.style.cssText = "display:flex;align-items:center;gap:8px;align-self:end";
    var useColor = el("input"); useColor.type = "checkbox"; useColor.style.width = "auto";
    useColor.checked = Boolean(current.color);
    useLabel.appendChild(useColor);
    useLabel.appendChild(document.createTextNode("Use this colour"));
    grid.appendChild(useLabel);

    var pathLabel = el("label");
    pathLabel.appendChild(document.createTextNode("Image path (assets/images/...)"));
    var imagePath = el("input"); imagePath.type = "text"; imagePath.maxLength = 200;
    imagePath.value = current.image_path || "";
    pathLabel.appendChild(imagePath);
    grid.appendChild(pathLabel);

    var bgUploader = window.MoyendaUploader.create({
      client: client, bucket: storageBucket, folder: "backgrounds", label: "Or upload a background image",
      value: current.image_url || (current.storage_path ? publicUrlFor(current.storage_path) : null)
    });
    var uploadHolder = el("div", "full");
    uploadHolder.appendChild(bgUploader.element);
    grid.appendChild(uploadHolder);

    var removeImg = el("input"); removeImg.type = "checkbox"; removeImg.style.width = "auto";
    if (current.image_path) {
      var removeLabel = el("label", "full");
      removeLabel.style.cssText = "display:flex;align-items:center;gap:8px";
      removeLabel.appendChild(removeImg);
      removeLabel.appendChild(document.createTextNode("Remove the current image"));
      grid.appendChild(removeLabel);
    }
    form.appendChild(grid);

    var msg = el("div", "admin-msg");
    var save = el("button", "btn btn-gold", "Save"); save.type = "button"; save.style.marginTop = "14px";
    var reset = el("button", "mini", "Reset"); reset.type = "button"; reset.style.marginLeft = "10px";
    if (!canWrite()) { save.hidden = true; reset.hidden = true; }
    form.appendChild(save); form.appendChild(reset); form.appendChild(msg);

    function fail(text) { msg.className = "admin-msg err"; msg.textContent = text; }

    save.addEventListener("click", function () {
      var data = {};
      if (useColor.checked) data.color = color.value;
      var path = imagePath.value.trim();
      if (path && !removeImg.checked && !bgUploader.hasPending() && !BG_IMAGE_RE.test(path)) {
        return fail("Image path must look like assets/images/photo.jpg");
      }
      save.disabled = true;
      msg.className = "admin-msg"; msg.textContent = bgUploader.hasPending() ? "Uploading image\u2026" : "Saving\u2026";
      bgUploader.commit().then(function (url) {
        if (url && /^https:\/\//i.test(url) && !removeImg.checked) data.image_url = url;
        else if (path && !removeImg.checked) data.image_path = path;
        else if (!removeImg.checked && !url && current.image_path && !path) { /* image path cleared on purpose */ }
        return saveBg(key, data);
      }).then(function () { showTab("backgrounds"); })
        .catch(function (error) { fail(errorText(error)); save.disabled = false; });
    });

    reset.addEventListener("click", function () {
      if (!window.confirm("Remove the background for " + label + "?")) return;
      saveBg(key, {}).then(function () { showTab("backgrounds"); })
        .catch(function (error) { fail(errorText(error)); });
    });

    box.appendChild(form);
    return box;
  }

  function patch(table, id, body, button) {
    button.disabled = true;
    if (Object.prototype.hasOwnProperty.call(body, "updated_at")) body.updated_at = new Date().toISOString();
    client.from(table).update(body).eq("id", id).then(function (result) {
      if (result.error) throw result.error;
      button.textContent = "Saved";
      refreshBadges();
      window.setTimeout(function () { button.textContent = "Save"; button.disabled = false; }, 1200);
    }).catch(function (error) {
      window.alert(errorText(error));
      button.disabled = false;
    });
  }

  function canWrite() {
    return state.role === "owner" || state.role === "editor";
  }

  function currentTab(table) {
    var map = {
      packages: "packages", accommodation: "accommodation", destinations: "destinations",
      activities: "activities", gallery_items: "gallery", website_content: "website-content",
      blog_posts: "stories", faq_entries: "faq", customers: "customers",
      tour_guides: "guides", vehicles: "vehicles", payments: "payments",
      expenses: "expenses", reviews: "reviews", campaigns: "campaigns",
      quotations: "quotes", notifications: "notifications"
    };
    return map[table] || "overview";
  }

  function statusSelect(options, value) {
    var select = el("select");
    options.forEach(function (option) {
      var node = el("option", null, option); node.value = option; node.selected = option === value;
      select.appendChild(node);
    });
    return select;
  }

  function headRow(labels) {
    var row = el("tr");
    labels.forEach(function (label) { row.appendChild(el("th", null, label)); });
    var head = el("thead"); head.appendChild(row);
    return head;
  }

  function cell(value) {
    return el("td", null, value === null || value === undefined ? "" : String(value));
  }

  function wrap(node) {
    var wrapper = el("div", "table-wrap");
    wrapper.style.overflowX = "auto";
    wrapper.appendChild(node);
    return wrapper;
  }

  function toLocalInput(value) {
    var date = new Date(value);
    if (isNaN(date)) return "";
    var pad = function (number) { return (number < 10 ? "0" : "") + number; };
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) +
      "T" + pad(date.getHours()) + ":" + pad(date.getMinutes());
  }

  if (!client) {
    $("login-msg").textContent = window.moyendaSupabaseConfigError ?
      errorText(window.moyendaSupabaseConfigError) :
      "Supabase is not configured. Set the project URL and public key in assets/js/app.js.";
  } else {
    client.auth.onAuthStateChange(function (event, session) {
      if (event === "SIGNED_OUT") {
        showLogin("Your Supabase session has ended. Please sign in again.");
      } else if (event === "TOKEN_REFRESHED" && session) {
        window.setTimeout(function () {
          verifyAdmin(session).catch(function () {
            showLogin("Your admin access could not be verified. Please sign in again.");
          });
        }, 0);
      }
    });
    client.auth.getSession().then(function (result) {
      if (result.error) throw result.error;
      if (result.data.session) return verifyAdmin(result.data.session);
    }).catch(function (error) {
      showLogin("Could not verify your session: " + errorText(error));
    });
  }

})();












                                                                 
