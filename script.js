// State
const state = {
  category: 'Cleaning',
  rooms: 1,
  people: 1,
  services: {
    cleaning: true,
    cooking: false,
    laundry: false
  },
  price: {
    base: 0,
    cleaning: 60,
    cooking: 80,
    laundry: 40,
    platformFee: 20,
    total: 0
  },
  selectedMaid: null,
  date: 'Mon 12',
  time: '08:00 AM',
  user: {
    name: 'User',
    age: null
  }
};

let maids = [];

// Navigation
function navigate(screenId, reset = false) {
  if (reset) {
    // Optional: Reset state logic here
  }
  
  if (screenId === 'screen-profile-settings') {
    loadProfileSettings();
  }
  
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(screenId).classList.add('active');
  
  if (screenId === 'screen-price') updateReceipt();
}

// Category Selection
function selectCategory(category) {
  state.category = category;
  
  // Highlight selected category
  document.querySelectorAll('.service-card').forEach(card => card.classList.remove('selected'));
  if (event && event.currentTarget) {
    event.currentTarget.classList.add('selected');
  }

  // Pre-fill toggles based on category
  document.getElementById('service-cleaning').checked = category === 'Cleaning';
  document.getElementById('service-cooking').checked = category === 'Cooking';
  document.getElementById('service-laundry').checked = category === 'Laundry';
  
  calculatePrice();
  navigate('screen-service');
}

// Stepper Logic
function updateCount(type, val) {
  if (type === 'rooms') {
    state.rooms = Math.max(1, state.rooms + val);
    document.getElementById('rooms-count').innerText = state.rooms;
  } else {
    state.people = Math.max(1, state.people + val);
    document.getElementById('people-count').innerText = state.people;
  }
  calculatePrice();
}

// Pricing Logic
function calculatePrice() {
  state.services.cleaning = document.getElementById('service-cleaning').checked;
  state.services.cooking = document.getElementById('service-cooking').checked;
  state.services.laundry = document.getElementById('service-laundry').checked;

  let roomsPrice = state.rooms * 50;
  let peoplePrice = state.people * 10;
  
  let servicesPrice = 0;
  if (state.services.cleaning) servicesPrice += state.price.cleaning;
  if (state.services.cooking) servicesPrice += state.price.cooking;
  if (state.services.laundry) servicesPrice += state.price.laundry;

  state.price.total = roomsPrice + peoplePrice + servicesPrice + state.price.platformFee;
  
  document.getElementById('live-price').innerText = `₹${state.price.total}`;
}

// Receipt Generation
function updateReceipt() {
  document.getElementById('receipt-rooms').innerText = state.rooms;
  document.getElementById('price-rooms').innerText = `₹${state.rooms * 50}`;
  
  document.getElementById('receipt-people').innerText = state.people;
  document.getElementById('price-people').innerText = `₹${state.people * 10}`;

  document.getElementById('item-cleaning').style.display = state.services.cleaning ? 'flex' : 'none';
  document.getElementById('item-cooking').style.display = state.services.cooking ? 'flex' : 'none';
  document.getElementById('item-laundry').style.display = state.services.laundry ? 'flex' : 'none';

  document.getElementById('total-price').innerText = `₹${state.price.total}`;
}

// Load Maids
async function loadMaids() {
  navigate('screen-maids');
  const loadingState = document.getElementById('loading-state');
  const maidsList = document.getElementById('maids-list');
  
  loadingState.style.display = 'flex';
  maidsList.style.display = 'none';

  try {
    const response = await fetch('/api/maids');
    const data = await response.json();
    maids = data.maids;
    
    loadingState.style.display = 'none';
    if (maids.length === 0) {
      maidsList.innerHTML = '<div style="text-align: center; padding: 40px;"><p>No maids available right now.</p></div>';
    } else {
      renderMaids();
    }
    maidsList.style.display = 'block';
  } catch (err) {
    loadingState.style.display = 'none';
    maidsList.innerHTML = '<div style="text-align: center; padding: 40px;"><p>Error loading maids.</p></div>';
    maidsList.style.display = 'block';
  }
}

function renderMaids() {
  const list = document.getElementById('maids-list');
  const anyMaidHtml = `
    <div class="maid-card" style="border: 2px solid var(--primary); background: var(--primary-light);">
      <div class="icon-wrapper blue" style="width: 48px; height: 48px; display: flex; justify-content: center; align-items: center; border-radius: 50%; font-size: 1.5rem; flex-shrink: 0;">
        <i class="ph-bold ph-broadcast"></i>
      </div>
      <div class="maid-info">
        <div class="maid-name">Ask Any Maid</div>
        <div class="maid-stats">
          <span>Broadcast to all nearby maids</span>
        </div>
      </div>
      <button class="btn btn-primary btn-sm" onclick="selectMaid('any')">\u20b9${state.price.total}</button>
    </div>
  `;
  list.innerHTML = anyMaidHtml + maids.map(maid => `
    <div class="maid-card">
      <img src="${maid.img}" alt="${maid.name}" class="maid-avatar">
      <div class="maid-info">
        <div class="maid-name">${maid.name}</div>
        <div class="maid-stats">
          <span><i class="ph-fill ph-star star"></i> ${maid.rating}</span>
          <span><i class="ph-fill ph-map-pin"></i> ${maid.distance}</span>
        </div>
      </div>
      <button class="btn btn-primary btn-sm" onclick="selectMaid('${maid.id}')">\u20b9${state.price.total}</button>
    </div>
  `).join('');
}

function selectMaid(id) {
  if (id === 'any') {
    state.selectedMaid = { id: 'any', name: 'Any Available Maid', img: null };
  } else {
    state.selectedMaid = maids.find(m => m.id === id);
  }
  
  // Update booking screen preview
  const preview = document.getElementById('selected-maid-preview');
  let avatarHtml = state.selectedMaid.img 
    ? `<img src="${state.selectedMaid.img}" alt="" class="maid-avatar" style="width: 48px; height: 48px;">`
    : `<div class="icon-wrapper blue" style="width: 48px; height: 48px; display: flex; justify-content: center; align-items: center; border-radius: 50%; font-size: 1.5rem; flex-shrink: 0;"><i class="ph-bold ph-broadcast"></i></div>`;

  preview.innerHTML = `
    ${avatarHtml}
    <div>
      <div class="maid-name" style="font-size: 0.9rem;">${state.selectedMaid.name}</div>
      <div class="text-muted" style="font-size: 0.75rem;">Selected Maid</div>
    </div>
  `;
  
  navigate('screen-booking');
}

// Chips/Date Selection logic
document.querySelectorAll('.date-card').forEach(card => {
  card.addEventListener('click', function() {
    document.querySelectorAll('.date-card').forEach(c => c.classList.remove('active'));
    this.classList.add('active');
    state.date = `${this.querySelector('.day').innerText} ${this.querySelector('.date').innerText}`;
  });
});

document.querySelectorAll('.chip').forEach(chip => {
  chip.addEventListener('click', function() {
    document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    this.classList.add('active');
    state.time = this.innerText;
  });
});

// Work poll interval
let workPollInterval = null;

async function confirmBooking() {
  const cost = state.price ? state.price.total : 0;
  if (!cost) return alert('Invalid booking cost.');

  try {
    // Deduct points and create the service request
    const response = await fetch('/api/book', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email:    state.user.email,
        cost,
        building: state.user.building,
        flatNo:   state.user.flatNo,
        services: Object.entries(state.services || {}).filter(([,v]) => v).map(([k]) => k)
      })
    });
    const data = await response.json();
    if (response.ok) {
      state.user.points = data.remainingPoints;
      localStorage.setItem('mim_user', JSON.stringify(state.user));
      loadUserFromStorage(state.user);
      // Show work-in-progress screen and start polling
      document.getElementById('success-price').textContent = `₹${cost}`;
      document.getElementById('wc-services').textContent  = Object.entries(state.services || {}).filter(([,v])=>v).map(([k])=>k.charAt(0).toUpperCase()+k.slice(1)).join(', ') || 'General';
      document.getElementById('wc-price').textContent     = `₹${cost}`;
      // Reset work screen state
      document.getElementById('wc-otp-card').style.display     = 'none';
      document.getElementById('wc-pending-card').style.display = 'block';
      document.getElementById('wc-status-title').textContent   = 'Finding your maid...';
      document.getElementById('wc-status-sub').textContent     = 'Please wait while a maid accepts your request';
      document.getElementById('wc-maid-name').textContent      = 'Searching...';
      navigate('screen-work-customer');
      startWorkPolling();
    } else {
      if (data.error === 'Insufficient points in wallet') {
        alert('You do not have enough points. Please add points to your wallet.');
        navigate('screen-wallet');
      } else {
        alert('Booking failed: ' + data.error);
      }
    }
  } catch (err) {
    alert('Network Error during booking.');
  }
}

let workPollNullCount = 0; // grace counter for null results

function startWorkPolling() {
  clearInterval(workPollInterval);
  workPollNullCount = 0;
  pollWorkStatus();                                         // immediate
  workPollInterval = setInterval(pollWorkStatus, 3000);    // every 3 seconds
}

async function pollWorkStatus() {
  if (!state.user?.email) return;
  try {
    const res  = await fetch(`/api/requests/active?email=${encodeURIComponent(state.user.email)}&role=user&_t=${Date.now()}`);
    const data = await res.json();
    const req  = data.request;

    if (!req) {
      // Only stop after 3 consecutive nulls — avoids stopping on a brief network blip
      workPollNullCount++;
      if (workPollNullCount >= 3) clearInterval(workPollInterval);
      return;
    }
    workPollNullCount = 0; // reset counter on any valid response

    // Always populate job details
    document.getElementById('wc-services').textContent = (req.services || []).length
      ? req.services.map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(', ')
      : 'General';
    document.getElementById('wc-price').textContent = `\u20b9${req.price}`;

    if (req.status === 'pending') {
      document.getElementById('wc-pending-card').style.display = 'block';
      document.getElementById('wc-otp-card').style.display     = 'none';
      document.getElementById('wc-status-title').textContent   = 'Finding your maid...';
      document.getElementById('wc-status-sub').textContent     = 'A nearby maid will accept shortly';
      document.getElementById('wc-maid-name').textContent      = 'Searching...';
    }

    if (req.status === 'accepted') {
      document.getElementById('wc-pending-card').style.display = 'none';
      document.getElementById('wc-otp-card').style.display     = 'block';
      document.getElementById('wc-otp-display').textContent    = req.completionOtp || '----';
      document.getElementById('wc-status-title').textContent   = '\ud83c\udfc3 Maid is on the way!';
      document.getElementById('wc-status-sub').textContent     = `${req.maidName || 'Your maid'} has accepted your request`;
      document.getElementById('wc-maid-name').textContent      = req.maidName || 'Assigned';
    }

    if (req.status === 'declined') {
      clearInterval(workPollInterval);
      document.getElementById('wc-pending-card').style.display = 'none';
      document.getElementById('wc-otp-card').style.display     = 'none';
      document.getElementById('wc-status-title').textContent   = '\u274c Request Declined';
      document.getElementById('wc-status-sub').textContent     = 'The maid couldn\u2019t take your request. Returning to home in 5s...';
      const pendCard = document.getElementById('wc-pending-card');
      pendCard.style.display = 'block';
      pendCard.innerHTML = `
        <div style="font-size:2.5rem;margin-bottom:12px">\u274c</div>
        <p style="font-weight:700;color:#ef4444;margin-bottom:6px">Your request was declined</p>
        <p style="font-size:0.82rem;color:#64748b;margin-bottom:16px">Your points have been refunded. Please try booking again.</p>
        <button onclick="navigate('screen-home')" style="background:#0ea5e9;color:#fff;border:none;border-radius:10px;padding:10px 24px;font-weight:700;cursor:pointer">Back to Home</button>`;
      setTimeout(() => navigate('screen-home'), 5000);
      return;
    }

    if (req.status === 'completed') {
      clearInterval(workPollInterval);
      navigate('screen-success');
    }
  } catch { /* silent — try again next interval */ }
}


// Toggle maid specific fields visibility
function toggleMaidFields() {
  const roleSelect   = document.getElementById('profile-role');
  const maidDetails  = document.getElementById('maid-details');
  const flatFields   = document.getElementById('customer-flat-fields');
  const isMaid       = roleSelect.value === 'maid';

  maidDetails.style.display = isMaid ? 'block' : 'none';
  flatFields.style.display  = isMaid ? 'none'  : 'block';
}


let currentMode = 'login'; // 'login' or 'signup'

// Donation Processing
async function processDonation() {
  const amount = parseInt(document.getElementById('donation-amount').value);
  if (!amount || amount < 10) return alert('Enter a valid amount (Min \u20b910)');
  
  try {
    const orderRes = await fetch('/api/razorpay/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount })
    });
    const order = await orderRes.json();
    if (!order.id) return alert('Failed to initiate donation');

    const keyRes = await fetch('/api/razorpay/key');
    const { key } = await keyRes.json();

    const options = {
      key: key,
      amount: order.amount,
      currency: "INR",
      name: "Maid in Minutes",
      description: "Donation to Maid Welfare Fund",
      order_id: order.id,
      handler: async function (response) {
        const verifyRes = await fetch('/api/donate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: amount,
            donorName: state.user.name || 'Anonymous',
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature
          })
        });
        const verifyData = await verifyRes.json();
        if (verifyRes.ok) {
          alert('Thank you for your generous donation!');
          navigate('screen-home');
        } else {
          alert('Donation failed: ' + verifyData.error);
        }
      },
      prefill: { name: state.user.name, email: state.user.email },
      theme: { color: "#ef4444" }
    };
    const rzp = new window.Razorpay(options);
    rzp.open();
  } catch (err) {
    alert('Payment error. Please try again.');
  }
}

function switchLoginMode(mode) {
  currentMode = mode;
  document.getElementById('tab-login').classList.toggle('active', mode === 'login');
  document.getElementById('tab-signup').classList.toggle('active', mode === 'signup');
  
  if (mode === 'login') {
    document.getElementById('login-password-container').style.display = 'flex';
    document.getElementById('btn-login-submit').innerText = 'Login';
  } else {
    document.getElementById('login-password-container').style.display = 'none';
    document.getElementById('btn-login-submit').innerText = 'Send OTP';
  }
}

async function submitAuth() {
  const target = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;
  const isValid = target.includes('@');
  
  if (!isValid) return alert(`Please enter a valid email address`);

  if (currentMode === 'login') {
    if (!password) return alert('Please enter your password');
    
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: target, password })
      });
      const data = await response.json();
      
      if (response.ok) {
        localStorage.setItem('mim_user', JSON.stringify(data.user));
        loadUserFromStorage(data.user);
        navigate('screen-location');
      } else {
        alert('Error: ' + data.error);
      }
    } catch (err) {
      alert('Network Error. Is the Node.js server running?');
    }

  } else {
    // Signup Mode: Send OTP
    document.getElementById('otp-message').innerText = `Sending email... please wait.`;
    
    try {
      const response = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: target })
      });
      
      const data = await response.json();
      
      if (response.ok) {
        document.getElementById('otp-message').innerText = `We have sent an email with an OTP to ${target}`;
        navigate('screen-otp');
      } else {
        alert('Error: ' + data.error);
      }
    } catch (err) {
      alert('Network Error. Is the Node.js server running?');
    }
  }
}

async function verifyOTP() {
  const inputs = document.querySelectorAll('.otp-box');
  let otp = '';
  inputs.forEach(input => otp += input.value);
  
  if (otp.length === 4) {
    const target = document.getElementById('login-email').value;
    
    try {
      const response = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: target, otp })
      });
      
      const data = await response.json();
      
      if (response.ok) {
        navigate('screen-profile');
      } else {
        alert('Error: ' + data.error);
      }
    } catch (err) {
      alert('Network Error.');
    }
  } else {
    alert('Please enter the complete 4-digit OTP');
  }
}

async function saveProfile() {
  const email    = document.getElementById('login-email').value;
  const name     = document.getElementById('profile-name').value.trim();
  const age      = document.getElementById('profile-age').value.trim();
  const role     = document.getElementById('profile-role').value;
  const password = document.getElementById('profile-password').value;
  const building = role === 'user' ? document.getElementById('profile-building').value : '';
  const flatNo   = role === 'user' ? document.getElementById('profile-flatno').value   : '';

  // Get the OTP that was just verified
  const inputs = document.querySelectorAll('.otp-box');
  let otp = '';
  inputs.forEach(input => otp += input.value);

  if (name.length < 2)  return alert('Please enter a valid name.');
  if (!age || isNaN(age) || age < 18) return alert('You must be 18 or older to book a service.');
  if (password.length < 6) return alert('Password must be at least 6 characters.');

  // Only customers need a flat
  if (role === 'user') {
    if (!building)           return alert('Please select your tower/building.');
    if (flatNo.length !== 4) return alert('Please enter a valid 4-digit flat number.');
  }

  try {
    const response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email, otp, name, age, password, role,
        building, flatNo,
        gender:     document.getElementById('maid-gender')  ? document.getElementById('maid-gender').value  : '',
        skills:     document.getElementById('maid-skills')  ? document.getElementById('maid-skills').value  : '',
        referredBy: document.getElementById('profile-referral') ? document.getElementById('profile-referral').value : ''
      })
    });

    const data = await response.json();

    if (response.ok) {
      if (data.referralApplied) alert('Referral code applied! The referrer has been rewarded.');
      if (data.flatClaimed)     alert(`🎉 You received 150 free credits for ${building} – Flat ${flatNo}!`);
      localStorage.setItem('mim_user', JSON.stringify(data.user));
      loadUserFromStorage(data.user);

      if (role === 'maid') {
        // Maids go straight to home (no flat/location step)
        navigate('screen-home');
      } else {
        // Customers: building/flat captured — go straight to home
        document.getElementById('user-location-display').innerText = `${building} · Flat ${flatNo}`;
        localStorage.setItem('mim_location', `${building} · Flat ${flatNo}`);
        navigate('screen-home');
      }
    } else {
      alert('Error: ' + data.error);
    }
  } catch (err) {
    alert('Network Error.');
  }
}

function loadUserFromStorage(user) {
  state.user = user;
  
  // Update UI with user data
  document.querySelectorAll('.greeting').forEach(el => {
    el.innerText = `Hi, ${user.name.split(' ')[0]} 👋`;
  });
  
  // Handle maid-specific UI on the home screen
  const customerTitle = document.getElementById('customer-services-title');
  const customerGrid = document.getElementById('customer-services-grid');
  const customerBottomBar = document.getElementById('customer-bottom-bar');
  const maidPortalAccess = document.getElementById('maid-portal-access');
  
  const homePointsBadge = document.getElementById('home-points-badge');
  const profileWalletCard = document.getElementById('profile-wallet-card');

  if (user.role === 'maid') {
    if (customerTitle) customerTitle.style.display = 'none';
    if (customerGrid) customerGrid.style.display = 'none';
    if (customerBottomBar) customerBottomBar.style.display = 'none';
    if (maidPortalAccess) maidPortalAccess.style.display = 'block';
    if (homePointsBadge) homePointsBadge.style.display = 'none';
    if (profileWalletCard) profileWalletCard.style.display = 'none';
  } else {
    if (customerTitle) customerTitle.style.display = 'block';
    if (customerGrid) customerGrid.style.display = 'grid';
    if (customerBottomBar) customerBottomBar.style.display = 'block';
    if (maidPortalAccess) maidPortalAccess.style.display = 'none';
    if (homePointsBadge) homePointsBadge.style.display = 'flex';
    if (profileWalletCard) profileWalletCard.style.display = 'block';
  }

  // Update Points and Referral UI
  const pts = user.points || 0;
  if (document.getElementById('home-points-display')) document.getElementById('home-points-display').innerText = pts;
  if (document.getElementById('profile-points')) document.getElementById('profile-points').innerText = pts;
  if (document.getElementById('wallet-points-display')) document.getElementById('wallet-points-display').innerText = pts;
  if (document.getElementById('referral-code-display') && user.referralCode) {
    document.getElementById('referral-code-display').value = user.referralCode;
  }
}

// Auto-advance OTP inputs
document.querySelectorAll('.otp-box').forEach((input, index, inputs) => {
  input.addEventListener('input', function() {
    if (this.value.length === 1 && index < inputs.length - 1) {
      inputs[index + 1].focus();
    }
  });
  input.addEventListener('keydown', function(e) {
    if (e.key === 'Backspace' && this.value.length === 0 && index > 0) {
      inputs[index - 1].focus();
    }
  });
});

// Init
function checkAuth() {
  const storedUser     = localStorage.getItem('mim_user');
  const storedLocation = localStorage.getItem('mim_location');

  setTimeout(async () => {
    if (storedUser) {
      const user = JSON.parse(storedUser);
      loadUserFromStorage(user);

      if (storedLocation) {
        document.getElementById('user-location-display').innerText = storedLocation;
      } else if (user.building && user.flatNo) {
        const disp = `${user.building} \u00b7 Flat ${user.flatNo}`;
        document.getElementById('user-location-display').innerText = disp;
        localStorage.setItem('mim_location', disp);
      }

      // Check if user has an active/pending request — resume work screen
      if (user.email && user.role !== 'maid') {
        try {
          const res  = await fetch(`/api/requests/active?email=${encodeURIComponent(user.email)}&role=user`);
          const data = await res.json();
          if (data.request && ['pending','accepted'].includes(data.request.status)) {
            navigate('screen-work-customer');
            startWorkPolling();
            return;
          }
        } catch { /* silent */ }
      }

      // Go home or ask for location
      const hasLocation = storedLocation || (user.building && user.flatNo);
      navigate(hasLocation ? 'screen-home' : 'screen-location');

    } else {
      navigate('screen-landing');
    }
  }, 3500);
}


function logout() {
  localStorage.removeItem('mim_user');
  
  // Clear inputs
  document.getElementById('login-email').value = '';
  document.getElementById('login-password').value = '';
  
  navigate('screen-login');
}

async function deleteAccount() {
  if (!state.user || !state.user.email) return;
  
  const confirmed = confirm("Are you sure you want to delete your account? This action cannot be undone.");
  if (!confirmed) return;
  
  try {
    const response = await fetch('/api/auth/delete', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: state.user.email })
    });
    
    if (response.ok) {
      alert('Account deleted successfully.');
      logout();
    } else {
      const data = await response.json();
      alert('Error: ' + data.error);
    }
  } catch (err) {
    alert('Network error.');
  }
}

checkAuth();
calculatePrice();

// Location Logic
function autoDetectLocation() {
  const btn = document.querySelector('.btn-secondary');
  const originalHtml = btn.innerHTML;
  btn.innerHTML = '<div class="spinner" style="width: 20px; height: 20px; border-width: 2px; margin-bottom: 0;"></div> Detecting...';
  
  if (!navigator.geolocation) {
    alert("Geolocation is not supported by your browser");
    btn.innerHTML = originalHtml;
    return;
  }
  
  navigator.geolocation.getCurrentPosition(
    async (position) => {
      try {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;
        const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`);
        const data = await res.json();
        
        let displayLocation = "Auto-detected Location";
        if (data && data.address) {
          const add = data.address;
          const locality = add.suburb || add.neighbourhood || add.road || "";
          const city = add.city || add.town || add.county || "";
          if (locality && city) displayLocation = `${locality}, ${city}`;
          else if (city) displayLocation = city;
          else if (data.display_name) displayLocation = data.display_name.split(',').slice(0, 2).join(',');
        }
        
        document.getElementById('manual-location').value = displayLocation;
      } catch (err) {
        console.error(err);
        document.getElementById('manual-location').value = "Coords: " + position.coords.latitude.toFixed(4) + ", " + position.coords.longitude.toFixed(4);
      } finally {
        btn.innerHTML = originalHtml;
      }
    },
    () => {
      alert("Unable to retrieve your location. Please enter it manually.");
      btn.innerHTML = originalHtml;
    }
  );
}

// ── Tower & Flat Location Logic ────────────────────────────────────────────────
function saveLocation() {
  const building = document.getElementById('loc-building').value;
  const flatNo   = document.getElementById('loc-flatno').value;

  if (!building)          { alert('Please select your tower/building.'); return; }
  if (flatNo.length !== 4) { alert('Please enter a valid 4-digit flat number.'); return; }

  const displayString = `${building} · Flat ${flatNo}`;
  localStorage.setItem('mim_location', displayString);
  document.getElementById('user-location-display').innerText = displayString;

  // Persist to user object if we have one
  if (state.user && state.user.email) {
    state.user.building = building;
    state.user.flatNo   = flatNo;
    localStorage.setItem('mim_user', JSON.stringify(state.user));
  }

  navigate('screen-home');
}

// Live preview as user types
document.addEventListener('input', function(e) {
  if (e.target.id === 'loc-flatno' || e.target.id === 'loc-building') {
    const b = document.getElementById('loc-building').value;
    const f = document.getElementById('loc-flatno').value;
    const preview = document.getElementById('loc-preview');
    const previewText = document.getElementById('loc-preview-text');
    if (b && f.length === 4) {
      previewText.textContent = `${b} – Flat ${f}`;
      preview.style.display = 'block';
    } else {
      preview.style.display = 'none';
    }
  }
});

// Profile Settings
function loadProfileSettings() {
  document.getElementById('settings-email').innerText = state.user.email || '';
  document.getElementById('settings-name').value = state.user.name || '';
  document.getElementById('settings-age').value = state.user.age || '';
}

async function updateProfileSettings() {
  const name = document.getElementById('settings-name').value;
  const age = document.getElementById('settings-age').value;
  
  if (!name || !age) return alert('Name and Age are required.');
  
  try {
    const response = await fetch('/api/auth/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: state.user.email, name, age })
    });
    const data = await response.json();
    if (response.ok) {
      alert("Profile Updated Successfully");
      state.user = data.user;
      localStorage.setItem('mim_user', JSON.stringify(data.user));
      loadUserFromStorage(data.user);
      navigate('screen-home');
    } else {
      alert("Error: " + data.error);
    }
  } catch (err) {
    alert("Network Error");
  }
}

// ----------------------------------------
// WALLET, BOOKING & RAZORPAY LOGIC
// ----------------------------------------

async function confirmBooking() {
  const cost = state.price ? state.price.total : 0;
  if (!cost) return alert("Invalid booking cost.");

  try {
    const response = await fetch('/api/book', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: state.user.email, cost })
    });
    const data = await response.json();
    if (response.ok) {
      // Update local state with new balance
      state.user.points = data.remainingPoints;
      localStorage.setItem('mim_user', JSON.stringify(state.user));
      loadUserFromStorage(state.user);
      navigate('screen-success');
    } else {
      if (data.error === 'Insufficient points in wallet') {
        alert("You do not have enough points. Please add points to your wallet.");
        navigate('screen-wallet');
      } else {
        alert("Booking failed: " + data.error);
      }
    }
  } catch (err) {
    alert("Network Error during booking.");
  }
}

function copyReferralCode() {
  const el = document.getElementById('referral-code-display');
  el.select();
  document.execCommand('copy');
  alert("Referral Code copied to clipboard!");
}

let selectedPack = { points: 500, price: 500 };
let isCustomPackSelected = false;

function selectPointsPack(element, points, price) {
  isCustomPackSelected = false;
  document.querySelectorAll('.pack-check').forEach(el => el.style.color = 'var(--border)');
  document.querySelectorAll('.screen-inner .card').forEach(c => c.style.borderColor = 'transparent');
  
  element.style.borderColor = 'var(--primary)';
  element.querySelector('.pack-check').style.color = 'var(--primary)';
  
  selectedPack = { points, price };
  const payBtn = document.getElementById('btn-pay-razorpay');
  payBtn.innerText = `Pay ₹${price} via Razorpay`;
  payBtn.disabled = false;
}

function selectCustomPack(element) {
  isCustomPackSelected = true;
  document.querySelectorAll('.pack-check').forEach(el => el.style.color = 'var(--border)');
  document.querySelectorAll('.screen-inner .card').forEach(c => c.style.borderColor = 'transparent');
  
  element.style.borderColor = 'var(--primary)';
  element.querySelector('.pack-check').style.color = 'var(--primary)';
  
  updateCustomPrice();
}

function updateCustomPrice() {
  if (!isCustomPackSelected) return;
  
  const input = document.getElementById('custom-points-input').value;
  const points = parseInt(input) || 0;
  const priceDisplay = document.getElementById('custom-price-display');
  const payBtn = document.getElementById('btn-pay-razorpay');
  
  if (points > 1000) {
    const price = Math.round(points * 0.95); // 5% discount
    priceDisplay.innerText = `₹${price}`;
    selectedPack = { points, price };
    payBtn.innerText = `Pay ₹${price} via Razorpay`;
    payBtn.disabled = false;
  } else {
    priceDisplay.innerText = `₹0`;
    payBtn.innerText = `Enter points > 1000`;
    payBtn.disabled = true;
  }
}

async function payWithRazorpay() {
  const btn = document.getElementById('btn-pay-razorpay');
  const originalHtml = btn.innerText;
  btn.innerText = 'Processing...';

  try {
    // 1. Get Key ID from backend
    const keyRes = await fetch('/api/razorpay/key');
    if (!keyRes.ok) {
      btn.innerText = originalHtml;
      return alert("Razorpay is not configured on the server yet. Check .env file.");
    }
    const { key } = await keyRes.json();

    // 2. Create Order
    const orderRes = await fetch('/api/razorpay/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: selectedPack.price })
    });
    
    if (!orderRes.ok) {
      btn.innerText = originalHtml;
      return alert("Failed to create Razorpay order.");
    }
    const order = await orderRes.json();

    // 3. Initialize Razorpay Checkout
    var options = {
      "key": key,
      "amount": order.amount,
      "currency": order.currency,
      "name": "MIM Wallet",
      "description": "Add " + selectedPack.points + " Points",
      "image": "logo.png",
      "order_id": order.id,
      "handler": async function (response) {
        // 4. Verify payment on backend
        try {
          const verifyRes = await fetch('/api/wallet/add', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
              email: state.user.email, 
              points: selectedPack.points,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_signature: response.razorpay_signature
            })
          });
          const data = await verifyRes.json();
          if (verifyRes.ok) {
            alert("Payment Verified! Points added to your wallet.");
            state.user.points = data.newBalance;
            localStorage.setItem('mim_user', JSON.stringify(state.user));
            loadUserFromStorage(state.user);
            navigate('screen-home');
          } else {
            alert("Payment Verification Failed: " + data.error);
          }
        } catch (err) {
          alert("Network Error confirming payment.");
        }
      },
      "prefill": {
        "name": state.user.name || "",
        "email": state.user.email || ""
      },
      "theme": {
        "color": "#8b5cf6"
      }
    };
    
    var rzp1 = new Razorpay(options);
    rzp1.on('payment.failed', function (response){
      alert("Payment failed: " + response.error.description);
    });
    rzp1.open();

  } catch (err) {
    alert("Network error starting payment.");
  } finally {
    btn.innerText = originalHtml;
  }
}