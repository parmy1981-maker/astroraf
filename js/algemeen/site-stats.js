// Telt anoniem mee voor het statistiekenpaneel: enkel "+1" per dag in de
// database (zie 0023), zonder iets over de bezoeker te bewaren.
// Staat vóór shop.js/dynamic-albums.js, die window.astrorafRecordStat gebruiken.
(() => {
  const LIVE_HOSTNAMES = ['astroraf.be', 'www.astroraf.be'];
  const isBot = navigator.webdriver || /bot|crawl|spider|slurp|preview|headless|lighthouse/i.test(navigator.userAgent);
  const scriptsReady = new Promise((resolve) => {
    if (document.readyState === 'complete') resolve();
    else document.addEventListener('DOMContentLoaded', resolve, { once: true });
  });

  window.astrorafRecordStat = async (kind, item = '') => {
    if (isBot || !LIVE_HOSTNAMES.includes(window.location.hostname)) return;
    await scriptsReady;
    // Browser waarin een editor ooit inlogde (zie account-nav.js). De database
    // slaat ingelogde editors sowieso over.
    if (localStorage.getItem('astroraf-visitor-excluded')) return;
    const { error } = await accountSupabase.rpc('record_stat', { p_kind: kind, p_item: item });
    if (error) console.error('AstroRaf: statistiek bijwerken mislukt', error);
  };

  // Een bezoek = op de site binnenkomen. Doorklikken binnen de site, herladen,
  // "vorige" en terugkomen van de betaalpagina tellen niet als nieuw bezoek.
  function isNewVisit() {
    const [nav] = performance.getEntriesByType('navigation');
    if (nav && nav.type !== 'navigate') return false;
    if (new URLSearchParams(window.location.search).has('order')) return false;
    if (!document.referrer) return true;
    return !LIVE_HOSTNAMES.includes(new URL(document.referrer).hostname);
  }

  if (isNewVisit()) {
    window.astrorafRecordStat('visit');
    const campaign = new URLSearchParams(window.location.search).get('via');
    if (campaign) window.astrorafRecordStat('campaign', campaign);
  }
})();
