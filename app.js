/* ==========================================================================
   ZAIKORA — 5-Video Scroll-Scrubbed + 3D Choreography Homepage Controller
   • Hero (#hero): Spices & dry fruits swirling (44 WebP frames, eager load)
   • Band 2 (#brassMoment): Spices settling into brass box (44 WebP, lazy)
   • Band 3 (#dryfruitsMoment): Dry fruits falling into box (44 WebP, lazy)
   • Band 4 (#giftMoment): Light sweeping across jars hamper (44 WebP, lazy)
   • Finale (#finaleMoment): Masala dust explosion (90 WebP, lazy)
   ========================================================================== */

(() => {
  'use strict';

  const Store = window.ZaikoraStore;
  const esc = (s) => (Store.esc ? Store.esc(s) : String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const IS_TOUCH = window.matchMedia('(hover: none), (pointer: coarse)').matches;

  const GALLERY_DATA = [
    { src: 'assets/craft-mortar.webp', title: 'Whole Turmeric & Cumin' },
    { src: 'assets/gallery-dryfruits.webp', title: 'Dry Fruits Selection' },
    { src: 'assets/pouch-opening.webp', title: 'Sealed Spice Pouch' },
  ];

  const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  };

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

  /* Mobile Menu */
  const navMenuBtn = document.getElementById('navMenuBtn');
  const mobileDrawer = document.getElementById('mobileDrawer');
  navMenuBtn?.addEventListener('click', () => {
    const open = mobileDrawer.classList.toggle('is-open');
    navMenuBtn.classList.toggle('is-open', open);
    navMenuBtn.setAttribute('aria-expanded', String(open));
    mobileDrawer.setAttribute('aria-hidden', String(!open));
  });
  mobileDrawer?.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', () => {
      mobileDrawer.classList.remove('is-open');
      navMenuBtn.classList.remove('is-open');
    });
  });

  /* ==========================================================================
     REUSABLE SCROLL-SCRUBBED WEBP SEQUENCE MANAGER (5 UNIQUE VIDEOS)
     ========================================================================== */
  function createScrubBand({ sectionId, canvasId, frameCount, pathFn, eager = false, sticky = false, alpha = false, fit = 'cover' }) {
    const section = document.getElementById(sectionId);
    const canvas = document.getElementById(canvasId);
    if (!section || !canvas) return null;
    const ctx = canvas.getContext('2d', { alpha });
    const frames = new Array(frameCount);
    let lastDrawn = -1;
    let started = false;
    let targetProgress = 0;
    let curProgress = 0;

    function size() {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, IS_TOUCH ? 1.5 : 2);
      const nw = Math.round(r.width * dpr);
      const nh = Math.round(r.height * dpr);
      if (canvas.width !== nw || canvas.height !== nh) {
        canvas.width = nw;
        canvas.height = nh;
        lastDrawn = -1;
      }
      const n = nearest(Math.max(0, Math.round(curProgress * (frameCount - 1))));
      if (n >= 0) drawFrame(frames[n]);
    }

    function drawFrame(img) {
      if (!img || !img.complete || !img.naturalWidth) return;
      if (!canvas.width || !canvas.height) {
        const r = canvas.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const dpr = Math.min(window.devicePixelRatio || 1, IS_TOUCH ? 1.5 : 2);
        canvas.width = Math.round(r.width * dpr);
        canvas.height = Math.round(r.height * dpr);
      }
      const cw = canvas.width;
      const ch = canvas.height;
      const scale = fit === 'contain'
        ? Math.min(cw / img.naturalWidth, ch / img.naturalHeight) * 1.02
        : Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      if (alpha) {
        ctx.clearRect(0, 0, cw, ch);
      } else {
        ctx.fillStyle = '#0D0204';
        ctx.fillRect(0, 0, cw, ch);
      }
      ctx.drawImage(img, (cw - dw) * 0.5, (ch - dh) * 0.5, dw, dh);
    }

    function nearest(idx) {
      if (frames[idx]?.complete && frames[idx]?.naturalWidth) return idx;
      for (let d = 1; d < frameCount; d++) {
        if (idx - d >= 0 && frames[idx - d]?.complete && frames[idx - d]?.naturalWidth) return idx - d;
        if (idx + d < frameCount && frames[idx + d]?.complete && frames[idx + d]?.naturalWidth) return idx + d;
      }
      return -1;
    }

    function startLoad() {
      if (started) return;
      started = true;
      const anchors = [0, Math.floor(frameCount * 0.25), Math.floor(frameCount * 0.5), Math.floor(frameCount * 0.75), frameCount - 1];
      const order = [...new Set(anchors)];
      for (let i = 0; i < frameCount; i++) if (!order.includes(i)) order.push(i);
      order.forEach((idx) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = pathFn(idx + 1);
        img.onload = () => {
          frames[idx] = img;
          const desired = Math.round(clamp(curProgress) * (frameCount - 1));
          if (idx === 0 && lastDrawn < 0) {
            drawFrame(img);
            lastDrawn = 0;
          } else if (Math.abs(idx - desired) < Math.abs(lastDrawn - desired)) {
            drawFrame(img);
            lastDrawn = idx;
          }
        };
      });
    }

    size();
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => size()).observe(canvas);
    }
    if (eager || REDUCED_MOTION) startLoad();

    return {
      section,
      canvas,
      sticky,
      size,
      startLoad,
      scrub(progress, instant = false) {
        targetProgress = clamp(progress);
        if (instant || Math.abs(targetProgress - curProgress) < 0.002) {
          curProgress = targetProgress;
        } else {
          curProgress += (targetProgress - curProgress) * 0.45;
        }
        const fi = Math.round(clamp(curProgress) * (frameCount - 1));
        const n = nearest(fi);
        if (n >= 0 && n !== lastDrawn) {
          drawFrame(frames[n]);
          lastDrawn = n;
        }
        return !instant && Math.abs(targetProgress - curProgress) > 0.003;
      },
    };
  }

  const seqPath = (slug) => (i) => `assets/seq/${slug}/f_${String(i).padStart(3, '0')}.webp`;

  const bands = {
    hero: createScrubBand({ sectionId: 'hero', canvasId: 'heroScrubCanvas', frameCount: 44, pathFn: seqPath('swirl'), eager: true, sticky: true }),
    brass: createScrubBand({ sectionId: 'brassMoment', canvasId: 'brassCanvas', frameCount: 44, pathFn: seqPath('brass') }),
    dryfruits: createScrubBand({ sectionId: 'dryfruitsMoment', canvasId: 'dryfruitsCanvas', frameCount: 44, pathFn: seqPath('dryfruits') }),
    jars: createScrubBand({ sectionId: 'giftMoment', canvasId: 'jarsCanvas', frameCount: 44, pathFn: seqPath('jars') }),
    finale: createScrubBand({ sectionId: 'finaleMoment', canvasId: 'finaleCanvas', frameCount: 90, pathFn: (i) => `assets/frames/frame_${String(i).padStart(3, '0')}.webp` }),
  };

  // Lazy-load secondary video sequences as user approaches each section
  const lazyIO = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        Object.values(bands).forEach((b) => {
          if (b && b.section === entry.target) b.startLoad();
        });
        lazyIO.unobserve(entry.target);
      });
    },
    { rootMargin: '900px 0px 900px 0px' }
  );
  ['brass', 'dryfruits', 'jars', 'finale'].forEach((k) => {
    if (bands[k]) lazyIO.observe(bands[k].section);
  });

  let lastResizeW = window.innerWidth;
  window.addEventListener('resize', () => {
    const nw = window.innerWidth;
    if (IS_TOUCH && Math.abs(nw - lastResizeW) < 4) return;
    lastResizeW = nw;
    Object.values(bands).forEach((b) => b?.size());
  }, { passive: true });
  window.addEventListener('orientationchange', () => setTimeout(() => Object.values(bands).forEach((b) => b?.size()), 180));

  /* ==========================================================================
     UNIFIED 60FPS SCROLL CHOREOGRAPHY (VIDEO SCRUB + 3D PERSPECTIVE TILT)
     ========================================================================== */
  const scrollProgressFill = document.getElementById('scrollProgressFill');
  const siteNav = document.getElementById('siteNav');
  const heroContent = document.getElementById('heroContent');
  const brassFrame = document.getElementById('brassFrame');
  const storySection = document.getElementById('story');
  const storyFrame = document.getElementById('storyFrame');
  const storyImg = document.getElementById('storyParallaxImg');
  const dryfruitsFrame = document.getElementById('dryfruitsFrame');
  const jarsFrame = document.getElementById('jarsFrame');
  const craftSection = document.getElementById('craft');
  const craftStage = document.getElementById('craftStage');

  const tiltGrids = ['#productGrid', '#bundlesGrid', '.pillars-row', '.gallery-bento']
    .map((sel) => document.querySelector(sel))
    .filter(Boolean);
  tiltGrids.forEach((g) => g.classList.add('scroll-tilt-grid'));

  const navLinks = [...document.querySelectorAll('.nav-links a')];
  const tracked = ['collection', 'story', 'recipes', 'contact']
    .map((id) => ({ id, el: document.getElementById(id) }))
    .filter((s) => s.el);

  function bandProgress(el) {
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight || 1;
    return clamp((vh - r.top) / (vh + r.height));
  }

  const revealEls = [...document.querySelectorAll('.reveal')];
  let ticking = false;
  let lastSy = 0;
  function updateAll() {
    ticking = false;
    const sy = window.scrollY || window.pageYOffset;
    const vh = window.innerHeight || 1;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
    if (scrollProgressFill) scrollProgressFill.style.transform = `scaleX(${clamp(sy / maxScroll)})`;
    siteNav?.classList.toggle('is-scrolled', sy > 36);
    // Auto-hide header smoothly while scrolling down so it never blocks animations; show instantly on scroll up
    const menuOpen = mobileDrawer?.classList.contains('is-open');
    if (siteNav && !menuOpen) {
      if (sy > 90 && sy > lastSy + 4) siteNav.classList.add('is-hidden');
      else if (sy < lastSy - 4 || sy <= 90) siteNav.classList.remove('is-hidden');
    }
    lastSy = sy;

    // Guarantee NO .reveal element stays invisible even on fast jump-scroll
    for (const el of revealEls) {
      if (!el.classList.contains('is-visible')) {
        const rr = el.getBoundingClientRect();
        if (rr.top < vh * 0.98) el.classList.add('is-visible');
      }
    }

    const mid = vh * 0.4;
    let activeId = '';
    for (const s of tracked) {
      const r = s.el.getBoundingClientRect();
      if (r.top <= mid && r.bottom >= mid * 0.4) activeId = s.id;
    }
    navLinks.forEach((a) => a.classList.toggle('is-active', activeId && a.getAttribute('href') === `#${activeId}`));

    let needsMore = false;

    // 1. Hero 44-frame instant 1-to-1 scroll-scrub (NO lag, NO autoplay — completes before scrolling off mobile!)
    if (bands.hero) {
      const hRect = bands.hero.section.getBoundingClientRect();
      const isDesktopPinned = window.innerWidth > 720;
      const hTravel = isDesktopPinned ? Math.max(1, hRect.height - vh) : Math.max(1, hRect.height * 0.55);
      const hp = clamp(-hRect.top / hTravel);
      bands.hero.scrub(hp, true);
      if (heroContent && !REDUCED_MOTION && isDesktopPinned) {
        heroContent.style.transform = `translate3d(0, ${(hp * -18).toFixed(1)}px, 0)`;
      } else if (heroContent) {
        heroContent.style.transform = '';
      }
    }

    // 2. Band 2: Brass Masala Box scrub + 3D tilt
    if (bands.brass) {
      const bp = bandProgress(bands.brass.section);
      if (bp > 0 && bp < 1) {
        if (bands.brass.scrub(clamp((bp - 0.1) / 0.8))) needsMore = true;
        if (!REDUCED_MOTION && brassFrame) {
          brassFrame.style.transform = `perspective(1100px) rotateY(${((bp - 0.5) * -14).toFixed(2)}deg) rotateX(${((0.5 - bp) * 6).toFixed(2)}deg)`;
        }
      }
    }

    // 3. Band 3: Dry Fruits Falling into Box scrub + 3D tilt
    if (bands.dryfruits) {
      const dp = bandProgress(bands.dryfruits.section);
      if (dp > 0 && dp < 1) {
        if (bands.dryfruits.scrub(clamp((dp - 0.1) / 0.8))) needsMore = true;
        if (!REDUCED_MOTION && dryfruitsFrame) {
          dryfruitsFrame.style.transform = `perspective(1100px) rotateY(${((dp - 0.5) * 14).toFixed(2)}deg) rotateX(${((0.5 - dp) * 6).toFixed(2)}deg)`;
        }
      }
    }

    // 4. Band 4: Light sweeping across Gifting Jars scrub + 3D tilt
    if (bands.jars) {
      const jp = bandProgress(bands.jars.section);
      if (jp > 0 && jp < 1) {
        if (bands.jars.scrub(clamp((jp - 0.1) / 0.8))) needsMore = true;
        if (!REDUCED_MOTION && jarsFrame) {
          jarsFrame.style.transform = `perspective(1100px) rotateY(${((jp - 0.5) * -14).toFixed(2)}deg) rotateX(${((0.5 - jp) * 6).toFixed(2)}deg)`;
        }
      }
    }

    // 5. Finale Band: Masala dust scrub across full visible band
    if (bands.finale) {
      const fp = bandProgress(bands.finale.section);
      if (fp > 0 && fp < 1) {
        if (bands.finale.scrub(clamp((fp - 0.08) / 0.84))) needsMore = true;
      }
    }

    if (needsMore && !ticking) {
      ticking = true;
      requestAnimationFrame(updateAll);
    }

    if (REDUCED_MOTION) return;

    // 6. 3D perspective unfold on grids
    const maxTiltX = IS_TOUCH ? 9 : 16;
    const maxShiftY = IS_TOUCH ? 22 : 38;
    for (const grid of tiltGrids) {
      const r = grid.getBoundingClientRect();
      if (r.bottom < -120 || r.top > vh + 160) continue;
      const k = clamp((r.top - vh * 0.36) / (vh * 0.64));
      if (k > 0.002) {
        grid.style.transform = `perspective(1200px) rotateX(${(k * maxTiltX).toFixed(2)}deg) translate3d(0, ${(k * maxShiftY).toFixed(1)}px, 0) scale(${(1 - k * 0.04).toFixed(4)})`;
        grid.style.opacity = (1 - k * 0.22).toFixed(3);
      } else {
        grid.style.transform = '';
        grid.style.opacity = '';
      }
    }

    // 7. Story & Craft 3D parallax
    if (storyImg && storySection) {
      const sp = bandProgress(storySection);
      if (sp > 0 && sp < 1) {
        storyImg.style.transform = `scale(1.08) translate3d(0, ${((sp - 0.5) * 32).toFixed(1)}px, 0)`;
        if (storyFrame) storyFrame.style.transform = `perspective(1100px) rotateY(${((sp - 0.5) * 10).toFixed(2)}deg) rotateX(${((0.5 - sp) * 6).toFixed(2)}deg)`;
      }
    }
    if (craftStage && craftSection) {
      const cp = bandProgress(craftSection);
      if (cp > 0 && cp < 1) {
        craftStage.style.transform = `perspective(1100px) rotateY(${((cp - 0.5) * -9).toFixed(2)}deg) rotateX(${((0.5 - cp) * 5).toFixed(2)}deg)`;
      }
    }
  }

  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(updateAll); }
  }, { passive: true });
  updateAll();

  /* Live Catalog synced with admin.html */
  const filterRow = document.getElementById('filterRow');
  const productGrid = document.getElementById('productGrid');
  const catalogSearch = document.getElementById('catalogSearch');
  const selectedPacks = {};
  let activeFilter = 'All';

  catalogSearch?.addEventListener('input', () => renderCatalog());

  function renderFilters(list) {
    if (!filterRow) return;
    const cats = [...new Set(list.map((p) => p.category))];
    const filters = ['All', 'In Stock', ...cats];
    filterRow.innerHTML = filters
      .map((f) => `<button type="button" class="filter-pill ${f === activeFilter ? 'is-active' : ''}" data-filter="${f}">${f}</button>`)
      .join('');
    filterRow.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => { activeFilter = btn.dataset.filter; renderCatalog(); });
    });
  }

  function renderCatalog() {
    if (!productGrid) return;
    const all = Store.loadCatalog();
    renderFilters(all);
    const q = (catalogSearch?.value || '').trim().toLowerCase();
    const items = all.filter((p) => {
      const catOk = activeFilter === 'All' ? true : activeFilter === 'In Stock' ? (p.inStock && p.qty > 0) : p.category === activeFilter;
      const qOk = !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q) || p.origin.toLowerCase().includes(q) || p.shortDesc.toLowerCase().includes(q);
      return catOk && qOk;
    });
    if (!items.length) {
      productGrid.innerHTML = '<p class="section-lead">No products match this filter right now.</p>';
      return;
    }

    productGrid.innerHTML = items
      .map((item) => {
        const packIdx = selectedPacks[item.id] ?? 0;
        const pricing = Store.getPricing(item, packIdx);
        const inStock = item.inStock && item.qty > 0;
        const stockClass = !inStock ? 'is-out' : item.qty <= 10 ? 'is-low' : 'is-in';
        const stockLabel = !inStock ? 'Out of stock' : item.qty <= 10 ? `Only ${item.qty} left` : `In stock (${item.qty})`;
        return `
          <article class="product-card">
            <a href="product.html?id=${encodeURIComponent(item.id)}" class="product-media">
              <img src="${item.image}" alt="${item.name}" loading="lazy" decoding="async" />
              <div class="product-badges">
                ${item.badge ? `<span class="badge-tag">${item.badge}</span>` : '<span></span>'}
                ${inStock && pricing.hasDiscount ? `<span class="badge-off">${pricing.percentOff}% OFF</span>` : ''}
              </div>
            </a>
            <div class="product-body">
              <div class="product-meta-row">
                <span>${item.category}</span>
                <span class="stock-dot ${stockClass}">${stockLabel}</span>
              </div>
              <a href="product.html?id=${encodeURIComponent(item.id)}" class="product-name">${item.name}</a>
              <p class="product-desc">${item.shortDesc}</p>
              <div class="pack-selector" role="group" aria-label="Pack weight" style="grid-template-columns:repeat(${pricing.packs.length}, 1fr);">
                ${pricing.packs.map((pk, idx) => `<button type="button" class="pack-btn ${idx === packIdx ? 'is-active' : ''}" data-pid="${item.id}" data-pidx="${idx}">${pk.label}</button>`).join('')}
              </div>
              <div class="price-row">
                <span class="price-sale">₹${pricing.price}</span>
                ${inStock && pricing.hasDiscount ? `<span class="price-mrp">₹${pricing.mrp}</span>` : ''}
                <span class="price-unit">/ ${pricing.pack.label}</span>
              </div>
              <div class="product-actions">
                ${inStock ? `<button type="button" class="btn-primary" data-add-id="${item.id}">Add</button>` : `<button type="button" class="btn-secondary" data-notify-id="${item.id}">Notify Me</button>`}
                <a href="product.html?id=${encodeURIComponent(item.id)}" class="btn-ghost">View</a>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    productGrid.querySelectorAll('.pack-btn').forEach((btn) => {
      btn.addEventListener('click', () => { selectedPacks[btn.dataset.pid] = Number(btn.dataset.pidx); renderCatalog(); });
    });
    productGrid.querySelectorAll('[data-add-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prod = Store.getProductById(btn.dataset.addId);
        if (!prod) return;
        const pIdx = selectedPacks[prod.id] ?? 0;
        const { pack } = Store.getPricing(prod, pIdx);
        Store.addItemToCart(prod, pIdx, 1);
        const flew = Store.flyPacketToCart(btn, prod.image, `${prod.name.split(' ')[0]} · ${pack.label}`);
        setTimeout(() => cartUI.render(), flew && !REDUCED_MOTION ? 2100 : 0);
        showToast(`${prod.name} (${pack.label}) added — Tap to view Cart`, cartUI.open);
      });
    });

    productGrid.querySelectorAll('[data-notify-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prod = Store.getProductById(btn.dataset.notifyId);
        if (!prod) return;
        openNotifyModal(prod);
      });
    });
  }

  /* Restock Notify Me Modal (sends real Web3Forms alert) */
  let notifyProd = null;
  function openNotifyModal(prod) {
    notifyProd = prod;
    const modal = document.getElementById('notifyModal');
    const title = document.getElementById('notifyProdTitle');
    if (title) title.textContent = prod.name;
    modal?.classList.add('is-open');
  }
  document.getElementById('notifyCloseBtn')?.addEventListener('click', () => document.getElementById('notifyModal')?.classList.remove('is-open'));
  document.getElementById('notifyForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!notifyProd) return;
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    const ok = await Store.sendWeb3FormAlert(`Restock Alert Request: ${notifyProd.name}`, {
      product: notifyProd.name,
      customer_name: document.getElementById('notifyName').value,
      customer_phone: document.getElementById('notifyPhone').value,
    });
    btn.disabled = false;
    e.target.reset();
    document.getElementById('notifyModal')?.classList.remove('is-open');
    showToast(ok ? `We'll notify you when ${notifyProd.name} is back!` : 'Saved! Or message us on WhatsApp.');
  });

  /* Kitchen Pairings */
  const bundlesGrid = document.getElementById('bundlesGrid');
  function renderBundles() {
    if (!bundlesGrid) return;
    const cat = Store.loadCatalog();
    bundlesGrid.innerHTML = Store.KITCHEN_BUNDLES.map((b) => {
      const prods = b.productIds.map((id) => cat.find((p) => p.id === id)).filter(Boolean);
      const total = prods.reduce((s, p) => s + Store.getPricing(p, 0).price, 0);
      return `
        <article class="bundle-card">
          <img src="${b.image}" alt="${b.title}" loading="lazy" decoding="async" />
          <div class="bundle-body">
            <h3 class="bundle-title">${b.title}</h3>
            <p class="bundle-note">${b.note}</p>
            <div style="font-size:12px;color:var(--sand);">${prods.map((p) => p.name).join(' + ')}</div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:8px;">
              <strong style="font-size:1.25rem;">₹${total}</strong>
              <button type="button" class="btn-primary" data-bundle-id="${b.id}" style="padding:10px 14px;font-size:12px;">Add Pair</button>
            </div>
          </div>
        </article>
      `;
    }).join('');
    bundlesGrid.querySelectorAll('[data-bundle-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const b = Store.KITCHEN_BUNDLES.find((x) => x.id === btn.dataset.bundleId);
        if (!b) return;
        const catNow = Store.loadCatalog();
        let added = 0;
        b.productIds.forEach((id) => {
          const p = catNow.find((x) => x.id === id);
          if (p && p.inStock && p.qty > 0) { Store.addItemToCart(p, 0, 1); added++; }
        });
        if (!added) { showToast('Bundle items are currently out of stock'); return; }
        cartUI.render();
        showToast(`${b.title} added (${added} items) — Tap for Cart`, cartUI.open);
      });
    });
  }

  /* Craft Tabs */
  const craftSteps = [...document.querySelectorAll('.craft-step')];
  const craftImgs = [...document.querySelectorAll('.craft-img')];
  craftSteps.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.craft);
      craftSteps.forEach((s, i) => {
        s.classList.toggle('is-active', i === idx);
        s.setAttribute('aria-selected', String(i === idx));
      });
      craftImgs.forEach((img, i) => img.classList.toggle('is-active', i === idx));
    });
  });

  /* Gallery Lightbox (with Mobile Swipe Left/Right) */
  const lightbox = document.getElementById('lightbox');
  const lbImg = document.getElementById('lightboxImg');
  const lbTitle = document.getElementById('lightboxTitle');
  let lbIdx = 0;
  let lbSwipeX = 0;
  function openLB(i) {
    lbIdx = (i + GALLERY_DATA.length) % GALLERY_DATA.length;
    lbImg.src = GALLERY_DATA[lbIdx].src;
    lbImg.alt = GALLERY_DATA[lbIdx].title;
    lbTitle.textContent = GALLERY_DATA[lbIdx].title;
    lightbox.classList.add('is-open');
    document.body.style.overflow = 'hidden';
  }
  function closeLB() { lightbox.classList.remove('is-open'); document.body.style.overflow = ''; }
  document.querySelectorAll('[data-lightbox]').forEach((t) => t.addEventListener('click', () => openLB(Number(t.dataset.lightbox))));
  document.getElementById('lightboxClose')?.addEventListener('click', closeLB);
  document.getElementById('lightboxPrev')?.addEventListener('click', () => openLB(lbIdx - 1));
  document.getElementById('lightboxNext')?.addEventListener('click', () => openLB(lbIdx + 1));
  lightbox?.addEventListener('click', (e) => { if (e.target === lightbox) closeLB(); });
  lightbox?.addEventListener('touchstart', (e) => { lbSwipeX = e.touches[0]?.clientX || 0; }, { passive: true });
  lightbox?.addEventListener('touchend', (e) => {
    const dx = (e.changedTouches[0]?.clientX || 0) - lbSwipeX;
    if (Math.abs(dx) > 48) openLB(dx < 0 ? lbIdx + 1 : lbIdx - 1);
  }, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (!lightbox.classList.contains('is-open')) return;
    if (e.key === 'Escape') closeLB();
    if (e.key === 'ArrowLeft') openLB(lbIdx - 1);
    if (e.key === 'ArrowRight') openLB(lbIdx + 1);
  });

  /* Soft Reveals */
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); }
    }),
    { threshold: 0.08 }
  );
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

  /* Interactive 3D Tilt + Subtle Cream Sheen (Desktop Mouse + Mobile Tap/Drag!) */
  const TILT_SEL = '.product-card, .bundle-card, .pillar-card, .gallery-tile';
  function markTiltCards() {
    if (REDUCED_MOTION) return;
    document.querySelectorAll(TILT_SEL).forEach((el) => el.classList.add('tilt-3d'));
  }
  markTiltCards();
  [productGrid, bundlesGrid].forEach((g) => {
    if (g && !REDUCED_MOTION) new MutationObserver(markTiltCards).observe(g, { childList: true });
  });
  if (!REDUCED_MOTION) {
    let activeCard = null;
    let resetTimer = null;
    const applyTilt = (card, clientX, clientY, isTouch) => {
      const r = card.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const x = clamp((clientX - r.left) / r.width);
      const y = clamp((clientY - r.top) / r.height);
      const deg = isTouch ? 9 : 11;
      const lift = isTouch ? -3 : -5;
      card.style.setProperty('--tx', `${(x * 100).toFixed(1)}%`);
      card.style.setProperty('--ty', `${(y * 100).toFixed(1)}%`);
      card.classList.add('is-tilting');
      card.style.transform = `perspective(900px) rotateY(${((x - 0.5) * deg).toFixed(2)}deg) rotateX(${((0.5 - y) * deg).toFixed(2)}deg) translate3d(0, ${lift}px, 0) scale(${isTouch ? '0.985' : '1'})`;
    };
    const clearTilt = (card) => {
      if (!card) return;
      card.classList.remove('is-tilting');
      card.style.transform = '';
    };
    document.addEventListener('pointerdown', (e) => {
      const card = e.target.closest('.tilt-3d');
      if (!card) return;
      if (activeCard && activeCard !== card) clearTilt(activeCard);
      activeCard = card;
      clearTimeout(resetTimer);
      applyTilt(card, e.clientX, e.clientY, e.pointerType !== 'mouse');
    }, { passive: true });
    document.addEventListener('pointermove', (e) => {
      const card = e.target.closest('.tilt-3d');
      if (e.pointerType === 'mouse') {
        if (activeCard && activeCard !== card) { clearTilt(activeCard); activeCard = null; }
        if (!card) return;
        activeCard = card;
        applyTilt(card, e.clientX, e.clientY, false);
      } else if (activeCard) {
        applyTilt(activeCard, e.clientX, e.clientY, true);
      }
    }, { passive: true });
    const endTouch = () => {
      if (!activeCard) return;
      const c = activeCard;
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => { clearTilt(c); if (activeCard === c) activeCard = null; }, 160);
    };
    document.addEventListener('pointerup', endTouch, { passive: true });
    document.addEventListener('pointercancel', endTouch, { passive: true });
    document.addEventListener('pointerleave', () => { if (activeCard) { clearTilt(activeCard); activeCard = null; } });
  }

  /* Inquiry Form -> Web3Forms Email Alert */
  document.getElementById('inquiryForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('inqSubmitBtn');
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Sending...';
    const ok = await Store.sendWeb3FormAlert(
      `ZAIKORA Inquiry: ${document.getElementById('inqTopic').value}`,
      {
        customer_name: document.getElementById('inqName').value,
        customer_phone: document.getElementById('inqPhone').value,
        topic: document.getElementById('inqTopic').value,
        message: document.getElementById('inqMsg').value,
      }
    );
    btn.disabled = false;
    btn.textContent = orig;
    if (ok) { e.target.reset(); showToast('Message sent — our team will reply shortly!'); }
    else showToast('Could not send right now. Please WhatsApp us.');
  });

  /* Live Sync */
  window.addEventListener('zaikora:catalog-updated', () => { renderCatalog(); renderBundles(); });
  window.addEventListener('storage', (e) => {
    if (e.key === 'zaikora_catalog_v4') { renderCatalog(); renderBundles(); }
    if (e.key === 'zaikora_cart_v2') cartUI.render();
    if (e.key === 'zaikora_active_user_v2') Store.syncNavUser();
  });

  renderCatalog();
  renderBundles();
})();
