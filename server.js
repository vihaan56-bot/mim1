require('dotenv').config();
const express = require('express');
const cors = require('cors');
const nodemailer = require('nodemailer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const Razorpay = require('razorpay');

const app = express();
const PORT = process.env.PORT || 8080;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

const otpStore = new Map();
const USERS_FILE     = path.join(__dirname, 'users.json');
const FLATS_FILE     = path.join(__dirname, 'flats.json');
const REQUESTS_FILE  = path.join(__dirname, 'requests.json');
const DONATIONS_FILE = path.join(__dirname, 'donations.json');

const BUILDINGS        = ['KD1', 'KD2', 'KD3', 'KNG1', 'KNG2', 'KNG3', 'KI1', 'KI2'];
const FREE_FLAT_CREDITS = 150;
const FLOORS           = 9;
const UNITS_PER_FLOOR  = 10;

// ── File helpers ─────────────────────────────────────────────────────────────
function getUsers() {
  if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, '[]');
  return JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8'));
}
function saveUsers(u) { fs.writeFileSync(USERS_FILE, JSON.stringify(u, null, 2)); }

function getFlats() {
  if (!fs.existsSync(FLATS_FILE)) return initializeFlats();
  return JSON.parse(fs.readFileSync(FLATS_FILE, 'utf-8'));
}
function saveFlats(f) { fs.writeFileSync(FLATS_FILE, JSON.stringify(f, null, 2)); }

function getRequests() {
  if (!fs.existsSync(REQUESTS_FILE)) fs.writeFileSync(REQUESTS_FILE, '[]');
  return JSON.parse(fs.readFileSync(REQUESTS_FILE, 'utf-8'));
}
function saveRequests(r) { fs.writeFileSync(REQUESTS_FILE, JSON.stringify(r, null, 2)); }

function getDonations() {
  if (!fs.existsSync(DONATIONS_FILE)) fs.writeFileSync(DONATIONS_FILE, '[]');
  return JSON.parse(fs.readFileSync(DONATIONS_FILE, 'utf-8'));
}
function saveDonations(d) { fs.writeFileSync(DONATIONS_FILE, JSON.stringify(d, null, 2)); }

// ── Flat registry initialiser ─────────────────────────────────────────────────
function initializeFlats() {
  const flats = {};
  BUILDINGS.forEach(b => {
    flats[b] = {};
    for (let floor = 1; floor <= FLOORS; floor++) {
      for (let unit = 1; unit <= UNITS_PER_FLOOR; unit++) {
        const flatNo = String(floor).padStart(2, '0') + String(unit).padStart(2, '0');
        flats[b][flatNo] = { credits: FREE_FLAT_CREDITS, creditsClaimed: false, registeredEmail: null };
      }
    }
  });
  fs.writeFileSync(FLATS_FILE, JSON.stringify(flats, null, 2));
  console.log(`✅ Flats registry initialised: ${BUILDINGS.length} buildings × ${FLOORS * UNITS_PER_FLOOR} flats`);
  return flats;
}
if (!fs.existsSync(FLATS_FILE)) initializeFlats();
if (!fs.existsSync(REQUESTS_FILE)) fs.writeFileSync(REQUESTS_FILE, '[]');
if (!fs.existsSync(DONATIONS_FILE)) fs.writeFileSync(DONATIONS_FILE, '[]');

// ── Razorpay ──────────────────────────────────────────────────────────────────
let razorpayInstance = null;
if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_ID !== 'paste_your_key_id_here') {
  razorpayInstance = new Razorpay({
    key_id:     process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
  });
  console.log('✅ Razorpay initialized');
} else {
  console.warn('⚠️  Razorpay keys missing – payments will not work.');
}

// ── Utils ─────────────────────────────────────────────────────────────────────
function hashPassword(p) { return crypto.createHash('sha256').update(p).digest('hex'); }
function generateReferralCode() { return crypto.randomBytes(3).toString('hex').toUpperCase(); }

// ── Nodemailer ────────────────────────────────────────────────────────────────
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
});
transporter.verify((error) => {
  if (error) console.error('❌ SMTP error:', error.message);
  else       console.log('✅ SMTP ready');
});

// ═══════════════════════════════════════════════════════════════════════════════
//  AUTH ENDPOINTS
// ═══════════════════════════════════════════════════════════════════════════════

app.post('/api/auth/send-otp', async (req, res) => {
  const { email } = req.body;
  if (!email || !email.includes('@')) return res.status(400).json({ error: 'Valid email required' });
  const otp = Math.floor(1000 + Math.random() * 9000).toString();
  otpStore.set(email, { otp, expiresAt: Date.now() + 5 * 60 * 1000 });
  try {
    await transporter.sendMail({
      from: `"MIM Authentication" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: 'Your MIM Login Code',
      html: `<div style="font-family:Arial;padding:20px"><h2>MIM – Maid in Minutes</h2>
             <p>Your login code:</p><h1 style="color:#4F46E5;letter-spacing:5px">${otp}</h1>
             <p>Expires in 5 minutes.</p></div>`
    });
    console.log(`✅ OTP sent to ${email}`);
    res.json({ message: 'OTP sent' });
  } catch (err) {
    console.error('Email error:', err);
    res.status(500).json({ error: 'Failed to send email' });
  }
});

app.post('/api/auth/verify-otp', (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp) return res.status(400).json({ error: 'Email and OTP required' });
  const stored = otpStore.get(email);
  if (!stored)                    return res.status(400).json({ error: 'No OTP for this email' });
  if (Date.now() > stored.expiresAt) { otpStore.delete(email); return res.status(400).json({ error: 'OTP expired' }); }
  if (stored.otp !== otp)         return res.status(400).json({ error: 'Invalid OTP' });
  res.json({ message: 'OTP verified' });
});

app.post('/api/auth/register', (req, res) => {
  const { email, otp, name, age, password, role, gender, skills, referredBy, building, flatNo } = req.body;
  if (!email || !otp || !name || !age || !password) return res.status(400).json({ error: 'All fields required' });

  const stored = otpStore.get(email);
  if (!stored || stored.otp !== otp || Date.now() > stored.expiresAt)
    return res.status(400).json({ error: 'OTP expired or invalid' });

  if (role === 'maid') {
    if (!gender) return res.status(400).json({ error: 'Gender required for maid' });
    if (!skills) return res.status(400).json({ error: 'Skills required for maid' });
  }

  let users = getUsers();
  if (users.find(u => u.email === email)) return res.status(400).json({ error: 'Account already exists' });

  // ── Flat credit logic ──────────────────────────────────────────────────────
  let initialCredits = 0;
  let flatClaimed    = false;
  if (building && flatNo) {
    const flats = getFlats();
    if (flats[building] && flats[building][flatNo]) {
      const flat = flats[building][flatNo];
      if (!flat.creditsClaimed) {
        initialCredits       = FREE_FLAT_CREDITS;
        flat.creditsClaimed  = true;
        flat.registeredEmail = email;
        flatClaimed          = true;
      } else {
        flat.registeredEmail = email; // update link, no fresh credits
      }
      saveFlats(flats);
    }
  }

  // ── Referral ───────────────────────────────────────────────────────────────
  let referrerFound = false;
  if (referredBy) {
    const ri = users.findIndex(u => u.referralCode === referredBy.trim().toUpperCase());
    if (ri !== -1) { users[ri].points += 150; referrerFound = true; }
  }

  const newUser = {
    id: Date.now().toString(), email, name,
    age: parseInt(age),
    role: role || 'user',
    gender: gender || null,
    skills: skills ? skills.split(',').map(s => s.trim()) : [],
    passwordHash: hashPassword(password),
    points: referrerFound ? initialCredits + 50 : initialCredits,
    referralCode: generateReferralCode(),
    building: building || null,
    flatNo:   flatNo   || null,
    earnings: 0,
    createdAt: new Date().toISOString()
  };

  users.push(newUser);
  saveUsers(users);
  otpStore.delete(email);

  res.json({
    message: 'Account created',
    referralApplied: referrerFound, flatClaimed,
    user: {
      name: newUser.name, email: newUser.email, role: newUser.role,
      gender: newUser.gender, skills: newUser.skills, points: newUser.points,
      referralCode: newUser.referralCode, building: newUser.building, flatNo: newUser.flatNo,
      earnings: newUser.earnings
    }
  });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
  const users = getUsers();
  const user  = users.find(u => u.email === email);
  if (!user)                                       return res.status(400).json({ error: 'Account not found' });
  if (user.passwordHash !== hashPassword(password)) return res.status(400).json({ error: 'Invalid password' });
  res.json({
    message: 'Login successful',
    user: {
      name: user.name, email: user.email, role: user.role || 'user',
      points: user.points, referralCode: user.referralCode,
      building: user.building, flatNo: user.flatNo, earnings: user.earnings || 0
    }
  });
});

app.put('/api/auth/profile', (req, res) => {
  const { email, name, age } = req.body;
  if (!email) return res.status(400).json({ error: 'Email required' });
  const users = getUsers();
  const idx   = users.findIndex(u => u.email === email);
  if (idx === -1) return res.status(400).json({ error: 'User not found' });
  if (name) users[idx].name = name;
  if (age)  users[idx].age  = parseInt(age);
  saveUsers(users);
  res.json({
    message: 'Profile updated',
    user: { name: users[idx].name, email: users[idx].email, role: users[idx].role,
            points: users[idx].points, referralCode: users[idx].referralCode,
            building: users[idx].building, flatNo: users[idx].flatNo, earnings: users[idx].earnings || 0 }
  });
});

app.delete('/api/auth/delete', (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email required' });
  const users = getUsers();
  const user  = users.find(u => u.email === email);
  if (!user) return res.status(400).json({ error: 'Account not found' });

  // Preserve flat credit state – just clear email link, keep creditsClaimed=true
  if (user.building && user.flatNo) {
    const flats = getFlats();
    if (flats[user.building]?.[user.flatNo]) {
      flats[user.building][user.flatNo].registeredEmail = null;
      saveFlats(flats);
    }
  }
  saveUsers(users.filter(u => u.email !== email));
  res.json({ message: 'Account deleted' });
});

// ═══════════════════════════════════════════════════════════════════════════════
//  BUILDINGS & FLATS
// ═══════════════════════════════════════════════════════════════════════════════

app.get('/api/buildings', (req, res) => {
  const flats = getFlats();
  const result = {};
  BUILDINGS.forEach(b => { result[b] = Object.keys(flats[b] || {}).sort(); });
  res.json({ buildings: BUILDINGS, flats: result });
});

app.get('/api/flat/info', (req, res) => {
  const { building, flatNo } = req.query;
  if (!building || !flatNo) return res.status(400).json({ error: 'building and flatNo required' });
  const flats = getFlats();
  if (!flats[building]?.[flatNo]) return res.status(404).json({ error: 'Flat not found' });
  const flat = flats[building][flatNo];
  res.json({ building, flatNo, creditsClaimed: flat.creditsClaimed, registered: !!flat.registeredEmail });
});

// ═══════════════════════════════════════════════════════════════════════════════
//  SERVICE REQUESTS
// ═══════════════════════════════════════════════════════════════════════════════

app.get('/api/requests/pending', (req, res) => {
  const { building } = req.query;
  let reqs = getRequests().filter(r => r.status === 'pending');
  if (building) reqs = reqs.filter(r => r.building === building);
  res.json({ requests: reqs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)) });
});

app.post('/api/requests', (req, res) => {
  const { email, building, flatNo, services, price } = req.body;
  if (!email || !price) return res.status(400).json({ error: 'Email and price required' });
  const users = getUsers();
  const user  = users.find(u => u.email === email);
  if (!user) return res.status(400).json({ error: 'User not found' });
  const reqs = getRequests();
  const newReq = {
    id:            'req_' + Date.now(),
    customerId:    user.id,
    customerName:  user.name,
    customerEmail: email,
    building:      building || user.building || 'Unknown',
    flatNo:        flatNo   || user.flatNo   || '0000',
    services:      services || [],
    price:         parseInt(price),
    status:        'pending',
    maidId:        null,
    maidEmail:     null,
    createdAt:     new Date().toISOString(),
    acceptedAt:    null
  };
  reqs.push(newReq);
  saveRequests(reqs);
  res.json({ message: 'Request created', request: newReq });
});

app.put('/api/requests/:id/accept', (req, res) => {
  const { maidEmail } = req.body;
  if (!maidEmail) return res.status(400).json({ error: 'maidEmail required' });
  const reqs = getRequests();
  const idx  = reqs.findIndex(r => r.id === req.params.id);
  if (idx === -1)                      return res.status(404).json({ error: 'Request not found' });
  if (reqs[idx].status !== 'pending')  return res.status(400).json({ error: 'Request already handled' });

  const users   = getUsers();
  const maidIdx = users.findIndex(u => u.email === maidEmail);
  if (maidIdx === -1) return res.status(404).json({ error: 'Maid not found' });

  // Generate 4-digit OTP for completion verification
  const completionOtp = Math.floor(1000 + Math.random() * 9000).toString();

  reqs[idx].status        = 'accepted';
  reqs[idx].maidId        = users[maidIdx].id;
  reqs[idx].maidEmail     = maidEmail;
  reqs[idx].maidName      = users[maidIdx].name;
  reqs[idx].acceptedAt    = new Date().toISOString();
  reqs[idx].completionOtp = completionOtp; // shown to customer; entered by maid
  saveRequests(reqs);
  // NOTE: earnings credited only after OTP verification (complete endpoint)

  res.json({ message: 'Request accepted', request: reqs[idx] });
});

app.put('/api/requests/:id/decline', (req, res) => {
  const { maidEmail } = req.body;
  const reqs = getRequests();
  const idx  = reqs.findIndex(r => r.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Request not found' });
  if (reqs[idx].status !== 'pending') return res.status(400).json({ error: 'Request already handled' });
  reqs[idx].status     = 'declined';
  reqs[idx].declinedAt = new Date().toISOString(); // track when declined
  saveRequests(reqs);
  res.json({ message: 'Request declined' });
});


// Get active (pending/accepted) request for a user or maid — returns MOST RECENT
// For customers: also returns recently declined (within 3 min) so they can be notified
app.get('/api/requests/active', (req, res) => {
  const { email, role } = req.query;
  if (!email) return res.status(400).json({ error: 'Email required' });
  const reqs = getRequests();
  const THREE_MIN = 3 * 60 * 1000;
  let matches;
  if (role === 'maid') {
    matches = reqs.filter(r => r.maidEmail === email && r.status === 'accepted');
  } else {
    matches = reqs.filter(r => {
      if (r.customerEmail !== email) return false;
      if (['pending', 'accepted'].includes(r.status)) return true;
      // Include recently declined so customer sees the notification
      if (r.status === 'declined' && r.declinedAt) {
        return (Date.now() - new Date(r.declinedAt).getTime()) < THREE_MIN;
      }
      return false;
    });
  }
  matches.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ request: matches[0] || null });
});

// Complete job — OTP verification; credits earnings to maid
app.put('/api/requests/:id/complete', (req, res) => {
  const { maidEmail, otp } = req.body;
  if (!maidEmail || !otp) return res.status(400).json({ error: 'maidEmail and otp required' });
  const reqs = getRequests();
  const idx  = reqs.findIndex(r => r.id === req.params.id);
  if (idx === -1)                        return res.status(404).json({ error: 'Request not found' });
  if (reqs[idx].status !== 'accepted')   return res.status(400).json({ error: 'Request not in accepted state' });
  if (reqs[idx].maidEmail !== maidEmail) return res.status(403).json({ error: 'Unauthorized' });
  if (reqs[idx].completionOtp !== otp)   return res.status(400).json({ error: 'Incorrect OTP. Please check with the customer.' });

  reqs[idx].status        = 'completed';
  reqs[idx].completedAt   = new Date().toISOString();
  reqs[idx].completionOtp = null; // clear after use
  saveRequests(reqs);

  // Now credit earnings to maid
  const users   = getUsers();
  const maidIdx = users.findIndex(u => u.email === maidEmail);
  if (maidIdx !== -1) {
    users[maidIdx].earnings = (users[maidIdx].earnings || 0) + reqs[idx].price;
    saveUsers(users);
  }
  res.json({ message: 'Job completed! Earnings credited.', earnings: users[maidIdx]?.earnings || 0, price: reqs[idx].price });
});

// Report wrong info on a request
app.post('/api/requests/:id/report', (req, res) => {
  const { maidEmail, reason } = req.body;
  const reqs = getRequests();
  const idx  = reqs.findIndex(r => r.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Request not found' });
  reqs[idx].reported     = true;
  reqs[idx].reportReason = reason || 'Wrong information';
  reqs[idx].reportedBy   = maidEmail;
  reqs[idx].reportedAt   = new Date().toISOString();
  saveRequests(reqs);
  res.json({ message: 'Report submitted. Admin will review.' });
});

app.get('/api/maid/earnings/:email', (req, res) => {
  const users = getUsers();
  const maid  = users.find(u => u.email === req.params.email);
  if (!maid) return res.status(404).json({ error: 'Maid not found' });

  const reqs    = getRequests();
  const history = reqs.filter(r => r.maidEmail === req.params.email && r.status === 'completed');
  const today   = new Date().toDateString();
  const todayEarnings = history.filter(r => new Date(r.completedAt).toDateString() === today)
                                .reduce((sum, r) => sum + r.price, 0);

  res.json({ totalEarnings: maid.earnings || 0, todayEarnings, jobsCompleted: history.length });
});

// Redeem flat credits → maid wallet points
app.post('/api/maid/redeem', (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email required' });
  const users = getUsers();
  const idx   = users.findIndex(u => u.email === email);
  if (idx === -1) return res.status(404).json({ error: 'Maid not found' });

  const maid = users[idx];
  if (!maid.building || !maid.flatNo) return res.status(400).json({ error: 'Maid has no flat assigned' });

  const flats = getFlats();
  const flat  = flats[maid.building]?.[maid.flatNo];
  if (!flat) return res.status(404).json({ error: 'Flat not found' });
  if (flat.credits <= 0) return res.status(400).json({ error: 'No credits to redeem' });

  const toRedeem = flat.credits;
  flat.credits = 0;
  saveFlats(flats);

  users[idx].points += toRedeem;
  saveUsers(users);

  res.json({ message: `${toRedeem} credits redeemed`, newBalance: users[idx].points });
});

// ═══════════════════════════════════════════════════════════════════════════════
//  DONATIONS
// ═══════════════════════════════════════════════════════════════════════════════

app.get('/api/donations/total', (req, res) => {
  const donations = getDonations();
  const total = donations.reduce((s, d) => s + d.amount, 0);
  res.json({ total, count: donations.length });
});

app.post('/api/donate', (req, res) => {
  const { amount, donorName, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  if (!amount || amount <= 0) return res.status(400).json({ error: 'Valid amount required' });

  // Verify Razorpay signature if payment details provided
  if (razorpay_order_id && razorpay_payment_id && razorpay_signature) {
    if (!process.env.RAZORPAY_KEY_SECRET) return res.status(500).json({ error: 'Razorpay not configured' });
    const sig = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
                      .update(razorpay_order_id + '|' + razorpay_payment_id).digest('hex');
    if (sig !== razorpay_signature) return res.status(400).json({ error: 'Invalid payment signature' });
  }

  const donations = getDonations();
  donations.push({
    id: 'don_' + Date.now(),
    amount: parseInt(amount),
    donorName: donorName || 'Anonymous',
    createdAt: new Date().toISOString()
  });
  saveDonations(donations);

  const total = donations.reduce((s, d) => s + d.amount, 0);
  res.json({ message: 'Donation recorded. Thank you!', total });
});

// ═══════════════════════════════════════════════════════════════════════════════
//  MAIDS LIST
// ═══════════════════════════════════════════════════════════════════════════════

app.get('/api/maids', (req, res) => {
  const users = getUsers();
  const maids = users.filter(u => u.role === 'maid').map(m => ({
    id: m.id, name: m.name,
    rating:   (4.0 + Math.random()).toFixed(1),
    distance: (Math.random() * 5 + 0.5).toFixed(1) + ' km',
    price:    100 + Math.floor(Math.random() * 50),
    img:      `https://i.pravatar.cc/150?u=${m.id}`
  }));
  res.json({ maids });
});

// ═══════════════════════════════════════════════════════════════════════════════
//  BOOKING (deduct points + create request)
// ═══════════════════════════════════════════════════════════════════════════════

app.post('/api/book', (req, res) => {
  const { email, cost, building, flatNo, services } = req.body;
  if (!email || !cost) return res.status(400).json({ error: 'Email and cost required' });

  let users = getUsers();
  const idx = users.findIndex(u => u.email === email);
  if (idx === -1)               return res.status(400).json({ error: 'User not found' });
  if (users[idx].points < cost) return res.status(400).json({ error: 'Insufficient points in wallet' });

  users[idx].points -= cost;
  saveUsers(users);

  // Create a pending request
  const reqs   = getRequests();
  const newReq = {
    id:            'req_' + Date.now(),
    customerId:    users[idx].id,
    customerName:  users[idx].name,
    customerEmail: email,
    building:      building || users[idx].building || 'Unknown',
    flatNo:        flatNo   || users[idx].flatNo   || '0000',
    services:      services || [],
    price:         parseInt(cost),
    status:        'pending',
    maidId:        null,
    maidEmail:     null,
    createdAt:     new Date().toISOString(),
    acceptedAt:    null
  };
  reqs.push(newReq);
  saveRequests(reqs);

  res.json({ message: 'Booking successful', remainingPoints: users[idx].points });
});

// ═══════════════════════════════════════════════════════════════════════════════
//  RAZORPAY
// ═══════════════════════════════════════════════════════════════════════════════

app.get('/api/razorpay/key', (req, res) => {
  if (!process.env.RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID === 'paste_your_key_id_here')
    return res.status(500).json({ error: 'Razorpay not configured' });
  res.json({ key: process.env.RAZORPAY_KEY_ID });
});

app.post('/api/razorpay/order', async (req, res) => {
  const { amount } = req.body;
  if (!amount)           return res.status(400).json({ error: 'Amount required' });
  if (!razorpayInstance) return res.status(500).json({ error: 'Razorpay not initialized' });
  try {
    const order = await razorpayInstance.orders.create({ amount: amount * 100, currency: 'INR', receipt: 'rcpt_' + Date.now() });
    res.json(order);
  } catch (err) {
    console.error('Razorpay order error:', err);
    res.status(500).json({ error: 'Failed to create order' });
  }
});

app.post('/api/wallet/add', (req, res) => {
  const { email, points, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  if (!email || !points || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature)
    return res.status(400).json({ error: 'Missing payment details' });

  const sig = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
                    .update(razorpay_order_id + '|' + razorpay_payment_id).digest('hex');
  if (sig !== razorpay_signature) return res.status(400).json({ error: 'Invalid payment signature' });

  let users = getUsers();
  const idx = users.findIndex(u => u.email === email);
  if (idx === -1) return res.status(400).json({ error: 'User not found' });
  users[idx].points += parseInt(points);
  saveUsers(users);
  res.json({ message: 'Points added', newBalance: users[idx].points });
});

// ═══════════════════════════════════════════════════════════════════════════════
app.listen(PORT, () => console.log(`🚀 Server running at http://localhost:${PORT}`));
