// FinKit interactions (navbar, switches, thèmes, modals, toasts, pagination, préférences)
(function(){
  const $  = (sel, root=document) => root.querySelector(sel);
  const $$ = (sel, root=document) => Array.from(root.querySelectorAll(sel));

  // ---------------- Navbar collapse (mobile)
  $$('[data-fk-collapse]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const id = btn.getAttribute('data-fk-collapse');
      const target = document.getElementById(id);
      const expanded = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!expanded));
      target?.classList.toggle('is-open', !expanded);
    });
  });

  // ---------------- Switch (role="switch")
  const toggleSwitch = el=>{
    const on = el.getAttribute('aria-checked') === 'true';
    el.setAttribute('aria-checked', String(!on));
    el.classList.toggle('is-on', !on);
    el.dispatchEvent(new CustomEvent('fk:switch', { detail:{ value: !on } }));
  };
  document.addEventListener('click', e=>{
    const sw = e.target.closest('[data-fk-switch]');
    if(sw){ e.preventDefault(); toggleSwitch(sw); }
  });
  document.addEventListener('keydown', e=>{
    const sw = e.target.closest?.('[data-fk-switch]');
    if(sw && (e.key === ' ' || e.key === 'Enter')){ e.preventDefault(); toggleSwitch(sw); }
  });

  // ---------------- Theme switcher (générique + alias + persistance)
  const alias = {
    flat:'flat',
    neumo:'neumo', neumorphic:'neumo',
    glass:'glass', glassmorphism:'glass', glassmor:'glass', glassmorph:'glass',
    graphite:'graphite',
    warm:'warm', 'warm-luxe':'warm', luxe:'warm',
    swiss:'swiss', 'swiss-light':'swiss', swissgrid:'swiss',
    oled:'oled', 'oled-noir':'oled', black:'oled',
    slate:'slate', 'minimal-slate':'slate', 'slate-gray':'slate'
  };
  const cleanThemes = (el)=>{
    [...el.classList].forEach(c=>{ if(c.startsWith('fk-theme-')) el.classList.remove(c); });
  };

  const KEY_THEME    = 'finkit-theme';
  const KEY_DENSITY  = 'finkit-density';   // 'compact' | 'comfy' | ''
  const KEY_CONTRAST = 'finkit-contrast';  // 'high' | ''

  // Appliquer préférences au chargement
  (function initPrefs(){
    const body = document.body;

    // Thème
    const savedTheme = localStorage.getItem(KEY_THEME);
    if(savedTheme){
      cleanThemes(body);
      body.classList.add('fk','fk-theme-'+(alias[savedTheme] || savedTheme));
      $$('[data-fk-theme]').forEach(b=>{
        b.setAttribute('aria-pressed', String((alias[b.getAttribute('data-fk-theme')]||b.getAttribute('data-fk-theme')) === savedTheme));
      });
    }

    // Densité
    const d = localStorage.getItem(KEY_DENSITY);
    if(d === 'compact') body.classList.add('fk-density-compact');
    if(d === 'comfy')   body.classList.add('fk-density-comfy');

    // Contraste
    const c = localStorage.getItem(KEY_CONTRAST);
    if(c === 'high') body.classList.add('fk-contrast-high');
  })();

  // Boutons de thème
  $$('[data-fk-theme]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const raw = (btn.getAttribute('data-fk-theme')||'flat').toLowerCase();
      const key = alias[raw] || 'flat';
      const body = document.body;
      cleanThemes(body);
      body.classList.add('fk','fk-theme-' + key);
      $$('[data-fk-theme]').forEach(b=>b.setAttribute('aria-pressed', String(b===btn)));
      localStorage.setItem(KEY_THEME, key);
    });
  });

  // ---------------- Modals: open/close by data attributes
  const openModal  = id => $(id)?.classList.add('is-open');
  const closeModal = id => $(id)?.classList.remove('is-open');

  $$('[data-open]').forEach(btn=>{
    btn.addEventListener('click', ()=> openModal(btn.getAttribute('data-open')));
  });
  $$('[data-close]').forEach(btn=>{
    btn.addEventListener('click', ()=> closeModal(btn.getAttribute('data-close')));
  });

  // click outside to close
  document.addEventListener('click', e=>{
    const modal = e.target.closest('.fk-modal.is-open');
    if(modal && e.target === modal){ modal.classList.remove('is-open'); }
  });
  // ESC close
  document.addEventListener('keydown', e=>{
    if(e.key === 'Escape'){ $$('.fk-modal.is-open').forEach(m=>m.classList.remove('is-open')); }
  });

  // ---------------- Toasts
  const showToast = (id, ms=2000)=>{
    const t = $(id);
    if(!t) return;
    t.classList.add('is-show');
    setTimeout(()=> t.classList.remove('is-show'), ms);
  };
  $$('[data-toast]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      showToast(btn.getAttribute('data-toast'), parseInt(btn.getAttribute('data-timeout')||'2000',10));
    });
  });

  // Expose helpers
  window.FinKit = { openModal, closeModal, showToast };

  // ---------------- Pagination (visuel)
  document.addEventListener('click', e=>{
    const p = e.target.closest('.fk-page');
    if(!p) return;
    const wrap = p.parentElement;
    $$('.fk-page', wrap).forEach(btn=>btn.classList.toggle('is-active', btn===p));
  });

  // ---------------- Densité & contraste (toggles + persistance)
  document.addEventListener('click', (e)=>{
    const d = e.target.closest('[data-fk-density]');
    if(!d) return;
    const v = (d.getAttribute('data-fk-density')||'').toLowerCase(); // compact|comfy|normal
    document.body.classList.remove('fk-density-compact','fk-density-comfy');
    if(v==='compact') document.body.classList.add('fk-density-compact');
    if(v==='comfy')   document.body.classList.add('fk-density-comfy');
    localStorage.setItem(KEY_DENSITY, (v==='compact'||v==='comfy')? v : '');
  });

  document.addEventListener('click', (e)=>{
    const c = e.target.closest('[data-fk-contrast]');
    if(!c) return;
    const isHigh = document.body.classList.toggle('fk-contrast-high');
    localStorage.setItem(KEY_CONTRAST, isHigh ? 'high' : '');
    c.setAttribute('aria-pressed', String(isHigh));
  });

})();
