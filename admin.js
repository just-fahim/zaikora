/* ==========================================================================
   ZAIKORA — Admin Catalog Manager Controller (admin.html)
   Supports inline MRP / Discount / Quantity updates, Image Upload & CSV/JSON bulk import
   ========================================================================== */

(() => {
  'use strict';

  const Store = window.ZaikoraStore;
  const fb = () => window.ZaikoraFirebase || null;
  const esc = (s) => (Store.esc ? Store.esc(s) : String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  let liveOrders = [];
  let ordersUnsub = null;

  const gateEl = document.getElementById('adminGate');
  const appEl = document.getElementById('adminApp');
  const logoutBtn = document.getElementById('adminLogoutBtn');
  const kpisEl = document.getElementById('adminKpis');
  const tbody = document.getElementById('adminTableBody');
  const ordersBody = document.getElementById('adminOrdersBody');
  const catalogPanel = document.getElementById('catalogPanel');
  const ordersPanel = document.getElementById('ordersPanel');
  const cloudPanel = document.getElementById('cloudPanel');
  const tabCatalog = document.getElementById('adminTabCatalog');
  const tabOrders = document.getElementById('adminTabOrders');
  const tabCloud = document.getElementById('adminTabCloud');
  const searchInput = document.getElementById('adminSearch');
  let activeTab = 'catalog';

  function switchAdminTab(tab) {
    activeTab = tab;
    tabCatalog?.classList.toggle('is-active', tab === 'catalog');
    tabOrders?.classList.toggle('is-active', tab === 'orders');
    tabCloud?.classList.toggle('is-active', tab === 'cloud');
    catalogPanel.hidden = tab !== 'catalog';
    ordersPanel.hidden = tab !== 'orders';
    if (cloudPanel) cloudPanel.hidden = tab !== 'cloud';
    if (tab === 'catalog') render();
    if (tab === 'orders') renderOrders();
    if (tab === 'cloud') {
      const cfg = Store.getCloudConfig();
      const inp = document.getElementById('cloudProjectId');
      if (inp) inp.value = cfg?.projectId || '';
    }
  }
  tabCatalog?.addEventListener('click', () => switchAdminTab('catalog'));
  tabOrders?.addEventListener('click', () => switchAdminTab('orders'));
  tabCloud?.addEventListener('click', () => switchAdminTab('cloud'));

  document.getElementById('cloudCfgForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = document.getElementById('cloudProjectId').value;
    const saved = Store.saveCloudConfig(val);
    showToast(saved ? `Cloud sync linked to ${saved.projectId}` : 'Cloud sync disabled (using local storage)');
  });
  document.getElementById('cloudPushBtn')?.addEventListener('click', async () => {
    if (!fb()) { showToast('Firebase not loaded'); return; }
    try {
      await fb().saveCatalog(Store.loadCatalog());
      showToast('Catalog published live to Firestore for all customers!');
    } catch (err) {
      showToast(`Push failed: ${err?.message || 'Check Firestore rules'}`);
    }
  });
  document.getElementById('cloudPullBtn')?.addEventListener('click', async () => {
    if (!fb()) { showToast('Firebase not loaded'); return; }
    try {
      const remote = await fb().fetchCatalog();
      if (Array.isArray(remote) && remote.length) {
        localStorage.setItem('zaikora_catalog_v4', JSON.stringify(remote));
        showToast(`Pulled ${remote.length} live products from Firestore!`);
        switchAdminTab('catalog');
      } else {
        showToast('No catalog pushed yet — click Push Catalog to Firestore');
      }
    } catch (err) {
      showToast(`Pull failed: ${err?.message || 'Check Firestore'}`);
    }
  });

  const modal = document.getElementById('productModal');
  const modalTitle = document.getElementById('modalTitle');
  const form = document.getElementById('productForm');

  function showToast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-visible');
    clearTimeout(window._zkAdmToast);
    window._zkAdmToast = setTimeout(() => t.classList.remove('is-visible'), 2800);
  }

  function setUnlocked(flag) {
    gateEl.hidden = flag;
    appEl.hidden = !flag;
    logoutBtn.hidden = !flag;
    if (flag) {
      startRealtimeOrders();
      render();
    } else if (ordersUnsub) {
      ordersUnsub();
      ordersUnsub = null;
    }
  }

  function startRealtimeOrders() {
    if (!fb() || ordersUnsub) return;
    try {
      ordersUnsub = fb().subscribeAllOrders((rows) => {
        liveOrders = rows;
        if (activeTab === 'orders') renderOrders();
      });
    } catch {}
  }

  document.getElementById('adminPinForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('adminLoginSubmit');
    const email = document.getElementById('adminEmailInput').value.trim();
    const pw = document.getElementById('adminPinInput').value;
    if (!fb()) { showToast('Firebase is still loading — please wait a second and retry.'); return; }
    btn.disabled = true;
    btn.textContent = 'Signing in...';
    try {
      await fb().loginAdmin(email, pw);
      showToast('Signed in to live ZAIKORA Admin');
      setUnlocked(true);
    } catch (err) {
      showToast(err?.message || 'Invalid email or password');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Sign In to Dashboard';
    }
  });

  logoutBtn?.addEventListener('click', async () => {
    if (fb()) await fb().logout();
    setUnlocked(false);
    showToast('Signed out');
  });

  document.getElementById('adminForgotBtn')?.addEventListener('click', async () => {
    const email = document.getElementById('adminEmailInput').value.trim();
    if (!fb()) { showToast('Firebase is still loading — wait a second and retry.'); return; }
    try {
      await fb().sendAdminPasswordReset(email);
      showToast(`Password reset email sent to ${email} — check inbox/spam`);
    } catch (err) {
      showToast(err?.message || 'Could not send reset email');
    }
  });

  document.getElementById('exportOrdersCsvBtn')?.addEventListener('click', () => {
    const orders = liveOrders.length ? liveOrders : Store.loadOrders();
    if (!orders.length) { showToast('No orders to export yet'); return; }
    const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['Order ID', 'Date', 'Customer', 'Phone', 'Address', 'Delivery', 'Items', 'Payment Method', 'Payment Status', 'UTR', 'Subtotal', 'Discount', 'Total', 'Stage', 'Note'];
    const rows = orders.map((o) => [
      o.id,
      o.createdAt || '',
      o.name,
      o.phone,
      o.address,
      o.delivery,
      (o.items || []).map((i) => `${i.name} (${i.pack}) x${i.qty}`).join('; '),
      o.paymentMethod || 'COD',
      o.paymentStatus || '',
      o.upiRef || '',
      o.subtotal || o.total || 0,
      o.discount || 0,
      o.total || 0,
      o.status || '',
      o.note || '',
    ].map(cell).join(','));
    const blob = new Blob([[headers.map(cell).join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `zaikora-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    showToast(`Exported ${orders.length} orders to CSV`);
  });

  /* Resize uploaded image file to compact DataURL so localStorage never overflows */
  function readResizedImage(file, maxW = 900) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => resolve(String(reader.result));
        img.onload = () => {
          const scale = Math.min(1, maxW / img.width);
          const cw = Math.round(img.width * scale);
          const ch = Math.round(img.height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          canvas.getContext('2d').drawImage(img, 0, 0, cw, ch);
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  document.getElementById('fImageFile')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readResizedImage(file);
      document.getElementById('fImageUrl').value = dataUrl;
      showToast('Image ready — click Save Product');
    } catch {
      showToast('Could not process image file');
    }
  });

  function render() {
    const list = Store.loadCatalog();
    const query = (searchInput?.value || '').trim().toLowerCase();

    const inStockCount = list.filter((p) => p.inStock && p.qty > 0).length;
    const outCount = list.length - inStockCount;
    const discountedCount = list.filter((p) => p.mrp100g > p.discountPrice100g).length;

    kpisEl.innerHTML = `
      <div class="kpi-card"><div class="kpi-val">${list.length}</div><div class="kpi-label">Total Products</div></div>
      <div class="kpi-card"><div class="kpi-val">${inStockCount}</div><div class="kpi-label">In Stock</div></div>
      <div class="kpi-card"><div class="kpi-val">${discountedCount}</div><div class="kpi-label">Discounted</div></div>
      <div class="kpi-card"><div class="kpi-val">${outCount}</div><div class="kpi-label">Out of Stock</div></div>
    `;

    const filtered = query
      ? list.filter((p) => p.name.toLowerCase().includes(query) || p.category.toLowerCase().includes(query) || p.origin.toLowerCase().includes(query))
      : list;

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--cream-muted);padding:32px;">No matching products.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map((p) => {
        const pricing = Store.getPricing(p, 0);
        const isLive = p.inStock && p.qty > 0;
        return `
          <tr data-row-id="${p.id}">
            <td>
              <div class="admin-prod-cell">
                <img src="${p.image}" alt="" class="admin-thumb" />
                <div>
                  <a href="product.html?id=${encodeURIComponent(p.id)}" target="_blank" style="font-weight:600;color:var(--cream);">${p.name}</a>
                  <div style="font-size:11.5px;color:var(--cream-muted);">${p.origin} · ${(p.packs || []).join(', ')}</div>
                </div>
              </div>
            </td>
            <td>${p.category}</td>
            <td><input class="admin-inline-input" type="number" min="1" data-field="mrp" value="${p.mrp100g}" aria-label="MRP for ${p.name}" /></td>
            <td><input class="admin-inline-input" type="number" min="0" data-field="disc" value="${p.discountPrice100g}" aria-label="Discount price for ${p.name}" /></td>
            <td>${pricing.hasDiscount ? `<span class="badge-off">${pricing.percentOff}% OFF</span>` : '<span style="color:var(--cream-dim);">—</span>'}</td>
            <td><input class="admin-inline-input" type="number" min="0" data-field="qty" value="${p.qty}" aria-label="Quantity for ${p.name}" style="width:72px;" /></td>
            <td>
              <button type="button" class="badge-tag" data-toggle-stock="${p.id}" style="cursor:pointer;color:${isLive ? '#84C898' : 'var(--cream-dim)'};">
                ${isLive ? 'In Stock' : 'Out'}
              </button>
            </td>
            <td>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn-primary" data-save-row="${p.id}" style="padding:7px 11px;font-size:11px;">Save</button>
                <button type="button" class="btn-ghost" data-edit-row="${p.id}" style="padding:7px 10px;font-size:11px;">Edit</button>
                <button type="button" class="btn-ghost" data-del-row="${p.id}" style="padding:7px 10px;font-size:11px;color:#E28A8A;">Del</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('[data-save-row]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.saveRow;
        const row = btn.closest('tr');
        const mrp = Number(row.querySelector('[data-field="mrp"]').value);
        const disc = Number(row.querySelector('[data-field="disc"]').value);
        const qty = Math.max(0, Math.round(Number(row.querySelector('[data-field="qty"]').value)));
        const list = Store.loadCatalog();
        const idx = list.findIndex((p) => p.id === id);
        if (idx < 0) return;
        list[idx].mrp100g = mrp;
        list[idx].discountPrice100g = disc > 0 && disc <= mrp ? disc : mrp;
        list[idx].qty = qty;
        list[idx].inStock = qty > 0;
        Store.saveCatalog(list);
        render();
        showToast(`Saved ${list[idx].name} — MRP ₹${mrp}, Sale ₹${list[idx].discountPrice100g}, Qty ${qty}`);
      });
    });

    tbody.querySelectorAll('[data-toggle-stock]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggleStock;
        const list = Store.loadCatalog();
        const p = list.find((item) => item.id === id);
        if (!p) return;
        if (p.inStock && p.qty > 0) {
          p.inStock = false;
        } else {
          p.inStock = true;
          if (p.qty <= 0) p.qty = 10;
        }
        Store.saveCatalog(list);
        render();
        showToast(`${p.name}: ${p.inStock ? 'In Stock' : 'Out of Stock'}`);
      });
    });

    tbody.querySelectorAll('[data-edit-row]').forEach((btn) => {
      btn.addEventListener('click', () => openModal(btn.dataset.editRow));
    });

    tbody.querySelectorAll('[data-del-row]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.delRow;
        const list = Store.loadCatalog();
        const item = list.find((p) => p.id === id);
        if (!item || !confirm(`Delete "${item.name}" from the catalog?`)) return;
        Store.saveCatalog(list.filter((p) => p.id !== id));
        render();
        showToast(`Deleted ${item.name}`);
      });
    });
  }

  function openModal(editId = '') {
    form.reset();
    document.getElementById('editProdId').value = editId;
    if (editId) {
      const p = Store.getProductById(editId);
      modalTitle.textContent = `Edit — ${p.name}`;
      document.getElementById('fName').value = p.name;
      document.getElementById('fCategory').value = p.category;
      document.getElementById('fMrp').value = p.mrp100g;
      document.getElementById('fDiscount').value = p.discountPrice100g < p.mrp100g ? p.discountPrice100g : '';
      document.getElementById('fQty').value = p.qty;
      document.getElementById('fBadge').value = p.badge;
      document.getElementById('fOrigin').value = p.origin;
      document.getElementById('fShelfLife').value = p.shelfLife;
      document.getElementById('fForm').value = p.form;
      document.getElementById('fPacks').value = (p.packs || []).join(', ');
      document.getElementById('fInStock').value = String(p.inStock);
      document.getElementById('fImageUrl').value = p.image;
      document.getElementById('fShortDesc').value = p.shortDesc;
      document.getElementById('fDesc').value = p.description;
      document.getElementById('fNotes').value = p.tastingNotes;
      document.getElementById('fStorage').value = p.storage;
    } else {
      modalTitle.textContent = 'Add New Product';
      document.getElementById('fImageUrl').value = 'assets/pouch-closed.webp';
      document.getElementById('fShelfLife').value = '12 Months';
      document.getElementById('fPacks').value = '100g, 250g, 500g';
      document.getElementById('fQty').value = 20;
    }
    modal.classList.add('is-open');
  }

  function closeModal() {
    modal.classList.remove('is-open');
  }

  document.getElementById('newProductBtn')?.addEventListener('click', () => openModal(''));
  document.getElementById('closeModalBtn')?.addEventListener('click', closeModal);
  document.getElementById('cancelModalBtn')?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const editId = document.getElementById('editProdId').value;
    const list = Store.loadCatalog();

    const payload = Store.normalizeProduct({
      id: editId || Store.slugify(document.getElementById('fName').value),
      name: document.getElementById('fName').value,
      category: document.getElementById('fCategory').value,
      mrp100g: document.getElementById('fMrp').value,
      discountPrice100g: document.getElementById('fDiscount').value,
      qty: document.getElementById('fQty').value,
      badge: document.getElementById('fBadge').value,
      origin: document.getElementById('fOrigin').value,
      shelfLife: document.getElementById('fShelfLife').value,
      form: document.getElementById('fForm').value,
      packs: document.getElementById('fPacks').value,
      inStock: document.getElementById('fInStock').value === 'true',
      image: document.getElementById('fImageUrl').value || 'assets/pouch-closed.webp',
      shortDesc: document.getElementById('fShortDesc').value,
      description: document.getElementById('fDesc').value,
      tastingNotes: document.getElementById('fNotes').value,
      storage: document.getElementById('fStorage').value,
    });

    if (editId) {
      const idx = list.findIndex((p) => p.id === editId);
      if (idx >= 0) list[idx] = payload;
    } else {
      // Avoid overwriting duplicate slug
      if (list.some((p) => p.id === payload.id)) payload.id = `${payload.id}-${Date.now().toString().slice(-4)}`;
      list.unshift(payload);
    }

    Store.saveCatalog(list);
    closeModal();
    render();
    showToast(`${payload.name} saved to catalog`);
  });

  /* Bulk CSV / JSON Catalog Upload */
  document.getElementById('bulkUploadInput')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const imported = file.name.toLowerCase().endsWith('.json')
          ? JSON.parse(text).map(Store.normalizeProduct)
          : Store.parseCSV(text);
        if (!Array.isArray(imported) || !imported.length) {
          showToast('No valid rows found in file');
          return;
        }
        const merge = confirm(`Found ${imported.length} products.\nClick OK to MERGE/UPDATE existing catalog (Cancel to REPLACE all).`);
        if (merge) {
          const map = new Map(Store.loadCatalog().map((p) => [p.id, p]));
          imported.forEach((p) => map.set(p.id, p));
          Store.saveCatalog([...map.values()]);
        } else {
          Store.saveCatalog(imported);
        }
        render();
        showToast(`Imported ${imported.length} products cleanly`);
      } catch {
        showToast('Invalid CSV or JSON file format');
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file, 'utf-8');
  });

  function downloadFile(name, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  document.getElementById('downloadSampleCsvBtn')?.addEventListener('click', () => {
    const sample = Store.toCSV(Store.loadCatalog().slice(0, 3));
    downloadFile('zaikora-sample-catalog.csv', sample, 'text/csv;charset=utf-8');
  });

  document.getElementById('exportCsvBtn')?.addEventListener('click', () => {
    downloadFile('zaikora-catalog.csv', Store.toCSV(Store.loadCatalog()), 'text/csv;charset=utf-8');
    showToast('Exported zaikora-catalog.csv');
  });

  document.getElementById('exportJsonBtn')?.addEventListener('click', () => {
    downloadFile('zaikora-catalog.json', JSON.stringify(Store.loadCatalog(), null, 2), 'application/json;charset=utf-8');
    showToast('Exported zaikora-catalog.json');
  });

  document.getElementById('resetCatalogBtn')?.addEventListener('click', () => {
    if (!confirm('Reset catalog back to the default ZAIKORA products?')) return;
    Store.resetCatalog();
    render();
    showToast('Catalog reset to defaults');
  });

  let activeOrderFilter = 'All';
  const NEXT_ACTION = {
    Placed: { next: 'Confirmed', label: 'Confirm Order', note: 'Order confirmed. Preparing your pack.' },
    Confirmed: { next: 'Packed', label: 'Mark Packed', note: 'Freshly packed and sealed.' },
    Packed: { next: 'Out for Delivery', label: 'Dispatch', note: 'Out for delivery to your doorstep.' },
    'Out for Delivery': { next: 'Delivered', label: 'Mark Delivered', note: 'Delivered. Enjoy your ZAIKORA spices!' },
  };

  function renderOrderFilters(orders) {
    const row = document.getElementById('orderFilterRow');
    if (!row) return;
    const tabs = ['All', 'Placed', 'Confirmed', 'Packed', 'Out for Delivery', 'Delivered', 'Cancelled'];
    row.innerHTML = tabs
      .map((t) => {
        const count = t === 'All' ? orders.length : orders.filter((o) => o.status === t).length;
        return `<button type="button" class="filter-pill ${activeOrderFilter === t ? 'is-active' : ''}" data-of="${t}">${t} (${count})</button>`;
      })
      .join('');
    row.querySelectorAll('[data-of]').forEach((b) => {
      b.addEventListener('click', () => { activeOrderFilter = b.dataset.of; renderOrders(); });
    });
  }

  function renderOrders() {
    const orders = liveOrders.length ? liveOrders : Store.loadOrders();
    renderOrderFilters(orders);
    const revenue = orders.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + Number(o.total || 0), 0);
    const activeOrders = orders.filter((o) => ['Placed', 'Confirmed', 'Packed', 'Out for Delivery'].includes(o.status)).length;
    const paidCount = orders.filter((o) => o.paymentStatus === 'Paid').length;
    kpisEl.innerHTML = `
      <div class="kpi-card"><div class="kpi-val">${orders.length}</div><div class="kpi-label">Total Orders</div></div>
      <div class="kpi-card"><div class="kpi-val">${activeOrders}</div><div class="kpi-label">Active Pipeline</div></div>
      <div class="kpi-card"><div class="kpi-val">${paidCount}</div><div class="kpi-label">Paid Orders</div></div>
      <div class="kpi-card"><div class="kpi-val">₹${revenue}</div><div class="kpi-label">Order Revenue</div></div>
    `;
    if (!ordersBody) return;
    const list = activeOrderFilter === 'All' ? orders : orders.filter((o) => o.status === activeOrderFilter);
    if (!list.length) {
      ordersBody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--cream-muted);padding:32px;">No orders in this stage yet.</td></tr>';
      return;
    }
    const statuses = ['Placed', 'Confirmed', 'Packed', 'Out for Delivery', 'Delivered', 'Cancelled'];
    ordersBody.innerHTML = list
      .map((o) => {
        const payMethod = o.paymentMethod || 'COD';
        const payStatus = o.paymentStatus || (payMethod === 'COD' ? 'COD Pending' : 'Verification Pending');
        const isPaid = payStatus === 'Paid';
        const next = NEXT_ACTION[o.status];
        return `
        <tr>
          <td><strong>${esc(o.id)}</strong><div style="font-size:11px;color:var(--cream-muted);">${new Date(o.createdAt).toLocaleDateString('en-IN')}</div><div style="font-size:11px;color:var(--sand);">${esc(o.delivery)}</div></td>
          <td>${esc(o.name)}<div style="font-size:11.5px;color:var(--sand);">${esc(o.phone)}</div><div style="font-size:11px;color:var(--cream-muted);max-width:170px;">${esc(o.address)}</div></td>
          <td style="font-size:12px;">${(o.items || []).map((i) => `${esc(i.name)} (${esc(i.pack)}) × ${Number(i.qty)}`).join('<br />')}</td>
          <td>
            <div style="font-size:12px;font-weight:600;color:var(--cream);">${esc(payMethod)}</div>
            ${o.upiRef ? `<div style="font-size:10.5px;color:var(--sand);">UTR: ${esc(o.upiRef)}</div>` : ''}
            <button type="button" class="badge-tag" data-mark-paid="${esc(o.id)}" style="margin-top:4px;cursor:pointer;color:${isPaid ? '#84C898' : '#E2AE6D'};">${esc(payStatus)}</button>
          </td>
          <td><strong>₹${Number(o.total)}</strong></td>
          <td>
            <select class="select" data-ord-status="${esc(o.id)}" style="padding:6px 8px;font-size:11.5px;min-width:130px;">
              ${statuses.map((s) => `<option value="${esc(s)}" ${o.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
            </select>
          </td>
          <td>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${next ? `<button type="button" class="btn-primary" data-ord-next="${esc(o.id)}" data-next-status="${esc(next.next)}" data-next-note="${esc(next.note)}" style="padding:7px 10px;font-size:11px;white-space:nowrap;">${esc(next.label)}</button>` : ''}
              <button type="button" class="btn-ghost" data-ord-save="${esc(o.id)}" style="padding:7px 9px;font-size:11px;">Set</button>
              <a class="btn-ghost" href="https://wa.me/91${esc(o.phone)}?text=${encodeURIComponent(`Hi ${o.name}, update on your ZAIKORA order ${o.id}: Status is now ${o.status}. Payment: ${payMethod} (${payStatus}).`)}" target="_blank" rel="noopener" style="padding:7px 9px;font-size:11px;">WA</a>
            </div>
          </td>
        </tr>`;
      })
      .join('');

    const notes = {
      Placed: 'Order received. Preparing confirmation.',
      Confirmed: 'Order confirmed. Preparing your pack.',
      Packed: 'Freshly packed and sealed.',
      'Out for Delivery': 'On the way to your doorstep.',
      Delivered: 'Delivered. Enjoy your ZAIKORA spices!',
      Cancelled: 'Cancelled by store.',
    };

    ordersBody.querySelectorAll('[data-ord-next]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.ordNext;
        const st = btn.dataset.nextStatus;
        const note = btn.dataset.nextNote || notes[st] || '';
        Store.updateOrderStatus(id, st, note);
        let synced = false;
        if (fb()) {
          try { await fb().updateOrder(id, { status: st, note }); synced = true; } catch {}
        }
        renderOrders();
        showToast(synced ? `${id} moved to ${st} (synced live)` : `${id} moved to ${st} (local only — check Firestore)`);
      });
    });

    ordersBody.querySelectorAll('[data-ord-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.ordSave;
        const row = btn.closest('tr');
        const nextStatus = row.querySelector(`[data-ord-status="${id}"]`).value;
        const note = notes[nextStatus] || '';
        Store.updateOrderStatus(id, nextStatus, note);
        let synced = false;
        if (fb()) {
          try { await fb().updateOrder(id, { status: nextStatus, note }); synced = true; } catch {}
        }
        renderOrders();
        showToast(synced ? `${id} updated to ${nextStatus} (synced live)` : `${id} updated to ${nextStatus} (local only — check Firestore)`);
      });
    });

    ordersBody.querySelectorAll('[data-mark-paid]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.markPaid;
        const order = (liveOrders.length ? liveOrders : Store.loadOrders()).find((x) => x.id === id);
        if (!order) return;
        const nextPay = order.paymentStatus === 'Paid' ? (order.paymentMethod === 'Prepaid (UPI)' ? 'Verification Pending' : 'COD Pending') : 'Paid';
        Store.updateOrderPayment(id, nextPay);
        let synced = false;
        if (fb()) {
          try { await fb().updateOrder(id, { paymentStatus: nextPay }); synced = true; } catch {}
        }
        renderOrders();
        showToast(synced ? `${id} payment marked: ${nextPay} (synced live)` : `${id} payment marked: ${nextPay} (local only)`);
      });
    });
  }

  searchInput?.addEventListener('input', render);
  window.addEventListener('storage', (e) => {
    if (e.key === 'zaikora_orders_v2' && activeTab === 'orders') renderOrders();
    if (e.key === 'zaikora_catalog_v4' && activeTab === 'catalog') render();
  });

  /* Boot — listen for real Firebase Auth state */
  function attachAuth() {
    if (!fb()) return;
    fb().onAuthChange((user) => {
      setUnlocked(fb().isAdminUser(user));
    });
  }
  window.addEventListener('zaikora:firebase-ready', attachAuth);
  if (fb()) attachAuth();
  else setUnlocked(false);
})();
