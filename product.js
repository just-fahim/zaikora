/* ==========================================================================
   ZAIKORA — Product Detail Page Controller (product.html)
   ========================================================================== */

(() => {
  'use strict';

  const Store = window.ZaikoraStore;
  const esc = (s) => (Store.esc ? Store.esc(s) : String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const params = new URLSearchParams(window.location.search);
  const prodId = params.get('id');

  function showToast(msg, onClick = null) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-visible');
    t.classList.toggle('is-clickable', typeof onClick === 'function');
    t.onclick = typeof onClick === 'function' ? () => { t.classList.remove('is-visible'); onClick(); } : null;
    clearTimeout(window._zkToast);
    window._zkToast = setTimeout(() => {
      t.classList.remove('is-visible', 'is-clickable');
      t.onclick = null;
    }, 2800);
  }

  const cartUI = Store.initCartDrawer(showToast);

  const navMenuBtn = document.getElementById('navMenuBtn');
  const mobileDrawer = document.getElementById('mobileDrawer');
  navMenuBtn?.addEventListener('click', () => {
    const open = mobileDrawer.classList.toggle('is-open');
    navMenuBtn.classList.toggle('is-open', open);
    navMenuBtn.setAttribute('aria-expanded', String(open));
  });

  let packIdx = 0;
  let qty = 1;

  function render() {
    const product = Store.getProductById(prodId);
    const container = document.getElementById('pdpContainer');
    const crumb = document.getElementById('breadcrumbName');

    if (!product || !container) {
      if (container) container.innerHTML = '<p class="section-lead">Product not found. <a href="index.html#collection" style="text-decoration:underline;">Back to shop</a></p>';
      return;
    }

    document.title = `${product.name} — ZAIKORA`;
    if (crumb) crumb.textContent = product.name;

    const pricing = Store.getPricing(product, packIdx);
    const inStock = product.inStock && product.qty > 0;
    const stockClass = !inStock ? 'is-out' : product.qty <= 10 ? 'is-low' : 'is-in';
    const stockText = !inStock
      ? 'Currently out of stock'
      : product.qty <= 10
        ? `Low stock — only ${product.qty} packs left`
        : `In stock — ${product.qty} packs available`;

    const waOrder = `Hi ZAIKORA, I'd like to order:\n• ${product.name} (${pricing.pack.label}) × ${qty} = ₹${pricing.price * qty}\nDelivery: Free within 6 km`;

    container.innerHTML = `
      <div class="pdp-media">
        <img src="${product.image}" alt="${product.name}" />
      </div>

      <div class="pdp-info">
        <div class="product-meta-row">
          <span>${product.category} · ${product.origin}</span>
          <span class="stock-dot ${stockClass}">${stockText}</span>
        </div>

        <h1 class="pdp-title">${esc(product.name)}</h1>
        <p class="section-lead" style="color:var(--cream-soft);">${esc(product.description)}</p>

        <div class="pdp-trust-row">
          <span class="pdp-trust-chip">Zero Added Color</span>
          <span class="pdp-trust-chip">FSSAI ${Store.FSSAI_NUMBER}</span>
          <span class="pdp-trust-chip">Small-Batch Packed</span>
          <span class="pdp-trust-chip">Free 6 km Delivery</span>
        </div>

        <div class="pdp-price-box">
          <div class="pdp-price-main">
            <strong>₹${pricing.price * qty}</strong>
            ${pricing.hasDiscount ? `<span class="price-mrp" style="font-size:1.15rem;">₹${pricing.mrp * qty}</span>` : ''}
            ${pricing.hasDiscount ? `<span class="badge-off">${pricing.percentOff}% OFF</span>` : ''}
          </div>
          <div style="font-size:12.5px;color:var(--cream-muted);">
            ₹${pricing.price} per ${pricing.pack.label} pack · Inclusive of taxes · Free delivery within 6 km
          </div>
          ${pricing.hasDiscount ? `<div class="pdp-save-note">You save ₹${pricing.savings * qty} on this order</div>` : ''}
        </div>

        <div>
          <p style="font-size:12px;font-weight:600;color:var(--sand);margin-bottom:8px;text-transform:uppercase;letter-spacing:0.12em;">Select Pack Weight</p>
          <div class="pack-selector" style="grid-template-columns:repeat(${pricing.packs.length}, 1fr);">
            ${pricing.packs.map(
              (pk, i) => `<button type="button" class="pack-btn ${i === packIdx ? 'is-active' : ''}" data-pidx="${i}" style="min-height:42px;">${pk.label}</button>`
            ).join('')}
          </div>
        </div>

        <div class="pdp-qty-row">
          <div class="qty-stepper" aria-label="Quantity">
            <button type="button" id="qtyDec" aria-label="Decrease quantity">−</button>
            <span id="qtyVal">${qty}</span>
            <button type="button" id="qtyInc" aria-label="Increase quantity">+</button>
          </div>
          <span style="font-size:12.5px;color:var(--cream-muted);">Use code <strong style="color:var(--cream);">ZAIKORA10</strong> in cart for extra 10% off</span>
        </div>

        <div class="pdp-cta-row">
          ${inStock
            ? `<button type="button" class="btn-primary" id="pdpAddBtn">Add to Cart</button>`
            : `<button type="button" class="btn-secondary" id="pdpNotifyBtn">Notify Me When Back</button>`}
          <a href="https://wa.me/${Store.WHATSAPP_NUMBER}?text=${encodeURIComponent(waOrder)}" target="_blank" rel="noopener" class="btn-secondary">
            Order on WhatsApp
          </a>
        </div>

        <div class="spec-table">
          <div class="spec-row"><span>Origin</span><span>${product.origin}</span></div>
          <div class="spec-row"><span>Form</span><span>${product.form}</span></div>
          <div class="spec-row"><span>Shelf Life</span><span>${product.shelfLife}</span></div>
          <div class="spec-row"><span>Tasting Notes</span><span>${product.tastingNotes}</span></div>
          <div class="spec-row"><span>Storage</span><span>${product.storage}</span></div>
          <div class="spec-row"><span>FSSAI License</span><span>${Store.FSSAI_NUMBER} · ${Store.BUSINESS_ADDRESS}</span></div>
          <div class="spec-row"><span>Delivery</span><span>Free within 6 km · COD &amp; Prepaid (UPI)</span></div>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-pidx]').forEach((b) => {
      b.addEventListener('click', () => { packIdx = Number(b.dataset.pidx); render(); });
    });
    document.getElementById('qtyDec')?.addEventListener('click', () => {
      if (qty > 1) { qty--; render(); }
    });
    document.getElementById('qtyInc')?.addEventListener('click', () => {
      const cap = inStock ? Math.max(1, product.qty) : 1;
      if (qty < cap) { qty++; render(); }
      else showToast(`Only ${cap} packs available`);
    });
    document.getElementById('pdpAddBtn')?.addEventListener('click', (e) => {
      Store.addItemToCart(product, packIdx, qty);
      const flew = Store.flyPacketToCart(e.currentTarget, product.image, `${product.name.split(' ')[0]} · ${pricing.pack.label}`);
      setTimeout(() => cartUI.render(), flew ? 2100 : 0);
      showToast(`${qty} × ${product.name} (${pricing.pack.label}) added — Tap for Cart`, cartUI.open);
    });
    document.getElementById('pdpNotifyBtn')?.addEventListener('click', () => {
      const m = document.getElementById('notifyModal');
      const t = document.getElementById('notifyProdTitle');
      if (t) t.textContent = `Notify Me — ${product.name}`;
      if (m) { m.dataset.prodName = product.name; m.classList.add('is-open'); }
    });

    /* Dynamic meta description + Product JSON-LD for sharing/SEO */
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', `${product.name} — ₹${pricing.price} / ${pricing.pack.label}. ${product.shortDesc || product.description}`);
    let ld = document.getElementById('pdpJsonLd');
    if (!ld) { ld = document.createElement('script'); ld.id = 'pdpJsonLd'; ld.type = 'application/ld+json'; document.head.appendChild(ld); }
    ld.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      description: product.description,
      image: product.image,
      brand: { '@type': 'Brand', name: 'ZAIKORA' },
      offers: {
        '@type': 'Offer',
        priceCurrency: 'INR',
        price: pricing.price,
        availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      },
    });

    /* Related products (hide % OFF / MRP on sold-out items) */
    const related = Store.loadCatalog().filter((p) => p.id !== product.id).slice(0, 3);
    const rGrid = document.getElementById('relatedGrid');
    if (rGrid) {
      rGrid.innerHTML = related
        .map((r) => {
          const rp = Store.getPricing(r, 0);
          const rInStock = r.inStock && r.qty > 0;
          return `
            <article class="product-card">
              <a href="product.html?id=${encodeURIComponent(r.id)}" class="product-media">
                <img src="${r.image}" alt="${r.name}" loading="lazy" />
                ${!rInStock
                  ? `<div class="product-badges"><span class="badge-tag">Sold Out</span></div>`
                  : rp.hasDiscount ? `<div class="product-badges"><span></span><span class="badge-off">${rp.percentOff}% OFF</span></div>` : ''}
              </a>
              <div class="product-body">
                <a href="product.html?id=${encodeURIComponent(r.id)}" class="product-name">${r.name}</a>
                <div class="price-row">
                  <span class="price-sale">₹${rp.price}</span>
                  ${rInStock && rp.hasDiscount ? `<span class="price-mrp">₹${rp.mrp}</span>` : ''}
                  <span class="price-unit">/ ${rp.pack.label}</span>
                </div>
                <a href="product.html?id=${encodeURIComponent(r.id)}" class="btn-secondary" style="width:100%;padding:10px;">View Details</a>
              </div>
            </article>
          `;
        })
        .join('');
    }
  }

  /* Restock Notify Me Modal Wiring */
  const notifyModal = document.getElementById('notifyModal');
  document.getElementById('notifyCloseBtn')?.addEventListener('click', () => notifyModal?.classList.remove('is-open'));
  notifyModal?.addEventListener('click', (e) => { if (e.target === notifyModal) notifyModal.classList.remove('is-open'); });
  document.getElementById('notifyForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.currentTarget.querySelector('button[type="submit"]');
    const orig = btn.textContent;
    btn.disabled = true; btn.textContent = 'Saving...';
    const prod = notifyModal?.dataset.prodName || 'Product';
    const name = document.getElementById('notifyName').value.trim();
    const phone = Store.normalizePhone(document.getElementById('notifyPhone').value);
    if (phone.length !== 10) { btn.disabled = false; btn.textContent = orig; showToast('Enter a valid 10-digit phone number'); return; }
    const ok = await Store.sendWeb3FormAlert(`Restock Alert Request: ${prod}`, {
      product: prod, customer_name: name, customer_phone: `+91 ${phone}`,
    });
    btn.disabled = false; btn.textContent = orig;
    notifyModal?.classList.remove('is-open');
    e.currentTarget.reset();
    showToast(ok ? `We'll notify you when ${prod} is back in stock!` : 'Alert saved — please ping WhatsApp if urgent');
  });

  window.addEventListener('zaikora:catalog-updated', render);
  window.addEventListener('storage', (e) => {
    if (e.key === 'zaikora_catalog_v4') render();
    if (e.key === 'zaikora_cart_v2') cartUI.render();
  });

  render();
})();
