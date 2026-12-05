/* ================================================================
   NAJD EMBER — interaction layer
   Plain deferred script, IIFE guarded, no modules (file:// safe).
   ================================================================ */
(function () {
  'use strict';

  var root = document.documentElement;
  var STORE = 'ne-lang';
  var WA = '966500000000';

  var STR = {
    en: {
      title: 'NAJD EMBER — Fire Kitchen & Qahwa Bar, Riyadh',
      desc: 'Najdi fire kitchen and specialty qahwa bar on Tahlia Street, Al Malqa, Riyadh. Lamb shoulder over ghada charcoal, Khawlani beans roasted on Tuesdays. Open daily 12:00–01:00.',
      countOne: '1 dish',
      countTwo: '{n} dishes',
      countFew: '{n} dishes',
      countMany: '{n} dishes',
      rowName: 'Name',
      rowPhone: 'Mobile',
      rowDate: 'Date',
      rowTime: 'Time',
      rowParty: 'Party size',
      rowDistrict: 'District',
      locale: 'en-GB',
      orderMsg: 'Salam NAJD EMBER, I would like to place a delivery order. Please send today’s fire kitchen list.',
      reserveIntro: 'Reservation request — NAJD EMBER'
    },
    ar: {
      title: 'جمر نجد — مطبخ نار وقهوة مختصة، الرياض',
      desc: 'مطبخ نجدي على النار وقهوة مختصة على شارع التحلية في حي الملقا بالرياض. كتف خروف على فحم الغضا ست ساعات، وبن خولاني يُحمّص كل ثلاثاء. مفتوح يومياً 12:00–01:00.',
      countOne: 'طبق واحد',
      countTwo: 'طبقان',
      countFew: '{n} أطباق',
      countMany: '{n} طبقاً',
      rowName: 'الاسم',
      rowPhone: 'الجوال',
      rowDate: 'التاريخ',
      rowTime: 'الوقت',
      rowParty: 'عدد الأشخاص',
      rowDistrict: 'الحي',
      locale: 'ar-SA-u-ca-gregory-nu-latn',
      orderMsg: 'السلام عليكم، جمر نجد. أبغى أطلب توصيل. أرسلوا لي قائمة مطبخ النار لليوم.',
      reserveIntro: 'طلب حجز — جمر نجد'
    }
  };

  var lang = root.getAttribute('lang') === 'ar' ? 'ar' : 'en';

  function s(key) { return STR[lang][key]; }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function storeLang(v) {
    try { window.localStorage.setItem(STORE, v); } catch (e) { /* private mode */ }
  }

  /* ------------------------------------------------------------
     Language
     ------------------------------------------------------------ */

  function applyLang(next, persist) {
    lang = next === 'ar' ? 'ar' : 'en';

    root.setAttribute('lang', lang);
    root.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');

    var nodes = document.querySelectorAll(
      '[data-en], [data-ar], [data-ph-en], [data-ph-ar], [data-aria-en], [data-aria-ar]'
    );

    Array.prototype.forEach.call(nodes, function (el) {
      var text = el.getAttribute('data-' + lang);
      if (text !== null) el.textContent = text;

      var ph = el.getAttribute('data-ph-' + lang);
      if (ph !== null) el.setAttribute('placeholder', ph);

      var label = el.getAttribute('data-aria-' + lang);
      if (label !== null) el.setAttribute('aria-label', label);
    });

    document.title = s('title');
    var meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', s('desc'));

    renderCount();
    updateWaLinks();
    if (lastBooking) renderSummary(lastBooking);
    if (persist) storeLang(lang);
  }

  var toggles = document.querySelectorAll('[data-lang-toggle]');
  Array.prototype.forEach.call(toggles, function (btn) {
    btn.addEventListener('click', function () {
      applyLang(lang === 'ar' ? 'en' : 'ar', true);
    });
  });

  /* ------------------------------------------------------------
     WhatsApp order links
     ------------------------------------------------------------ */

  function updateWaLinks() {
    var href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(s('orderMsg'));
    ['wa-order', 'wa-bar', 'wa-footer'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.setAttribute('href', href);
    });
  }

  /* ------------------------------------------------------------
     Menu filter
     ------------------------------------------------------------ */

  var filterBtns = Array.prototype.slice.call(document.querySelectorAll('[data-filter]'));
  var dishes = Array.prototype.slice.call(document.querySelectorAll('[data-cat]'));
  var countEl = document.getElementById('menu-count');
  var emptyEl = document.getElementById('menu-empty');
  var activeFilter = 'all';

  function countLabel(n) {
    if (n === 1) return s('countOne');
    if (n === 2) return s('countTwo').replace('{n}', String(n));
    if (n >= 3 && n <= 10) return s('countFew').replace('{n}', String(n));
    return s('countMany').replace('{n}', String(n));
  }

  function renderCount() {
    if (!countEl) return;
    var n = 0;
    dishes.forEach(function (d) { if (!d.hidden) n += 1; });
    countEl.textContent = countLabel(n);
  }

  function applyFilter(cat) {
    activeFilter = cat;
    var total = 0;

    dishes.forEach(function (d) {
      var show = cat === 'all' || d.getAttribute('data-cat') === cat;
      d.hidden = !show;
      if (show) total += 1;
    });

    filterBtns.forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-filter') === cat ? 'true' : 'false');
    });

    if (emptyEl) emptyEl.hidden = total !== 0;
    renderCount();
  }

  filterBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      applyFilter(btn.getAttribute('data-filter'));
    });
  });

  /* ------------------------------------------------------------
     Reservation modal
     ------------------------------------------------------------ */

  var modal = document.getElementById('reserve-modal');
  var form = document.getElementById('reserve-form');
  var summary = document.getElementById('reserve-summary');
  var openers = document.querySelectorAll('[data-open-reserve]');
  var closeEls = modal ? modal.querySelectorAll('[data-close]') : [];
  var lastTrigger = null;
  var lastBooking = null;
  var keydownBound = false;

  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function focusables() {
    if (!modal) return [];
    return Array.prototype.filter.call(modal.querySelectorAll(FOCUSABLE), function (el) {
      return el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement;
    });
  }

  function onKeydown(e) {
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault();
      closeModal();
      return;
    }
    if (e.key !== 'Tab') return;
    var items = focusables();
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];

    if (e.shiftKey) {
      if (document.activeElement === first || !modal.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !modal.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  }

  function openModal(trigger) {
    if (!modal) return;
    lastTrigger = trigger || document.activeElement;
    modal.hidden = false;
    document.body.classList.add('is-locked');
    showForm();

    /* force layout so the open transition runs from its start state */
    void modal.offsetHeight;
    modal.classList.add('is-open');

    var first = document.getElementById('res-name');
    if (first) {
      window.setTimeout(function () { first.focus(); }, 40);
    }

    if (!keydownBound) {
      document.addEventListener('keydown', onKeydown, true);
      keydownBound = true;
    }
  }

  function closeModal() {
    if (!modal || modal.hidden) return;
    modal.classList.remove('is-open');
    document.body.classList.remove('is-locked');

    if (keydownBound) {
      document.removeEventListener('keydown', onKeydown, true);
      keydownBound = false;
    }

    window.setTimeout(function () {
      if (!modal.classList.contains('is-open')) modal.hidden = true;
    }, 240);

    if (lastTrigger && typeof lastTrigger.focus === 'function') lastTrigger.focus();
  }

  function showForm() {
    if (form) form.hidden = false;
    if (summary) summary.hidden = true;
  }

  function showSummary() {
    if (form) form.hidden = true;
    if (summary) summary.hidden = false;
    var wa = document.getElementById('confirm-wa');
    if (wa) wa.focus();
  }

  Array.prototype.forEach.call(openers, function (btn) {
    btn.addEventListener('click', function () { openModal(btn); });
  });

  Array.prototype.forEach.call(closeEls, function (el) {
    el.addEventListener('click', function (e) {
      e.preventDefault();
      closeModal();
    });
  });

  if (modal) {
    modal.addEventListener('click', function (e) {
      var t = e.target;
      if (t === modal || (t.closest && t.closest('[data-close]'))) closeModal();
    });
  }

  var backBtn = document.getElementById('confirm-back');
  if (backBtn) {
    backBtn.addEventListener('click', function () {
      showForm();
      var name = document.getElementById('res-name');
      if (name) name.focus();
    });
  }

  /* ------------------------------------------------------------
     Time options
     ------------------------------------------------------------ */

  function buildTimes() {
    var sel = document.getElementById('res-time');
    if (!sel) return;
    var values = [];
    var h, m;
    for (h = 12; h <= 23; h += 1) {
      for (m = 0; m < 60; m += 30) values.push(pad2(h) + ':' + pad2(m));
    }
    values.push('00:00');
    values.push('00:30');

    values.forEach(function (v) {
      var opt = document.createElement('option');
      opt.value = v;
      opt.textContent = v;
      sel.appendChild(opt);
    });
  }

  function isoLocal(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  var dateInput = document.getElementById('res-date');
  if (dateInput) {
    var now = new Date();
    var horizon = new Date(now.getTime() + 30 * 86400000);
    dateInput.min = isoLocal(now);
    dateInput.max = isoLocal(horizon);
  }

  /* ------------------------------------------------------------
     Validation
     ------------------------------------------------------------ */

  function normalizePhone(raw) {
    var v = String(raw || '').replace(/[\s\-()]/g, '');
    if (!/^(?:\+966|00966|966|0)?5\d{8}$/.test(v)) return null;
    var local = v.replace(/^(?:\+966|00966|966)/, '').replace(/^0/, '');
    if (local.length !== 9) return null;
    return '+966 ' + local.slice(0, 2) + ' ' + local.slice(2, 5) + ' ' + local.slice(5);
  }

  function setError(input, errEl, on) {
    if (!input || !errEl) return;
    errEl.hidden = !on;
    input.setAttribute('aria-invalid', on ? 'true' : 'false');
  }

  var fields = [
    ['res-name', 'err-name', function (v) { return v.trim().length >= 2; }],
    ['res-phone', 'err-phone', function (v) { return normalizePhone(v) !== null; }],
    ['res-date', 'err-date', function (v) {
      if (!v) return false;
      var picked = new Date(v + 'T12:00:00').getTime();
      var today = new Date(isoLocal(new Date()) + 'T00:00:00').getTime();
      var limit = today + 30 * 86400000;
      return !isNaN(picked) && picked >= today && picked <= limit;
    }],
    ['res-time', 'err-time', function (v) { return v !== ''; }],
    ['res-party', 'err-party', function (v) { return v !== ''; }],
    ['res-district', 'err-district', function (v) { return v !== ''; }]
  ];

  function validate() {
    var firstBad = null;
    fields.forEach(function (spec) {
      var input = document.getElementById(spec[0]);
      var err = document.getElementById(spec[1]);
      if (!input) return;
      var good = spec[2](input.value);
      setError(input, err, !good);
      if (!good && !firstBad) firstBad = input;
    });
    if (firstBad) firstBad.focus();
    return !firstBad;
  }

  fields.forEach(function (spec) {
    var input = document.getElementById(spec[0]);
    var err = document.getElementById(spec[1]);
    if (!input) return;
    var clear = function () {
      if (input.getAttribute('aria-invalid') === 'true') setError(input, err, false);
      err.hidden = true;
    };
    input.addEventListener('input', clear);
    input.addEventListener('change', clear);
  });

  /* ------------------------------------------------------------
     Summary + WhatsApp reservation message
     ------------------------------------------------------------ */

  function formatDate(iso) {
    if (!iso) return '';
    var d = new Date(iso + 'T12:00:00');
    if (isNaN(d.getTime())) return iso;
    try {
      return d.toLocaleDateString(s('locale'), { weekday: 'long', day: 'numeric', month: 'long' });
    } catch (e) {
      return iso;
    }
  }

  function districtLabel(select) {
    if (!select) return '';
    var opt = select.options[select.selectedIndex];
    if (!opt) return '';
    return opt.getAttribute('data-' + lang) || opt.textContent;
  }

  function collect() {
    var nameEl = document.getElementById('res-name');
    var phoneEl = document.getElementById('res-phone');
    var timeEl = document.getElementById('res-time');
    var partyEl = document.getElementById('res-party');
    var districtEl = document.getElementById('res-district');

    return {
      name: nameEl ? nameEl.value.trim() : '',
      phone: phoneEl ? (normalizePhone(phoneEl.value) || phoneEl.value.trim()) : '',
      date: dateInput ? dateInput.value : '',
      dateLabel: formatDate(dateInput ? dateInput.value : ''),
      time: timeEl ? timeEl.value : '',
      party: partyEl ? partyEl.value : '',
      district: districtEl ? districtEl.value : '',
      districtLabel: districtLabel(districtEl)
    };
  }

  function buildMessage(b) {
    var lines = [
      s('reserveIntro'),
      s('rowName') + ': ' + b.name,
      s('rowPhone') + ': ' + b.phone,
      s('rowDate') + ': ' + b.dateLabel,
      s('rowTime') + ': ' + b.time,
      s('rowParty') + ': ' + b.party,
      s('rowDistrict') + ': ' + b.districtLabel
    ];
    return lines.join('\n');
  }

  function renderSummary(b) {
    var list = document.getElementById('confirm-list');
    if (!list) return;

    var rows = [
      [s('rowName'), b.name],
      [s('rowPhone'), b.phone],
      [s('rowDate'), b.dateLabel],
      [s('rowTime'), b.time],
      [s('rowParty'), b.party],
      [s('rowDistrict'), b.districtLabel]
    ];

    list.textContent = '';
    rows.forEach(function (pair) {
      var row = document.createElement('div');
      row.className = 'confirm__row';
      var dt = document.createElement('dt');
      dt.textContent = pair[0];
      var dd = document.createElement('dd');
      dd.textContent = pair[1];
      row.appendChild(dt);
      row.appendChild(dd);
      list.appendChild(row);
    });

    var wa = document.getElementById('confirm-wa');
    if (wa) {
      wa.setAttribute('href', 'https://wa.me/' + WA + '?text=' + encodeURIComponent(buildMessage(b)));
    }
  }

  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!validate()) return;
      lastBooking = collect();
      renderSummary(lastBooking);
      showSummary();
    });
  }

  /* ------------------------------------------------------------
     Scroll reveals — six elements, once each
     ------------------------------------------------------------ */

  var revealEls = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  if (!reduced && 'IntersectionObserver' in window && revealEls.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });

    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ------------------------------------------------------------
     Boot
     ------------------------------------------------------------ */

  buildTimes();
  applyLang(lang, false);
  applyFilter('all');
})();
