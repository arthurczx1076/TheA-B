// Complementos do site (carrega depois do script.js):
//  1) Linha do tempo: posição calculada pelo layout (não pelo getBoundingClientRect animado),
//     refeita em scroll, resize, zoom, troca de fonte e carregamento de imagens.
//  2) Capa: fotos escolhidas pelas pessoas da conta, em 6 layouts (mosaico, grade, destaque, colunas, polaroids, faixa).
(function () {
  'use strict';

  const cloud = window.THA_CONFIG?.cloud !== false && location.protocol !== 'file:';
  const throttle = fn => { let q = 0; return () => { if (q) return; q = requestAnimationFrame(() => { q = 0; fn(); }); }; };
  const getUser = () => { try { return JSON.parse(localStorage.getItem('tha-cloud-user') || 'null'); } catch { return null; } };

  /* ============================ 1. Linha do tempo ============================ */
  // offsetLeft/offsetTop ignoram transform (animações de entrada), ao contrário de getBoundingClientRect
  function offset(el, root) {
    let x = 0, y = 0;
    while (el && el !== root) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent; }
    return el === root ? { x, y } : null;
  }

  window.thaTimeline = function () {
    const tl = document.querySelector('.timeline');
    if (!tl) return;
    const points = [];
    for (const row of tl.querySelectorAll('.timeline-row')) {
      const dot = row.querySelector('.timeline-dot');
      const o = dot && offset(dot, tl);
      if (o) points.push({ row, x: o.x + dot.offsetWidth / 2, y: o.y + dot.offsetHeight / 2 });
    }
    if (!points.length) return;
    const top = points[0].y;
    const full = Math.max(0, points[points.length - 1].y - top);
    // a linha acende até 55% da altura da tela, onde o olhar costuma estar
    const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
    const anchor = atEnd ? Infinity : window.innerHeight * 0.55 - tl.getBoundingClientRect().top;
    const lit = Math.max(0, Math.min(full, anchor - top));
    const s = tl.style;
    s.setProperty('--linex', points[0].x + 'px');
    s.setProperty('--linetop', top + 'px');
    s.setProperty('--linefull', full + 'px');
    s.setProperty('--lineh', lit + 'px');
    for (const p of points) p.row.classList.toggle('passed', p.y <= anchor);
  };

  const runTimeline = throttle(() => window.thaTimeline());
  addEventListener('scroll', runTimeline, { passive: true });
  addEventListener('resize', runTimeline);
  addEventListener('orientationchange', runTimeline);
  window.visualViewport?.addEventListener('resize', runTimeline);
  document.addEventListener('load', runTimeline, true); // imagens que terminam de carregar mudam a altura
  document.fonts?.ready.then(runTimeline);
  if ('ResizeObserver' in window) new ResizeObserver(runTimeline).observe(document.documentElement);

  /* ================================ 2. Capa ================================= */
  const DEFAULT = ['./images/hero.jpg', './images/lake.jpg', './images/coast.jpg', './images/sunset.jpg', './images/flowers.jpg'];
  const LAYOUTS = { mosaic: 'Mosaico', grid: 'Grade', feature: 'Destaque', columns: 'Colunas', polaroid: 'Polaroids', strip: 'Faixa' };
  const MAX = 12;
  const cacheKey = () => 'tha-cover:' + (getUser()?.id || 'anon');
  const bad = new Set(); // fotos que não carregaram (apagadas)

  const readCache = () => { try { return JSON.parse(localStorage.getItem(cacheKey()) || 'null'); } catch { return null; } };
  let key = cacheKey();
  let state = readCache() || { items: null, layout: 'mosaic' };
  let fetchedOnce = false;

  const src = r => (/^images\//.test(r) ? './' + r : r);
  const list = () => ((state.items && state.items.length ? state.items : DEFAULT).filter(r => !bad.has(r))).slice(0, MAX);

  // preenche a capa sem buracos quando há muitas fotos
  function arrange(box, layout, n) {
    box.style.cssText = '';
    const tiles = box.children;
    if (layout === 'feature' && n > 2) {
      const rest = n - 1, rows = rest > 6 ? 3 : 2, cols = Math.ceil(rest / rows);
      box.style.gridTemplateColumns = `${cols > 2 ? cols : 2}fr repeat(${cols}, minmax(0,1fr))`;
      box.style.gridTemplateRows = `repeat(${rows}, minmax(0,1fr))`;
      tiles[0].style.gridArea = `1 / 1 / ${rows + 1} / 2`;
      tiles[n - 1].style.gridColumnEnd = `span ${rows * cols - rest + 1}`;
    } else if (layout === 'mosaic' && n > 6) {
      const big = n > 9 ? [0, 5] : [0];
      const wide = { 7: [1, 2], 8: [1], 10: [1, 2], 11: [1] }[n] || [];
      big.forEach(i => { tiles[i].style.gridArea = 'span 2 / span 2'; });
      wide.forEach(i => { tiles[i].style.gridArea = 'span 1 / span 2'; });
    } else if (layout === 'polaroid' && n > 6) {
      box.style.gridTemplateColumns = `repeat(${Math.ceil(n / 2)}, auto)`;
    }
  }

  function renderHero() {
    const hero = document.querySelector('.hero');
    if (!hero) return;
    const items = list();
    const layout = LAYOUTS[state.layout] ? state.layout : 'mosaic';
    const sig = layout + '|' + items.join('|');
    let box = hero.querySelector(':scope > .hero-collage');
    if (!box || box.dataset.sig !== sig) {
      if (!box) { box = document.createElement('div'); hero.insertBefore(box, hero.firstChild); }
      box.dataset.sig = sig;
      box.className = `hero-collage hc-${layout} hc-n${items.length}`;
      box.setAttribute('role', 'img');
      box.setAttribute('aria-label', 'Fotos escolhidas por nós');
      box.replaceChildren(...items.map((ref, i) => {
        const fig = document.createElement('figure');
        fig.className = 'hc-tile hc-' + (i + 1);
        const im = new Image();
        im.alt = ''; im.decoding = 'async';
        if (i === 0) im.fetchPriority = 'high'; else im.loading = 'lazy';
        im.addEventListener('error', () => { bad.add(ref); renderHero(); });
        im.src = src(ref);
        fig.append(im);
        return fig;
      }));
      arrange(box, layout, items.length);
    }
    if (cloud && !hero.querySelector(':scope > .hero-edit')) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'hero-edit'; b.textContent = 'Editar capa';
      b.addEventListener('click', openPicker);
      hero.append(b);
    }
  }

  async function loadCover() {
    if (!cloud || !getUser()) return;
    try {
      const r = await fetch('/api/cover', { credentials: 'same-origin' });
      if (!r.ok) return;
      const d = await r.json();
      const next = { items: d.items, layout: d.layout || 'mosaic' };
      if (JSON.stringify(next) !== JSON.stringify(state)) {
        state = next;
        localStorage.setItem(cacheKey(), JSON.stringify(state));
        renderHero();
      }
    } catch { /* sem internet: segue com a capa guardada */ }
  }

  /* ---------------------------- escolher as fotos ---------------------------- */
  async function openPicker() {
    const dlg = document.createElement('dialog');
    dlg.className = 'memory-dialog cover-dialog';
    dlg.setAttribute('aria-label', 'Escolher fotos da capa');
    let layout = LAYOUTS[state.layout] ? state.layout : 'mosaic';
    let chosen = (state.items || []).slice(0, MAX);

    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const inner = el('div', 'modal-inner');
    const head = el('header', 'modal-header');
    const title = el('div');
    title.append(el('span', 'eyebrow', 'CAPA DO SITE'), el('h2', null, 'Escolher fotos da capa'));
    const close = el('button', 'icon-button', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Fechar');
    head.append(title, close);

    const hint = el('p', 'cv-hint', `Toque nas fotos na ordem que quiser (até ${MAX}). A primeira ganha mais destaque.`);
    const layouts = el('div', 'cv-layouts'); layouts.setAttribute('role', 'radiogroup');
    const grid = el('div', 'cv-grid');
    grid.append(el('p', 'cv-empty', 'Carregando suas fotos…'));
    const err = el('p', 'error'); err.hidden = true; err.setAttribute('role', 'alert');
    const actions = el('div', 'modal-actions');
    const count = el('span', 'cv-count');
    const cancel = el('button', 'secondary-button', 'Cancelar'); cancel.type = 'button';
    const save = el('button', 'primary-button', 'Salvar capa'); save.type = 'button';
    actions.append(count, cancel, save);
    inner.append(head, hint, layouts, grid, err, actions);
    dlg.append(inner);
    document.body.append(dlg);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const done = () => { document.body.style.overflow = prevOverflow; dlg.close?.(); dlg.remove(); };
    dlg.addEventListener('cancel', e => { e.preventDefault(); done(); });
    dlg.addEventListener('click', e => { if (e.target === dlg) done(); });
    close.addEventListener('click', done); cancel.addEventListener('click', done);

    for (const [key, label] of Object.entries(LAYOUTS)) {
      const b = el('button', key === layout ? 'on' : '', label); b.type = 'button'; b.dataset.k = key;
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(key === layout));
      b.addEventListener('click', () => {
        layout = key;
        layouts.querySelectorAll('button').forEach(x => { const on = x.dataset.k === key; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
      });
      layouts.append(b);
    }

    const refresh = () => {
      grid.querySelectorAll('.cv-item').forEach(b => {
        const i = chosen.indexOf(b.dataset.ref);
        b.classList.toggle('on', i >= 0);
        b.setAttribute('aria-pressed', String(i >= 0));
        b.querySelector('.cv-num')?.remove();
        if (i >= 0) b.append(el('span', 'cv-num', String(i + 1)));
      });
      count.textContent = `${chosen.length} de ${MAX} escolhidas`;
    };

    dlg.showModal();

    // fotos disponíveis = todas as fotos das memórias da conta
    let photos = [];
    try {
      const r = await fetch('/api/memories', { credentials: 'same-origin' });
      const d = r.ok ? await r.json() : null;
      const seen = new Set();
      for (const m of d?.data?.memorias || []) for (const ref of m.imagens || []) if (!seen.has(ref)) { seen.add(ref); photos.push({ ref, title: m.titulo || '' }); }
    } catch { /* ignora */ }
    grid.replaceChildren();
    const usable = photos.length ? photos : DEFAULT.map(r => ({ ref: r.replace(/^\.\//, ''), title: 'Foto de exemplo' }));
    if (!photos.length) grid.append(el('p', 'cv-empty', 'Você ainda não tem fotos nas memórias. Adicione uma memória com fotos e volte aqui — por enquanto, estas são as fotos de exemplo.'));
    for (const p of usable) {
      const b = el('button', 'cv-item'); b.type = 'button'; b.dataset.ref = p.ref; b.title = p.title; b.setAttribute('aria-label', p.title || 'Foto');
      const im = new Image(); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.src = src(p.ref);
      b.append(im);
      b.addEventListener('click', () => {
        const i = chosen.indexOf(p.ref);
        if (i >= 0) chosen.splice(i, 1);
        else if (chosen.length < MAX) chosen.push(p.ref);
        else { err.textContent = `Escolha até ${MAX} fotos.`; err.hidden = false; return; }
        err.hidden = true; refresh();
      });
      grid.append(b);
    }
    chosen = chosen.filter(r => usable.some(p => p.ref === r));
    refresh();

    save.addEventListener('click', async () => {
      save.disabled = true; err.hidden = true;
      try {
        const r = await fetch('/api/cover', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: chosen, layout }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'Não foi possível salvar a capa.');
        state = { items: d.items, layout: d.layout };
        bad.clear();
        localStorage.setItem(cacheKey(), JSON.stringify(state));
        renderHero();
        done();
      } catch (e) { err.textContent = e.message; err.hidden = false; save.disabled = false; }
    });
  }

  /* ===================== 4. Tela de login com painel de fotos ===================== */
  const LOGIN_PHOTOS = [['coast', 'sunset', 'lake', 'picnic'], ['hero', 'flowers', 'sea', 'coast'], ['picnic', 'lake', 'sunset', 'sea']];
  function ensureLockArt() {
    const scr = document.querySelector('.lock-screen');
    if (!scr || !scr.querySelector(':scope > .lock-card') || scr.querySelector(':scope > .lock-art')) return;
    const art = document.createElement('div');
    art.className = 'lock-art'; art.setAttribute('aria-hidden', 'true');
    const cols = document.createElement('div'); cols.className = 'la-cols';
    LOGIN_PHOTOS.forEach((names, c) => {
      const col = document.createElement('div'); col.className = 'la-col';
      for (const name of [...names, ...names]) { // lista repetida: a rolagem parece infinita
        const im = new Image(); im.alt = ''; im.decoding = 'async'; im.src = `./images/login/${name}.jpg`;
        if (c === 0 && col.children.length < 2) im.fetchPriority = 'high';
        col.append(im);
      }
      cols.append(col);
    });
    const shade = document.createElement('div'); shade.className = 'la-shade';
    const copy = document.createElement('div'); copy.className = 'la-copy';
    const k = document.createElement('span'); k.className = 'la-kicker'; k.textContent = 'THE HISTORY A&B';
    const p = document.createElement('p'); p.textContent = 'Um cantinho só nosso, para guardar cada momento.';
    copy.append(k, p, document.createElement('i'));
    art.append(cols, shade, copy);
    scr.insertBefore(art, scr.firstChild);
  }

  /* ======================= 3. Compartilhar com outra conta ======================= */
  const ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';

  function ensureShareButton() {
    if (!cloud) return;
    const bottom = document.querySelector('.sidebar-bottom');
    if (!bottom || bottom.querySelector('.share-button')) return;
    const anchor = bottom.querySelector('.data-button');
    if (!anchor) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'data-button share-button'; b.setAttribute('aria-label', 'Compartilhar com outra conta');
    b.innerHTML = ICON + '<span>Compartilhar</span>';
    b.addEventListener('click', openShare);
    anchor.before(b);
  }

  async function api(action, extra) {
    const r = await fetch('/api/space', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...extra }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.error || 'Não foi possível concluir.'); e.needsConfirm = !!d.needsConfirm; throw e; }
    return d;
  }
  // a conta mudou de "dono das memórias": recarrega para o site buscar tudo de novo neste aparelho
  const reloadFresh = () => { try { localStorage.removeItem('tha-cloud-user'); } catch { /* ok */ } setTimeout(() => location.reload(), 900); };
  const fmtCode = c => c.slice(0, 4) + '-' + c.slice(4);
  const fmtWhen = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  async function openShare() {
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const dlg = el('dialog', 'memory-dialog data-dialog share-dialog'); dlg.setAttribute('aria-label', 'Compartilhar memórias');
    const inner = el('div', 'modal-inner'); dlg.append(inner);
    const prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const done = () => { document.body.style.overflow = prevOverflow; dlg.close?.(); dlg.remove(); };
    dlg.addEventListener('cancel', e => { e.preventDefault(); done(); });
    dlg.addEventListener('click', e => { if (e.target === dlg) done(); });
    document.body.append(dlg); dlg.showModal();

    const header = () => {
      const h = el('header', 'modal-header'); const t = el('div');
      t.append(el('span', 'eyebrow', 'NOSSAS MEMÓRIAS'), el('h2', null, 'Compartilhar'));
      const x = el('button', 'icon-button', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Fechar'); x.addEventListener('click', done);
      h.append(t, x); return h;
    };
    const section = (title, ...kids) => { const s = el('section', 'data-section'); s.append(el('h3', null, title), ...kids); return s; };
    const btn = (label, cls, fn) => { const b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', async () => { b.disabled = true; try { await fn(b); } finally { b.disabled = false; } }); return b; };
    const msg = el('p', 'error'); msg.hidden = true; msg.setAttribute('role', 'alert');
    const ok = el('p', 'data-status'); ok.hidden = true; ok.setAttribute('role', 'status');
    const showErr = e => { ok.hidden = true; msg.textContent = e.message; msg.hidden = false; };

    async function draw() {
      inner.replaceChildren(header(), el('p', 'data-status', 'Carregando…'));
      let st;
      try { const r = await fetch('/api/space', { credentials: 'same-origin' }); st = await r.json(); if (!r.ok) throw new Error(st.error || 'Erro'); }
      catch (e) { inner.replaceChildren(header(), Object.assign(el('p', 'error'), { textContent: e.message || 'Não foi possível carregar.' })); return; }
      msg.hidden = true; ok.hidden = true;
      const parts = [header()];

      if (st.role === 'solo') {
        const codeBox = el('div', 'share-code-box');
        const showCode = (code, expiresAt) => {
          codeBox.replaceChildren(el('div', 'share-code', fmtCode(code)), el('p', 'share-when', 'Vale até ' + fmtWhen(expiresAt) + ' e só pode ser usado uma vez.'));
          const row = el('div', 'data-actions');
          row.append(btn('Copiar código', 'secondary-button', async b => { try { await navigator.clipboard.writeText(fmtCode(code)); b.textContent = 'Copiado ✓'; } catch { b.textContent = 'Selecione e copie o código'; } }),
                     btn('Gerar outro código', 'secondary-button', async () => { try { const d = await api('invite'); showCode(d.code, d.expiresAt); } catch (e) { showErr(e); } }));
          codeBox.append(row);
        };
        const actions = el('div', 'data-actions');
        if (st.invite) showCode(st.invite.code, st.invite.expiresAt);
        else actions.append(btn('Gerar código de convite', 'primary-button', async () => { try { const d = await api('invite'); actions.remove(); showCode(d.code, d.expiresAt); } catch (e) { showErr(e); } }));
        parts.push(section('Convidar a outra pessoa',
          el('p', null, 'Gere um código e envie para ela. Ela cria a conta dela, entra no site, abre “Compartilhar” e digita o código. Depois disso as duas contas veem as mesmas memórias, fotos, vídeos e a mesma capa — cada uma com seu próprio e-mail e senha. Só cabem duas pessoas.'),
          codeBox, actions));

        const input = el('input'); input.type = 'text'; input.maxLength = 12; input.placeholder = 'ABCD-EFGH'; input.autocomplete = 'off'; input.setAttribute('aria-label', 'Código de convite'); input.className = 'share-input';
        const kids = [el('p', null, 'Se a outra pessoa já te mandou um código, digite aqui para entrar nas memórias dela.'), input];
        let confirmBox = null;
        if (st.ownMemories > 0) {
          confirmBox = el('label', 'share-confirm'); const c = el('input'); c.type = 'checkbox'; confirmBox.append(c, ' Esta conta já tem ' + st.ownMemories + ' memória(s). Entendo que elas deixam de aparecer aqui.');
        }
        if (confirmBox) kids.push(confirmBox);
        kids.push(el('div', 'data-actions')); 
        kids[kids.length - 1].append(btn('Entrar nas memórias', 'primary-button', async () => {
          if (confirmBox && !confirmBox.querySelector('input').checked) return showErr(new Error('Marque a caixa para confirmar.'));
          try { await api('join', { code: input.value, confirm: !!confirmBox }); msg.hidden = true; ok.textContent = 'Pronto! Entrando nas memórias…'; ok.hidden = false; reloadFresh(); } catch (e) { showErr(e); }
        }));
        parts.push(section('Tenho um código', ...kids));
      } else if (st.role === 'host') {
        const other = st.members.find(m => !m.you)?.name || 'a outra pessoa';
        parts.push(section('Compartilhando com ' + other,
          el('p', null, 'Vocês dois veem e editam as mesmas memórias. Se uma pessoa adiciona algo, a outra recebe ao abrir o site ou voltar para a aba. Se vocês editarem a mesma memória ao mesmo tempo, vale a última que for salva.'),
          (() => { const a = el('div', 'data-actions'); let armed = false;
            a.append(btn('Parar de compartilhar', 'secondary-button', async b => {
              if (!armed) { armed = true; b.textContent = 'Toque de novo para confirmar'; return; }
              try { await api('unshare'); draw(); } catch (e) { showErr(e); }
            })); return a; })(),
          el('p', 'data-note', 'Ao parar, ' + other + ' volta para uma conta vazia. As memórias continuam com você.')));
      } else {
        parts.push(section('Memórias de ' + (st.hostName || 'outra pessoa'),
          el('p', null, 'Você está vendo e editando as memórias de ' + (st.hostName || 'outra pessoa') + '. Elas são das duas contas ao mesmo tempo.'),
          (() => { const a = el('div', 'data-actions'); let armed = false;
            a.append(btn('Sair do compartilhamento', 'secondary-button', async b => {
              if (!armed) { armed = true; b.textContent = 'Toque de novo para confirmar'; return; }
              try { await api('leave'); ok.textContent = 'Pronto! Voltando para a sua conta…'; ok.hidden = false; reloadFresh(); } catch (e) { showErr(e); }
            })); return a; })(),
          el('p', 'data-note', 'Ao sair, você volta para a sua própria conta (vazia). As memórias continuam com ' + (st.hostName || 'a outra pessoa') + '.')));
      }
      parts.push(msg, ok);
      inner.replaceChildren(...parts);
    }
    draw();
  }

  /* ============================ 5. App instalável (PWA) ============================ */
  if ('serviceWorker' in navigator && window.isSecureContext) {
    addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const DISMISS_KEY = 'tha-install-dismissed';
  const DISMISS_MS = 14 * 24 * 3600 * 1000;
  let deferredPrompt = null, appSeenAt = 0;
  const canInstall = () => !standalone() && (!!deferredPrompt || isIOS);
  const dismissed = () => { try { return Date.now() - Number(localStorage.getItem(DISMISS_KEY) || 0) < DISMISS_MS; } catch { return false; } };
  const SHARE_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 8 5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
  const DL_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>';

  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; sync(); });
  addEventListener('appinstalled', () => { deferredPrompt = null; document.querySelector('.install-banner')?.remove(); document.querySelector('.install-button')?.remove(); });

  async function startInstall() {
    if (deferredPrompt) {
      const ev = deferredPrompt; deferredPrompt = null;
      try { ev.prompt(); await ev.userChoice; } catch { /* ok */ }
      document.querySelector('.install-banner')?.remove(); document.querySelector('.install-button')?.remove();
    } else if (isIOS) showBanner(true);
  }

  function showBanner(force) {
    if (document.querySelector('.install-banner') || !canInstall()) return;
    if (!force && dismissed()) return;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const box = el('aside', 'install-banner'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Instalar o app');
    const ico = new Image(); ico.src = '/icons/icon-192.png'; ico.alt = ''; ico.className = 'ib-icon';
    const txt = el('div', 'ib-text');
    const useIosSteps = !deferredPrompt && isIOS;
    txt.append(el('b', null, 'Instale o app A&B'));
    if (useIosSteps) {
      const sp = el('span'); sp.append('Toque em Compartilhar ');
      const i = el('i', 'ib-share'); i.innerHTML = SHARE_ICON; sp.append(i, ' e depois em “Adicionar à Tela de Início”.');
      txt.append(sp);
    } else txt.append(el('span', null, 'Abra direto da tela inicial, em tela cheia.'));
    const actions = el('div', 'ib-actions');
    const close = () => { box.remove(); try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* ok */ } };
    if (!useIosSteps) { const ok = el('button', 'primary-button', 'Instalar'); ok.type = 'button'; ok.addEventListener('click', startInstall); actions.append(ok); }
    const no = el('button', 'ib-x', useIosSteps ? 'Entendi' : 'Agora não'); no.type = 'button'; no.addEventListener('click', close); actions.append(no);
    box.append(ico, txt, actions);
    document.body.append(box);
  }

  function ensureInstallUi() {
    const shell = document.querySelector('.app-shell');
    if (!shell || !canInstall()) return;
    if (!appSeenAt) { appSeenAt = Date.now(); setTimeout(() => showBanner(false), 6000); }
    const bottom = document.querySelector('.sidebar-bottom');
    if (bottom && !bottom.querySelector('.install-button')) {
      const a = bottom.querySelector('.share-button') || bottom.querySelector('.data-button');
      if (!a) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'data-button install-button'; b.innerHTML = DL_ICON + '<span>Instalar app</span>';
      b.addEventListener('click', startInstall);
      a.before(b);
    }
  }

  /* ------------------------ acompanha o React redesenhando ------------------------ */
  const sync = throttle(() => {
    if (cacheKey() !== key) { key = cacheKey(); state = readCache() || { items: null, layout: 'mosaic' }; fetchedOnce = false; bad.clear(); }
    renderHero();
    ensureShareButton();
    ensureLockArt();
    ensureInstallUi();
    if (!fetchedOnce && document.querySelector('.hero')) { fetchedOnce = true; loadCover(); }
    window.thaTimeline();
  });
  const start = () => {
    const root = document.getElementById('root');
    if (!root) return;
    new MutationObserver(sync).observe(root, { childList: true, subtree: true });
    sync();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') loadCover(); });
})();
