/**
 * The Handover risk check's own behaviour: one small same-origin file, served at
 * `/_js/handover-check.js`.
 *
 * ## Why a file and not an inline script
 *
 * The site's policy is `script-src 'self'` with no inline allowance and no nonce — an inline
 * `<script>` in the page body would be dead bytes in every real browser. It is a separate route
 * rather than part of `/_js/nav.js` because the nav pilot is on every page and this script is only
 * on the Handover risk check.
 *
 * ## Re-runnable after a nav-pilot swap
 *
 * The pilot swaps `<main>` by `innerHTML` and re-creates the scripts in the new main, so this file
 * can execute a second time on a fresh `<main>`. DOM wiring — the form's submit listener, the copy
 * button, restoring the answers from `?a=` — therefore runs on **every** execution, guarded per
 * element with a data attribute so a re-run on the same DOM cannot double-bind. The document-level
 * `cta_click` listener is the one thing that binds **once** (`window.__skwHandoverCheckBound`).
 *
 * ## What it does, and nothing else
 *
 *   - validates the ten radio groups on submit: one `<p role="alert" id="err-<n>">` per unanswered
 *     question at the top of the form, `aria-invalid` + `aria-describedby` on the fieldset, focus
 *     to the first message; nothing is scored until all ten are answered;
 *   - scores each answer 2/1/0, each property its two questions out of four, the lowest property
 *     wins (tie order Measured → Guarded → Bounded → Auditable → Owned), Ask first = the first
 *     question in that property, in page order, scoring below 2; all-strong is the `none` result;
 *   - hides the sheet, fills and unhides the result band, writes `?a=` with `history.replaceState`
 *     — passing the existing history state through, so the nav pilot's `{skw: 1, y}` survives and
 *     Back/Forward still swaps to (and renders) the result;
 *   - restores a valid `?a=` on load: checks the matching radios and renders the same result;
 *   - pushes `tool_run` once per rendered result (`{ tool: 'handover-check' }` on the dataLayer;
 *     `skwaTrack('tool_run', { t: 'handover-check:<missing-key>', tk: 'tool' })` — never the ten
 *     answer digits), guarded with a data attribute on the result band;
 *   - a click on `[data-handover-check-cta]` pushes `cta_click` (`{}` on the dataLayer; the CTA's
 *     own words and resolved URL on `skwaTrack`);
 *   - the `Copy the summary` button copies the `<pre id="summary">` text and reads `Copied.` for
 *     about two seconds; without a clipboard it selects the text instead.
 */
export const HANDOVER_CHECK_JS = String.raw`(function () {
  'use strict';

  window.dataLayer = window.dataLayer || [];
  var push = window.gtag || function () {
    window.dataLayer.push(arguments);
  };

  function track(name, payload) {
    push('event', name, payload || {});
  }

  var PROPERTIES = [
    { key: 'measured', name: 'Measured', definition: 'You can tell whether the system works, and get back to a version that did.' },
    { key: 'guarded', name: 'Guarded', definition: 'Access is held by named people, and a failure reaches someone who knows what to do.' },
    { key: 'bounded', name: 'Bounded', definition: 'A change goes out by written steps, and more than one person can make one.' },
    { key: 'auditable', name: 'Auditable', definition: 'What the system is, and what was done to it, can be read from records.' },
    { key: 'owned', name: 'Owned', definition: 'The domain, the accounts and the data are in your name, and you can take them.' }
  ];

  var QUESTIONS = [
    { n: 1, property: 'auditable', label: 'Documentation', statement: 'How the system works — services, data, jobs and third-party accounts — is written down in the repository.', askFirst: 'Where is the document that explains how the system fits together, and who other than its author has read it?' },
    { n: 2, property: 'guarded', label: 'Access', statement: 'Someone other than the builder can sign in to production — repository, hosting, database, third-party consoles — with their own named account.', askFirst: 'Who other than the builder has a named account in production, and who can revoke it?' },
    { n: 3, property: 'bounded', label: 'Deployment', statement: "A change can be released to production by someone who did not write it, following written steps, from a machine that is not the builder's laptop.", askFirst: 'When did someone other than the builder last deploy this, and from which machine?' },
    { n: 4, property: 'measured', label: 'Tests', statement: 'Something checks that a change did not break the system before it is released: tests, an evaluation set or a rehearsed procedure.', askFirst: 'What runs before a release, and what does it tell you when it fails?' },
    { n: 5, property: 'owned', label: 'Data', statement: 'You can take a copy of the production data — the database and the uploaded files — without going through the builder, and you know where it lives.', askFirst: 'Where does the production data live, and how would you take a copy of it today?' },
    { n: 6, property: 'guarded', label: 'Incident response', statement: 'When the system fails, someone other than the builder is alerted, and knows the first two things to check.', askFirst: 'Who is alerted when it breaks at 2am, and what do they do first?' },
    { n: 7, property: 'owned', label: 'Domain and accounts', statement: 'The domain, the hosting account, the repository and the third-party services are registered in your name, and you hold the credentials.', askFirst: 'Whose name is the domain registered to, and who holds the registrar login?' },
    { n: 8, property: 'bounded', label: 'Second maintainer', statement: 'More than one person has changed the system in the last six months.', askFirst: 'Who else has changed this system in the last six months?' },
    { n: 9, property: 'auditable', label: 'Runbook', statement: 'There is a written runbook for the common failures — the queue backing up, a failed deploy, an expired certificate or key.', askFirst: 'Where is the runbook, and when was it last used?' },
    { n: 10, property: 'measured', label: 'Rollback', statement: 'A release can be rolled back to the previous version by someone other than the builder, and it has been tried.', askFirst: 'How would you undo the last release, and who has done it?' }
  ];

  var WORDS = { '2': 'Yes', '1': 'Partly', '0': 'No' };
  var ALL_STRONG_ASK = 'Ask for the last release: who deployed it, from which machine, and where the rollback is written down.';
  var ALL_STRONG_DEFINITION = 'Every answer was the strongest option; all five properties score 4 of 4.';
  var DID_NOT = 'This check scored ten answers. It did not read the repository, the tests or the accounts.';
  var FIELDSET_STYLE = 'border:0;border-top:1px solid var(--rule);padding:1.1rem 0 1.05rem;margin:0;min-width:0';
  var INVALID_FIELDSET_STYLE = 'border:1px solid var(--accent);border-radius:14px;padding:1rem .9rem .7rem;margin:0 0 .4rem;background:color-mix(in srgb,var(--accent) 6%,var(--surface));min-width:0';
  var ERROR_STYLE = 'margin:0 0 1rem;padding:.75rem 1rem;border:1px solid var(--accent);border-radius:14px;background:color-mix(in srgb,var(--accent) 9%,var(--surface));font-size:.92rem;font-weight:600;color:var(--ink)';
  var MISSING_STYLE = 'color:var(--ink);font-weight:600';

  function lowerFirst(text) {
    return text.charAt(0).toLowerCase() + text.slice(1);
  }

  function propertyByKey(key) {
    for (var i = 0; i < PROPERTIES.length; i += 1) {
      if (PROPERTIES[i].key === key) return PROPERTIES[i];
    }
    return null;
  }

  function digitsFromUrl() {
    var m = /[?&]a=([012]{10})(?:&|$)/.exec(window.location.search || '');
    return m ? m[1] : '';
  }

  function chosenDigits() {
    var digits = '';
    for (var i = 0; i < QUESTIONS.length; i += 1) {
      var n = QUESTIONS[i].n;
      var checked = document.querySelector('input[name="q' + n + '"]:checked');
      if (!checked) return '';
      digits += checked.value;
    }
    return /^[012]{10}$/.test(digits) ? digits : '';
  }

  function score(digits) {
    var scores = {};
    for (var i = 0; i < PROPERTIES.length; i += 1) scores[PROPERTIES[i].key] = 0;
    for (var j = 0; j < QUESTIONS.length; j += 1) {
      var q = QUESTIONS[j];
      scores[q.property] += Number(digits.charAt(q.n - 1));
    }
    var allStrong = true;
    for (var m = 0; m < digits.length; m += 1) {
      if (digits.charAt(m) !== '2') allStrong = false;
    }
    var missing = null;
    var missingScore = 5;
    for (var k = 0; k < PROPERTIES.length; k += 1) {
      var p = PROPERTIES[k];
      if (scores[p.key] < missingScore) {
        missingScore = scores[p.key];
        missing = p;
      }
    }
    var ask = ALL_STRONG_ASK;
    if (!allStrong && missing) {
      for (var a = 0; a < QUESTIONS.length; a += 1) {
        var qa = QUESTIONS[a];
        if (qa.property === missing.key && Number(digits.charAt(qa.n - 1)) < 2) {
          ask = qa.askFirst;
          break;
        }
      }
    }
    return {
      digits: digits,
      scores: scores,
      missing: allStrong ? null : missing,
      missingKey: allStrong ? 'none' : (missing ? missing.key : 'none'),
      ask: ask,
      allStrong: allStrong
    };
  }

  function summaryFor(result) {
    var lines = ['Handover risk check', ''];
    if (result.allStrong) {
      lines.push('Missing property: none. ' + ALL_STRONG_DEFINITION);
      lines.push('');
    } else {
      lines.push('Missing property: ' + result.missing.name);
      lines.push(result.missing.name + ': ' + lowerFirst(result.missing.definition));
      lines.push('');
    }
    lines.push('Ask first: ' + result.ask);
    lines.push('');
    lines.push('Answers');
    for (var i = 0; i < QUESTIONS.length; i += 1) {
      var q = QUESTIONS[i];
      lines.push(String(q.n) + '. ' + q.label + ' — ' + WORDS[result.digits.charAt(q.n - 1)]);
    }
    lines.push('');
    lines.push(DID_NOT);
    return lines.join('\n');
  }

  function render(digits) {
    var result = score(digits);
    var sheet = document.getElementById('check');
    var band = document.querySelector('[data-handover-check-result]');
    if (!band) return null;
    if (sheet) sheet.hidden = true;
    band.hidden = false;

    var heading = band.querySelector('[data-handover-check-heading]');
    if (heading) {
      heading.textContent = result.allStrong
        ? 'No property is missing.'
        : 'The missing property is ' + result.missing.name + '.';
    }
    var definition = band.querySelector('[data-handover-check-definition]');
    if (definition) {
      definition.textContent = result.allStrong
        ? ALL_STRONG_DEFINITION
        : result.missing.name + ': ' + lowerFirst(result.missing.definition);
    }
    var ask = band.querySelector('[data-handover-check-ask]');
    if (ask) ask.textContent = result.ask;

    var scoresList = band.querySelector('[data-handover-check-scores]');
    if (scoresList) {
      while (scoresList.firstChild) scoresList.removeChild(scoresList.firstChild);
      for (var i = 0; i < PROPERTIES.length; i += 1) {
        var p = PROPERTIES[i];
        var li = document.createElement('li');
        var span = document.createElement('span');
        span.textContent = p.name;
        li.appendChild(span);
        var text = String(result.scores[p.key]) + ' of 4';
        if (!result.allStrong && result.missing && result.missing.key === p.key) {
          text += ' · missing';
          li.setAttribute('style', MISSING_STYLE);
        }
        li.appendChild(document.createTextNode(text));
        scoresList.appendChild(li);
      }
    }
    var pre = document.getElementById('summary');
    if (pre) pre.textContent = summaryFor(result);

    if (band.getAttribute('data-handover-check-counted') !== '1') {
      band.setAttribute('data-handover-check-counted', '1');
      track('tool_run', { tool: 'handover-check' });
      if (typeof window.skwaTrack === 'function') {
        window.skwaTrack('tool_run', { t: 'handover-check:' + result.missingKey, tk: 'tool' });
      }
    }
    return result;
  }

  function clearErrors(form) {
    var old = form.querySelectorAll('[data-handover-check-error]');
    for (var i = 0; i < old.length; i += 1) old[i].parentNode.removeChild(old[i]);
    for (var n = 1; n <= QUESTIONS.length; n += 1) {
      var fs = document.getElementById('q' + n);
      if (!fs) continue;
      fs.removeAttribute('aria-invalid');
      fs.removeAttribute('aria-describedby');
      fs.setAttribute('style', FIELDSET_STYLE);
    }
  }

  function validate(form) {
    clearErrors(form);
    var unanswered = [];
    for (var i = 0; i < QUESTIONS.length; i += 1) {
      var q = QUESTIONS[i];
      if (!form.querySelector('input[name="q' + q.n + '"]:checked')) unanswered.push(q);
    }
    if (unanswered.length === 0) return true;
    var anchor = form.querySelector('ol');
    var first = null;
    for (var j = 0; j < unanswered.length; j += 1) {
      var qu = unanswered[j];
      var p = document.createElement('p');
      p.setAttribute('role', 'alert');
      p.setAttribute('id', 'err-' + qu.n);
      p.setAttribute('data-handover-check-error', '1');
      p.setAttribute('style', ERROR_STYLE);
      p.textContent = 'Question ' + qu.n + ' is unanswered: ' + qu.statement;
      if (anchor && anchor.parentNode === form) form.insertBefore(p, anchor);
      else form.appendChild(p);
      var fs = document.getElementById('q' + qu.n);
      if (fs) {
        fs.setAttribute('aria-invalid', 'true');
        fs.setAttribute('aria-describedby', 'err-' + qu.n);
        fs.setAttribute('style', INVALID_FIELDSET_STYLE);
      }
      if (first === null) first = p;
    }
    if (first) {
      first.setAttribute('tabindex', '-1');
      if (typeof first.focus === 'function') first.focus();
    }
    return false;
  }

  function wireForm() {
    var form = document.querySelector('form[aria-label="Handover risk check"]');
    if (!form || form.getAttribute('data-handover-check-wired') === '1') return;
    form.setAttribute('data-handover-check-wired', '1');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!validate(form)) return;
      var digits = chosenDigits();
      if (!digits) return;
      // Keep the entry's existing history state: the nav pilot stores {skw: 1, y} on an entry it
      // pushed, and replaceState(null, ...) would wipe it — its popstate handler ignores an entry
      // with no state, so Back then Forward would leave the previous page's DOM on screen.
      if (window.history && window.history.replaceState) window.history.replaceState(window.history.state, '', '?a=' + digits);
      render(digits);
    });
  }

  function wireCopy() {
    var copy = document.querySelector('[data-handover-check-copy]');
    if (!copy || copy.getAttribute('data-handover-check-copy-wired') === '1') return;
    copy.setAttribute('data-handover-check-copy-wired', '1');
    var label = copy.textContent;
    var timer = 0;
    copy.addEventListener('click', function () {
      var pre = document.getElementById('summary');
      if (!pre) return;
      var text = pre.textContent || '';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          copy.textContent = 'Copied.';
          clearTimeout(timer);
          timer = setTimeout(function () {
            copy.textContent = label;
          }, 2000);
        }, function () {});
      } else if (window.getSelection && document.createRange) {
        var range = document.createRange();
        range.selectNodeContents(pre);
        var selection = window.getSelection();
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(range);
        }
      }
    });
  }

  function bindCta() {
    if (window.__skwHandoverCheckBound === true) return;
    window.__skwHandoverCheckBound = true;
    document.addEventListener('click', function (ev) {
      var target = ev.target;
      var cta = target && target.closest ? target.closest('[data-handover-check-cta]') : null;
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

  wireForm();
  wireCopy();
  bindCta();

  var initial = digitsFromUrl();
  if (initial) {
    for (var i = 0; i < QUESTIONS.length; i += 1) {
      var q = QUESTIONS[i];
      var input = document.querySelector('input[name="q' + q.n + '"][value="' + initial.charAt(q.n - 1) + '"]');
      if (input) input.checked = true;
    }
    render(initial);
  }
})();
`;
