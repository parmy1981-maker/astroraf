// Donaties zonder artikel: een betaling starten (POST) of opvragen of ze
// betaald is (GET). Bewaart geen gegevens van de persoon.
const SUPABASE_URL = 'https://fqjlfonsdazjwgwchvko.supabase.co';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIN_CENTS = 100;
const MAX_CENTS = 100000;

// Leest of schrijft in de tabel met donaties.
async function donations(query, init) {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/shop_donations${query}`, {
    ...init,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

// POST start een donatie, GET geeft de status terug na de betaling. Er worden
// geen persoonsgegevens gevraagd of bewaard. "Betaald" wordt enkel gezet door
// de webhook, nooit op vraag van de browser.
export default async function handler(req, res) {
  if (req.method === 'GET') {
    const id = typeof req.query.id === 'string' ? req.query.id : '';
    if (!UUID_RE.test(id)) {
      res.status(400).json({ error: 'Ongeldige donatie' });
      return;
    }
    try {
      const [donation] = await donations(`?select=status,amount_cents,is_test&id=eq.${id}`);
      if (donation) res.status(200).json(donation);
      else res.status(404).json({ error: 'Niet gevonden' });
    } catch (err) {
      console.error('checkout/donation: status opvragen mislukt', err);
      res.status(500).json({ error: 'Opzoeken mislukt' });
    }
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const amountCents = req.body?.amountCents;
  if (!Number.isInteger(amountCents) || amountCents < MIN_CENTS || amountCents > MAX_CENTS) {
    res.status(400).json({ error: 'Ongeldig bedrag' });
    return;
  }
  const method = req.body.method;
  if (typeof method !== 'string' || !/^[a-z0-9]{2,40}$/i.test(method)) {
    res.status(400).json({ error: 'Kies een betaalmethode' });
    return;
  }

  const proto = req.headers['x-forwarded-proto'] || 'https';
  const baseUrl = `${proto}://${req.headers['x-forwarded-host'] || req.headers.host}`;
  let donation;
  try {
    [donation] = await donations('', { method: 'POST', body: JSON.stringify({ amount_cents: amountCents }) });

    // Met `method` komt de bezoeker na een mislukte of geannuleerde betaling terug
    // op de site. Zonder blijft Mollie telkens opnieuw de betaalwijze vragen.
    const mollieRes = await fetch('https://api.mollie.com/v2/payments', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.MOLLIE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: { currency: 'EUR', value: (amountCents / 100).toFixed(2) },
        description: 'AstroRaf.be donatie',
        method,
        redirectUrl: `${baseUrl}/shop.html?donation=${donation.id}`,
        webhookUrl: `${baseUrl}/api/checkout/webhook`,
        metadata: { donationId: donation.id },
        locale: { nl: 'nl_BE', fr: 'fr_BE', de: 'de_DE' }[req.body.lang] || 'en_US',
      }),
    });
    if (!mollieRes.ok) throw new Error(await mollieRes.text());
    const payment = await mollieRes.json();

    await donations(`?id=eq.${donation.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        mollie_payment_id: payment.id,
        status: 'pending',
        is_test: payment.mode === 'test' || process.env.VERCEL_ENV === 'preview',
      }),
    });
    res.status(200).json({ checkoutUrl: payment._links.checkout.href });
  } catch (err) {
    console.error('checkout/donation: starten mislukt', err);
    if (donation) {
      await donations(`?id=eq.${donation.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'failed' }) })
        .catch((patchErr) => console.error('checkout/donation: op failed zetten mislukt', patchErr));
    }
    res.status(502).json({
      error: 'Betaling kon niet gestart worden, probeer opnieuw.',
      // Enkel op de testversie: de echte oorzaak, om te kunnen herstellen.
      ...(process.env.VERCEL_ENV === 'preview' ? { detail: String(err.message).slice(0, 300) } : {}),
    });
  }
}
