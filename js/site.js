(() => {
  const d = document;

  /* Retracting bar: slides away on the way down, back on the way up. */
  const bar = d.querySelector('[data-bar]');
  if (bar) {
    let lastY = window.scrollY;
    let ticking = false;
    const update = () => {
      const y = window.scrollY;
      const menuOpen = bar.querySelector('.bar__nav.is-open');
      if (y > lastY && y > 200 && !menuOpen && !bar.contains(d.activeElement)) bar.classList.add('is-retracted');
      else if (y < lastY) bar.classList.remove('is-retracted');
      lastY = y;
      ticking = false;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    bar.addEventListener('focusin', () => bar.classList.remove('is-retracted'));
  }

  /* Menu under 48rem. */
  const menuBtn = d.querySelector('.menu-btn');
  const menu = menuBtn && d.getElementById(menuBtn.getAttribute('aria-controls'));
  if (menuBtn && menu) {
    const setOpen = (open) => {
      menuBtn.setAttribute('aria-expanded', String(open));
      menu.classList.toggle('is-open', open);
    };
    menuBtn.addEventListener('click', () => setOpen(menuBtn.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
    d.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menu.classList.contains('is-open')) { setOpen(false); menuBtn.focus(); }
    });
  }

  /* The bundle box: says back what was picked. */
  const NAMES = { tv: 'TV', internet: 'internet', phone: 'phone', security: 'security' };
  const joinList = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
  d.querySelectorAll('[data-counter]').forEach((form) => {
    const out = form.querySelector('[data-counter-sum]');
    if (!out) return;
    const render = () => {
      const picked = [...form.querySelectorAll('input[name="need"]:checked')].map((i) => NAMES[i.value] || i.value);
      const who = form.querySelector('input[name="for"]:checked')?.value === 'business' ? 'a business' : 'a home';
      if (!picked.length) { out.textContent = 'Pick at least one service.'; return; }
      const text = joinList(picked);
      out.textContent = `${text.charAt(0).toUpperCase()}${text.slice(1)}, for ${who}.`;
    };
    form.addEventListener('change', render);
    render();
  });

  /* Switcher: tabs with arrow keys. Without script every panel shows in order. */
  d.querySelectorAll('[data-switch]').forEach((sw) => {
    const tabs = [...sw.querySelectorAll('[role="tab"]')];
    const panels = tabs.map((t) => d.getElementById(t.getAttribute('aria-controls')));
    if (!tabs.length || panels.some((p) => !p)) return;
    const select = (i, focus) => {
      tabs.forEach((t, j) => {
        const on = i === j;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        panels[j].hidden = !on;
      });
      sw.style.setProperty('--tab', String(i));
      if (focus) tabs[i].focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(i));
      t.addEventListener('keydown', (e) => {
        const last = tabs.length - 1;
        const next = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
        if (next !== undefined) { e.preventDefault(); select(next, true); }
      });
    });
    sw.classList.add('is-ready');
    const fromHash = panels.findIndex((p) => `#${p.id}` === window.location.hash);
    select(fromHash >= 0 ? fromHash : Math.max(0, tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true')));
    if (fromHash >= 0) sw.scrollIntoView();
  });

  /* Pinned run: each step lights its part of the order sheet. */
  d.querySelectorAll('[data-pinned]').forEach((wrap) => {
    const sheet = wrap.querySelector('[data-sheet]');
    const steps = [...wrap.querySelectorAll('[data-step]')];
    if (!sheet || !steps.length || !('IntersectionObserver' in window)) return;
    sheet.dataset.active = steps[0].dataset.step;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) sheet.dataset.active = e.target.dataset.step; });
    }, { rootMargin: '-45% 0px -45% 0px' });
    steps.forEach((s) => io.observe(s));
  });

  /* Call-back form: prefilled from the bundle box, posts only once an endpoint is set. */
  const MESSAGES = {
    name: 'Add a first name so we know who to ask for.',
    phone: 'Add a phone number with its area code, like (555) 010-0100.',
    zip: 'Add the five-digit ZIP code of the address.',
  };
  d.querySelectorAll('form[data-endpoint]').forEach((form) => {
    const params = new URLSearchParams(window.location.search);
    const needs = params.getAll('need');
    if (needs.length) form.querySelectorAll('input[name="need"]').forEach((i) => { i.checked = needs.includes(i.value); });
    const who = params.get('for');
    form.querySelectorAll('input[name="for"]').forEach((r) => { if (r.value === who) r.checked = true; });

    const status = form.querySelector('[data-form-status]');
    const fields = [...form.querySelectorAll('input[required], select[required], textarea[required]')];
    const check = (f) => {
      const ok = f.checkValidity();
      f.toggleAttribute('aria-invalid', !ok);
      const help = d.getElementById(`${f.id}-help`);
      if (help) help.textContent = ok ? '' : (MESSAGES[f.name] || 'Fill this in to continue.');
      return ok;
    };
    fields.forEach((f) => {
      f.addEventListener('blur', () => { f.dataset.touched = 'true'; check(f); });
      f.addEventListener('input', () => { if (f.dataset.touched) check(f); });
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const bad = fields.filter((f) => !check(f));
      if (bad.length) { status.textContent = ''; bad[0].focus(); return; }
      if (!form.dataset.endpoint) { status.textContent = 'Nothing was sent: this form is not connected yet.'; return; }
      const btn = form.querySelector('[type="submit"]');
      btn.setAttribute('aria-busy', 'true');
      btn.disabled = true;
      status.textContent = 'Sending…';
      fetch(form.dataset.endpoint, { method: 'POST', body: new FormData(form) })
        .then((r) => {
          status.textContent = r.ok
            ? `Thanks. We will call ${form.querySelector('[name="phone"]').value.trim()} about your request.`
            : 'That did not go through. Try again in a minute.';
        })
        .catch(() => { status.textContent = 'That did not go through. Try again in a minute.'; })
        .finally(() => { btn.removeAttribute('aria-busy'); btn.disabled = false; });
    });
  });
})();
