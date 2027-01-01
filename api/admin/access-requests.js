// Gebruikersbeheer, de kant van de server (het venster zelf staat in
// js/beheer/access-requests-panel.js). Kijkt altijd eerst na of de vrager
// echt beheerder is.
const SUPABASE_URL = 'https://fqjlfonsdazjwgwchvko.supabase.co';
const SUPABASE_KEY = 'sb_publishable_wBNO6y-u6E3ZV3_UOb1LMg_KnPPTdax';

// Verstuurt een mail via Resend.
async function sendMail({ to, subject, html }) {
  return fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: 'AstroRaf.be <meldingen@astroraf.be>', to: [to], subject, html }),
  });
}

// Kijkt na of de vrager ingelogd is én beheerder is. Zo niet, dan stopt het hier.
async function requireAdmin(req, res) {
  const authHeader = req.headers.authorization || '';
  const accessToken = authHeader.replace(/^Bearer\s+/i, '');
  if (!accessToken) {
    res.status(401).json({ error: 'Niet ingelogd' });
    return null;
  }

  const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${accessToken}` },
  });
  if (!userRes.ok) {
    res.status(401).json({ error: 'Ongeldige sessie' });
    return null;
  }
  const user = await userRes.json();
  if (!user?.email || user.is_anonymous) {
    res.status(401).json({ error: 'Ongeldige sessie' });
    return null;
  }

  const adminRes = await fetch(`${SUPABASE_URL}/rest/v1/rpc/is_admin`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  const isAdmin = adminRes.ok && (await adminRes.json()) === true;
  if (!isAdmin) {
    res.status(403).json({ error: 'Enkel voor admins' });
    return null;
  }

  return { email: user.email.toLowerCase() };
}

// Album, Shop en Admin staan los van elkaar. Wie geen enkel recht heeft, staat
// niet in `editors`.
function rightsOf(editor) {
  return {
    albums: Boolean(editor?.can_albums),
    shop: Boolean(editor?.can_shop),
    admin: editor?.role === 'admin',
  };
}

// Geeft de lijst van alle personen met hun rechten.
async function handleList(req, res, serviceKey) {
  const [editorsRes, requestsRes] = await Promise.all([
    fetch(`${SUPABASE_URL}/rest/v1/editors?select=email,role,can_albums,can_shop,last_seen_at`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    }),
    fetch(`${SUPABASE_URL}/rest/v1/access_requests?select=*`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    }),
  ]);
  if (!editorsRes.ok || !requestsRes.ok) {
    const editorsErr = editorsRes.ok ? null : await editorsRes.text();
    const requestsErr = requestsRes.ok ? null : await requestsRes.text();
    throw new Error(`lezen mislukt — editors: ${editorsErr || 'ok'} | access_requests: ${requestsErr || 'ok'}`);
  }
  const editors = await editorsRes.json();
  const requests = await requestsRes.json();

  // Laatste-login komt uit onze eigen tabellen (editors.last_seen_at /
  // access_requests.last_login_at, bijgewerkt via touch_login() bij elke
  // echte Google-login), niet meer uit Supabase's volledige auth-
  // gebruikerslijst -- die groeit mee met elke anonieme like-sessie en heeft
  // niets te maken met wie hier te zien moet zijn.
  const byEmail = new Map();
  for (const r of requests) {
    byEmail.set(r.email, {
      email: r.email,
      display_name: r.display_name,
      message: r.message,
      requested_at: r.requested_at,
      status: r.status === 'blocked' ? 'blocked' : 'pending',
      rights: { albums: false, shop: false, admin: false },
      last_sign_in_at: r.last_login_at,
    });
  }
  for (const e of editors) {
    const existing = byEmail.get(e.email) || { email: e.email, display_name: null, message: null, requested_at: null };
    byEmail.set(e.email, { ...existing, status: 'accepted', rights: rightsOf(e), last_sign_in_at: e.last_seen_at || existing.last_sign_in_at });
  }

  const list = Array.from(byEmail.values());
  list.sort((a, b) => new Date(b.last_sign_in_at || 0) - new Date(a.last_sign_in_at || 0));

  res.status(200).json({ requests: list });
}

// Zet een recht aan of uit, of wist een persoon.
async function handleAction(req, res, serviceKey, adminEmail) {
  const email = String(req.body?.email || '').toLowerCase().trim();
  const { action, right, on } = req.body || {};
  const isSet = action === 'set' && ['albums', 'shop', 'admin'].includes(right) && typeof on === 'boolean';
  if (!email || !(isSet || action === 'delete')) {
    res.status(400).json({ error: 'Ongeldige actie' });
    return;
  }
  if (email === adminEmail && (action === 'delete' || (right === 'admin' && !on))) {
    // Altijd door een andere admin te laten doen, zodat niemand zichzelf per
    // ongeluk buitenspel zet. Zo blijft er ook altijd minstens 1 admin over.
    res.status(400).json({ error: 'Dit moet een andere admin voor je doen, niet jezelf' });
    return;
  }

  // Leest of schrijft in de database.
  const sbFetch = async (path, init = {}) => {
    const sbRes = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        ...init.headers,
      },
    });
    if (!sbRes.ok) throw new Error(await sbRes.text());
    return sbRes;
  };
  const byEmail = `email=eq.${encodeURIComponent(email)}`;

  if (action === 'delete') {
    await sbFetch(`editors?${byEmail}`, { method: 'DELETE' });
    await sbFetch(`access_requests?${byEmail}`, { method: 'DELETE' });
    res.status(200).json({ ok: true });
    return;
  }

  const [editor] = await (await sbFetch(`editors?select=role,can_albums,can_shop,last_seen_at&${byEmail}`)).json();
  const rights = { ...rightsOf(editor), [right]: on };

  if (rights.albums || rights.shop || rights.admin) {
    await sbFetch('editors', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        email,
        role: rights.admin ? 'admin' : 'editor',
        can_albums: rights.albums,
        can_shop: rights.shop,
      }),
    });
    if (!editor) {
      try {
        await sendMail({
          to: email,
          subject: 'AstroRaf.be — je hebt toegang gekregen',
          html: `<p>Goed nieuws! Je hebt toegang gekregen tot het beheer van AstroRaf.be. Log in via astroraf.be om te zien wat je kan bewerken.</p>`,
        });
      } catch (err) {
        console.error('access-requests: bevestigingsmail mislukt', err);
      }
    }
  } else {
    // Het laatste recht uitzetten blokkeert ook nieuwe aanvragen: zo komt een net
    // ontzegde gebruiker niet zomaar via een nieuwe aanvraag weer binnen. Een
    // admin kan de schuivers gewoon weer aanzetten; "delete" zet iemand op nul.
    await sbFetch(`editors?${byEmail}`, { method: 'DELETE' });
    await sbFetch('access_requests', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        email,
        status: 'blocked',
        decided_at: new Date().toISOString(),
        decided_by: adminEmail,
        ...(editor?.last_seen_at ? { last_login_at: editor.last_seen_at } : {}),
      }),
    });
  }

  res.status(200).json({ ok: true });
}

// Start: lijst opvragen (GET) of iets wijzigen (POST).
export default async function handler(req, res) {
  const admin = await requireAdmin(req, res);
  if (!admin) return;

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    if (req.method === 'GET') {
      await handleList(req, res, serviceKey);
    } else if (req.method === 'POST') {
      await handleAction(req, res, serviceKey, admin.email);
    } else {
      res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (err) {
    console.error('access-requests:', err);
    res.status(500).json({ error: 'Er ging iets mis' });
  }
}
