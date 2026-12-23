const accountSupabase = (typeof supabaseClient !== 'undefined')
  ? supabaseClient
  : supabase.createClient(
      'https://fqjlfonsdazjwgwchvko.supabase.co',
      'sb_publishable_wBNO6y-u6E3ZV3_UOb1LMg_KnPPTdax'
    );

const ACCOUNT_LABELS = {
  nl: { login: 'Inloggen', logout: 'Uitloggen' },
  en: { login: 'Login', logout: 'Logout' },
  fr: { login: 'Connexion', logout: 'Déconnexion' },
  de: { login: 'Anmelden', logout: 'Abmelden' },
};

function accountCurrentLang() {
  return localStorage.getItem('astroraf-lang') || 'nl';
}

function accountLabelFor(key) {
  const lang = accountCurrentLang();
  return (ACCOUNT_LABELS[lang] || ACCOUNT_LABELS.nl)[key];
}

const accountLink = document.getElementById('accountLink');
const accountEmailEl = document.getElementById('accountEmail');
let accountIsLoggedIn = false;

// Willekeurige, lokale id per bezoeker (geen IP/persoonsgegevens) om unieke
// bezoekers te tellen. Eén insert-poging per dag per tabblad-sessie volstaat,
// de database negeert toch elke extra poging dezelfde dag (zie 0018).
const VISITOR_KEY_STORAGE = 'astroraf-visitor-key';

function getVisitorKey() {
  let key = localStorage.getItem(VISITOR_KEY_STORAGE);
  if (!key) {
    key = crypto.randomUUID();
    localStorage.setItem(VISITOR_KEY_STORAGE, key);
  }
  return key;
}

const PRODUCTION_HOSTNAMES = ['astroraf.be', 'www.astroraf.be'];

async function logVisit() {
  // Enkel echte bezoeken op het live domein tellen -- testen via een
  // preview-URL (andere hostname, dus sowieso een andere lokale bezoeker-id)
  // mag de bezoekersteller niet kunnen opblazen.
  if (!PRODUCTION_HOSTNAMES.includes(window.location.hostname)) return;

  const today = new Date().toISOString().slice(0, 10);
  const sessionFlag = `astroraf-visit-logged-${today}`;
  if (sessionStorage.getItem(sessionFlag)) return;
  sessionStorage.setItem(sessionFlag, '1');
  // Gewone insert i.p.v. upsert/on_conflict: Postgres RLS vereist voor een
  // "ON CONFLICT DO NOTHING" ook een SELECT-policy om het conflict te mogen
  // checken (los van een gewone GRANT) -- die policy willen we net niet
  // toevoegen (zie 0018). De verwachte dubbele-rij-fout (23505, al gelogd
  // vandaag) is dus geen echte fout en wordt genegeerd.
  const { error } = await accountSupabase.from('site_visits').insert({ visitor_key: getVisitorKey() });
  if (error && error.code !== '23505') {
    console.error('AstroRaf: bezoek loggen mislukt', error);
  }
}

function renderAccountLabel() {
  if (!accountLink) return;
  accountLink.textContent = accountLabelFor(accountIsLoggedIn ? 'logout' : 'login');
}

function renderAccountEmail(email) {
  if (!accountEmailEl) return;
  if (accountIsLoggedIn && email) {
    accountEmailEl.textContent = email;
    accountEmailEl.hidden = false;
  } else {
    accountEmailEl.textContent = '';
    accountEmailEl.hidden = true;
  }
}

async function accountLogoutClick(e) {
  e.preventDefault();
  await accountSupabase.auth.signOut();
  window.location.reload();
}

function accountLoginClick(e) {
  e.preventDefault();
  // Bewaard over de Google-redirect heen (zelfde origin, sessionStorage
  // blijft dus intact) zodat admin.js na een geslaagde login teruggaat naar
  // de pagina waar de bezoeker vandaan kwam i.p.v. altijd fotos.html.
  sessionStorage.setItem('astroraf-login-return', window.location.href);
  accountSupabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: new URL('admin.html', window.location.href).toString() },
  });
}

async function initAccountNav() {
  if (!accountLink) return;

  const { data: { session } } = await accountSupabase.auth.getSession();
  const hasGoogleSession = Boolean(session && !session.user.is_anonymous && session.user.email);

  accountIsLoggedIn = false;
  if (hasGoogleSession) {
    const { data: isEditor } = await accountSupabase.rpc('is_editor');
    accountIsLoggedIn = Boolean(isEditor);
    // Enkel UPDATE op onze eigen tabellen (zie 0020) -- geeft niemand die nog
    // nooit editor was of nooit een toegangsaanvraag indiende zichtbaarheid
    // in het gebruikersbeheer-paneel, vervangt enkel de laatste-logindatum.
    accountSupabase.rpc('touch_login').then(({ error }) => {
      if (error) console.error('AstroRaf: login-moment bijwerken mislukt', error);
    });
  }
  renderAccountLabel();
  renderAccountEmail(session?.user?.email || null);

  await logVisit();

  if (accountIsLoggedIn) {
    accountLink.setAttribute('href', '#');
    accountLink.addEventListener('click', accountLogoutClick);
  } else {
    accountLink.addEventListener('click', accountLoginClick);
  }
}

document.addEventListener('astroraf-lang-changed', renderAccountLabel);

initAccountNav();
