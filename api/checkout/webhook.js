// Mollie roept dit adres zelf op zodra een betaling verandert. Pas hier weten we
// zeker dat er betaald is: de bestelling of donatie wordt op "betaald" gezet, de
// voorraad gaat omlaag en de mails vertrekken.
const SUPABASE_URL = 'https://fqjlfonsdazjwgwchvko.supabase.co';

// Maakt tekst veilig om in een mail te zetten.
function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Verstuurt een mail via Resend.
async function sendMail({ to, subject, html, replyTo }) {
  return fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'AstroRaf.be <meldingen@astroraf.be>',
      to: [to],
      subject,
      html,
      ...(replyTo ? { reply_to: [replyTo] } : {}),
    }),
  });
}

// Haalt het betaalnummer uit het bericht van Mollie.
async function readPaymentId(req) {
  if (req.body?.id) return req.body.id;
  if (typeof req.body === 'string' && req.body) return new URLSearchParams(req.body).get('id');

  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return new URLSearchParams(raw).get('id');
}

// Bedrag in cent als tekst, bv. 1250 wordt €12,50.
function formatEuro(cents) {
  return `€${(cents / 100).toFixed(2).replace('.', ',')}`;
}

const CUSTOMER_MAIL_TEXT = {
  nl: {
    subject: 'AstroRaf.be — bevestiging van je bestelling',
    greeting: (name) => `Beste ${name},`,
    intro: 'Bedankt voor je bestelling bij AstroRaf.be! We hebben je betaling ontvangen en gaan je bestelling voorbereiden.',
    subtotal: 'Subtotaal',
    shipping: 'Toeslagen',
    donation: 'Donatie voor de raket',
    total: 'Totaal',
    outro: 'Heb je vragen over je bestelling? Antwoord gewoon op deze e-mail.',
  },
  en: {
    subject: 'AstroRaf.be — your order confirmation',
    greeting: (name) => `Dear ${name},`,
    intro: 'Thank you for your order at AstroRaf.be! We have received your payment and will start preparing your order.',
    subtotal: 'Subtotal',
    shipping: 'Surcharges',
    donation: 'Donation for the rocket',
    total: 'Total',
    outro: 'Any questions about your order? Just reply to this e-mail.',
  },
  fr: {
    subject: 'AstroRaf.be — confirmation de votre commande',
    greeting: (name) => `Bonjour ${name},`,
    intro: 'Merci pour votre commande chez AstroRaf.be ! Nous avons reçu votre paiement et allons préparer votre commande.',
    subtotal: 'Sous-total',
    shipping: 'Suppléments',
    donation: 'Don pour la fusée',
    total: 'Total',
    outro: 'Une question sur votre commande ? Répondez simplement à cet e-mail.',
  },
  de: {
    subject: 'AstroRaf.be — Bestellbestätigung',
    greeting: (name) => `Liebe/r ${name},`,
    intro: 'Danke für deine Bestellung bei AstroRaf.be! Wir haben deine Zahlung erhalten und bereiten deine Bestellung vor.',
    subtotal: 'Zwischensumme',
    shipping: 'Zuschläge',
    donation: 'Spende für die Rakete',
    total: 'Gesamt',
    outro: 'Fragen zu deiner Bestellung? Antworte einfach auf diese E-Mail.',
  },
};

// Een donatie (zie donation.js) heeft geen artikelen, voorraad of klantgegevens.
// Net als bij een bestelling telt enkel de eerste overgang naar "paid".
async function handleDonation(payment, status, sbHeaders) {
  const patchRes = await fetch(
    `${SUPABASE_URL}/rest/v1/shop_donations?id=eq.${encodeURIComponent(payment.metadata.donationId)}&status=neq.paid`,
    {
      method: 'PATCH',
      headers: { ...sbHeaders, Prefer: 'return=representation' },
      body: JSON.stringify({ status, ...(status === 'paid' ? { paid_at: new Date().toISOString() } : {}) }),
    }
  );
  if (!patchRes.ok) throw new Error(await patchRes.text());
  const [donation] = await patchRes.json();
  // Bij een bestelling staat de donatie al in de mail over die bestelling.
  if (!donation || status !== 'paid' || payment.metadata.orderId) return;

  try {
    const mailRes = await sendMail({
      to: 'info@astroraf.be',
      subject: `AstroRaf.be — ${donation.is_test ? 'testdonatie' : 'nieuwe donatie'} van ${formatEuro(donation.amount_cents)}`,
      html: `<p>Er is ${formatEuro(donation.amount_cents)} gedoneerd op AstroRaf.be. De raket vliegt verder!</p>
        <p>Mollie-betaling: ${escapeHtml(payment.id)}</p>`,
    });
    if (!mailRes.ok) throw new Error(await mailRes.text());
  } catch (mailErr) {
    console.error('checkout/webhook: melding van donatie mislukt', mailErr);
  }
}

// Start: vraagt de echte status op bij Mollie en verwerkt ze.
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const sbHeaders = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };

  let paymentId;
  try {
    paymentId = await readPaymentId(req);
  } catch (err) {
    console.error('checkout/webhook: body lezen mislukt', err);
    res.status(400).json({ error: 'Ongeldig verzoek' });
    return;
  }
  if (!paymentId) {
    res.status(400).json({ error: 'Geen betalings-id' });
    return;
  }

  let payment;
  try {
    const paymentRes = await fetch(`https://api.mollie.com/v2/payments/${paymentId}`, {
      headers: { Authorization: `Bearer ${process.env.MOLLIE_API_KEY}` },
    });
    if (paymentRes.status === 404) {
      // Onbekende/verwijderde betaling -- niets te doen, stop Mollie's retries.
      res.status(200).json({ ok: true });
      return;
    }
    if (!paymentRes.ok) throw new Error(await paymentRes.text());
    payment = await paymentRes.json();
  } catch (err) {
    console.error('checkout/webhook: Mollie-betaling ophalen mislukt', err);
    res.status(500).json({ error: 'Opzoeken bij Mollie mislukt' });
    return;
  }

  const statusMap = { paid: 'paid', open: 'pending', pending: 'pending', authorized: 'pending', failed: 'failed', canceled: 'canceled', expired: 'expired' };
  const localStatus = statusMap[payment.status] || 'pending';

  const donationCents = payment.metadata?.orderId ? payment.metadata.donationCents || 0 : 0;
  if (payment.metadata?.donationId) {
    try {
      await handleDonation(payment, localStatus, sbHeaders);
      if (!payment.metadata.orderId) {
        res.status(200).json({ ok: true });
        return;
      }
    } catch (err) {
      console.error('checkout/webhook: donatie bijwerken mislukt', err);
      // Mollie probeert het later opnieuw; alles hieronder kan veilig nog eens.
      res.status(500).json({ error: 'Bijwerken mislukt' });
      return;
    }
  }

  try {
    if (localStatus !== 'paid') {
      const patchRes = await fetch(`${SUPABASE_URL}/rest/v1/shop_orders?mollie_payment_id=eq.${paymentId}`, {
        method: 'PATCH',
        headers: { ...sbHeaders, Prefer: 'return=minimal' },
        body: JSON.stringify({ status: localStatus, mollie_status: payment.status }),
      });
      if (!patchRes.ok) throw new Error(await patchRes.text());
      res.status(200).json({ ok: true });
      return;
    }

    // Enkel de eerste keer dat dit order overgaat naar "paid" wordt de rij
    // geraakt (status=neq.paid) -- zo blijft dit idempotent als Mollie de
    // webhook meermaals aanroept.
    const transitionRes = await fetch(
      `${SUPABASE_URL}/rest/v1/shop_orders?mollie_payment_id=eq.${paymentId}&status=neq.paid`,
      {
        method: 'PATCH',
        headers: { ...sbHeaders, Prefer: 'return=representation' },
        body: JSON.stringify({ status: 'paid', mollie_status: 'paid', paid_at: new Date().toISOString() }),
      }
    );
    if (!transitionRes.ok) throw new Error(await transitionRes.text());
    const [order] = await transitionRes.json();

    if (!order) {
      // Al eerder op "paid" gezet door een vorige webhook-aanroep -- niets meer te doen.
      res.status(200).json({ ok: true });
      return;
    }

    try {
      const stockItemsRes = await fetch(
        `${SUPABASE_URL}/rest/v1/shop_order_items?select=product_id,field_id,qty&order_id=eq.${order.id}`,
        { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
      );
      const stockItems = stockItemsRes.ok ? await stockItemsRes.json() : [];
      await Promise.all(stockItems.map((i) =>
        fetch(`${SUPABASE_URL}/rest/v1/rpc/decrement_shop_stock`, {
          method: 'POST',
          headers: sbHeaders,
          body: JSON.stringify({ p_product_id: i.product_id, p_field_id: i.field_id, p_qty: i.qty }),
        })
      ));
    } catch (stockErr) {
      // Nooit de webhook laten falen op een voorraadfout -- de betaalstatus
      // zelf staat al correct, enkel loggen (zie ook de mailfouten hieronder).
      console.error('checkout/webhook: voorraad aftrekken mislukt', stockErr);
    }

    try {
      const itemsRes = await fetch(
        `${SUPABASE_URL}/rest/v1/shop_order_items?select=*&order_id=eq.${order.id}`,
        { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
      );
      const items = itemsRes.ok ? await itemsRes.json() : [];

      const itemLines = items
        .map((i) => {
          const parts = [escapeHtml(i.product_title)];
          if (i.format) parts.push(escapeHtml(i.format));
          if (i.material) parts.push(escapeHtml(i.material));
          return `<li>${parts.join(' — ')} × ${i.qty} = ${formatEuro(i.line_total_cents)}</li>`;
        })
        .join('');

      const html = `
        <p>Nieuwe betaalde bestelling op AstroRaf.be:</p>
        <ul>${itemLines}</ul>
        <p>Subtotaal: ${formatEuro(order.subtotal_cents)}<br>
        ${escapeHtml(payment.metadata?.shippingLabel || 'Toeslagen')}: ${formatEuro(order.shipping_cents)}<br>
        ${donationCents ? `Donatie voor de raket: ${formatEuro(donationCents)}<br>` : ''}
        <b>Totaal: ${formatEuro(order.total_cents + donationCents)}</b></p>
        <p><b>${escapeHtml(order.customer_name)}</b> &lt;${escapeHtml(order.customer_email)}&gt;<br>
        ${escapeHtml(order.customer_address)}</p>
        <p>Opmerkingen: ${order.customer_notes ? escapeHtml(order.customer_notes) : '(geen)'}</p>
        <p>Mollie-betaling: ${escapeHtml(paymentId)}</p>
      `;

      const mailRes = await sendMail({
        to: 'info@astroraf.be',
        subject: 'AstroRaf.be — nieuwe betaalde bestelling',
        html,
        replyTo: order.customer_email,
      });
      if (!mailRes.ok) throw new Error(await mailRes.text());

      await fetch(`${SUPABASE_URL}/rest/v1/shop_orders?id=eq.${order.id}`, {
        method: 'PATCH',
        headers: { ...sbHeaders, Prefer: 'return=minimal' },
        body: JSON.stringify({ notified_at: new Date().toISOString() }),
      });
    } catch (mailErr) {
      // Mollie moet hoe dan ook een 200 krijgen (de betaalstatus zelf staat al
      // correct) -- enkel loggen, nooit de webhook laten falen op een mailfout.
      console.error('checkout/webhook: melding naar Raf mislukt', mailErr);
    }

    try {
      const t = CUSTOMER_MAIL_TEXT[order.lang] || CUSTOMER_MAIL_TEXT.nl;
      const itemsRes = await fetch(
        `${SUPABASE_URL}/rest/v1/shop_order_items?select=*&order_id=eq.${order.id}`,
        { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
      );
      const items = itemsRes.ok ? await itemsRes.json() : [];
      const itemLines = items
        .map((i) => {
          const parts = [escapeHtml(i.product_title)];
          if (i.format) parts.push(escapeHtml(i.format));
          if (i.material) parts.push(escapeHtml(i.material));
          return `<li>${parts.join(' — ')} × ${i.qty} = ${formatEuro(i.line_total_cents)}</li>`;
        })
        .join('');

      const customerHtml = `
        <p>${t.greeting(escapeHtml(order.customer_name))}</p>
        <p>${t.intro}</p>
        <ul>${itemLines}</ul>
        <p>${t.subtotal}: ${formatEuro(order.subtotal_cents)}<br>
        ${escapeHtml(payment.metadata?.shippingLabel || t.shipping)}: ${formatEuro(order.shipping_cents)}<br>
        ${donationCents ? `${t.donation}: ${formatEuro(donationCents)}<br>` : ''}
        <b>${t.total}: ${formatEuro(order.total_cents + donationCents)}</b></p>
        <p>${t.outro}</p>
      `;

      const customerMailRes = await sendMail({
        to: order.customer_email,
        subject: t.subject,
        html: customerHtml,
        replyTo: 'info@astroraf.be',
      });
      if (!customerMailRes.ok) throw new Error(await customerMailRes.text());
    } catch (mailErr) {
      console.error('checkout/webhook: bevestigingsmail aan klant mislukt', mailErr);
    }

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error('checkout/webhook: status bijwerken mislukt', err);
    res.status(500).json({ error: 'Bijwerken mislukt' });
  }
}
