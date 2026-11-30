/* Ttrack waitlist site. Plain JS, no build step. */
(function () {
  'use strict';

  // ===== CONFIG: Eli edits these (see SETUP.md) =====
  // Google Apps Script web-app URL (ends in /exec). Empty = test mode: signups save to this browser only.
  var SHEET_ENDPOINT = 'https://script.google.com/macros/s/AKfycbyH4Ib_6m8-dVZpDsvX2oUtYWQHg4ZQr6QrRtHRZ5fBuTxcPIDOcg5oDTeCBZK_uM_Wqg/exec';
  // Ad tags: leave empty until Test A runs. Setting either one turns on the cookie notice.
  var META_PIXEL_ID = '';     // e.g. '123456789012345'
  var GOOGLE_ADS_ID = '';     // e.g. 'AW-123456789'
  var GOOGLE_ADS_LABEL = '';  // conversion label from Google Ads, e.g. 'AbCdEfGhIj'
  // ==================================================

  var HEADLINES = {
    h1: 'Know the second a tool leaves the jobsite. Any brand.',
    h2: 'Your crew left the site at 3:30. Did all 40 tools?',
    h3: 'One map for every tool, every site, every brand.'
  };
  var BUYER_ROLES = ['Equipment / tool-crib manager', 'Owner / executive', 'Operations manager', 'Project manager / superintendent'];
  var FIELD_ROLES = ['Foreman', 'Field worker / apprentice'];
  var QUALIFIED_SIZES = ['30–99', '100–249', '250+'];
  var FREE_MAIL = /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|aol|icloud|me|mac|comcast|charter|att|sbcglobal|protonmail|proton)\.[a-z.]+$/i;
  var LOCAL_KEY = 'ttrack_signups_test';

  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  function param(k) { return (params.get(k) || '').trim().slice(0, 100); }

  // ---------- landing context (hidden fields) ----------
  function deriveSrc() {
    var s = param('src').toLowerCase();
    if (s) return s;
    var u = param('utm_source').toLowerCase();
    if (/^(meta|facebook|fb|instagram|ig|google)$/.test(u)) return 'a';
    if (param('ref')) return 'referral';
    return u ? 'other' : 'direct';
  }
  function deviceType() {
    var ua = navigator.userAgent;
    if (/iPad|Tablet/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'tablet';
    if (/Mobi|Android|iPhone/i.test(ua)) return 'mobile';
    return 'desktop';
  }
  var variant = HEADLINES[param('v')] ? param('v') : 'h1';
  $('headline').textContent = HEADLINES[variant];

  var ctx = {
    src: deriveSrc(),
    utm_source: param('utm_source'),
    utm_medium: param('utm_medium'),
    utm_campaign: param('utm_campaign'),
    utm_content: param('utm_content'),
    utm_term: param('utm_term'),
    ref: param('ref'),
    landing_variant: variant,
    device: deviceType(),
    landing_url: location.href.slice(0, 500),
    referrer: document.referrer.slice(0, 300)
  };

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16);
    });
  }
  var signupId = uuid();
  var refCode = signupId.replace(/-/g, '').slice(0, 8);

  // ---------- sending ----------
  function saveLocal(payload) {
    try {
      var list = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
      list.push(payload);
      localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
    } catch (e) { /* storage blocked: console log is the fallback */ }
  }
  function send(payload) {
    payload.submitted_at = new Date().toISOString();
    console.log('[Ttrack] ' + (SHEET_ENDPOINT ? 'sending' : 'TEST MODE (no SHEET_ENDPOINT), saved locally'), payload);
    if (!SHEET_ENDPOINT) { saveLocal(payload); return Promise.resolve(); }
    // text/plain + no-cors avoids a CORS preflight that Apps Script can't answer; the response is opaque.
    return fetch(SHEET_ENDPOINT, {
      method: 'POST', mode: 'no-cors', keepalive: true,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
  }
  function base(step) {
    var out = { signup_id: signupId, step: String(step), referral_code: refCode };
    for (var k in ctx) out[k] = ctx[k];
    var c = calcValues();
    for (var j in c) out[j] = c[j];
    return out;
  }

  // ---------- calculator ----------
  function num(id) { var v = parseFloat($(id).value); return isFinite(v) && v >= 0 ? v : NaN; }
  function money(n) { return '$' + Math.round(n).toLocaleString('en-US'); }
  function calcValues() {
    var c = num('calc-crews'), v = num('calc-value'), l = num('calc-lost');
    var yearly = v > 0 && l > 0 ? Math.round(v * l * 12) : NaN;
    return {
      calc_crews: isNaN(c) ? '' : c,
      calc_tool_value: isNaN(v) ? '' : v,
      calc_lost_per_month: isNaN(l) ? '' : l,
      calc_yearly_cost: isNaN(yearly) ? '' : yearly
    };
  }
  function renderCalc() {
    var r = calcValues();
    if (r.calc_yearly_cost === '') { $('calc-result').textContent = 'Fill in the numbers to see your estimate.'; return; }
    var text = 'About ' + money(r.calc_yearly_cost) + ' a year';
    if (r.calc_crews > 0) text += ', or ' + money(r.calc_yearly_cost / r.calc_crews) + ' per crew or truck';
    $('calc-result').textContent = text + '.';
  }
  ['calc-crews', 'calc-value', 'calc-lost'].forEach(function (id) { $(id).addEventListener('input', renderCalc); });

  // ---------- step 1 ----------
  var pilotIntent = false;
  function setPilotIntent() {
    pilotIntent = true;
    $('form-title').textContent = 'Apply for a founding pilot';
    $('form-sub').textContent = 'Start with the basics (about 20 seconds), then tell us about your sites.';
  }
  $('pilot-btn').addEventListener('click', setPilotIntent);
  if (location.hash === '#apply') { setPilotIntent(); $('waitlist').scrollIntoView(); }

  $('email').addEventListener('input', function () {
    $('email-note').textContent = FREE_MAIL.test(this.value.trim())
      ? "Looks like a personal email. That's fine. A work email helps us reach the right person." : '';
  });

  function markInvalid(el, bad) { el.setAttribute('aria-invalid', bad ? 'true' : 'false'); }
  function selected(form, name) {
    return Array.prototype.map.call(form.querySelectorAll('input[name="' + name + '"]:checked'), function (i) { return i.value; });
  }

  var step1 = $('step1'), step2 = $('step2'), sending = false;
  step1.addEventListener('submit', function (e) {
    e.preventDefault();
    if (sending) return;
    var f = step1.elements, missing = [], firstBad = null;
    [['first_name', 'first name'], ['email', 'a valid work email'], ['company', 'company name'], ['role', 'your role'], ['field_workers', 'field workers']].forEach(function (p) {
      var el = f[p[0]], bad = !el.value.trim() || !el.checkValidity();
      markInvalid(el, bad);
      if (bad) { missing.push(p[1]); firstBad = firstBad || el; }
    });
    var state = selected(step1, 'state')[0];
    if (!state) { missing.push('state'); firstBad = firstBad || step1.querySelector('input[name="state"]'); }
    if (missing.length) {
      $('step1-error').textContent = 'Please add: ' + missing.join(', ') + '.';
      firstBad.focus();
      return;
    }
    $('step1-error').textContent = '';
    var btn = step1.querySelector('button[type="submit"]');
    var role = f.role.value, size = f.field_workers.value, email = f.email.value.trim();

    if (f.website.value) { showThanks(f.first_name.value, role); return; } // honeypot: bots get a fake success

    var p = base(1);
    p.first_name = f.first_name.value.trim().slice(0, 80);
    p.email = email.slice(0, 120);
    p.email_type = FREE_MAIL.test(email) ? 'personal' : 'work';
    p.company = f.company.value.trim().slice(0, 120);
    p.role = role;
    p.role_group = BUYER_ROLES.indexOf(role) >= 0 ? 'buyer' : FIELD_ROLES.indexOf(role) >= 0 ? 'field' : 'other';
    p.field_workers = size;
    p.state = state;
    p.qualified = p.role_group === 'buyer' && QUALIFIED_SIZES.indexOf(size) >= 0 ? 'yes' : 'no';
    p.consent_updates = f.consent_updates.checked ? 'yes' : 'no';
    p.pilot_intent = pilotIntent ? 'yes' : 'no';

    sending = true; btn.disabled = true; btn.textContent = 'Saving…';
    send(p).then(function () {
      fireConversion();
      showThanks(p.first_name, role);
    }).catch(function (err) {
      console.error('[Ttrack] send failed', err);
      saveLocal(p); // keep a copy so nothing is lost
      $('step1-error').textContent = "We couldn't save that. Check your connection and try again.";
    }).then(function () { sending = false; btn.disabled = false; btn.textContent = 'Join the waitlist'; });
  });

  function refLink() { return location.origin + location.pathname + '?ref=' + refCode; }
  var SHARE_TEXT = "Saw this tool-tracking startup out of Eau Claire. It tags any brand of tool and is built to alert you when one leaves the jobsite, even after hours. They're looking for contractors to pilot it:";

  function showThanks(name, role) {
    step1.hidden = true;
    $('form-sub').hidden = true;
    $('thanks').hidden = false;
    $('thanks-name').textContent = name.trim() || 'thanks';
    $('ref-link').value = refLink();
    var isField = FIELD_ROLES.indexOf(role) >= 0;
    $('boss-box').hidden = !isField;
    $('boss-email').href = 'mailto:?subject=' + encodeURIComponent('Tool tracking for our jobsites?') +
      '&body=' + encodeURIComponent(SHARE_TEXT + '\n\n' + refLink());
    if (pilotIntent) {
      step2.querySelector('input[name="pilot_interest"][value="Yes"]').checked = true;
      togglePilot();
    }
    $('thanks-head').focus();
  }

  $('boss-share').addEventListener('click', function () {
    if (navigator.share) {
      navigator.share({ title: 'Ttrack', text: SHARE_TEXT, url: refLink() }).catch(function () {});
    } else {
      location.href = $('boss-email').href;
    }
  });
  $('copy-btn').addEventListener('click', function () {
    var input = $('ref-link');
    function done() { $('copy-note').textContent = 'Copied.'; }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(input.value).then(done, function () { input.select(); });
    } else { input.select(); try { document.execCommand('copy'); done(); } catch (e) { /* user can copy manually */ } }
  });

  // ---------- step 2 + pilot ----------
  function togglePilot() {
    var v = selected(step2, 'pilot_interest')[0];
    $('pilot-fields').hidden = !(v === 'Yes' || v === 'Maybe');
  }
  Array.prototype.forEach.call(step2.querySelectorAll('input[name="pilot_interest"]'), function (r) {
    r.addEventListener('change', togglePilot);
  });

  step2.addEventListener('submit', function (e) {
    e.preventDefault();
    if (sending) return;
    var f = step2.elements;
    var p = base(2);
    p.tool_count = f.tool_count.value;
    p.brands = selected(step2, 'brands').join('; ');
    p.union_signatory = selected(step2, 'union_signatory')[0] || '';
    p.headaches = selected(step2, 'headaches').join('; ');
    p.annual_loss = f.annual_loss.value;
    p.current_tracking = selected(step2, 'current_tracking').join('; ');
    p.pilot_interest = selected(step2, 'pilot_interest')[0] || '';
    var answered = ['tool_count', 'brands', 'union_signatory', 'headaches', 'annual_loss', 'current_tracking', 'pilot_interest']
      .some(function (k) { return p[k]; });
    if (!answered) { $('step2-error').textContent = 'Pick at least one answer, or skip this part.'; return; }
    $('step2-error').textContent = '';

    var isPilot = p.pilot_interest === 'Yes' || p.pilot_interest === 'Maybe';
    var pilot = null;
    if (isPilot) {
      pilot = base('pilot');
      pilot.pilot_interest = p.pilot_interest;
      pilot.jobsites = f.jobsites.value;
      pilot.trucks = f.trucks.value;
      pilot.phone = f.phone.value.trim().slice(0, 40);
      pilot.best_time = f.best_time.value;
      pilot.ok_walkthrough_call = f.ok_walkthrough_call.checked ? 'yes' : 'no';
    }
    var btn = step2.querySelector('button[type="submit"]');
    sending = true; btn.disabled = true; btn.textContent = 'Saving…';
    send(p).then(function () { return pilot && send(pilot); }).then(function () {
      step2.hidden = true;
      $('step2-done').hidden = false;
      if (isPilot) {
        $('step2-done-title').textContent = 'Pilot application received.';
        $('step2-done-text').textContent = "Thanks. We'll reach out about next steps.";
      }
      $('step2-done').focus();
    }).catch(function (err) {
      console.error('[Ttrack] send failed', err);
      saveLocal(p); if (pilot) saveLocal(pilot);
      $('step2-error').textContent = "We couldn't save that. Check your connection and try again.";
    }).then(function () { sending = false; btn.disabled = false; btn.textContent = 'Send answers'; });
  });

  // ---------- demo: walk a tool off site ----------
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var map = $('map'), fence = $('fence'), toolsG = $('tools'), push = $('push'), alertsEl = $('alerts');
  var CX = 180, CY = 170, R = 120, NS = 'http://www.w3.org/2000/svg';
  var TOOLS = [
    { name: 'Hilti PR 30 laser', short: 'Hilti laser', x: 160, y: 236, d: 'M-6 -6h12v12h-12z M0 -10v20 M-10 0h20' },
    { name: 'Milwaukee drill', short: 'Milwaukee drill', x: 108, y: 112, d: 'M-8 -6h11v6h-11z M3 -3h5 M-5 0v8h4v-8' },
    { name: 'DeWalt grinder', short: 'DeWalt grinder', x: 252, y: 146, d: 'M-9 0h7 M3 0m-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0' },
    { name: 'Makita crimper', short: 'Makita crimper', x: 236, y: 226, d: 'M-6 8l5-6 M6 8l-5-6 M-1 2l-4-9 M1 2l4-9' },
    { name: 'Bosch rotary hammer', short: 'Bosch hammer', x: 96, y: 196, d: 'M-9 -3h14v6h-14z M5 0h5 M-4 3v6' }
  ];
  var night = false, minuteTick = 0;

  TOOLS.forEach(function (t) {
    var g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'tool');
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.setAttribute('aria-roledescription', 'movable tool');
    g.innerHTML = '<circle class="token" r="17"/><path class="glyph" d="' + t.d + '"/>' +
      '<rect class="tagmark" x="7" y="-19" width="12" height="8" rx="2"/>' +
      '<text y="32" text-anchor="middle"></text>';
    g.querySelector('text').textContent = t.short;
    t.el = g; t.hx = t.x; t.hy = t.y; t.out = false;
    toolsG.appendChild(g);
    place(t, t.x, t.y, true);

    g.addEventListener('pointerdown', function (e) {
      if (t.anim) return;
      e.preventDefault();
      try { g.setPointerCapture(e.pointerId); } catch (err) { /* capture is a nicety; drag still works */ }
      var p = svgPoint(e);
      t.drag = { dx: t.x - p.x, dy: t.y - p.y };
    });
    g.addEventListener('pointermove', function (e) {
      if (!t.drag) return;
      var p = svgPoint(e);
      place(t, p.x + t.drag.dx, p.y + t.drag.dy);
    });
    function end() { t.drag = null; }
    g.addEventListener('pointerup', end);
    g.addEventListener('pointercancel', end);
    g.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 30 : 10, dx = 0, dy = 0;
      if (e.key === 'ArrowUp') dy = -step; else if (e.key === 'ArrowDown') dy = step;
      else if (e.key === 'ArrowLeft') dx = -step; else if (e.key === 'ArrowRight') dx = step;
      else return;
      e.preventDefault();
      place(t, t.x + dx, t.y + dy);
    });
  });

  function svgPoint(e) {
    var pt = map.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    return pt.matrixTransform(map.getScreenCTM().inverse());
  }
  function place(t, x, y, silent) {
    t.x = Math.max(46, Math.min(314, x)); // keeps the text label on the map
    t.y = Math.max(18, Math.min(300, y));
    t.el.setAttribute('transform', 'translate(' + t.x + ' ' + t.y + ')');
    var outside = Math.hypot(t.x - CX, t.y - CY) > R;
    t.el.setAttribute('aria-label', t.name + ', ' + (outside ? 'outside' : 'inside') + ' the fence. Arrow keys move it.');
    if (silent) return;
    if (outside && !t.out) breach(t);
    else if (!outside && t.out) back(t);
  }
  function heading(t) {
    var bearing = (90 - Math.atan2(t.hy - t.y, t.x - t.hx) * 180 / Math.PI + 360) % 360;
    return ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(bearing / 45) % 8];
  }
  function clock() {
    var start = night ? 2 * 60 + 14 : 15 * 60 + 31; // 2:14 AM after hours, 3:31 PM on shift
    var m = start + minuteTick * 3, h = Math.floor(m / 60) % 24, mm = m % 60;
    minuteTick++;
    return ((h % 12) || 12) + ':' + (mm < 10 ? '0' : '') + mm + (h < 12 ? ' AM' : ' PM');
  }
  var pushTimer, fenceTimer;
  var demoLogged = false;
  function breach(t) {
    t.out = true;
    // activation test: log the value moment once per visit (night = they tried After hours)
    if (!demoLogged) { demoLogged = true; var d = base('demo'); d.demo_mode = night ? 'after_hours' : 'on_shift'; send(d); }
    t.el.classList.add('out');
    fence.classList.remove('breach'); void fence.getBBox(); fence.classList.add('breach');
    clearTimeout(fenceTimer);
    fenceTimer = setTimeout(function () { fence.classList.remove('breach'); }, 1600);
    var time = clock(), dir = heading(t);
    push.innerHTML = '<span class="app">Ttrack · now</span><strong></strong><br><span class="how"></span>';
    push.querySelector('strong').textContent = '⚠ ' + t.name + ' left Oak St. jobsite · ' + time + ' · Last seen heading ' + dir;
    push.querySelector('.how').textContent = night ? 'Picked up by the gateway. No phones on site.' : 'Picked up by the gateway.';
    push.classList.add('show');
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { push.classList.remove('show'); }, 5000);
    addAlert('⚠ ' + time + ' · ' + t.name + ' left Oak St. jobsite, heading ' + dir + (night ? ' (after hours, no phones on site)' : ''), '');
  }
  function back(t) {
    t.out = false;
    t.el.classList.remove('out');
    addAlert('✓ ' + clock() + ' · ' + t.name + ' back inside the fence', 'ok');
  }
  function addAlert(text, cls) {
    var empty = alertsEl.querySelector('.muted');
    if (empty) empty.remove();
    var li = document.createElement('li');
    li.textContent = text;
    if (cls) li.className = cls;
    alertsEl.insertBefore(li, alertsEl.firstChild);
  }

  $('walk-btn').addEventListener('click', function () {
    var t = TOOLS.filter(function (x) { return !x.out && !x.anim; })[0];
    if (!t) { $('demo-status').textContent = 'Every tool is off site. Press Reset to start over.'; return; }
    var sx = t.x, sy = t.y, ty = 22; // walk straight north, out past the top of the ring
    if (reduceMotion) { place(t, sx, ty); return; }
    t.anim = true;
    var t0 = performance.now(), dur = 1800;
    (function frame(now) {
      var k = Math.min(1, (now - t0) / dur), ease = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      place(t, sx, sy + (ty - sy) * ease);
      if (k < 1) requestAnimationFrame(frame); else t.anim = false;
    })(t0);
  });
  $('reset-btn').addEventListener('click', function () {
    TOOLS.forEach(function (t) { t.anim = false; t.out = false; t.el.classList.remove('out'); place(t, t.hx, t.hy, true); });
    alertsEl.innerHTML = '<li class="muted">No alerts yet. All tools inside the fence.</li>';
    push.classList.remove('show');
    minuteTick = 0;
    setMode(night);
  });
  function setMode(isNight) {
    night = isNight;
    minuteTick = 0;
    map.classList.toggle('night', night);
    $('mode-day').setAttribute('aria-pressed', String(!night));
    $('mode-night').setAttribute('aria-pressed', String(night));
    $('demo-status').textContent = night
      ? 'After hours. No phones on site. The gateway is still listening.'
      : 'Crew on site. Their phones are nearby, and so is the gateway.';
  }
  // activation test: count link opens (no personal data; joins to a later signup by signup_id)
  send(base('visit'));

  $('mode-day').addEventListener('click', function () { setMode(false); });
  $('mode-night').addEventListener('click', function () { setMode(true); });

  // ---------- ad tags behind consent ----------
  var ADS_ON = !!(META_PIXEL_ID || GOOGLE_ADS_ID), adsLoaded = false, CONSENT_KEY = 'ttrack_ad_consent';
  function getConsent() { try { return localStorage.getItem(CONSENT_KEY); } catch (e) { return null; } }
  function setConsent(v) { try { localStorage.setItem(CONSENT_KEY, v); } catch (e) {} }
  function loadAdTags() {
    if (adsLoaded || !ADS_ON) return;
    adsLoaded = true;
    // ---- Meta Pixel: uncomment the 3 lines below once META_PIXEL_ID is set ----
    // !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    // fbq('init', META_PIXEL_ID);
    // fbq('track', 'PageView');
    // ---- Google Ads tag: uncomment the 4 lines below once GOOGLE_ADS_ID is set ----
    // var s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GOOGLE_ADS_ID; document.head.appendChild(s);
    // window.dataLayer = window.dataLayer || [];
    // window.gtag = function () { window.dataLayer.push(arguments); };
    // gtag('js', new Date()); gtag('config', GOOGLE_ADS_ID);
  }
  function fireConversion() {
    if (!adsLoaded) return; // no consent, no tracking
    // ---- uncomment together with the matching block in loadAdTags() ----
    // if (window.fbq) fbq('track', 'Lead');
    // if (window.gtag) gtag('event', 'conversion', { send_to: GOOGLE_ADS_ID + '/' + GOOGLE_ADS_LABEL });
  }
  function showConsent() { $('consent').hidden = false; }
  if (ADS_ON) {
    $('cookie-link-wrap').hidden = false;
    var c = getConsent();
    if (c === 'yes') loadAdTags(); else if (!c) showConsent();
  }
  $('cookie-link').addEventListener('click', showConsent);
  $('consent-yes').addEventListener('click', function () { setConsent('yes'); $('consent').hidden = true; loadAdTags(); });
  $('consent-no').addEventListener('click', function () { setConsent('no'); $('consent').hidden = true; });

  // Test helpers for the browser console: ttrack.localSignups(), ttrack.clearLocal(), ttrack.context
  window.ttrack = {
    context: ctx,
    localSignups: function () { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]'); } catch (e) { return []; } },
    clearLocal: function () { try { localStorage.removeItem(LOCAL_KEY); } catch (e) {} },
    showConsent: showConsent
  };
})();
