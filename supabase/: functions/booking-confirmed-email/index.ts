// Moyenda Tour Guide: sends the customer a confirmation email when an admin
// confirms a booking. Triggered by a Supabase Database Webhook on public.bookings (UPDATE).
//
// Required secrets (Supabase > Edge Functions > Secrets):
//   RESEND_API_KEY       API key from resend.com
//   BOOKING_FROM_EMAIL   sender, e.g. "Moyenda Tour Guide <bookings@yourdomain.com>"
//   WEBHOOK_SECRET       any long random text; the webhook must send it in x-webhook-secret

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM_EMAIL = Deno.env.get("BOOKING_FROM_EMAIL") ?? "Moyenda Tour Guide <onboarding@resend.dev>";
const WEBHOOK_SECRET = Deno.env.get("WEBHOOK_SECRET") ?? "";

const SITE_URL = "https://coby20023.github.io/MOYE";
const CONTACT = {
  whatsapp: "+265 888 284 485",
  phone: "0888 284 485",
  email: "aaronmoyenda293@gmail.com",
};

const escapeHtml = (value: unknown): string =>
  String(value ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as Record<string, string>)[c]
  );

const formatDate = (value: unknown): string => {
  if (!value) return "To be confirmed with you";
  const d = new Date(String(value) + "T00:00:00Z");
  if (isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
};

const json = (status: number, body: string) => new Response(body, { status });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json(405, "Method not allowed");

  if (WEBHOOK_SECRET && req.headers.get("x-webhook-secret") !== WEBHOOK_SECRET) {
    return json(401, "Unauthorized");
  }

  const payload = await req.json().catch(() => null);
  if (!payload || payload.table !== "bookings") return json(200, "Ignored: not a booking");

  const booking = payload.record;
  const previous = payload.old_record;

  // Only send when the status has just changed to confirmed (never twice for the same booking).
  if (!booking || booking.status !== "confirmed") return json(200, "Ignored: not confirmed");
  if (previous && previous.status === "confirmed") return json(200, "Ignored: already confirmed");

  const to = String(booking.email || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return json(200, "Ignored: no valid customer email");

  if (!RESEND_API_KEY) return json(500, "RESEND_API_KEY is not set");

  const name = escapeHtml(booking.full_name || "there");
  const activity = escapeHtml(booking.activity || "Your tour");
  const destination = escapeHtml(booking.destination || "To be confirmed");
  const date = escapeHtml(formatDate(booking.tour_date));
  const people = escapeHtml(booking.participants || 1);

  const html = `
  <div style="font-family:Arial,Helvetica,sans-serif;color:#17212E;max-width:600px;margin:0 auto;line-height:1.6">
    <div style="background:#0E1B2C;color:#fff;padding:20px 24px;border-radius:12px 12px 0 0">
      <strong style="font-size:18px">Moyenda Tour Guide</strong>
    </div>
    <div style="padding:24px;border:1px solid #E4DDCD;border-top:0;border-radius:0 0 12px 12px">
      <p>Dear ${name},</p>
      <p>Thank you for choosing Moyenda Tour Guide. <strong>Your booking is confirmed.</strong></p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0">
        <tr><td style="padding:8px 0;color:#5B6578">Activity</td><td style="padding:8px 0"><strong>${activity}</strong></td></tr>
        <tr><td style="padding:8px 0;color:#5B6578">Destination</td><td style="padding:8px 0">${destination}</td></tr>
        <tr><td style="padding:8px 0;color:#5B6578">Date</td><td style="padding:8px 0">${date}</td></tr>
        <tr><td style="padding:8px 0;color:#5B6578">Number of people</td><td style="padding:8px 0">${people}</td></tr>
      </table>
      <p>Please keep this email as your confirmation. If any of these details are wrong, reply to this email or contact us straight away.</p>
      <p>Our terms are available at <a href="${SITE_URL}/terms.html" style="color:#2C99D6">${SITE_URL}/terms.html</a>.</p>
      <p><strong>Contact us</strong><br>
        WhatsApp: ${CONTACT.whatsapp}<br>
        Phone: ${CONTACT.phone}<br>
        Email: ${CONTACT.email}</p>
      <p>We look forward to welcoming you.<br><strong>Moyenda Tour Guide</strong></p>
    </div>
  </div>`;

  const text =
    `Dear ${booking.full_name || "there"},\n\n` +
    `Thank you for choosing Moyenda Tour Guide. Your booking is confirmed.\n\n` +
    `Activity: ${booking.activity || "Your tour"}\n` +
    `Destination: ${booking.destination || "To be confirmed"}\n` +
    `Date: ${formatDate(booking.tour_date)}\n` +
    `Number of people: ${booking.participants || 1}\n\n` +
    `Please keep this email as your confirmation. If any details are wrong, reply to this email.\n\n` +
    `Terms: ${SITE_URL}/terms.html\n` +
    `WhatsApp: ${CONTACT.whatsapp} | Phone: ${CONTACT.phone} | Email: ${CONTACT.email}\n\n` +
    `Moyenda Tour Guide`;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM_EMAIL,
      to: [to],
      reply_to: CONTACT.email,
      subject: "Your Moyenda Tour Guide booking is confirmed",
      html,
      text,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    return json(502, `Email failed: ${response.status} ${detail}`);
  }

  return json(200, "Confirmation email sent");
});

