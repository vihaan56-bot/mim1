// ─── State ────────────────────────────────────────────────────────────────────
let maidUser     = null;
let isOnline     = true;

let reqInterval      = null;
let earningsInterval = null;
let reqCountdown     = 15;
let earnCountdown    = 30;


// ─── Beep System (Web Audio API) ─────────────────────────────────────────────
let audioCtx       = null;
let beepTimer      = null;
let soundEnabled   = false;          // true after maid taps "enable"
let knownReqIds    = new Set();

// Browsers block audio until a user gesture — this unlocks it
function enableSound() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    audioCtx.resume().then(() => {
      soundEnabled = true;
      // Play a quick confirmation double-beep
      _rawBeep(880, 0.12);
      setTimeout(() => _rawBeep(1100, 0.12), 180);
    });
  } catch { /* browser doesn't support */ }
}

// Always-resume wrapper — safe to call even when ctx is suspended
function _rawBeep(freq, duration) {
  if (!audioCtx) return;
  try {
    const osc  = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.5, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + duration);
  } catch { /* silent */ }
}

function playBeep(freq = 880, duration = 0.18) {
  if (!soundEnabled || !audioCtx) return;
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().then(() => _rawBeep(freq, duration));
  } else {
    _rawBeep(freq, duration);
  }
}

function startBeeping() {
  if (beepTimer) return;
  // Immediate double-beep
  playBeep(880, 0.15);
  setTimeout(() => playBeep(660, 0.15), 200);
  // Repeat every 2s
  beepTimer = setInterval(() => {
    playBeep(880, 0.15);
    setTimeout(() => playBeep(660, 0.15), 200);
  }, 2000);
}

function stopBeeping() {
  clearInterval(beepTimer);
  beepTimer = null;
}

// Show floating toast asking maid to enable sound (required by browsers)
function showSoundPrompt() {
  if (document.getElementById('sound-enable-toast')) return;
  const toast = document.createElement('div');
  toast.id = 'sound-enable-toast';
  toast.style.cssText = [
    'position:fixed', 'bottom:90px', 'left:50%', 'transform:translateX(-50%)',
    'background:linear-gradient(135deg,#0ea5e9,#0284c7)', 'color:#fff',
    'padding:14px 22px', 'border-radius:14px', 'font-size:0.88rem',
    'font-weight:700', 'cursor:pointer', 'z-index:9999',
    'box-shadow:0 6px 24px rgba(14,165,233,0.45)',
    'display:flex', 'align-items:center', 'gap:10px',
    'animation:slideUpFade 0.4s ease'
  ].join(';');
  toast.innerHTML = '<span style="font-size:1.4rem">🔔</span> Tap to enable sound alerts';
  toast.onclick = () => {
    enableSound();
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.3s';
    setTimeout(() => toast.remove(), 350);
  };
  document.body.appendChild(toast);
}


// ─── Navigation ───────────────────────────────────────────────────────────────
function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

// ─── Login ────────────────────────────────────────────────────────────────────
async function submitLogin() {
  const email    = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl    = document.getElementById('login-err');
  errEl.textContent = '';

  if (!email || !password) { errEl.textContent = 'Please enter email and password.'; return; }

  const btn = document.getElementById('btn-login');
  btn.innerHTML = '<span class="spinner"></span>';
  btn.disabled  = true;

  try {
    const res  = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();

    if (!res.ok) { errEl.textContent = data.error || 'Login failed.'; return; }
    if (data.user.role !== 'maid') {
      errEl.textContent = 'Access denied. Please use the customer app.'; return; }

    maidUser = data.user;
    localStorage.setItem('mim_maid', JSON.stringify(maidUser));
    loadDashboard();
  } catch {
    errEl.textContent = 'Network error. Is the server running?';
  } finally {
    btn.innerHTML = 'Login';
    btn.disabled  = false;
  }
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
function loadDashboard() {
  show('screen-dashboard');

  const firstName = (maidUser.name || 'Partner').split(' ')[0];
  document.getElementById('maid-name').textContent = firstName;

  // Prompt maid to enable sound (browser requires user gesture)
  setTimeout(showSoundPrompt, 800);

  // Fetch everything
  loadEarnings();
  loadRequests();

  // Start polling
  clearAllIntervals();
  startEarningsCountdown();
  startRequestsCountdown();
}

// ─── Earnings ─────────────────────────────────────────────────────────────────
async function loadEarnings() {
  if (!maidUser?.email) return;
  try {
    const res  = await fetch(`/api/maid/earnings/${encodeURIComponent(maidUser.email)}`);
    const data = await res.json();
    if (res.ok) {
      animateNumber('today-earnings', data.todayEarnings   || 0);
      animateNumber('total-earnings', data.totalEarnings   || 0);
      document.getElementById('jobs-count').textContent = data.jobsCompleted || 0;
    }
  } catch { /* silent */ }
}

function startEarningsCountdown() {
  earnCountdown = 30;
  document.getElementById('earnings-timer').textContent = '30s';
  earningsInterval = setInterval(() => {
    earnCountdown--;
    document.getElementById('earnings-timer').textContent = earnCountdown + 's';
    if (earnCountdown <= 0) {
      earnCountdown = 30;
      loadEarnings();
    }
  }, 1000);
}

// ─── Requests ─────────────────────────────────────────────────────────────────
async function loadRequests() {
  const list = document.getElementById('requests-list');
  try {
    const res  = await fetch(`/api/requests/pending`);
    const data = await res.json();

    if (!res.ok || !data.requests.length) {
      list.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon"><i class="ph ph-tray"></i></div>
          <div class="empty-text">No pending requests right now.<br>Check back soon!</div>
        </div>`;
      stopBeeping();
      return;
    }

    // Detect genuinely new request IDs
    const incomingIds = data.requests.map(r => r.id);
    const hasNew = incomingIds.some(id => !knownReqIds.has(id));
    incomingIds.forEach(id => knownReqIds.add(id));

    list.innerHTML = data.requests.map(r => buildJobCard(r, !knownReqIds.has('_seen_' + r.id))).join('');
    // Mark all as rendered
    incomingIds.forEach(id => knownReqIds.add('_seen_' + id));

    if (hasNew && isOnline) startBeeping();
  } catch {
    list.innerHTML = `<div class="empty-state"><div class="empty-text">Could not load requests.</div></div>`;
  }
}

function buildJobCard(r, isNew = false) {
  const servicesHtml = (r.services || []).map(s =>
    `<span class="service-tag">${s}</span>`).join('') || '<span class="service-tag">General</span>';
  const time = new Date(r.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const newBadge = isNew
    ? `<span style="background:#ef4444;color:#fff;font-size:0.65rem;font-weight:800;padding:2px 8px;border-radius:20px;letter-spacing:0.05em;animation:pulse 1s infinite">NEW</span>`
    : '';
  const cardStyle = isNew
    ? 'border:2px solid #ef4444;box-shadow:0 0 0 4px rgba(239,68,68,0.15);animation:pulse 2s infinite;'
    : '';
  return `
    <div class="job-card" id="jcard-${r.id}" style="${cardStyle}">
      <div class="job-header">
        <div class="job-title">${escHtml(r.customerName)} ${newBadge}</div>
        <div class="job-price">₹${r.price}</div>
      </div>
      <div class="job-meta">
        <span class="job-tag"><i class="ph ph-buildings"></i> ${escHtml(r.building)} · Flat ${escHtml(r.flatNo)}</span>
        <span class="job-tag"><i class="ph ph-clock"></i> ${time}</span>
      </div>
      <div class="tag-row" style="margin-bottom:14px">${servicesHtml}</div>
      <div class="job-actions">
        <button class="btn-decline" onclick="handleJob('${r.id}', 'decline')">Decline</button>
        <button class="btn-accept"  onclick="handleJob('${r.id}', 'accept')">
          <i class="ph-bold ph-check"></i> Accept · ₹${r.price}
        </button>
      </div>
    </div>`;
}

// Active job being worked on
let activeJob = null;

async function handleJob(id, action) {
  stopBeeping(); // stop immediately on any user interaction

  const card = document.getElementById('jcard-' + id);
  if (!card) return;

  // Disable buttons to prevent double-clicks
  card.querySelectorAll('button').forEach(b => { b.disabled = true; b.style.opacity = '0.6'; });

  const endpoint = `/api/requests/${id}/${action}`;
  try {
    const res  = await fetch(endpoint, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maidEmail: maidUser.email })
    });
    const data = await res.json();

    if (res.ok) {
      if (action === 'accept') {
        clearAllIntervals();
        activeJob = data.request;
        openWorkScreen(activeJob);
      } else {
        // Decline — fade out card
        card.style.transition = 'opacity 0.4s, transform 0.4s';
        card.style.opacity    = '0';
        card.style.transform  = 'translateX(-20px)';
        setTimeout(() => card.remove(), 400);
      }
    } else {
      // Re-enable on error
      card.querySelectorAll('button').forEach(b => { b.disabled = false; b.style.opacity = ''; });
      alert(data.error || 'Action failed');
    }
  } catch {
    card.querySelectorAll('button').forEach(b => { b.disabled = false; b.style.opacity = ''; });
    alert('Network error');
  }
}

function openWorkScreen(req) {
  document.getElementById('wm-customer-name').textContent = req.customerName || '—';
  document.getElementById('wm-building').textContent      = req.building     || '—';
  document.getElementById('wm-flat').textContent          = req.flatNo       || '—';
  document.getElementById('wm-services').textContent      = (req.services || []).join(', ') || 'General';
  document.getElementById('wm-price').textContent         = req.price        || 0;
  document.getElementById('wm-otp-input').value           = '';
  document.getElementById('wm-otp-err').textContent       = '';
  show('screen-work-maid');
}

async function endJob() {
  const otp    = document.getElementById('wm-otp-input').value.trim();
  const errEl  = document.getElementById('wm-otp-err');
  const btn    = document.getElementById('btn-end-job');
  errEl.textContent = '';

  if (!otp || otp.length !== 4) { errEl.textContent = 'Please enter the 4-digit OTP from the customer.'; return; }
  if (!activeJob)                { errEl.textContent = 'No active job found.'; return; }

  btn.textContent = 'Verifying...';
  btn.disabled    = true;

  try {
    const res  = await fetch(`/api/requests/${activeJob.id}/complete`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maidEmail: maidUser.email, otp })
    });
    const data = await res.json();

    if (res.ok) {
      maidUser.earnings = data.earnings;
      localStorage.setItem('mim_maid', JSON.stringify(maidUser));
      alert(`✅ Job Complete!\n₹${data.price} has been credited to your earnings.`);
      activeJob = null;
      loadDashboard(); // back to dashboard with updated earnings
    } else {
      errEl.textContent = data.error || 'OTP verification failed.';
    }
  } catch {
    errEl.textContent = 'Network error. Try again.';
  } finally {
    btn.textContent = 'End Job & Collect Payment';
    btn.disabled    = false;
  }
}

async function reportWrongInfo() {
  const reason = prompt('Describe what information is wrong (optional):') || 'Wrong information';
  if (!activeJob) return;
  try {
    const res = await fetch(`/api/requests/${activeJob.id}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maidEmail: maidUser.email, reason })
    });
    const data = await res.json();
    if (res.ok) alert('🚩 Report submitted. Admin will review.');
    else        alert(data.error || 'Report failed.');
  } catch {
    alert('Network error.');
  }
}

function startRequestsCountdown() {
  reqCountdown = 15;
  document.getElementById('req-timer').textContent = '15s';
  reqInterval = setInterval(() => {
    reqCountdown--;
    document.getElementById('req-timer').textContent = reqCountdown + 's';
    if (reqCountdown <= 0) {
      reqCountdown = 15;
      loadRequests();
    }
  }, 1000);
}

// ─── Status Toggle ────────────────────────────────────────────────────────────
function toggleStatus() {
  isOnline = !isOnline;
  const dot  = document.getElementById('status-dot');
  const text = document.getElementById('status-text');
  if (isOnline) {
    dot.className  = 'status-dot online';
    text.textContent = 'Online & Ready';
  } else {
    dot.className  = 'status-dot offline';
    text.textContent = 'Offline';
  }
}



// ─── Helpers ──────────────────────────────────────────────────────────────────
function animateNumber(id, target) {
  const el  = document.getElementById(id);
  if (!el) return;
  const start = parseInt(el.textContent) || 0;
  if (start === target) return;
  const step  = (target - start) / 20;
  let current = start;
  const timer = setInterval(() => {
    current += step;
    const done = step > 0 ? current >= target : current <= target;
    el.textContent = Math.round(done ? target : current);
    if (done) clearInterval(timer);
  }, 40);
}

function escHtml(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function clearAllIntervals() {
  clearInterval(reqInterval);
  clearInterval(earningsInterval);
}

// ─── Logout ───────────────────────────────────────────────────────────────────
function logout() {
  clearAllIntervals();
  maidUser = null;
  localStorage.removeItem('mim_maid');
  document.getElementById('login-email').value    = '';
  document.getElementById('login-password').value = '';
  show('screen-login');
}

// ─── Init ─────────────────────────────────────────────────────────────────────
(function init() {
  const stored = localStorage.getItem('mim_maid');
  if (stored) {
    maidUser = JSON.parse(stored);
    loadDashboard();
  } else {
    show('screen-login');
  }
})();
