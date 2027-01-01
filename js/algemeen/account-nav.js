// De knop Inloggen/Uitloggen onderaan elke pagina, en het e-mailadres van wie
// ingelogd is. Inloggen gaat via Google en komt terug langs admin.html.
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

// De gekozen taal: nl, en, fr of de.
function accountCurrentLang() {
  return localStorage.getItem('astroraf-lang') || 'nl';
}

// Tekst van de knop in de gekozen taal.
function accountLabelFor(key) {
  const lang = accountCurrentLang();
  return (ACCOUNT_LABELS[lang] || ACCOUNT_LABELS.nl)[key];
}

const accountLink = document.getElementById('accountLink');
const accountEmailEl = document.getElementById('accountEmail');
let accountIsLoggedIn = false;

// Gezet zodra iemand met toegang (editor/admin) in deze browser inlogde: die
// browser telt daarna niet mee in de statistieken, ook niet na het uitloggen
// (zie site-stats.js).
const VISITOR_EXCLUDED_STORAGE = 'astroraf-visitor-excluded';

// Opruimen: tot v2.5 bewaarde de site hier een willekeurige bezoekerscode.
localStorage.removeItem('astroraf-visitor-key');

// Zet "Inloggen" of "Uitloggen" op de knop.
function renderAccountLabel() {
  if (!accountLink) return;
  accountLink.textContent = accountLabelFor(accountIsLoggedIn ? 'logout' : 'login');
}

// Toont het e-mailadres van wie ingelogd is.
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

// Klik op Uitloggen.
async function accountLogoutClick(e) {
  e.preventDefault();
  await accountSupabase.auth.signOut();
  window.location.reload();
}

// Klik op Inloggen: onthoudt de pagina en gaat naar Google.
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

// Kijkt bij het openen van de pagina of er iemand ingelogd is.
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

  if (accountIsLoggedIn) localStorage.setItem(VISITOR_EXCLUDED_STORAGE, '1');

  if (accountIsLoggedIn) {
    accountLink.setAttribute('href', '#');
    accountLink.addEventListener('click', accountLogoutClick);
  } else {
    accountLink.addEventListener('click', accountLoginClick);
  }
}

document.addEventListener('astroraf-lang-changed', renderAccountLabel);

initAccountNav();
