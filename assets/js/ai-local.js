/* MOYENDA AI GUIDE: static-hosting answer engine.
   Answers only from what the business has published in Supabase (destinations, packages, activities,
   guides, approved FAQ, contact settings). No AI provider key exists or is needed in the browser.
   It never invents prices or availability: prices come from published price text only (and are withheld
   when the admin hides public prices), availability is always "confirmed by our team". */
(function () {
  "use strict";

  var client = window.moyendaSupabase;
  var cache = {};
  var ctx = { topic: null };      /* last thing discussed, used for follow-up questions */

  function load(key, make) {
    if (!cache[key]) {
      cache[key] = Promise.resolve(make()).catch(function (e) { console.warn("Guide data not loaded:", key, e && e.message); return null; });
    }
    return cache[key];
  }
  function rows(table, select, extra) {
    return load(table + select, function () {
      if (!client) return null;
      var q = client.from(table).select(select);
      if (extra) q = extra(q);
      return q.limit(100).then(function (r) { if (r.error) throw r.error; return r.data || []; });
    });
  }
  var data = {
    destinations: function () { return rows("destinations", "name,slug,summary,description,location,category,tags", function (q) { return q.eq("status", "published").order("sort_order"); }); },
    packages: function () { return rows("packages", "id,title,summary,duration,price_text,show_price,activities,includes", function (q) { return q.eq("status", "published").order("sort_order"); }); },
    activities: function () { return rows("activities", "name,category,summary", function (q) { return q.eq("status", "published").order("sort_order"); }); },
    guides: function () { return rows("public_tour_guides", "full_name,bio,specialisations,languages,availability"); },
    settings: function () {
      return load("settings", function () {
        if (!client) return {};
        return client.from("site_settings").select("key,value").then(function (r) {
          var s = {}; (r.data || []).forEach(function (x) { if (x.value) s[x.key] = x.value; }); return s;
        });
      }).then(function (s) { return s || {}; });
    }
  };

  function norm(t) { return String(t || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim(); }
  function has(text, re) { return re.test(text); }
  function list(arr, fn) { return arr.map(fn).join("\n"); }
  function find(items, text, nameOf) {
    var best = null, bestScore = 0;
    var words = norm(text).split(" ").filter(function (w) { return w.length > 2; });
    (items || []).forEach(function (item) {
      var name = norm(nameOf(item));
      if (!name) return;
      var score = 0;
      if (text.indexOf(name) !== -1) score = 100;
      else name.split(" ").forEach(function (part) { if (part.length > 3 && words.indexOf(part) !== -1 && !/^(national|park|reserve|game|tour|safari|centre|center|lake|mountain)$/.test(part)) score += 10; });
      if (score > bestScore) { best = item; bestScore = score; }
    });
    return bestScore >= 10 ? best : null;
  }

  function contactText(s) {
    var bits = [];
    if (s.whatsapp_number) bits.push("WhatsApp: +" + s.whatsapp_number);
    if (s.business_phone) bits.push("Phone: " + s.business_phone);
    if (s.business_email) bits.push("Email: " + s.business_email);
    return bits.length ? bits.join("\n") : "Please use the Contact page (contact.html) to reach our team.";
  }
  function bookingText(s) {
    return "To book: open the Contact page (contact.html), choose your activity, destination, date and group size, and send the booking request. " +
      "It is a request, not a confirmed booking. Our team replies to confirm details, availability and the price.\n\n" + contactText(s);
  }
  function noInfo(s) {
    return "I don't have confirmed information on that, and I would rather not guess. Our team can answer it directly:\n" + contactText(s);
  }

  function describePackage(p, showPrices) {
    var out = p.title + (p.duration ? " (" + p.duration + ")" : "") + (p.summary ? ": " + p.summary : "");
    if (Array.isArray(p.activities) && p.activities.length) out += "\nActivities: " + p.activities.join(", ") + ".";
    if (showPrices && p.show_price !== false && p.price_text) out += "\nPrice (as published): " + p.price_text + ". Please confirm the final price with our team.";
    else out += "\nPrice: on request. Use \"Request a Quote\" on the Packages page or contact us.";
    return out;
  }

  function answer(raw) {
    var text = norm(raw);
    if (!text) return Promise.resolve("Please type a question and I will do my best to help.");

    return Promise.all([data.settings(), data.destinations(), data.packages(), data.activities(), data.guides()]).then(function (v) {
      var s = v[0], dests = v[1] || [], pkgs = v[2] || [], acts = v[3] || [], guides = v[4] || [];
      var showPrices = String(s.show_public_prices || "true").toLowerCase() !== "false";

      if (has(text, /^(hi|hello|hey|good (morning|afternoon|evening)|hallo|muli bwanji|moni)\b/) && text.split(" ").length <= 5)
        return "Hello, and welcome to Moyenda Tour Guide! I can tell you about our destinations, activities, tour packages, guides and how to book. What would you like to know?";
      if (has(text, /\b(thanks|thank you|cheers|appreciate)\b/)) return "You are welcome! If you would like to go ahead, you can send a booking request on the Contact page (contact.html).";
      if (has(text, /^(bye|goodbye|see you|that is all|no more)\b/)) return "Goodbye, and safe travels! Come back any time with more questions.";
      if (has(text, /\b(who are you|are you (a )?(bot|human|real|ai))\b/)) return "I am the Moyenda website guide, an automated assistant. I answer from the information Moyenda Tour Guide has published, and I will point you to our team for anything I cannot confirm.";

      /* Follow-ups about "it" / "that one" use the last topic */
      var followUp = has(text, /\b(it|that one|this one|that|those|them)\b/) || has(text, /^(and |what about|how about|tell me more|more|details|ok|okay)/);

      if (has(text, /\b(contact|phone|call|whatsapp|email|reach|number|address|where are you|located)\b/)) return "You can reach Moyenda Tour Guide here:\n" + contactText(s) + (s.business_address ? "\nLocation: " + s.business_address : "");

      var pkg = find(pkgs, text, function (p) { return p.title; });
      var dest = find(dests, text, function (d) { return d.name; });
      var act = find(acts, text, function (a) { return a.name; });

      var topic = pkg ? { type: "package", item: pkg } : dest ? { type: "destination", item: dest } : act ? { type: "activity", item: act } : null;
      if (topic) ctx.topic = topic;
      else if (followUp && ctx.topic) topic = ctx.topic;

      /* Price questions */
      if (has(text, /\b(price|prices|cost|costs|how much|fee|fees|rate|rates|cheap|expensive|afford|quote|quotation)\b/)) {
        if (topic && topic.type === "package") return describePackage(topic.item, showPrices);
        if (!pkgs.length) return "Prices are confirmed by our team for your group size and dates. Please send a quote request on the Contact page (contact.html).\n" + contactText(s);
        if (!showPrices) return "Prices are given as personal quotes. Tell us your activity, date and group size on the Contact page (contact.html) and we will send a quote.\n" + contactText(s);
        var priced = pkgs.filter(function (p) { return p.show_price !== false && p.price_text; });
        if (!priced.length) return "Prices depend on the tour, group size and dates, so our team quotes them individually. Request a quote on the Contact page (contact.html).\n" + contactText(s);
        return "Published prices:\n" + list(priced, function (p) { return "- " + p.title + ": " + p.price_text; }) + "\nPlease confirm the final price with our team.";
      }

      if (has(text, /\b(book|booking|reserve|reservation|how do i|how can i|get started|sign up|availab\w*|dates?|when can)\b/)) {
        if (has(text, /availab|\bdates?\b|when can/)) return "I cannot see live availability. Our team confirms dates after you send a request on the Contact page (contact.html).\n" + contactText(s);
        return bookingText(s);
      }

      if (has(text, /\b(pay|payment|deposit|refund|cancel|cancellation)\b/)) {
        return "Payment and cancellation terms are agreed with our team when your booking is confirmed, and our Terms page (terms.html) explains the general conditions.\n" + contactText(s);
      }

      if (topic && topic.type === "package" && (pkg || followUp)) {
        return describePackage(topic.item, showPrices) + "\n\nTo book it, send a request on the Contact page (contact.html).";
      }
      if (topic && topic.type === "destination" && (dest || followUp)) {
        var d = topic.item;
        var related = pkgs.filter(function (p) { return /./.test(p.title) && (p.summary || "").toLowerCase().indexOf(d.name.toLowerCase()) !== -1; });
        return d.name + (d.location ? " (" + d.location + ")" : "") + ": " + (d.summary || d.description || "A Moyenda destination.") +
          (d.tags && d.tags.length ? "\nActivities: " + d.tags.join(", ") + "." : "") +
          (related.length ? "\nRelated packages: " + related.map(function (p) { return p.title; }).join(", ") + "." : "") +
          "\n\nWould you like to plan a trip there? Use the Contact page (contact.html).";
      }
      if (topic && topic.type === "activity" && (act || followUp)) {
        return topic.item.name + (topic.item.summary ? ": " + topic.item.summary : "") + "\n\nTo arrange it, send a booking request on the Contact page (contact.html).";
      }

      if (has(text, /\b(destination|destinations|places|where (can|do) (i|we) go|visit|see|explore)\b/)) {
        if (!dests.length) return "Our destination list is being updated. Please check the Destinations page (destinations.html) or contact our team.\n" + contactText(s);
        return "We offer tours to:\n" + list(dests, function (d) { return "- " + d.name + (d.location ? " (" + d.location + ")" : ""); }) + "\nAsk me about any of them for details.";
      }
      if (has(text, /\b(package|packages|itinerary|itineraries|tour|tours|trip|trips)\b/) && !has(text, /\b(guide|guides)\b/)) {
        if (!pkgs.length) return "Our tour packages are being finalised. For a custom trip, please send a quote request on the Contact page (contact.html).\n" + contactText(s);
        return "Our published packages:\n" + list(pkgs, function (p) { return "- " + p.title + (p.duration ? " (" + p.duration + ")" : ""); }) + "\nAsk about any one for details.";
      }

      /* Activity types */
      var kinds = [
        [/\b(hik(e|ing)|mulanje|mountain|trek)\b/, /hik|mountain|trek|mulanje/],
        [/\b(safari|game drive|wildlife|elephant|animals?)\b/, /safari|game|wildlife/],
        [/\b(boat|river|lake|cruise)\b/, /boat|river|lake/],
        [/\b(cultur(e|al)|dance|kungoni|village)\b/, /cultur|dance|kungoni/],
        [/\b(bird|birds|birding|birdwatching)\b/, /bird/],
        [/\b(walking)\b/, /walking/]
      ];
      for (var i = 0; i < kinds.length; i++) {
        if (has(text, kinds[i][0])) {
          var matchA = acts.filter(function (a) { return kinds[i][1].test((a.name + " " + (a.category || "")).toLowerCase()); });
          var matchD = dests.filter(function (d) { return kinds[i][1].test(((d.tags || []).join(" ") + " " + d.name + " " + (d.category || "")).toLowerCase()); });
          if (matchA.length || matchD.length) {
            ctx.topic = matchA.length ? { type: "activity", item: matchA[0] } : { type: "destination", item: matchD[0] };
            return (matchA.length ? list(matchA, function (a) { return a.name + (a.summary ? ": " + a.summary : ""); }) + "\n" : "") +
              (matchD.length ? "Where: " + matchD.map(function (d) { return d.name; }).join(", ") + ".\n" : "") +
              "Send a booking request on the Contact page (contact.html) to arrange it.";
          }
        }
      }

      if (has(text, /\b(guide|guides|team|who will|local guide|experience)\b/)) {
        if (!guides.length) return "Our guides are experienced local professionals. Profiles will be shown on the About page (about.html) once published. For questions about a specific guide, contact our team.\n" + contactText(s);
        return "Meet our guides:\n" + list(guides, function (g) {
          return "- " + g.full_name + (g.specialisations && g.specialisations.length ? " (" + g.specialisations.join(", ") + ")" : "") + (g.availability === "available" ? "" : " [currently unavailable]");
        }) + "\nFull profiles are on the About page (about.html).";
      }

      /* Approved FAQ (packing, best time, safety, etc.) */
      if (!client) return noInfo(s);
      return client.rpc("search_faq", { p_query: raw.slice(0, 200), p_limit: 1 }).then(function (r) {
        if (!r.error && r.data && r.data.length) return r.data[0].answer + "\n\nWould you like help booking? Use the Contact page (contact.html).";
        return noInfo(s);
      }, function () { return noInfo(s); });
    });
  }

  window.MoyendaLocalGuide = { answer: answer, reset: function () { ctx.topic = null; } };
})();
