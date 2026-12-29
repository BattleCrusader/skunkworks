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
 * ## The guard, and why it matters for the nav pilot
 *
 * The pilot swaps `<main>` by `innerHTML` and re-creates **inline** scripts only, so an external
 * `<script src>` is never re-run after a swap; a document load is the one moment this file runs.
 * The example links carry `data-skw-noajax` in the markup so a result URL always arrives as a real
 * document load, and `window.__skwRoleScoperLoaded` makes a double load harmless — the listeners
 * are installed once and the `tool_run` event fires once.
 *
 * The `dataLayer` push is the cron-reminder wedge's own shape:
 * `window.dataLayer = window.dataLayer || [];` then
 * `(window.gtag || function () { window.dataLayer.push(arguments); })('event', name, payload)`.
 */
export const ROLE_SCOPER_JS = String.raw`(function () {
  'use strict';
  if (window.__skwRoleScoperLoaded) return;
  window.__skwRoleScoperLoaded = true;

  window.dataLayer = window.dataLayer || [];
  var push = window.gtag || function () {
    window.dataLayer.push(arguments);
  };

  function track(name, payload) {
    push('event', name, payload || {});
  }

  var result = document.querySelector('[data-role-scoper-result]');
  if (result) {
    var disciplines = (result.getAttribute('data-disciplines') || '').split(',').filter(function (value) {
      return value !== '';
    });
    track('tool_run', {
      disciplines: disciplines,
      days: Number(result.getAttribute('data-days')),
      hours: Number(result.getAttribute('data-hours'))
    });
  }

  document.addEventListener('click', function (ev) {
    var target = ev.target;
    var cta = target && target.closest ? target.closest('[data-role-scoper-cta]') : null;
    if (!cta) return;
    track('cta_click', {});
  }, true);

  var copy = document.querySelector('[data-role-scoper-copy]');
  if (copy) {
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
})();
`;
