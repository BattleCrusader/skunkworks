/**
 * The Role scoper's own behaviour: one small same-origin file, served at `/_js/role-scoper.js`.
 *
 * ## Why a file and not an inline script
 *
 * The site's policy is `script-src 'self'` with no inline allowance and no nonce — an inline
 * `<script>` in the page body would be dead bytes in every real browser. It is a separate route
 * rather than part of `/_js/nav.js` because the nav pilot is on every page and this script is only
 * on the Role scoper; a second file also keeps each one testable on its own.
 *
 * ## What it does, and nothing else
 *
 *   - a rendered result (`[data-role-scoper-result]`) pushes a GA4-shaped `tool_run` event with the
 *     disciplines, days and hours from the result's data attributes — the measurement is the run,
 *     which is what the wedge counts;
 *   - a click on `[data-role-scoper-cta]` (one document-level capture listener) pushes
 *     `cta_click`, `{}`;
 *   - the `Copy the summary` button (`[data-role-scoper-copy]`) copies the `<pre>` with
 *     `navigator.clipboard.writeText` and reads `Copied.` for about two seconds.
 *
 * ## Re-runnable after a nav-pilot swap
 *
 * The pilot swaps `<main>` by `innerHTML` and re-creates the scripts in the new main (inline and
 * external alike), so this file can execute a second time on a fresh `<main>`. DOM wiring — the
 * result's `tool_run` and the copy button — therefore runs on **every** execution, guarded per
 * element with a data attribute so a re-run on the same DOM cannot double-count or double-bind.
 * The one guard that must not stop the file now is the document-level click listener: it binds
 * **once** (`window.__skwRoleScoperLoaded`). A plain load behaves exactly as before.
 *
 * The `dataLayer` push is the cron-reminder wedge's own shape:
 * `window.dataLayer = window.dataLayer || [];` then
 * `(window.gtag || function () { window.dataLayer.push(arguments); })('event', name, payload)`.
 *
 * ## The site's own table, not only the dataLayer
 *
 * The same two events also go through the analytics package's tracker (`window.skwaTrack`,
 * defined by `/_plugin/analytics/f/t.js`, which runs first because it is a `defer` script in the
 * head): `tool_run` carries `ad-ops,analytics days=2 hours=16` as its target, `cta_click` the
 * CTA's own words and resolved URL. The collector accepts the two kinds (analytics 1.0.4) and
 * writes them to `p_analytics_event`, so the admin Analytics screen counts them. `skwaTrack` is
 * absent when the tracker opted out (GPC or an automated browser), and this script does nothing
 * about that — an opted-out browser sends no first-party row either.
 */
export const ROLE_SCOPER_JS = String.raw`(function () {
  'use strict';

  window.dataLayer = window.dataLayer || [];
  var push = window.gtag || function () {
    window.dataLayer.push(arguments);
  };

  function track(name, payload) {
    push('event', name, payload || {});
  }

  // DOM wiring runs on every execution: the nav pilot replaces <main> and re-creates this
  // script, so an early return here would leave the swapped-in page dead. Each element is
  // marked so a re-run on the same DOM does not double-count or double-bind.
  var result = document.querySelector('[data-role-scoper-result]');
  if (result && result.getAttribute('data-role-scoper-counted') !== '1') {
    result.setAttribute('data-role-scoper-counted', '1');
    var disciplines = (result.getAttribute('data-disciplines') || '').split(',').filter(function (value) {
      return value !== '';
    });
    var days = Number(result.getAttribute('data-days'));
    var hours = Number(result.getAttribute('data-hours'));
    track('tool_run', {
      disciplines: disciplines,
      days: days,
      hours: hours
    });
    if (typeof window.skwaTrack === 'function') {
      window.skwaTrack('tool_run', {
        t: (disciplines.join(',') + ' days=' + days + ' hours=' + hours).slice(0, 120),
        tk: 'tool'
      });
    }
  }

  var copy = document.querySelector('[data-role-scoper-copy]');
  if (copy && copy.getAttribute('data-role-scoper-wired') !== '1') {
    copy.setAttribute('data-role-scoper-wired', '1');
    var label = copy.textContent;
    var timer = 0;
    copy.addEventListener('click', function () {
      var id = copy.getAttribute('data-role-scoper-copy') || '';
      var pre = (id !== '' && document.getElementById(id)) || document.getElementById('scope-summary');
      if (!pre || !navigator.clipboard || !navigator.clipboard.writeText) return;
      navigator.clipboard.writeText(pre.textContent || '').then(function () {
        copy.textContent = 'Copied.';
        clearTimeout(timer);
        timer = setTimeout(function () {
          copy.textContent = label;
        }, 2000);
      }, function () {});
    });
  }

  // The document-level listener binds once; a second execution must not double-fire cta_click.
  if (window.__skwRoleScoperLoaded !== true) {
    window.__skwRoleScoperLoaded = true;
    document.addEventListener('click', function (ev) {
      var target = ev.target;
      var cta = target && target.closest ? target.closest('[data-role-scoper-cta]') : null;
      if (!cta) return;
      track('cta_click', {});
      if (typeof window.skwaTrack === 'function') {
        window.skwaTrack('cta_click', {
          t: (cta.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120),
          tu: cta.href ? String(cta.href).slice(0, 800) : '',
          tk: 'internal'
        });
      }
    }, true);
  }
})();
`;
