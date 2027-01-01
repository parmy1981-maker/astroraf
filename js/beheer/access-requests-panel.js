// Gebruikersbeheer: het venster waarin een beheerder ziet wie er inlogde en met
// schuivers bepaalt wie albums of de shop mag bewerken. Enkel voor beheerders.
// Praat met api/admin/access-requests.js, want daar worden de rechten nagekeken.
const accessReqIcon = document.getElementById('accessRequestsIcon');
const accessReqBadge = document.getElementById('accessRequestsBadge');

let accessReqSession = null;
let accessReqModalEl = null;

// Datum en uur in leesbare vorm, of "nooit".
function accessReqFmtDate(iso) {
  if (!iso) return 'nooit';
  return new Date(iso).toLocaleString('nl-BE', { dateStyle: 'medium', timeStyle: 'short' });
}

// Maakt het venster de eerste keer aan en geeft het daarna gewoon terug.
function accessReqEnsureModal() {
  if (accessReqModalEl) return accessReqModalEl;
  const el = document.createElement('div');
  el.className = 'modal';
  el.id = 'accessRequestsModal';
  el.hidden = true;
  el.innerHTML = `
    <div class="modal-backdrop" data-close></div>
    <div class="modal-panel access-requests-panel">
      <button type="button" class="modal-close" data-close>&times;</button>
      <h2>Gebruikersbeheer</h2>
      <div class="access-requests-hint-row">
        <p class="access-requests-hint">Schuiver aan = toegang. Nieuwste login staat boven.</p>
      </div>
      <div class="access-requests-list" id="accessRequestsList"></div>
    </div>
  `;
  document.body.appendChild(el);
  el.querySelectorAll('[data-close]').forEach((n) => n.addEventListener('click', accessReqCloseModal));
  accessReqModalEl = el;
  return el;
}

// Sluit het venster.
function accessReqCloseModal() {
  if (accessReqModalEl) accessReqModalEl.hidden = true;
}

// Enkel iets te melden als iemand (nog) geen toegang heeft; de rest zeggen de schuivers.
function accessReqStatusLabel(row) {
  if (row.status === 'pending') return ' &middot; <strong>Nieuwe aanvraag</strong>';
  if (row.status === 'blocked') return ' &middot; Geen toegang, nieuwe aanvragen worden genegeerd';
  return '';
}

const ACCESS_REQ_RIGHTS = [
  ['albums', 'Album', "albums en foto's bewerken"],
  ['shop', 'Shop', 'de shop bewerken'],
  ['admin', 'Admin', 'gebruikers beheren en statistieken zien'],
];

// Maakt één schuiver (aan of uit) met een label ernaast.
function accessReqMakeToggle({ label, isOn, disabled, title, onClick }) {
  const wrap = document.createElement('div');
  wrap.className = 'req-toggle-wrap';
  const labelEl = document.createElement('span');
  labelEl.className = 'req-toggle-label';
  labelEl.textContent = label;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'req-toggle' + (isOn ? ' is-on' : '');
  toggle.setAttribute('role', 'switch');
  toggle.setAttribute('aria-checked', String(isOn));
  toggle.setAttribute('aria-label', label);
  toggle.disabled = disabled;
  toggle.title = title;
  toggle.innerHTML = '<span class="req-toggle-knob"></span>';
  toggle.addEventListener('click', onClick);
  wrap.append(labelEl, toggle);
  return wrap;
}

// Maakt de regel van één persoon: naam, laatste login, schuivers en wisknop.
function accessReqRenderRow(row) {
  const isSelf = row.email === (accessReqSession?.user?.email || '').toLowerCase();

  const wrap = document.createElement('div');
  wrap.className = 'access-request-row';

  const info = document.createElement('div');
  info.className = 'access-request-info';
  info.innerHTML = `
    <div class="access-request-name">${row.display_name ? escapeForHtml(row.display_name) : escapeForHtml(row.email)}</div>
    <div class="access-request-email">${escapeForHtml(row.email)}</div>
    ${row.message ? `<div class="access-request-message">${escapeForHtml(row.message)}</div>` : ''}
    <div class="access-request-meta">Laatste login: ${accessReqFmtDate(row.last_sign_in_at)}${accessReqStatusLabel(row)}</div>
  `;

  const actions = document.createElement('div');
  actions.className = 'access-request-actions';

  ACCESS_REQ_RIGHTS.forEach(([right, label, description]) => {
    const isOn = row.rights[right];
    const locked = isSelf && right === 'admin';
    actions.appendChild(accessReqMakeToggle({
      label,
      isOn,
      disabled: locked,
      title: locked ? 'Een andere admin moet dit voor jou doen' : `${isOn ? 'Mag' : 'Mag niet'} ${description}`,
      onClick: () => accessReqAction({ email: row.email, action: 'set', right, on: !isOn }),
    }));
  });

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'req-delete-btn';
  deleteBtn.disabled = isSelf;
  deleteBtn.title = isSelf ? 'Een andere admin moet dit voor jou doen' : 'Volledig verwijderen (geen blokkade — kan opnieuw een aanvraag indienen)';
  deleteBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a2 2 0 002 2h6a2 2 0 002-2l1-13M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3"/></svg>';
  deleteBtn.addEventListener('click', () => {
    if (confirm(`"${row.display_name || row.email}" (${row.email}) volledig verwijderen?\n\nGeen blokkade: deze persoon kan daarna opnieuw een toegangsaanvraag indienen.`)) {
      accessReqAction({ email: row.email, action: 'delete' });
    }
  });

  actions.appendChild(deleteBtn);
  wrap.appendChild(info);
  wrap.appendChild(actions);
  return wrap;
}

// Maakt tekst veilig om in HTML te zetten, zodat niemand code kan binnensmokkelen.
function escapeForHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Stuurt een wijziging (recht aan/uit of persoon wissen) naar de server en ververst de lijst.
async function accessReqAction(payload) {
  if (!accessReqSession?.access_token) return;
  // Eén wijziging tegelijk: de server rekent verder op de huidige rechten.
  document.querySelectorAll('#accessRequestsList button').forEach((btn) => { btn.disabled = true; });
  try {
    const res = await fetch('/api/admin/access-requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessReqSession.access_token}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || 'actie mislukt');
    }
  } catch (err) {
    console.error('access-requests-panel:', err);
    alert('Actie mislukt: ' + err.message);
  }
  await accessReqLoadList();
}

// Haalt de lijst met personen en hun rechten op bij de server.
async function accessReqFetchList() {
  const res = await fetch('/api/admin/access-requests', {
    headers: { Authorization: `Bearer ${accessReqSession.access_token}` },
  });
  if (!res.ok) throw new Error('ophalen mislukt');
  const body = await res.json();
  return body.requests || [];
}

// Haalt de lijst op en toont ze in het venster.
async function accessReqLoadList() {
  const listEl = document.getElementById('accessRequestsList');
  try {
    const rows = await accessReqFetchList();
    if (listEl) {
      listEl.innerHTML = '';
      if (!rows.length) {
        listEl.innerHTML = '<p class="access-requests-empty">Nog geen aanvragen.</p>';
      } else {
        rows.forEach((row) => listEl.appendChild(accessReqRenderRow(row)));
      }
    }
    const pending = rows.filter((r) => r.status === 'pending').length;
    if (accessReqBadge) {
      accessReqBadge.hidden = pending === 0;
      accessReqBadge.textContent = String(pending);
    }
  } catch (err) {
    console.error('access-requests-panel:', err);
    if (listEl) listEl.innerHTML = '<p class="access-requests-empty">Laden mislukt.</p>';
  }
}

// Opent het venster en laadt de lijst.
async function accessReqOpenModal() {
  const modal = accessReqEnsureModal();
  modal.hidden = false;
  await accessReqLoadList();
}

// Start: toont het icoontje in het menu, enkel als de ingelogde persoon beheerder is.
async function initAccessRequestsPanel() {
  if (!accessReqIcon) return;

  const client = typeof accountSupabase !== 'undefined' ? accountSupabase : null;
  if (!client) return;

  const { data: { session } } = await client.auth.getSession();
  if (!session || session.user.is_anonymous || !session.user.email) return;
  accessReqSession = session;

  const { data: isAdmin } = await client.rpc('is_admin');
  if (!isAdmin) return;

  accessReqIcon.hidden = false;
  document.dispatchEvent(new Event('astroraf-admin-ready')); // zie stats-panel.js
  accessReqIcon.addEventListener('click', accessReqOpenModal);
  try {
    const rows = await accessReqFetchList();
    const pending = rows.filter((r) => r.status === 'pending').length;
    accessReqBadge.hidden = pending === 0;
    accessReqBadge.textContent = String(pending);
  } catch (err) {
    console.error('access-requests-panel: init telling mislukt', err);
  }
}

initAccessRequestsPanel();
