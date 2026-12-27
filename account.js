/* ==========================================================================
   ZAIKORA — Customer Account, Order History & Live Tracking Controller
   Uses Firebase Auth & Firestore (real-time order updates across all devices)
   ========================================================================== */

(() => {
  'use strict';

  const Store = window.ZaikoraStore;
  const fb = () => window.ZaikoraFirebase || null;
  const FSSAI = Store.FSSAI_NUMBER || '21526008003224';
  const ADDRESS = Store.BUSINESS_ADDRESS || 'Mumbai, Maharashtra 400043';

  let trackUnsub = null;
  let currentTrackedOrder = null;
  let liveProfile = null;
  let liveMyOrders = [];
  let authListenerAttached = false;

  function showToast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-visible');
    clearTimeout(window._zkAccToast);
    window._zkAccToast = setTimeout(() => t.classList.remove('is-visible'), 2800);
  }

  Store.initCartDrawer(showToast);

  const navMenuBtn = document.getElementById('navMenuBtn');
  const mobileDrawer = document.getElementById('mobileDrawer');
  navMenuBtn?.addEventListener('click', () => {
    const open = mobileDrawer.classList.toggle('is-open');
    navMenuBtn.classList.toggle('is-open', open);
    navMenuBtn.setAttribute('aria-expanded', String(open));
  });

  function formatDate(iso) {
    try {
      return new Date(iso).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch { return ''; }
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function findOrderAnywhere(id) {
    const clean = String(id || '').trim().toUpperCase();
    if (currentTrackedOrder && String(currentTrackedOrder.id || '').toUpperCase() === clean) {
      return currentTrackedOrder;
    }
    const mine = liveMyOrders.find((o) => String(o.id || '').toUpperCase() === clean);
    if (mine) return mine;
    return Store.findOrderById(clean);
  }

  function renderTimeline(status) {
    if (status === 'Cancelled') {
      return `<div class="order-cancelled">This order has been cancelled.</div>`;
    }
    const idx = Math.max(0, Store.ORDER_STEPS.indexOf(status));
    return `
      <div class="timeline">
        ${Store.ORDER_STEPS.map((step, i) => `
          <div class="timeline-step ${i <= idx ? 'is-done' : ''} ${i === idx ? 'is-current' : ''}">
            <span class="timeline-dot"></span>
            <span class="timeline-label">${esc(step)}</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderOrderCard(order, allowActions = false) {
    const canCancel = allowActions && (order.status === 'Placed' || order.status === 'Confirmed' || order.status === 'Packed');
    const canReturn = allowActions && order.status === 'Delivered';
    const isLive = Boolean(order.createdAtMs);
    return `
      <div class="order-card">
        <div class="order-card-head">
          <div>
            <strong style="font-family:var(--font-serif);font-size:1.35rem;">${esc(order.id)}</strong>
            <div style="font-size:12px;color:var(--cream-muted);">${formatDate(order.createdAt)} · ${esc(order.delivery)} · ${esc(order.paymentMethod || 'COD')} (${esc(order.paymentStatus || 'Pending')})${isLive ? ' · <span style="color:#84C898;">Live</span>' : ''}</div>
          </div>
          <span class="badge-tag" style="color:${order.status === 'Cancelled' ? '#E28A8A' : '#84C898'};">${esc(order.status)}</span>
        </div>

        ${renderTimeline(order.status)}

        <div class="order-items-list">
          ${(order.items || []).map((i) => `<div style="display:flex;justify-content:space-between;font-size:13px;"><span>${esc(i.name)} (${esc(i.pack)}) × ${Number(i.qty)}</span><span>₹${Number(i.price) * Number(i.qty)}</span></div>`).join('')}
          ${order.discount > 0 ? `<div style="display:flex;justify-content:space-between;font-size:12.5px;color:#84C898;"><span>Promo ZAIKORA10</span><span>-₹${Number(order.discount)}</span></div>` : ''}
          <div style="display:flex;justify-content:space-between;font-weight:700;padding-top:8px;border-top:1px solid var(--accent-line);"><span>Total</span><span>₹${Number(order.total)}</span></div>
        </div>

        ${order.note ? `<p style="font-size:12.5px;color:var(--sand);margin-top:8px;">Note: ${esc(order.note)}</p>` : ''}

        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;">
          ${canCancel ? `<button type="button" class="btn-ghost" data-cancel-id="${esc(order.id)}" style="color:#E28A8A;">Cancel Order</button>` : ''}
          <button type="button" class="btn-ghost" data-print-id="${esc(order.id)}">Print Receipt</button>
          ${canReturn ? `<a class="btn-ghost" href="https://wa.me/${Store.WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hi ZAIKORA, I want to request a return for order ${order.id}.`)}" target="_blank" rel="noopener">Request Return</a>` : ''}
          <a class="btn-ghost" href="https://wa.me/${Store.WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hi ZAIKORA, status update please for order ${order.id}.`)}" target="_blank" rel="noopener">WhatsApp Support</a>
        </div>
      </div>
    `;
  }

  /* Live Order Tracker (Firestore onSnapshot + local fallback) */
  const trackResult = document.getElementById('trackResult');
  const trackIdInput = document.getElementById('trackIdInput');

  function renderTracked(order, cleanId, isMissing = false) {
    if (!order) {
      currentTrackedOrder = null;
      if (isMissing) {
        trackResult.innerHTML = `<p style="color:#E28A8A;font-size:14px;">No order found for <strong>${esc(cleanId)}</strong>. Double-check your Order ID from checkout.</p>`;
      }
      return;
    }
    currentTrackedOrder = order;
    trackResult.innerHTML = renderOrderCard(order, true);
    wireOrderActions(trackResult);
  }

  async function runTrack(id) {
    if (!id) return;
    const cleanId = id.trim().toUpperCase();
    trackIdInput.value = cleanId;

    if (trackUnsub) {
      trackUnsub();
      trackUnsub = null;
    }

    const local = Store.findOrderById(cleanId);
    if (local) {
      renderTracked(local, cleanId);
    } else {
      trackResult.innerHTML = '<p style="color:var(--sand);font-size:13.5px;">Checking live status...</p>';
    }

    const api = fb();
    if (api) {
      try {
        trackUnsub = api.subscribeOrder(cleanId, (remote) => {
          if (remote) {
            renderTracked(remote, cleanId);
          } else if (!local) {
            renderTracked(null, cleanId, true);
          }
        });
        return;
      } catch {}
    }

    // Fallback to REST read if Firebase SDK isn't ready yet
    if (!local && Store.getCloudConfig()) {
      const restOrder = await Store.cloudGetDoc('zaikora_orders', cleanId);
      renderTracked(restOrder, cleanId, !restOrder);
    } else if (!local) {
      renderTracked(null, cleanId, true);
    }
  }

  document.getElementById('trackForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    runTrack(trackIdInput.value);
  });

  function wireOrderActions(container) {
    container.querySelectorAll('[data-cancel-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.cancelId;
        if (!confirm(`Cancel order ${id}?`)) return;
        const ord = findOrderAnywhere(id);
        let cloudUpdated = false;

        if (fb()) {
          try {
            await fb().updateOrder(id, {
              status: 'Cancelled',
              note: 'Cancelled by customer.',
            });
            cloudUpdated = true;
          } catch (err) {
            // Unauthenticated guests cannot update Firestore orders under strict rules — notify via Web3Forms
            if (err?.code === 'permission-denied') {
              showToast('Request sent to ZAIKORA — log in or tap WhatsApp to finalize cancel');
            }
          }
        }

        Store.updateOrderStatus(id, 'Cancelled', 'Cancelled by customer.');
        if (ord) {
          Store.sendWeb3FormAlert(`Order Cancelled: ${id}`, {
            order_id: id,
            customer_name: ord.name,
            customer_phone: `+91 ${ord.phone}`,
            total: `Rs.${ord.total}`,
            cloud_updated: cloudUpdated ? 'Yes' : 'No (please confirm manually)',
            event: 'Customer cancelled order from account page',
          });
        }
        showToast(cloudUpdated
          ? `Order ${id} cancelled & synced live — ZAIKORA notified`
          : `Cancellation requested for ${id} — ZAIKORA notified`);
        renderAccount();
        if (trackIdInput.value.toUpperCase() === id.toUpperCase() && !cloudUpdated) runTrack(id);
      });
    });

    container.querySelectorAll('[data-print-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ord = findOrderAnywhere(btn.dataset.printId);
        if (!ord) { showToast('Order details not loaded yet'); return; }
        const win = window.open('', '_blank', 'width=620,height=760');
        if (!win) { showToast('Allow popups to print receipt'); return; }
        win.document.write(`<!DOCTYPE html><html><head><title>Receipt ${esc(ord.id)} — ZAIKORA</title><style>body{font-family:Georgia,serif;padding:32px;color:#1E060A;max-width:520px;margin:auto}h1{margin:0;font-size:28px;letter-spacing:2px}.meta{color:#555;font-family:sans-serif;font-size:13px;margin:6px 0 22px;line-height:1.55}table{width:100%;border-collapse:collapse;font-family:sans-serif;font-size:14px}td,th{padding:10px 4px;border-bottom:1px solid #ddd;text-align:left}td:last-child,th:last-child{text-align:right}.tot{font-weight:700;font-size:17px}</style></head><body><h1>ZAIKORA</h1><div class="meta">Spices &amp; Dryfruits · ${esc(ADDRESS)} · FSSAI Lic. No.: <strong>${esc(FSSAI)}</strong><br>Receipt <strong>${esc(ord.id)}</strong> · ${formatDate(ord.createdAt)}<br>${esc(ord.name)} · +91 ${esc(ord.phone)}<br>${esc(ord.address)}<br>Payment: ${esc(ord.paymentMethod || 'COD')} (${esc(ord.paymentStatus || 'Pending')})${ord.upiRef ? ` · UTR: ${esc(ord.upiRef)}` : ''}</div><table><thead><tr><th>Item</th><th>Qty</th><th>Amount</th></tr></thead><tbody>${(ord.items || []).map((i) => `<tr><td>${esc(i.name)} (${esc(i.pack)})</td><td>${Number(i.qty)}</td><td>₹${Number(i.price) * Number(i.qty)}</td></tr>`).join('')}<tr><td colspan="2">Delivery</td><td>${esc(ord.delivery)}</td></tr>${ord.discount > 0 ? `<tr><td colspan="2">Promo ZAIKORA10</td><td>-₹${Number(ord.discount)}</td></tr>` : ''}<tr class="tot"><td colspan="2">Total</td><td>₹${Number(ord.total)}</td></tr></tbody></table><p class="meta" style="margin-top:24px;">Thank you for ordering from ZAIKORA<br>+91 87655 13540 · zaikoraindia@gmail.com · FSSAI Lic. No.: ${esc(FSSAI)}</p></body></html>`);
        win.document.close();
        win.focus();
        win.print();
      });
    });
  }

  /* Auth Tabs & Forms */
  let authMode = 'login';
  const tabLoginBtn = document.getElementById('tabLoginBtn');
  const tabSignupBtn = document.getElementById('tabSignupBtn');
  const authNameWrap = document.getElementById('authNameWrap');
  const authAddrWrap = document.getElementById('authAddrWrap');
  const authSubmitBtn = document.getElementById('authSubmitBtn');

  function setAuthMode(mode) {
    authMode = mode;
    tabLoginBtn.classList.toggle('is-active', mode === 'login');
    tabSignupBtn.classList.toggle('is-active', mode === 'signup');
    authNameWrap.hidden = mode === 'login';
    authAddrWrap.hidden = mode === 'login';
    document.getElementById('authName').required = mode === 'signup';
    authSubmitBtn.textContent = mode === 'login' ? 'Login' : 'Create Account';
  }
  tabLoginBtn?.addEventListener('click', () => setAuthMode('login'));
  tabSignupBtn?.addEventListener('click', () => setAuthMode('signup'));

  function friendlyAuthError(err) {
    const code = err?.code || '';
    if (code === 'auth/email-already-in-use') return 'An account already exists for this phone number. Please log in.';
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') return 'Incorrect phone number or password.';
    if (code === 'auth/weak-password') return 'Password must be at least 6 characters.';
    if (code === 'auth/operation-not-allowed') return 'Email/Password login is not enabled in Firebase Console yet.';
    if (code === 'auth/too-many-requests') return 'Too many attempts. Please wait a minute and try again.';
    return err?.message || 'Authentication failed. Please try again.';
  }

  document.getElementById('authForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('authName').value.trim();
    const phone = document.getElementById('authPhone').value;
    const password = document.getElementById('authPassword').value;
    const address = document.getElementById('authAddress').value.trim();

    const api = fb();
    authSubmitBtn.disabled = true;
    const orig = authSubmitBtn.textContent;
    authSubmitBtn.textContent = authMode === 'login' ? 'Logging in...' : 'Creating account...';

    try {
      if (api) {
        const profile = authMode === 'login'
          ? await api.loginCustomer({ phone, password })
          : await api.registerCustomer({ name, phone, password, address });
        liveProfile = profile;
        await refreshMyOrders();
        showToast(authMode === 'login' ? `Welcome back, ${profile.name}` : `Account created for ${profile.name}`);
        Store.syncNavUser();
        renderAccount();
        return;
      }
      throw new Error('Firebase unavailable');
    } catch (err) {
      if (api) {
        showToast(friendlyAuthError(err));
        return;
      }
      // Offline / pre-setup fallback
      const res = authMode === 'login'
        ? Store.loginUser({ phone, password })
        : Store.registerUser({ name, phone, password, address });
      if (!res.ok) { showToast(res.error); return; }
      showToast(authMode === 'login' ? `Welcome back, ${res.user.name}` : `Account created for ${res.user.name}`);
      Store.syncNavUser();
      renderAccount();
    } finally {
      authSubmitBtn.disabled = false;
      authSubmitBtn.textContent = orig;
    }
  });

  document.getElementById('logoutBtn')?.addEventListener('click', async () => {
    if (fb()) {
      try { await fb().logout(); } catch {}
    }
    Store.logoutUser();
    liveProfile = null;
    liveMyOrders = [];
    Store.syncNavUser();
    showToast('Logged out');
    renderAccount();
  });

  document.getElementById('profileForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('profName').value.trim();
    const address = document.getElementById('profAddr').value.trim();
    const api = fb();
    if (api && api.auth.currentUser) {
      try {
        await api.saveCustomerProfile({ name, address });
        if (liveProfile) { liveProfile.name = name; liveProfile.address = address; }
        Store.syncNavUser();
        showToast('Profile saved to cloud');
        renderAccount();
        return;
      } catch (err) {
        showToast(err?.message || 'Could not update cloud profile');
        return;
      }
    }
    Store.updateUserProfile({ name, address });
    Store.syncNavUser();
    showToast('Profile saved');
    renderAccount();
  });

  async function refreshMyOrders() {
    const api = fb();
    if (!api || !api.auth.currentUser) {
      liveMyOrders = [];
      return;
    }
    try {
      liveMyOrders = await api.listMyOrders();
    } catch {
      liveMyOrders = [];
    }
  }

  function mergeOrders(remoteList, localList) {
    const map = new Map();
    [...(remoteList || []), ...(localList || [])].forEach((o) => {
      if (o && o.id && !map.has(o.id)) map.set(o.id, o);
    });
    return Array.from(map.values()).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  }

  function renderAccount() {
    const user = liveProfile || Store.getCurrentUser();
    const authView = document.getElementById('authView');
    const profileView = document.getElementById('profileView');

    if (!user) {
      authView.hidden = false;
      profileView.hidden = true;
      return;
    }

    authView.hidden = true;
    profileView.hidden = false;
    const displayName = user.name || 'Customer';
    document.getElementById('profGreeting').textContent = `Hi, ${displayName.split(' ')[0]}`;
    document.getElementById('profPhone').textContent = user.phone ? `+91 ${user.phone}` : (user.email || '');
    document.getElementById('profName').value = user.name || '';
    document.getElementById('profAddr').value = user.address || '';

    const listEl = document.getElementById('myOrdersList');
    const localOrders = user.phone ? Store.getOrdersByPhone(user.phone) : [];
    const orders = mergeOrders(liveMyOrders, localOrders);
    if (!orders.length) {
      listEl.innerHTML = '<p style="color:var(--cream-muted);font-size:14px;">No orders placed with this account yet.</p>';
    } else {
      listEl.innerHTML = orders.map((o) => renderOrderCard(o, true)).join('');
      wireOrderActions(listEl);
    }
  }

  function attachFirebaseListeners() {
    const api = fb();
    if (!api || authListenerAttached) return;
    authListenerAttached = true;

    api.onAuthChange(async (fbUser) => {
      if (fbUser && !api.isAdminUser(fbUser)) {
        try {
          const prof = await api.getCustomerProfile(fbUser.uid);
          const phoneFromEmail = (fbUser.email || '').endsWith('@customers.zaikora.in')
            ? fbUser.email.split('@')[0]
            : '';
          liveProfile = prof || {
            uid: fbUser.uid,
            name: fbUser.displayName || 'Customer',
            phone: phoneFromEmail,
            address: '',
          };
        } catch {
          liveProfile = { uid: fbUser.uid, name: fbUser.displayName || 'Customer', phone: '', address: '' };
        }
        await refreshMyOrders();
      } else {
        liveProfile = null;
        liveMyOrders = [];
      }
      Store.syncNavUser();
      renderAccount();
    });

    const params = new URLSearchParams(window.location.search);
    const trackParam = params.get('track');
    if (trackParam) runTrack(trackParam);
  }

  window.addEventListener('zaikora:firebase-ready', attachFirebaseListeners);
  if (fb()) attachFirebaseListeners();

  /* Auto-load ?track=ZK-XXXX if linked from checkout */
  const params = new URLSearchParams(window.location.search);
  const trackParam = params.get('track');
  if (trackParam && !fb()) runTrack(trackParam);

  window.addEventListener('storage', (e) => {
    if (e.key === 'zaikora_orders_v2') {
      renderAccount();
      if (trackIdInput.value && !trackUnsub) runTrack(trackIdInput.value);
    }
  });

  setAuthMode('login');
  renderAccount();
})();
