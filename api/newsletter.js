// Inschrijven op en uitschrijven van berichten over nieuwe albums.
//   POST /api/newsletter  { email, lang }     -> adres bewaren + welkomstmail
//   GET  /api/newsletter?token=...&lang=..    -> pagina met bevestigingsknop
//   POST /api/newsletter?token=...&lang=..    -> effectief uitschrijven
const SUPABASE_URL = 'https://fqjlfonsdazjwgwchvko.supabase.co';
const TABLE_URL = `${SUPABASE_URL}/rest/v1/newsletter_subscribers`;

// Rem op misbruik: een bot mag niet via dit open formulier de daglimiet van
// Resend opgebruiken, want de bestelbevestigingen lopen via hetzelfde account.
const MAX_NEW_PER_DAY = 50;

const EMAIL_RE = /^[^\s@<>"(),:;\\]+@[^\s@<>"(),:;\\]+\.[^\s@<>"(),:;\\]{2,}$/;
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const TEXT = {
  nl: {
    subject: 'Welkom bij AstroRaf.be',
    greeting: 'Welkom bij AstroRaf!',
    intro: 'Bedankt voor je inschrijving. Vanaf nu sturen we je een e-mail wanneer er een nieuw album op de website staat.',
    browse: 'Ondertussen kan je de bestaande albums bekijken:',
    link: 'Naar de albums',
    closing: 'Heldere nachten,',
    why: 'Je ontvangt deze e-mail omdat dit adres werd ingeschreven op astroraf.be. Was jij dat niet, of wil je geen berichten meer?',
    unsubscribe: 'Uitschrijven',
    pageTitle: 'Uitschrijven',
    pageAsk: 'Wil je geen e-mails meer ontvangen over nieuwe albums? We verwijderen dan je e-mailadres.',
    pageDone: 'Je bent uitgeschreven en je e-mailadres is verwijderd.',
    pageError: 'Uitschrijven is niet gelukt. Probeer het later opnieuw of mail naar info@astroraf.be.',
    pageInvalid: 'Deze uitschrijflink is ongeldig. Mail naar info@astroraf.be, dan schrijven we je uit.',
  },
  en: {
    subject: 'Welcome to AstroRaf.be',
    greeting: 'Welcome to AstroRaf!',
    intro: 'Thank you for signing up. From now on we will send you an e-mail whenever a new album is added to the website.',
    browse: 'In the meantime, feel free to explore the existing albums:',
    link: 'View the albums',
    closing: 'Clear skies,',
    why: 'You are receiving this e-mail because this address was registered on astroraf.be. Was this not you, or would you rather not hear from us?',
    unsubscribe: 'Unsubscribe',
    pageTitle: 'Unsubscribe',
    pageAsk: 'Would you like to stop receiving e-mails about new albums? We will then delete your e-mail address.',
    pageDone: 'You have been unsubscribed and your e-mail address has been deleted.',
    pageError: 'We could not unsubscribe you. Please try again later or e-mail info@astroraf.be.',
    pageInvalid: 'This unsubscribe link is not valid. E-mail info@astroraf.be and we will unsubscribe you.',
  },
  fr: {
    subject: 'Bienvenue chez AstroRaf.be',
    greeting: 'Bienvenue chez AstroRaf !',
    intro: 'Merci pour votre inscription. Vous recevrez désormais un e-mail dès qu’un nouvel album sera publié sur le site.',
    browse: 'En attendant, vous pouvez découvrir les albums existants :',
    link: 'Voir les albums',
    closing: 'Bon ciel,',
    why: 'Vous recevez cet e-mail parce que cette adresse a été inscrite sur astroraf.be. Ce n’était pas vous, ou vous ne souhaitez plus recevoir de messages ?',
    unsubscribe: 'Se désinscrire',
    pageTitle: 'Se désinscrire',
    pageAsk: 'Vous ne souhaitez plus recevoir d’e-mails sur les nouveaux albums ? Nous supprimerons alors votre adresse e-mail.',
    pageDone: 'Vous êtes désinscrit(e) et votre adresse e-mail a été supprimée.',
    pageError: 'La désinscription a échoué. Réessayez plus tard ou écrivez à info@astroraf.be.',
    pageInvalid: 'Ce lien de désinscription n’est pas valide. Écrivez à info@astroraf.be et nous vous désinscrirons.',
  },
  de: {
    subject: 'Willkommen bei AstroRaf.be',
    greeting: 'Willkommen bei AstroRaf!',
    intro: 'Danke für deine Anmeldung. Ab jetzt schicken wir dir eine E-Mail, sobald ein neues Album auf der Website erscheint.',
    browse: 'In der Zwischenzeit kannst du dir die vorhandenen Alben ansehen:',
    link: 'Zu den Alben',
    closing: 'Klaren Himmel,',
    why: 'Du erhältst diese E-Mail, weil diese Adresse auf astroraf.be angemeldet wurde. Warst du das nicht, oder möchtest du keine Nachrichten mehr?',
    unsubscribe: 'Abmelden',
    pageTitle: 'Abmelden',
    pageAsk: 'Möchtest du keine E-Mails über neue Alben mehr erhalten? Wir löschen dann deine E-Mail-Adresse.',
    pageDone: 'Du bist abgemeldet und deine E-Mail-Adresse wurde gelöscht.',
    pageError: 'Die Abmeldung hat nicht geklappt. Versuche es später erneut oder schreib an info@astroraf.be.',
    pageInvalid: 'Dieser Abmeldelink ist ungültig. Schreib an info@astroraf.be, dann melden wir dich ab.',
  },
};

function pickLang(value) {
  return Object.hasOwn(TEXT, value) ? value : 'nl';
}

// Op een Vercel-testversie wijzen de links naar die testversie, anders altijd
// naar de echte site (nooit naar een willekeurige host uit de aanvraag).
function baseUrl(req) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  return /^[a-z0-9-]+\.vercel\.app$/i.test(host) ? `https://${host}` : 'https://astroraf.be';
}

async function db(query, { method = 'GET', body, prefer } = {}) {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const res = await fetch(`${TABLE_URL}${query}`, {
    method,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error(await res.text());
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function sendWelcome(req, row) {
  const t = TEXT[pickLang(row.lang)];
  const base = baseUrl(req);
  const unsubscribeUrl = `${base}/api/newsletter?token=${row.unsubscribe_token}&lang=${row.lang}`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'AstroRaf.be <meldingen@astroraf.be>',
      to: [row.email],
      reply_to: ['info@astroraf.be'],
      subject: t.subject,
      html: `
        <p><b>${t.greeting}</b></p>
        <p>${t.intro}</p>
        <p>${t.browse} <a href="${base}/fotos.html">${t.link}</a></p>
        <p>${t.closing}<br>AstroRaf.be</p>
        <p style="font-size:12px;color:#666">${t.why} <a href="${unsubscribeUrl.replace('&', '&amp;')}">${t.unsubscribe}</a></p>
      `,
      headers: {
        'List-Unsubscribe': `<${unsubscribeUrl}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    }),
  });
  if (!res.ok) throw new Error(await res.text());
}

async function handleSubscribe(req, res) {
  let body;
  try {
    body = req.body; // Vercel gooit hier een fout bij ongeldige JSON
  } catch {
    body = null;
  }
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !EMAIL_RE.test(email)) {
    res.status(400).json({ error: 'invalid_email' });
    return;
  }
  if (body.website) {
    // Onzichtbaar veld ingevuld = bot. Stilletjes niets doen.
    res.status(200).json({ ok: true });
    return;
  }

  const byEmail = `email=eq.${encodeURIComponent(email)}`;
  let claimed;
  try {
    const existing = await db(`?select=email&${byEmail}`);
    if (!existing.length) {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const recent = await db(`?select=email&created_at=gte.${since}&limit=${MAX_NEW_PER_DAY}`);
      if (recent.length >= MAX_NEW_PER_DAY) {
        console.error('newsletter: daglimiet voor nieuwe inschrijvingen bereikt');
        res.status(429).json({ error: 'too_many' });
        return;
      }
      await db('', {
        method: 'POST',
        prefer: 'resolution=ignore-duplicates,return=minimal',
        body: { email, lang: pickLang(body.lang) },
      });
    }

    // De welkomstmail "claimen": enkel wie welcome_sent_at van leeg naar
    // ingevuld zet, verstuurt ze. Zo krijgt een adres ze nooit dubbel.
    [claimed] = await db(`?${byEmail}&welcome_sent_at=is.null`, {
      method: 'PATCH',
      prefer: 'return=representation',
      body: { welcome_sent_at: new Date().toISOString() },
    });
  } catch (err) {
    console.error('newsletter: inschrijving opslaan mislukt', err);
    res.status(500).json({ error: 'save_failed' });
    return;
  }

  if (claimed) {
    try {
      await sendWelcome(req, claimed);
    } catch (err) {
      // Het adres zelf is bewaard; een volgende poging verstuurt de mail opnieuw.
      console.error('newsletter: welkomstmail mislukt', err);
      try {
        await db(`?${byEmail}`, { method: 'PATCH', prefer: 'return=minimal', body: { welcome_sent_at: null } });
      } catch (resetErr) {
        console.error('newsletter: welcome_sent_at terugzetten mislukt', resetErr);
      }
    }
  }

  // Zelfde antwoord voor nieuwe en bestaande adressen: verklapt niet wie al ingeschreven is.
  res.status(200).json({ ok: true });
}

function sendPage(res, status, lang, message, withButton) {
  const t = TEXT[lang];
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  // Het formulier post naar de huidige URL, dus mét het token.
  res.status(status).send(`<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>AstroRaf.be — ${t.pageTitle}</title>
<link rel="stylesheet" href="/styles.css">
</head>
<body>
  <section class="gallery-page">
    <h1 class="hero-title hero-title-sm">${t.pageTitle}</h1>
    <div class="newsletter">
      <p class="newsletter-text">${message}</p>
      ${withButton ? `<form method="post"><button type="submit" class="checkout-submit">${t.unsubscribe}</button></form>` : ''}
      <p class="newsletter-text"><a href="/">AstroRaf.be</a></p>
    </div>
  </section>
</body>
</html>`);
}

async function handleUnsubscribe(req, res) {
  const lang = pickLang(req.query.lang);
  const t = TEXT[lang];
  const token = req.query.token;
  if (typeof token !== 'string' || !UUID_RE.test(token)) {
    sendPage(res, 400, lang, t.pageInvalid, false);
    return;
  }
  // Een GET verwijdert bewust niets: mailscanners openen links automatisch.
  if (req.method === 'GET') {
    sendPage(res, 200, lang, t.pageAsk, true);
    return;
  }
  try {
    await db(`?unsubscribe_token=eq.${token}`, { method: 'DELETE', prefer: 'return=minimal' });
    sendPage(res, 200, lang, t.pageDone, false);
  } catch (err) {
    console.error('newsletter: uitschrijven mislukt', err);
    sendPage(res, 500, lang, t.pageError, false);
  }
}

export default async function handler(req, res) {
  const isUnsubscribe = req.query?.token !== undefined;
  if (isUnsubscribe && (req.method === 'GET' || req.method === 'POST')) {
    await handleUnsubscribe(req, res);
  } else if (req.method === 'POST') {
    await handleSubscribe(req, res);
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}
