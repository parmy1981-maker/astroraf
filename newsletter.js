(() => {
  const form = document.getElementById('newsletterForm');
  const status = document.getElementById('newsletterStatus');
  if (!form || !status) return;
  const button = form.querySelector('button[type="submit"]');

  const currentLang = () => localStorage.getItem('astroraf-lang') || 'nl';

  // Via data-i18n, zodat de melding mee vertaalt als iemand daarna van taal wisselt.
  function showStatus(key, isError) {
    status.setAttribute('data-i18n', key);
    status.textContent = (translations[currentLang()] || translations.nl)[key];
    status.classList.toggle('is-error', isError);
    status.hidden = false;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    button.disabled = true;
    status.hidden = true;
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: form.elements.email.value,
          website: form.elements.website.value,
          lang: currentLang(),
        }),
      });
      if (res.ok) {
        form.reset();
        showStatus('newsletter_success', false);
      } else {
        showStatus(res.status === 400 ? 'newsletter_invalid' : 'newsletter_error', true);
      }
    } catch (err) {
      console.error('newsletter:', err);
      showStatus('newsletter_error', true);
    } finally {
      button.disabled = false;
    }
  });
})();
