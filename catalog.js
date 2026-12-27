/* ==========================================================================
   ZAIKORA — Shared Catalog, Cart, Customer Auth & Order Tracking Store
   Powers index.html, product.html, account.html, and admin.html
   ========================================================================== */

(() => {
  'use strict';

  const CATALOG_KEY = 'zaikora_catalog_v4';
  const CART_KEY = 'zaikora_cart_v2';
  const USERS_KEY = 'zaikora_users_v2';
  const SESSION_USER_KEY = 'zaikora_active_user_v2';
  const ORDERS_KEY = 'zaikora_orders_v2';
  const CLOUD_KEY = 'zaikora_cloud_cfg_v1';
  const DEFAULT_FIREBASE_PROJECT_ID = 'zaikora';
  const FSSAI_NUMBER = '21526008003224';
  const BUSINESS_ADDRESS = 'Mumbai, Maharashtra 400043';

  function fb() { return window.ZaikoraFirebase || null; }

  // Automatically subscribe to live global catalog from Firebase Firestore whenever loaded
  function attachLiveCatalogSync() {
    const api = fb();
    if (!api || window._zkCatalogSubAttached) return;
    window._zkCatalogSubAttached = true;
    try {
      api.subscribeCatalog((remoteItems) => {
        if (Array.isArray(remoteItems) && remoteItems.length) {
          const clean = remoteItems.map(normalizeProduct);
          localStorage.setItem(CATALOG_KEY, JSON.stringify(clean));
          window.dispatchEvent(new Event('zaikora:catalog-updated'));
        }
      });
    } catch {}
  }
  window.addEventListener('zaikora:firebase-ready', () => {
    attachLiveCatalogSync();
    syncNavUser();
  });
  if (fb()) attachLiveCatalogSync();

  /* Optional Free Firebase Firestore REST Sync (Spark Plan — 0 cost, 50k reads/day) */
  function getCloudConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(CLOUD_KEY) || 'null');
      if (saved && saved.projectId) return saved;
    } catch {}
    return DEFAULT_FIREBASE_PROJECT_ID ? { projectId: DEFAULT_FIREBASE_PROJECT_ID } : null;
  }
  function saveCloudConfig(projectId) {
    const clean = String(projectId || '').trim();
    if (!clean) { localStorage.removeItem(CLOUD_KEY); return null; }
    const cfg = { projectId: clean };
    localStorage.setItem(CLOUD_KEY, JSON.stringify(cfg));
    return cfg;
  }
  function cloudBaseUrl() {
    const cfg = getCloudConfig();
    return cfg && cfg.projectId
      ? `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents`
      : '';
  }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  async function cloudGetDoc(collection, docId) {
    const base = cloudBaseUrl();
    if (!base) return null;
    try {
      const res = await fetch(`${base}/${collection}/${encodeURIComponent(docId)}`);
      if (!res.ok) return null;
      const doc = await res.json();
      const raw = doc?.fields?.json?.stringValue;
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  const PROMO_CODE = 'ZAIKORA10';
  const PROMO_RATE = 0.1;
  const WHATSAPP_NUMBER = '918765513540';
  const WEB3FORMS_KEY = '49d5c30a-4aea-4261-9403-8ce5e03d8444';
  const UPI_ID = 'mrshaikh00101@ptyes';
  const UPI_PAYEE = 'Sheikh Fahim Ahmed';
  const UPI_QR_IMAGE = 'assets/upi-qr.jpg';

  const ORDER_STEPS = ['Placed', 'Confirmed', 'Packed', 'Out for Delivery', 'Delivered'];

  const PACK_SIZES = [
    { label: '100g', mult: 1 },
    { label: '250g', mult: 2.5 },
    { label: '500g', mult: 5 },
    { label: '1kg', mult: 10 },
  ];

  const DEFAULT_CATALOG = [
    {
      id: 'jeera',
      name: 'Jeera (Cumin Seeds)',
      category: 'Whole Spices',
      badge: 'Daily Essential',
      origin: 'Sourced in India',
      form: 'Whole Seeds',
      shelfLife: '12 Months',
      mrp100g: 50,
      discountPrice100g: 40,
      qty: 48,
      inStock: true,
      packs: ['100g', '250g', '500g'],
      image: 'assets/craft-mortar.webp',
      shortDesc: 'Clean, aromatic whole cumin seeds sorted for everyday tadka and roasting.',
      description:
        'Machine-cleaned and hand-inspected whole cumin seeds sorted to remove stems, dust, and light husk — suited for daily dal tadka, pulao, and freshly roasted jeera powder.',
      tastingNotes: 'Warm, earthy, subtly nutty with a crisp peppery finish.',
      storage: 'Store in a cool, dry place. Reseal pouch immediately after opening.',
    },
    {
      id: 'jeera-premium',
      name: 'Premium Bold Jeera',
      category: 'Whole Spices',
      badge: 'Bold Grade',
      origin: 'Sourced in India',
      form: 'Extra-Bold Whole Seeds',
      shelfLife: '12 Months',
      mrp100g: 75,
      discountPrice100g: 60,
      qty: 30,
      inStock: true,
      packs: ['100g', '250g', '500g'],
      image: 'assets/pouch-closed.webp',
      shortDesc: 'Extra-bold whole cumin seeds with richer aroma and crisp snap.',
      description:
        'Selected from larger sieve grades for dense, uniform cumin grains — ideal for slow-tempered curries, biryanis, and special occasion cooking.',
      tastingNotes: 'Deeply aromatic, woody, resinous warmth with strong oil bloom.',
      storage: 'Keep sealed away from sunlight and kitchen steam.',
    },
    {
      id: 'haldi',
      name: 'Haldi (Turmeric Powder)',
      category: 'Ground Spices',
      badge: 'Everyday Pack',
      origin: 'Sourced in India',
      form: 'Ground Powder',
      shelfLife: '9 Months',
      mrp100g: 45,
      discountPrice100g: 38,
      qty: 60,
      inStock: true,
      packs: ['100g', '250g', '500g'],
      image: 'assets/pouch-opening.webp',
      shortDesc: 'Rich golden turmeric powder packed in resealable pouches.',
      description:
        'Milled in small runs from dried turmeric rhizomes for deep natural color and warm aroma — suitable for everyday cooking and warm turmeric milk.',
      tastingNotes: 'Warm, faintly bitter-citrus, rich earthy sweetness.',
      storage: 'Always use a dry spoon and reseal tightly after use.',
    },
    {
      id: 'gol-mirch',
      name: 'Gol Mirch (Black Pepper)',
      category: 'Whole Spices',
      badge: 'Whole Grade',
      origin: 'Sourced in India',
      form: 'Whole Berries',
      shelfLife: '18 Months',
      mrp100g: 160,
      discountPrice100g: 140,
      qty: 24,
      inStock: true,
      packs: ['50g', '100g', '250g'],
      image: 'assets/spices-dryfruits-float.webp',
      shortDesc: 'Dried whole black peppercorns with sharp heat and aroma.',
      description:
        'Dense whole peppercorns that crack cleanly in a mortar or grinder for soups, tadka, marinades, and masala chai.',
      tastingNotes: 'Bright pine, sharp biting heat, subtle citrus skin.',
      storage: 'Store airtight in cool ambient shade.',
    },
    {
      id: 'laung',
      name: 'Laung (Whole Cloves)',
      category: 'Whole Spices',
      badge: 'Handpicked',
      origin: 'Sourced in India',
      form: 'Whole Flower Buds',
      shelfLife: '18 Months',
      mrp100g: 175,
      discountPrice100g: 150,
      qty: 18,
      inStock: true,
      packs: ['25g', '50g', '100g'],
      image: 'assets/craft-mortar.webp',
      shortDesc: 'Intact aromatic clove buds for biryani, curries, and chai.',
      description:
        'Individually graded to keep heads intact and oil sacs plump — no broken stems or headless shells. Releases unmistakable sweet-spicy warmth when bruised gently into hot ghee, biryani rice, or masala chai.',
      tastingNotes: 'Sweet, pungent, warming spice with floral resin.',
      storage: 'Reseal tightly to prevent essential oil evaporation.',
    },
    {
      id: 'kaju',
      name: 'Whole Kaju',
      category: 'Dry Fruits',
      badge: 'Upcoming',
      origin: 'Sourced in India',
      form: 'Whole Ivory Kernels',
      shelfLife: '6 Months',
      mrp100g: 120,
      discountPrice100g: 98,
      qty: 0,
      inStock: false,
      packs: ['250g', '500g'],
      image: 'assets/gallery-dryfruits.webp',
      shortDesc: 'Whole ivory cashews selected for clean crunch and natural sweetness.',
      description:
        'Whole ivory cashews sorted for low moisture and uniform size. Coming soon in sealed barrier pouches — tap Notify Me to reserve the next batch.',
      tastingNotes: 'Buttery, crisp, delicately sweet.',
      storage: 'Refrigerate in an airtight jar after opening for longer crunch.',
    },
    {
      id: 'badam',
      name: 'Whole Badam (Almonds)',
      category: 'Dry Fruits',
      badge: 'Upcoming',
      origin: 'Selected Grade',
      form: 'Raw Whole Almonds',
      shelfLife: '8 Months',
      mrp100g: 110,
      discountPrice100g: 92,
      qty: 0,
      inStock: false,
      packs: ['250g', '500g'],
      image: 'assets/gallery-dryfruits.webp',
      shortDesc: 'Plump raw almonds rich in natural oil and crisp bite.',
      description: 'Carefully sorted whole almonds free from shrivels and broken pieces.',
      tastingNotes: 'Clean nutty sweetness with crisp snap.',
      storage: 'Store cool and dry away from heat.',
    },
    {
      id: 'akhrot',
      name: 'Whole Akhrot (Walnuts)',
      category: 'Dry Fruits',
      badge: 'Upcoming',
      origin: 'Selected Grade',
      form: 'Light Kernel Halves',
      shelfLife: '6 Months',
      mrp100g: 185,
      discountPrice100g: 155,
      qty: 0,
      inStock: false,
      packs: ['200g', '500g'],
      image: 'assets/gallery-dryfruits.webp',
      shortDesc: 'Light walnut kernel halves with rich, mild bitterness.',
      description: 'Sorted walnut halves selected for light golden color and crisp crunch.',
      tastingNotes: 'Mildly earthy, buttery, crisp finish.',
      storage: 'Keep refrigerated after unsealing.',
    },
    {
      id: 'pista',
      name: 'Roasted Salted Pista',
      category: 'Dry Fruits',
      badge: 'Upcoming',
      origin: 'Premium Grade',
      form: 'Lightly Roasted In-Shell',
      shelfLife: '6 Months',
      mrp100g: 165,
      discountPrice100g: 145,
      qty: 0,
      inStock: false,
      packs: ['200g', '500g'],
      image: 'assets/gallery-dryfruits.webp',
      shortDesc: 'Bright emerald pistachio kernels roasted slowly with sea salt.',
      description: 'Small-batch dry-roasted pistachios with naturally split shells and clean mineral salinity.',
      tastingNotes: 'Toasty, lightly savory, fresh green nuttiness.',
      storage: 'Reseal tightly to preserve crispness.',
    },
    {
      id: 'kismis',
      name: 'Golden Kismis (Raisins)',
      category: 'Dry Fruits',
      badge: 'Upcoming',
      origin: 'Sangli, Maharashtra',
      form: 'Sun-Dried Whole',
      shelfLife: '9 Months',
      mrp100g: 68,
      discountPrice100g: 56,
      qty: 0,
      inStock: false,
      packs: ['250g', '500g'],
      image: 'assets/gallery-dryfruits.webp',
      shortDesc: 'Plump golden raisins with balanced sweet-tart depth.',
      description: 'Elongated amber raisins harvested from sweet seedless grapes, ideal for kheer, pulao, and snacking.',
      tastingNotes: 'Honeyed, soft chew, bright subtle tang.',
      storage: 'Store cool and sealed.',
    },
    {
      id: 'anjeer',
      name: 'Dried Anjeer (Figs)',
      category: 'Dry Fruits',
      badge: 'Upcoming',
      origin: 'Purandar / Afghani Grade',
      form: 'Pressed Whole Figs',
      shelfLife: '9 Months',
      mrp100g: 175,
      discountPrice100g: 149,
      qty: 0,
      inStock: false,
      packs: ['200g', '400g'],
      image: 'assets/gallery-dryfruits.webp',
      shortDesc: 'Naturally sweet dried figs rich in seed texture and warmth.',
      description: 'Carefully selected flattened whole figs with chewy flesh and clean caramel aroma.',
      tastingNotes: 'Caramelized fig honey with delicate seed crunch.',
      storage: 'Store in a dry, cool cupboard.',
    },
    {
      id: 'elaichi',
      name: 'Green Elaichi (Cardamom)',
      category: 'Whole Spices',
      badge: 'Upcoming',
      origin: 'Idukki, Kerala',
      form: '8mm Bold Green Pods',
      shelfLife: '12 Months',
      mrp100g: 340,
      discountPrice100g: 295,
      qty: 0,
      inStock: false,
      packs: ['25g', '50g', '100g'],
      image: 'assets/spices-dryfruits-float.webp',
      shortDesc: 'Bold emerald cardamom pods packed with dark aromatic seeds.',
      description: 'Shade-dried Idukki green cardamom pods retained at vivid hue for peak citrus-floral perfume.',
      tastingNotes: 'Sweet eucalyptus, bright citrus, floral cool.',
      storage: 'Keep strictly airtight and dark.',
    },
  ];

  const KITCHEN_BUNDLES = [
    {
      id: 'dal-tadka',
      title: 'Everyday Dal Tadka',
      note: 'Warm cumin bloom with clean golden color for daily dal, sabzi, and khichdi.',
      productIds: ['jeera', 'haldi'],
      image: 'assets/craft-mortar.webp',
    },
    {
      id: 'chai-masala',
      title: 'Evening Chai Spice Pair',
      note: 'Cracked whole black pepper and intact cloves for bold, warming kadak chai.',
      productIds: ['gol-mirch', 'laung'],
      image: 'assets/spices-dryfruits-float.webp',
    },
    {
      id: 'golden-milk',
      title: 'Nighttime Haldi Milk',
      note: 'Aromatic turmeric powder with a pinch of freshly cracked black pepper.',
      productIds: ['haldi', 'gol-mirch'],
      image: 'assets/pouch-opening.webp',
    },
  ];

  function slugify(str) {
    return String(str || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || `item-${Date.now()}`;
  }

  function normalizePhone(p) {
    return String(p || '').replace(/\D/g, '').slice(-10);
  }

  function parsePackLabel(raw) {
    const label = String(raw || '').trim().toLowerCase().replace(/\s+/g, '');
    const m = label.match(/^(\d+(?:\.\d+)?)(kg|g)$/);
    if (!m) return null;
    const val = parseFloat(m[1]);
    const unit = m[2];
    const grams = unit === 'kg' ? val * 1000 : val;
    if (!(grams > 0)) return null;
    return { label: `${m[1]}${unit}`, mult: grams / 100 };
  }

  function normalizePacks(raw) {
    const arr = Array.isArray(raw)
      ? raw
      : typeof raw === 'string'
        ? raw.split(/[|,;/]+/)
        : [];
    const cleaned = arr.map((x) => parsePackLabel(x)).filter(Boolean).map((x) => x.label);
    return cleaned.length ? cleaned : PACK_SIZES.map((p) => p.label);
  }

  function getProductPacks(product) {
    const labels = normalizePacks(product?.packs);
    return labels.map((l) => parsePackLabel(l)).filter(Boolean);
  }

  function normalizeProduct(p) {
    const mrp = Math.max(0, Number(p.mrp100g ?? p.price100g ?? 0));
    const discRaw = p.discountPrice100g;
    const hasDisc = discRaw !== null && discRaw !== undefined && discRaw !== '' && Number(discRaw) > 0 && Number(discRaw) < mrp;
    const qty = Math.max(0, Math.round(Number(p.qty ?? 0)));
    const inStock = p.inStock === undefined ? qty > 0 : Boolean(p.inStock) && qty > 0;
    return {
      id: p.id ? String(p.id).trim() : slugify(p.name),
      name: String(p.name || 'Unnamed Product').trim(),
      category: String(p.category || 'Whole Spices').trim(),
      badge: String(p.badge || '').trim(),
      origin: String(p.origin || 'India').trim(),
      form: String(p.form || 'Whole').trim(),
      shelfLife: String(p.shelfLife || '12 Months').trim(),
      mrp100g: mrp,
      discountPrice100g: hasDisc ? Number(discRaw) : mrp,
      qty,
      inStock,
      packs: normalizePacks(p.packs),
      image: String(p.image || 'assets/pouch-closed.webp').trim(),
      shortDesc: String(p.shortDesc || p.description || '').trim(),
      description: String(p.description || p.shortDesc || '').trim(),
      tastingNotes: String(p.tastingNotes || 'Warm, aromatic, freshly sorted.').trim(),
      storage: String(p.storage || 'Store in a cool, dry place and reseal tightly.').trim(),
    };
  }

  /* Catalog */
  function loadCatalog() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CATALOG_KEY) || 'null');
      if (Array.isArray(parsed) && parsed.length) return parsed.map(normalizeProduct);
    } catch {}
    return DEFAULT_CATALOG.map((p) => ({ ...p }));
  }
  function saveCatalog(list) {
    const clean = list.map(normalizeProduct);
    localStorage.setItem(CATALOG_KEY, JSON.stringify(clean));
    if (fb() && fb().auth.currentUser && fb().isAdminUser(fb().auth.currentUser)) {
      fb().saveCatalog(clean).catch(() => {});
    }
    return clean;
  }
  function resetCatalog() {
    localStorage.removeItem(CATALOG_KEY);
    return DEFAULT_CATALOG.map((p) => ({ ...p }));
  }
  function getProductById(id) {
    const list = loadCatalog();
    return list.find((p) => p.id === id) || list[0] || null;
  }
  function getPricing(product, packIndex = 0) {
    const packs = getProductPacks(product);
    const pack = packs[packIndex] || packs[0] || PACK_SIZES[0];
    const mrp = Math.round(Number(product.mrp100g || 0) * pack.mult);
    const sale = Math.round(Number(product.discountPrice100g || product.mrp100g || 0) * pack.mult);
    const finalPrice = sale > 0 && sale <= mrp ? sale : mrp;
    const hasDiscount = mrp > finalPrice;
    const savings = hasDiscount ? mrp - finalPrice : 0;
    const percentOff = hasDiscount ? Math.round((savings / mrp) * 100) : 0;
    return { pack, packs, mrp, price: finalPrice, hasDiscount, savings, percentOff };
  }

  /* Cart */
  function loadCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  }
  function saveCart(cart) { localStorage.setItem(CART_KEY, JSON.stringify(cart)); }
  function getCartCount(cart = loadCart()) { return cart.reduce((s, i) => s + Number(i.qty || 0), 0); }
  function addItemToCart(product, packIndex = 0, addQty = 1) {
    const cart = loadCart();
    const { pack, price, mrp } = getPricing(product, packIndex);
    const existing = cart.find((c) => c.id === product.id && c.pack === pack.label);
    if (existing) { existing.qty += addQty; existing.price = price; existing.mrp = mrp; }
    else cart.push({ id: product.id, name: product.name, pack: pack.label, price, mrp, image: product.image, qty: addQty });
    saveCart(cart);
    return cart;
  }

  /* Customer Auth (localStorage demo store) */
  function loadUsers() {
    try { return JSON.parse(localStorage.getItem(USERS_KEY) || '{}') || {}; } catch { return {}; }
  }
  function saveUsers(u) { localStorage.setItem(USERS_KEY, JSON.stringify(u)); }
  function getCurrentUser() {
    const phone = normalizePhone(localStorage.getItem(SESSION_USER_KEY));
    if (!phone) return null;
    const users = loadUsers();
    return users[phone] ? { phone, ...users[phone] } : null;
  }
  function registerUser({ name, phone, password, address }) {
    const cleanPhone = normalizePhone(phone);
    if (cleanPhone.length !== 10) return { ok: false, error: 'Enter a valid 10-digit phone number.' };
    if (!password || password.length < 4) return { ok: false, error: 'Password must be at least 4 characters.' };
    const users = loadUsers();
    if (users[cleanPhone]) return { ok: false, error: 'An account with this phone number already exists. Please login.' };
    users[cleanPhone] = { name: name.trim(), password, address: (address || '').trim(), createdAt: new Date().toISOString() };
    saveUsers(users);
    localStorage.setItem(SESSION_USER_KEY, cleanPhone);
    return { ok: true, user: { phone: cleanPhone, ...users[cleanPhone] } };
  }
  function loginUser({ phone, password }) {
    const cleanPhone = normalizePhone(phone);
    const users = loadUsers();
    const u = users[cleanPhone];
    if (!u) return { ok: false, error: 'No account found for this number. Please Sign Up.' };
    if (u.password !== password) return { ok: false, error: 'Incorrect password.' };
    localStorage.setItem(SESSION_USER_KEY, cleanPhone);
    return { ok: true, user: { phone: cleanPhone, ...u } };
  }
  function logoutUser() { localStorage.removeItem(SESSION_USER_KEY); }
  function updateUserProfile({ name, address }) {
    const phone = normalizePhone(localStorage.getItem(SESSION_USER_KEY));
    const users = loadUsers();
    if (!phone || !users[phone]) return false;
    users[phone].name = name.trim();
    users[phone].address = address.trim();
    saveUsers(users);
    return true;
  }

  /* Orders & Live Tracking */
  function loadOrders() {
    try {
      const parsed = JSON.parse(localStorage.getItem(ORDERS_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  }
  function saveOrders(list) { localStorage.setItem(ORDERS_KEY, JSON.stringify(list)); }
  function findOrderById(id) {
    const clean = String(id || '').trim().toUpperCase();
    return loadOrders().find((o) => o.id.toUpperCase() === clean) || null;
  }
  function getOrdersByPhone(phone) {
    const clean = normalizePhone(phone);
    if (!clean) return [];
    return loadOrders().filter((o) => normalizePhone(o.phone) === clean);
  }
  /* Web3Forms Email Alert Helper (non-blocking, gracefully handles offline) */
  async function sendWeb3FormAlert(subject, fields) {
    try {
      const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: WEB3FORMS_KEY,
          subject,
          from_name: 'ZAIKORA Storefront',
          ...fields,
        }),
      });
      const json = await res.json();
      return Boolean(json && json.success);
    } catch {
      return false;
    }
  }

  /* Collision-resistant Order ID: ZK-YYMMDD-XXXXXX */
  function generateOrderId() {
    const now = new Date();
    const y = String(now.getFullYear()).slice(-2);
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let suffix = '';
    const bytes = new Uint8Array(6);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
    else for (let i = 0; i < 6; i++) bytes[i] = Math.floor(Math.random() * 256);
    for (let i = 0; i < 6; i++) suffix += alphabet[bytes[i] % alphabet.length];
    return `ZK-${y}${m}${d}-${suffix}`;
  }

  async function createOrder({ name, phone, address, fulfillment = 'Delivery', paymentMethod = 'COD', upiRef = '', promoApplied = false }) {
    const cart = loadCart();
    if (!cart.length) return { ok: false, error: 'Cart is empty.' };
    const cleanPhone = normalizePhone(phone);
    if (cleanPhone.length !== 10) return { ok: false, error: 'Please enter a valid 10-digit phone number.' };
    if (!String(name || '').trim()) return { ok: false, error: 'Please enter your full name.' };
    if (!String(address || '').trim()) return { ok: false, error: 'Please enter your delivery address.' };
    const isPrepaid = paymentMethod === 'Prepaid (UPI)';
    const cleanUtr = String(upiRef || '').trim();
    if (isPrepaid && cleanUtr.length < 8) {
      return { ok: false, error: 'Please enter your UPI Transaction / UTR reference ID (min 8 characters) after paying.' };
    }
    // Verify stock & recompute prices against live Firestore catalog if available
    let authoritativeCatalog = loadCatalog();
    if (fb()) {
      try {
        const remote = await fb().fetchCatalog();
        if (Array.isArray(remote) && remote.length) authoritativeCatalog = remote.map(normalizeProduct);
      } catch {}
    }
    const totalsByProd = {};
    for (const line of cart) {
      totalsByProd[line.id] = (totalsByProd[line.id] || 0) + Number(line.qty || 0);
    }
    for (const [pid, reqQty] of Object.entries(totalsByProd)) {
      const prod = authoritativeCatalog.find((p) => p.id === pid);
      if (prod && (!prod.inStock || prod.qty <= 0)) {
        return { ok: false, error: `${prod.name} is currently out of stock. Please remove it from your cart.` };
      }
      if (prod && reqQty > Number(prod.qty || 0)) {
        return { ok: false, error: `Only ${prod.qty} pack(s) of ${prod.name} available right now.` };
      }
    }
    const verifiedItems = cart.map((line) => {
      const prod = authoritativeCatalog.find((p) => p.id === line.id);
      if (!prod) return { ...line };
      const pObj = parsePackLabel(line.pack);
      const mult = pObj ? pObj.mult : 1;
      const mrp = Math.round(Number(prod.mrp100g || 0) * mult);
      const sale = Math.round(Number(prod.discountPrice100g || prod.mrp100g || 0) * mult);
      const unitPrice = sale > 0 && sale <= mrp ? sale : mrp;
      return { ...line, name: prod.name, price: unitPrice, mrp };
    });

    const subtotal = verifiedItems.reduce((s, i) => s + Number(i.price) * Number(i.qty), 0);
    const discount = promoApplied ? Math.round(subtotal * PROMO_RATE) : 0;
    const total = subtotal - discount;
    const orderId = generateOrderId();

    const order = {
      id: orderId,
      name: name.trim(),
      phone: cleanPhone,
      address: address.trim(),
      fulfillment,
      paymentMethod,
      upiRef: isPrepaid ? cleanUtr : '',
      paymentStatus: isPrepaid ? 'Verification Pending' : 'COD Pending',
      items: verifiedItems,
      subtotal,
      discount,
      total,
      delivery: fulfillment === 'Pickup' ? 'Self Pickup' : 'Free within 6 km',
      status: 'Placed',
      note: isPrepaid ? 'Order received. Dispatch happens ONLY after bank verification of your UPI payment.' : 'Order received. Pay Cash on Delivery.',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Save to Firebase Firestore (real cross-device persistence) AND Web3Forms email alert
    let cloudSaved = false;
    if (fb()) {
      try {
        await fb().createOrder(order);
        cloudSaved = true;
      } catch {
        cloudSaved = false;
      }
    }

    const itemLines = order.items.map((i) => `${i.name} (${i.pack}) x ${i.qty} = Rs.${i.price * i.qty}`).join('\n');
    const emailSent = await sendWeb3FormAlert(`New ZAIKORA Order ${order.id} (${paymentMethod}) - Rs.${total}`, {
      order_id: order.id,
      customer_name: order.name,
      customer_phone: `+91 ${order.phone}`,
      delivery_address: order.address,
      fulfillment: order.fulfillment,
      delivery_fee: order.delivery,
      payment_method: order.paymentMethod,
      upi_reference: order.upiRef || 'N/A',
      payment_note: isPrepaid ? 'VERIFY IN BANK ACCOUNT BEFORE DISPATCH' : 'Collect cash on delivery',
      saved_to_firebase: cloudSaved ? 'Yes (visible in Admin Orders)' : 'No (check Firestore rules)',
      items: itemLines,
      subtotal: `Rs.${order.subtotal}`,
      discount: `Rs.${order.discount}`,
      total: `Rs.${order.total}`,
    });

    const orders = loadOrders();
    orders.unshift(order);
    saveOrders(orders);

    // Local stock decrement for instant UI feedback (Admin confirms & syncs final stock)
    const localCat = loadCatalog();
    verifiedItems.forEach((line) => {
      const prod = localCat.find((p) => p.id === line.id);
      if (prod) {
        prod.qty = Math.max(0, prod.qty - Number(line.qty || 1));
        if (prod.qty === 0) prod.inStock = false;
      }
    });
    localStorage.setItem(CATALOG_KEY, JSON.stringify(localCat));

    saveCart([]);
    return { ok: true, order, emailSent, cloudSaved };
  }
  function updateOrderStatus(id, status, note = '') {
    const orders = loadOrders();
    const o = orders.find((x) => x.id === id);
    if (!o) return false;
    o.status = status;
    if (note) o.note = note;
    if (status === 'Delivered' && o.paymentMethod === 'COD') o.paymentStatus = 'Paid';
    o.updatedAt = new Date().toISOString();
    saveOrders(orders);
    return true;
  }
  function updateOrderPayment(id, paymentStatus) {
    const orders = loadOrders();
    const o = orders.find((x) => x.id === id);
    if (!o) return false;
    o.paymentStatus = paymentStatus;
    o.updatedAt = new Date().toISOString();
    saveOrders(orders);
    return true;
  }

  /* CSV Helpers */
  function parseCSV(text) {
    const rows = [];
    let row = [];
    let cur = '';
    let inQuotes = false;
    const clean = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const next = clean[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') { cur += '"'; i++; }
        else if (ch === '"') inQuotes = false;
        else cur += ch;
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === ',') { row.push(cur); cur = ''; }
        else if (ch === '\n') { row.push(cur); if (row.some((c) => c.trim() !== '')) rows.push(row); row = []; cur = ''; }
        else cur += ch;
      }
    }
    if (cur !== '' || row.length) { row.push(cur); if (row.some((c) => c.trim() !== '')) rows.push(row); }
    if (rows.length < 2) return [];
    const headers = rows[0].map((h) => h.trim().toLowerCase());
    return rows.slice(1).map((cols) => {
      const obj = {};
      headers.forEach((h, idx) => { obj[h] = (cols[idx] ?? '').trim(); });
      return normalizeProduct({
        id: obj.id || slugify(obj.name),
        name: obj.name,
        category: obj.category || 'Whole Spices',
        badge: obj.badge || '',
        origin: obj.origin || 'India',
        form: obj.form || 'Whole',
        shelfLife: obj.shelflife || obj.shelf_life || '12 Months',
        mrp100g: obj.mrp100g || obj.mrp || obj.price || 0,
        discountPrice100g: obj.discountprice100g || obj.discount_price || obj.sale_price || '',
        qty: obj.qty || obj.quantity || obj.stock || 0,
        packs: obj.packs || obj.pack_sizes || '',
        inStock: obj.instock !== undefined && obj.instock !== '' ? (obj.instock.toLowerCase() === 'true' || obj.instock === '1') : Number(obj.qty || obj.quantity || obj.stock || 0) > 0,
        image: obj.image || 'assets/pouch-closed.webp',
        shortDesc: obj.shortdesc || obj.short_desc || obj.description || '',
        description: obj.description || obj.shortdesc || obj.short_desc || '',
        tastingNotes: obj.tastingnotes || obj.tasting_notes || '',
        storage: obj.storage || '',
      });
    });
  }
  function toCSV(list) {
    const cols = ['id', 'name', 'category', 'badge', 'origin', 'form', 'shelfLife', 'mrp100g', 'discountPrice100g', 'qty', 'inStock', 'packs', 'image', 'shortDesc', 'description', 'tastingNotes', 'storage'];
    const esc = (v) => `"${String(Array.isArray(v) ? v.join('|') : (v ?? '')).replace(/"/g, '""')}"`;
    return [cols.join(','), ...list.map((p) => cols.map((c) => esc(p[c])).join(','))].join('\n');
  }

  /* Update Nav Account Label (prefers Firebase Auth user when active) */
  function syncNavUser() {
    const fbUser = fb()?.auth?.currentUser;
    const label = fbUser && fbUser.displayName
      ? fbUser.displayName.split(' ')[0]
      : (getCurrentUser()?.name?.split(' ')[0] || 'Login');
    document.querySelectorAll('[data-nav-account]').forEach((el) => {
      el.textContent = label;
    });
  }

  /* Flying Masala Packet Animation */
  function flyPacketToCart(sourceBtn, imgSrc, labelText) {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const openBtn = document.getElementById('openCartBtn');
    const menuBtn = document.getElementById('navMenuBtn');
    const targetBtn = openBtn && openBtn.offsetParent !== null ? openBtn : menuBtn;
    if (!sourceBtn || !targetBtn) return false;
    if (reduced) {
      targetBtn.classList.remove('cart-bounce');
      void targetBtn.offsetWidth;
      targetBtn.classList.add('cart-bounce');
      return true;
    }
    const start = sourceBtn.getBoundingClientRect();
    const end = targetBtn.getBoundingClientRect();
    const sx = start.left + start.width * 0.5;
    const sy = start.top + start.height * 0.5;
    const ex = end.left + end.width * 0.5;
    const ey = end.top + end.height * 0.5;

    const packet = document.createElement('div');
    packet.className = 'flying-packet';
    packet.innerHTML = `<div class="flying-packet-frame"><img src="${imgSrc || 'assets/pouch-closed.webp'}" alt="" /></div><span class="flying-packet-label">${labelText}</span>`;
    packet.style.left = `${sx}px`;
    packet.style.top = `${sy}px`;
    document.body.appendChild(packet);

    const liftY = Math.max(92, sy - 110);
    const arcX = sx + (ex - sx) * 0.48;
    const arcY = Math.min(liftY, ey) + Math.max(36, Math.abs(liftY - ey) * 0.24);
    const nearX = ex - (ex - sx) * 0.08;
    const nearY = ey + 22;

    const anim = packet.animate(
      [
        { left: `${sx}px`, top: `${sy}px`, transform: 'translate(-50%, -50%) scale(0.45) rotate(-8deg)', opacity: 0 },
        { left: `${sx}px`, top: `${liftY}px`, transform: 'translate(-50%, -50%) scale(1.08) rotate(-2deg)', opacity: 1, offset: 0.18 },
        { left: `${sx}px`, top: `${liftY - 6}px`, transform: 'translate(-50%, -50%) scale(1.05) rotate(0deg)', opacity: 1, offset: 0.30 },
        { left: `${arcX}px`, top: `${arcY}px`, transform: 'translate(-50%, -50%) scale(0.9) rotate(6deg)', opacity: 1, offset: 0.62 },
        { left: `${nearX}px`, top: `${nearY}px`, transform: 'translate(-50%, -50%) scale(0.54) rotate(12deg)', opacity: 0.92, offset: 0.86 },
        { left: `${ex}px`, top: `${ey}px`, transform: 'translate(-50%, -50%) scale(0.2) rotate(18deg)', opacity: 0.15 },
      ],
      { duration: 2200, easing: 'ease-in-out', fill: 'forwards' }
    );
    anim.onfinish = () => {
      packet.remove();
      const ring = document.createElement('span');
      ring.className = 'cart-arrival-ring';
      ring.style.left = `${ex}px`;
      ring.style.top = `${ey}px`;
      document.body.appendChild(ring);
      setTimeout(() => ring.remove(), 680);
      targetBtn.classList.remove('cart-bounce');
      void targetBtn.offsetWidth;
      targetBtn.classList.add('cart-bounce');
    };
    return true;
  }

  /* Shared Cart Drawer + Express Checkout Modal (Creates Trackable Order ID ZK-XXXX) */
  function initCartDrawer(toastFn) {
    let promoApplied = false;
    const backdrop = document.getElementById('cartBackdrop');
    const drawer = document.getElementById('cartDrawer');
    const itemsEl = document.getElementById('cartItems');
    const badge = document.getElementById('cartCountBadge');
    const subEl = document.getElementById('cartSubtotal');
    const discRow = document.getElementById('cartDiscountRow');
    const discEl = document.getElementById('cartDiscount');
    const totalEl = document.getElementById('cartTotal');
    const promoInput = document.getElementById('promoInput');

    // Inject Checkout Modal automatically so every page gets instant tracked checkout
    if (drawer && !document.getElementById('checkoutModal')) {
      document.body.insertAdjacentHTML(
        'beforeend',
        `
        <div class="modal-backdrop" id="checkoutModal" role="dialog" aria-modal="true" aria-labelledby="coTitle">
          <div class="modal-card" style="max-width:460px;">
            <div class="modal-head">
              <h2 id="coTitle">Place Order</h2>
              <button type="button" class="cart-close" id="coCloseBtn" aria-label="Close">✕</button>
            </div>
            <form id="coForm" style="display:flex;flex-direction:column;gap:12px;">
              <div class="field">
                <label>Delivery Method</label>
                <select id="coFulfill" class="select">
                  <option value="Delivery">Home Delivery (Free within 6 km)</option>
                  <option value="Pickup">Self Pickup</option>
                </select>
              </div>
              <div class="field"><label>Full Name *</label><input id="coName" class="input" required placeholder="Your name" /></div>
              <div class="field"><label>10-Digit Phone / WhatsApp *</label><input id="coPhone" type="tel" pattern="[0-9\s+\-]{10,15}" class="input" required placeholder="9876543210" /></div>
              <div class="field"><label>Delivery Address *</label><textarea id="coAddress" rows="2" class="textarea" required placeholder="House no, street, landmark"></textarea></div>
              <div style="font-size:11.5px;color:var(--cream-muted);">By placing an order you agree to our <a href="policies.html" target="_blank" style="text-decoration:underline;color:var(--sand);">Shipping, Returns &amp; Privacy Policy</a> · FSSAI Lic. ${FSSAI_NUMBER} · ${BUSINESS_ADDRESS}.</div>
              <div class="field">
                <label>Payment Method</label>
                <div class="pay-toggle" role="radiogroup" aria-label="Payment method">
                  <button type="button" class="pay-option is-active" data-pay="COD">Cash on Delivery</button>
                  <button type="button" class="pay-option" data-pay="Prepaid (UPI)">Prepaid (UPI)</button>
                </div>
                <input type="hidden" id="coPayMethod" value="COD" />
              </div>
              <div id="coUpiBox" class="upi-box" hidden>
                <div class="upi-qr-layout">
                  <div class="upi-qr-frame">
                    <img src="${UPI_QR_IMAGE}" alt="Scan UPI QR code to pay ${UPI_PAYEE}" class="upi-qr-img" />
                  </div>
                  <div class="upi-qr-meta">
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:var(--sand);font-weight:600;">Scan &amp; Pay Any UPI App</div>
                    <div style="font-size:13px;color:var(--cream);font-weight:600;">${UPI_PAYEE}</div>
                    <div style="font-size:12.5px;color:var(--cream-soft);word-break:break-all;">${UPI_ID}</div>
                    <div class="upi-actions">
                      <button type="button" class="btn-ghost" id="copyUpiBtn" style="padding:6px 10px;font-size:11px;">Copy UPI ID</button>
                      <a class="btn-primary" id="openUpiAppBtn" href="upi://pay?pa=${UPI_ID}&pn=${encodeURIComponent(UPI_PAYEE)}&cu=INR" style="padding:6px 10px;font-size:11px;">Pay in App</a>
                    </div>
                  </div>
                </div>
                <input id="coUpiRef" class="input" placeholder="Required: 12-digit UPI / UTR reference after paying" style="padding:9px 11px;font-size:12px;margin-top:10px;" />
                <div style="font-size:11px;color:var(--sand);margin-top:6px;">Order is dispatched only after bank payment verification.</div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-radius:8px;background:var(--bg-0);border:1px solid var(--accent-line);font-size:13.5px;">
                <span style="color:var(--cream-muted);" id="coPayLabel">Payable (Cash on Delivery)</span>
                <strong id="coPayable" style="font-size:1.35rem;color:var(--cream);">₹0</strong>
              </div>
              <button type="submit" class="btn-primary" style="width:100%;">Confirm &amp; Get Tracking ID</button>
            </form>
            <div id="coSuccess" hidden style="text-align:center;display:flex;flex-direction:column;gap:12px;padding:10px 0;">
              <span class="eyebrow">Order Confirmed</span>
              <div id="coOrderId" style="font-family:var(--font-serif);font-size:2.4rem;color:var(--cream);letter-spacing:0.08em;"></div>
              <button type="button" class="btn-ghost" id="coCopyIdBtn" style="align-self:center;padding:6px 14px;font-size:11.5px;">Copy Order ID</button>
              <p id="coOrderMeta" style="font-size:13.5px;color:var(--cream-muted);"></p>
              <a id="coTrackLink" href="account.html" class="btn-primary" style="width:100%;">Track Order Live</a>
              <a id="coWaLink" href="#" target="_blank" rel="noopener" class="btn-secondary" style="width:100%;">Also Send on WhatsApp</a>
            </div>
          </div>
        </div>
        `
      );
    }

    // Inject subtle floating circular WhatsApp button (does not overlap products)
    if (drawer && !document.getElementById('waFloatBtn')) {
      document.body.insertAdjacentHTML(
        'beforeend',
        `<a id="waFloatBtn" class="wa-float" href="https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent('Hi ZAIKORA, I have a question about an order or product.')}" target="_blank" rel="noopener" aria-label="Chat on WhatsApp" title="WhatsApp Support"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg></a>`
      );
    }

    // Inject free-delivery bar & 1-click coupon chip inside Cart footer
    const promoRow = drawer?.querySelector('.promo-row');
    if (promoRow && !document.getElementById('cartCouponChip')) {
      promoRow.insertAdjacentHTML(
        'beforebegin',
        `<div class="free-del-bar">Free delivery within 6 km unlocked</div>
         <button type="button" class="coupon-chip" id="cartCouponChip">Tap to apply <strong>${PROMO_CODE}</strong> (10% OFF)</button>`
      );
    }

    const coModal = document.getElementById('checkoutModal');
    const coForm = document.getElementById('coForm');
    const coSuccess = document.getElementById('coSuccess');

    function render() {
      const cart = loadCart();
      const count = getCartCount(cart);
      if (badge) badge.textContent = count;
      const subtotal = cart.reduce((s, i) => s + Number(i.price) * Number(i.qty), 0);
      const discount = promoApplied ? Math.round(subtotal * PROMO_RATE) : 0;
      const total = subtotal - discount;

      if (itemsEl) {
        if (!cart.length) {
          itemsEl.innerHTML = '<div class="cart-empty">Your cart is empty.<br />Pick a spice or dry fruit to begin.</div>';
        } else {
          itemsEl.innerHTML = cart
            .map(
              (c, idx) => `
              <div class="cart-row">
                <a href="product.html?id=${encodeURIComponent(c.id)}" class="cart-row-thumb"><img src="${c.image || 'assets/pouch-closed.webp'}" alt="${c.name}" /></a>
                <div class="cart-row-info">
                  <a href="product.html?id=${encodeURIComponent(c.id)}" class="cart-row-name">${c.name}</a>
                  <div class="cart-row-meta">${c.pack} · ₹${c.price} each</div>
                </div>
                <div class="cart-qty">
                  <button type="button" data-qty-idx="${idx}" data-qty-delta="-1" aria-label="Decrease">−</button>
                  <span>${c.qty}</span>
                  <button type="button" data-qty-idx="${idx}" data-qty-delta="1" aria-label="Increase">+</button>
                </div>
              </div>`
            )
            .join('');
          itemsEl.querySelectorAll('[data-qty-idx]').forEach((b) => {
            b.addEventListener('click', () => {
              const cur = loadCart();
              const i = Number(b.dataset.qtyIdx);
              cur[i].qty += Number(b.dataset.qtyDelta);
              if (cur[i].qty <= 0) cur.splice(i, 1);
              saveCart(cur);
              render();
            });
          });
        }
      }
      if (subEl) subEl.textContent = `₹${subtotal}`;
      if (discRow) discRow.hidden = discount <= 0;
      if (discEl) discEl.textContent = `-₹${discount}`;
      if (totalEl) totalEl.textContent = `₹${total}`;
      const payEl = document.getElementById('coPayable');
      if (payEl) payEl.textContent = `₹${total}`;
      const upiLink = document.getElementById('openUpiAppBtn');
      if (upiLink) {
        upiLink.href = `upi://pay?pa=${UPI_ID}&pn=${encodeURIComponent(UPI_PAYEE)}&am=${total}&cu=INR&tn=${encodeURIComponent('ZAIKORA Order')}`;
      }
      const chip = document.getElementById('cartCouponChip');
      if (chip) {
        chip.classList.toggle('is-applied', promoApplied);
        chip.innerHTML = promoApplied
          ? `<strong>${PROMO_CODE}</strong> applied — 10% OFF`
          : `Tap to apply <strong>${PROMO_CODE}</strong> (10% OFF)`;
      }
    }

    function open() {
      backdrop?.classList.add('is-open');
      drawer?.classList.add('is-open');
      drawer?.setAttribute('aria-hidden', 'false');
      document.getElementById('mobileDrawer')?.classList.remove('is-open');
      document.getElementById('navMenuBtn')?.classList.remove('is-open');
    }
    function close() {
      backdrop?.classList.remove('is-open');
      drawer?.classList.remove('is-open');
      drawer?.setAttribute('aria-hidden', 'true');
    }

    function openCheckout() {
      if (!loadCart().length) { toastFn?.('Add a product to your cart first'); return; }
      close();
      const user = getCurrentUser();
      if (user) {
        document.getElementById('coName').value = user.name || '';
        document.getElementById('coPhone').value = user.phone || '';
        document.getElementById('coAddress').value = user.address || '';
      }
      coForm.hidden = false;
      coSuccess.hidden = true;
      render();
      coModal?.classList.add('is-open');
    }

    document.getElementById('openCartBtn')?.addEventListener('click', open);
    document.getElementById('mobileCartBtn')?.addEventListener('click', open);
    document.getElementById('closeCartBtn')?.addEventListener('click', close);
    backdrop?.addEventListener('click', close);
    document.getElementById('coCloseBtn')?.addEventListener('click', () => coModal?.classList.remove('is-open'));
    coModal?.addEventListener('click', (e) => { if (e.target === coModal) coModal.classList.remove('is-open'); });

    // Payment method toggle (COD vs Prepaid UPI)
    const payBtns = coModal?.querySelectorAll('[data-pay]') || [];
    const payInput = document.getElementById('coPayMethod');
    const upiBox = document.getElementById('coUpiBox');
    const payLabel = document.getElementById('coPayLabel');
    payBtns.forEach((b) => {
      b.addEventListener('click', () => {
        const method = b.dataset.pay;
        payBtns.forEach((x) => x.classList.toggle('is-active', x === b));
        if (payInput) payInput.value = method;
        if (upiBox) upiBox.hidden = method !== 'Prepaid (UPI)';
        if (payLabel) payLabel.textContent = method === 'Prepaid (UPI)' ? 'Payable (Prepaid UPI)' : 'Payable (Cash on Delivery)';
      });
    });

    document.getElementById('cartCouponChip')?.addEventListener('click', () => {
      promoApplied = !promoApplied;
      if (promoInput) promoInput.value = promoApplied ? PROMO_CODE : '';
      toastFn?.(promoApplied ? `${PROMO_CODE} applied — 10% off!` : 'Promo removed');
      render();
    });

    document.getElementById('copyUpiBtn')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(UPI_ID);
        toastFn?.(`Copied UPI ID: ${UPI_ID}`);
      } catch {
        toastFn?.(`UPI ID: ${UPI_ID}`);
      }
    });

    document.getElementById('coCopyIdBtn')?.addEventListener('click', async () => {
      const idText = document.getElementById('coOrderId')?.textContent || '';
      if (!idText) return;
      try { await navigator.clipboard.writeText(idText); toastFn?.(`Copied ${idText}`); }
      catch { toastFn?.(`Order ID: ${idText}`); }
    });

    document.getElementById('applyPromoBtn')?.addEventListener('click', () => {
      const code = (promoInput?.value || '').trim().toUpperCase();
      if (code === PROMO_CODE) { promoApplied = true; toastFn?.(`Promo ${PROMO_CODE} applied — 10% off`); }
      else { promoApplied = false; toastFn?.(`Enter ${PROMO_CODE} for 10% off`); }
      render();
    });

    // Primary Cart Button opens tracked Checkout Modal
    document.getElementById('checkoutWhatsAppBtn')?.addEventListener('click', openCheckout);

    coForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = coForm.querySelector('button[type="submit"]');
      const origTxt = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Placing Order...';
      const res = await createOrder({
        name: document.getElementById('coName').value,
        phone: document.getElementById('coPhone').value,
        address: document.getElementById('coAddress').value,
        fulfillment: document.getElementById('coFulfill').value,
        paymentMethod: document.getElementById('coPayMethod')?.value || 'COD',
        upiRef: document.getElementById('coUpiRef')?.value || '',
        promoApplied,
      });
      submitBtn.disabled = false;
      submitBtn.textContent = origTxt;
      if (!res.ok) { toastFn?.(res.error); return; }
      const o = res.order;
      promoApplied = false;
      render();
      coForm.hidden = true;
      coSuccess.hidden = false;
      document.getElementById('coOrderId').textContent = o.id;
      const statusMsg = res.emailSent
        ? `Alert emailed to ZAIKORA successfully.`
        : `⚠️ Email alert could not send automatically — please tap "Also Send on WhatsApp" below so we don't miss your order!`;
      const metaEl = document.getElementById('coOrderMeta');
      metaEl.textContent = `Total ₹${o.total} · ${o.paymentMethod} · ${o.delivery} · ${statusMsg}`;
      metaEl.style.color = res.emailSent ? 'var(--cream-muted)' : '#F0A3A3';
      document.getElementById('coTrackLink').href = `account.html?track=${encodeURIComponent(o.id)}`;
      const msg = `Hi ZAIKORA, order placed!\nOrder ID: ${o.id}\nName: ${o.name} (${o.phone})\nPayment: ${o.paymentMethod}${o.upiRef ? ` (UTR: ${o.upiRef})` : ''}\nItems:\n${o.items.map((i) => `• ${i.name} (${i.pack}) × ${i.qty} = ₹${i.price * i.qty}`).join('\n')}\nDelivery: ${o.delivery}\nTotal: ₹${o.total}\nAddress: ${o.address}`;
      document.getElementById('coWaLink').href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
      toastFn?.(res.emailSent ? `Order ${o.id} confirmed & emailed!` : `Order ${o.id} saved — tap WhatsApp to confirm`);
      window.dispatchEvent(new Event('zaikora:catalog-updated'));
    });

    syncNavUser();
    render();
    return { render, open, close, openCheckout };
  }

  window.ZaikoraStore = {
    PACK_SIZES,
    ORDER_STEPS,
    KITCHEN_BUNDLES,
    WHATSAPP_NUMBER,
    PROMO_CODE,
    FSSAI_NUMBER,
    BUSINESS_ADDRESS,
    loadCatalog,
    saveCatalog,
    resetCatalog,
    getProductById,
    getPricing,
    getProductPacks,
    normalizePacks,
    normalizeProduct,
    normalizePhone,
    slugify,
    loadCart,
    saveCart,
    getCartCount,
    addItemToCart,
    loadUsers,
    getCurrentUser,
    registerUser,
    loginUser,
    logoutUser,
    updateUserProfile,
    loadOrders,
    saveOrders,
    findOrderById,
    getOrdersByPhone,
    createOrder,
    updateOrderStatus,
    updateOrderPayment,
    sendWeb3FormAlert,
    getCloudConfig,
    saveCloudConfig,
    cloudGetDoc,
    esc,
    parseCSV,
    toCSV,
    syncNavUser,
    flyPacketToCart,
    initCartDrawer,
  };
})();
