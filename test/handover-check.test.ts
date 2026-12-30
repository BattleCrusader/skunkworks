/**
 * The Handover risk check: `GET /tools/handover-check` over real HTTP, against a real tenant
 * database, plus the client script executed in a DOM.
 *
 * What this file proves, in the order the tests appear:
 *
 *   1. an enabled tenant answers 200 with the amended head — the title, the h1, the description,
 *      the canonical, the FAQPage JSON-LD — the site's chrome, the ten questions and one script;
 *   2. a tenant without the setting has no tool: the address is the site's ordinary 404 and the
 *      sitemap follows the same predicate;
 *   3. exactly one CTA in `<main>`, carrying its flag; no email field, no off-site form;
 *   4. the page writes nothing: cms_page, cms_settings, user_version and data_version unchanged;
 *   5. the script route answers 200 text/javascript with an ETag and the page loads it;
 *   6. the exported question data: ten questions, two per property, three options, ask-first;
 *   7. the setting predicate: absent / wrong type / invalid JSON is disabled, `true` is enabled;
 *   8. `sitePageExists`: the header nav row resolves only where the setting is on;
 *   9. no request input reaches the document; the body has exactly the one script tag;
 *  10. the nav pilot re-creates an external script on a swap and chromeCss carries the footer rule;
 *  11. the four FAQ answers are the same strings in the visible band and the JSON-LD;
 *  12. the client script scores the worked example from `?a=` — exact result, scores and summary;
 *  13. an unanswered question blocks scoring with the exact alert and marks the fieldset;
 *  14. the all-strong result (`?a=2222222222`) is the `none` result, exact summary and event;
 *  15. the three example links produce the three documented results;
 *  16. a second execution on the same DOM re-wires without double-counting `tool_run` / `cta_click`.
 */
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

import { JSDOM } from 'jsdom';

import { loadEnv } from '../app/env.ts';
import { buildApp, type AppHandle } from '../app/main.ts';
import { chromeCss, type SiteChrome } from '../app/render/chrome.ts';
import {
  HANDOVER_CHECK_ALL_STRONG_ASK,
  HANDOVER_CHECK_ALL_STRONG_DEFINITION,
  HANDOVER_CHECK_CTA_HREF,
  HANDOVER_CHECK_CTA_LABEL,
  HANDOVER_CHECK_DESCRIPTION,
  HANDOVER_CHECK_DID_NOT,
  HANDOVER_CHECK_FAQ,
  HANDOVER_CHECK_PATH,
  HANDOVER_CHECK_PROPERTIES,
  HANDOVER_CHECK_QUESTIONS,
  HANDOVER_CHECK_SCRIPT_PATH,
  HANDOVER_CHECK_SETTING,
  handoverCheckEnabled,
  handoverCheckTitle,
} from '../app/render/handover-check.ts';
import { HANDOVER_CHECK_JS } from '../app/render/handover-check-client.ts';
import { NAV_PILOT_JS } from '../app/render/nav-pilot.ts';
import { REPO, makeFixture, type Fixture } from './helpers/fixture.ts';
import { installMenuPackage } from './helpers/menu-package.ts';
import { call, type Res } from './helpers/http.ts';

const ON_KEY = 'hc';
const OFF_KEY = 'hcoff';
const ON = 'hc.test';
const OFF = 'hcoff.test';

let fixture: Fixture;
let handle: AppHandle;
let port = 0;

/** The chrome, the menu and the setting a tenant has after the operator's screens. */
function seedTenant(tenant: string, title: string, enabled: boolean): void {
  const db = new Database(fixture.sitePath(tenant));
  db.pragma('busy_timeout = 5000');
  try {
    const setting = db.prepare(
      `INSERT INTO cms_settings (key, value_json, type, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, type = excluded.type`,
    );
    setting.run('site.title', JSON.stringify(title), 'string', '2026-10-01T00:00:00.000Z');
    setting.run('site.footer_text', JSON.stringify(`© 2026 ${title}`), 'string', '2026-10-01T00:00:00.000Z');
    setting.run('site.header_sticky', JSON.stringify(true), 'bool', '2026-10-01T00:00:00.000Z');
    setting.run('site.footer_sticky', JSON.stringify(false), 'bool', '2026-10-01T00:00:00.000Z');
    if (enabled) setting.run(HANDOVER_CHECK_SETTING, 'true', 'bool', '2026-10-01T00:00:00.000Z');
    const nav = db.prepare(
      `INSERT INTO cms_nav (location, label, href_kind, href_target, position, visible)
       VALUES (?, ?, 'page', ?, ?, 1)`,
    );
    // `Handover check` has no `cms_page` row: `sitePageExists` has to resolve it for a tenant
    // with the setting on, or `loadNav` refuses the row and the whole site 500s on its own menu.
    nav.run('header', 'Pricing', '/pricing', 0);
    nav.run('header', 'Handover check', HANDOVER_CHECK_PATH, 1);
    nav.run('footer', 'Privacy', '/pricing', 0);
  } finally {
    db.close();
  }
}

function get(path: string, host = ON): Promise<Res> {
  return call({ port, path, host });
}

function mainOf(html: string): string {
  const match = /<main>([\s\S]*?)<\/main>/.exec(html);
  assert.ok(match !== null, 'the document has a <main>');
  return match[1] as string;
}

interface FaqQa {
  name: string;
  text: string;
}

/** The FAQPage node of the document's JSON-LD, as name/text pairs. */
function faqJsonLd(html: string): FaqQa[] {
  const match = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(match !== null, 'a JSON-LD block is present');
  const parsed = JSON.parse(match[1] as string) as { '@graph'?: unknown[] };
  const faq = (parsed['@graph'] ?? []).find(
    (node) => (node as { '@type'?: string })['@type'] === 'FAQPage',
  ) as { mainEntity?: { name?: string; acceptedAnswer?: { text?: string } }[] } | undefined;
  assert.ok(faq !== undefined, 'the FAQPage node is present');
  return (faq.mainEntity ?? []).map((item) => ({
    name: String(item.name ?? ''),
    text: String(item.acceptedAnswer?.text ?? ''),
  }));
}

/** The scoring rule, asserted over the exported question data (mirrors the client script). */
function scoreDigits(digits: string): {
  scores: Record<string, number>;
  missing: string | null;
  ask: string;
} {
  const scores: Record<string, number> = {};
  for (const property of HANDOVER_CHECK_PROPERTIES) scores[property.key] = 0;
  for (const question of HANDOVER_CHECK_QUESTIONS) {
    scores[question.property] = (scores[question.property] ?? 0) + Number(digits.charAt(question.n - 1));
  }
  const allStrong = [...digits].every((digit) => digit === '2');
  if (allStrong) return { scores, missing: null, ask: HANDOVER_CHECK_ALL_STRONG_ASK };
  let missing = HANDOVER_CHECK_PROPERTIES[0];
  let lowest = 5;
  for (const property of HANDOVER_CHECK_PROPERTIES) {
    const score = scores[property.key] ?? 0;
    if (score < lowest) {
      lowest = score;
      missing = property;
    }
  }
  assert.ok(missing !== undefined, 'a property is missing');
  const askQuestion = HANDOVER_CHECK_QUESTIONS.find(
    (question) => question.property === missing.key && Number(digits.charAt(question.n - 1)) < 2,
  );
  assert.ok(askQuestion !== undefined, 'the missing property has a question below 2');
  return { scores, missing: missing.key, ask: askQuestion.askFirst };
}

/* ------------------------------------------------------------------------------ the DOM */

interface ClientHarness {
  dom: JSDOM;
  window: JSDOM['window'];
  run(): void;
  dataLayer(): unknown[][];
  skwa: { name: string; payload: unknown }[];
  copied: string[];
}

/** The served `<main>` in a DOM, the client script executed in it, the events captured. */
function clientHarness(mainHtml: string, query = ''): ClientHarness {
  const dom = new JSDOM(`<!doctype html><html><head><title>Handover</title></head><body>${mainHtml}</body></html>`, {
    url: `https://handover.test${HANDOVER_CHECK_PATH}${query}`,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const window = dom.window;
  const skwa: { name: string; payload: unknown }[] = [];
  const copied: string[] = [];
  (window as unknown as { skwaTrack: (name: string, payload: unknown) => void }).skwaTrack = (name, payload) => {
    skwa.push({ name, payload });
  };
  Object.defineProperty(window.navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: (text: string): Promise<void> => {
        copied.push(text);
        return Promise.resolve();
      },
    },
  });
  return {
    dom,
    window,
    skwa,
    copied,
    run(): void {
      window.eval(HANDOVER_CHECK_JS);
    },
    dataLayer(): unknown[][] {
      const raw = (window as unknown as { dataLayer?: unknown[] }).dataLayer ?? [];
      return raw.map((entry) => Array.from(entry as ArrayLike<unknown>));
    },
  };
}

/** A jsdom-realm object as a plain Node object, for strict deep comparisons. */
function plain(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value)) as unknown;
}

function radio(window: JSDOM['window'], n: number, value: number): HTMLInputElement {
  const input = window.document.querySelector(`input[name="q${String(n)}"][value="${String(value)}"]`);
  assert.ok(input !== null, `q${String(n)} has a radio with value ${String(value)}`);
  return input as HTMLInputElement;
}

function answer(window: JSDOM['window'], digits: string): void {
  for (let n = 1; n <= 10; n += 1) {
    radio(window, n, Number(digits.charAt(n - 1))).checked = true;
  }
}

function submit(window: JSDOM['window']): void {
  const form = window.document.querySelector('form[aria-label="Handover risk check"]');
  assert.ok(form !== null, 'the form is on the page');
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
}

/* ------------------------------------------------------------------------------- the run */

before(async () => {
  fixture = makeFixture({
    specs: [
      { key: ON_KEY, hosts: [ON], displayName: 'Handover Works' },
      { key: OFF_KEY, hosts: [OFF], displayName: 'No Handover' },
    ],
  });
  for (const tenant of [ON_KEY, OFF_KEY]) {
    const db = new Database(fixture.sitePath(tenant));
    installMenuPackage(db, fixture.dir);
    db.close();
  }
  seedTenant(ON_KEY, 'Handover Works', true);
  seedTenant(OFF_KEY, 'No Handover', false);
  handle = await buildApp({ env: loadEnv(fixture.env) });
  port = await handle.app.listen({ port: 0, host: '127.0.0.1' }).then(() => {
    const address = handle.app.server.address();
    assert.ok(address !== null && typeof address === 'object', 'the app is listening on a port');
    return address.port;
  });
});

after(async () => {
  await handle.close();
  fixture.cleanup();
});

/* ------------------------------------------------------------------------------ the tests */

test('HC-1. an enabled tenant answers 200 with the amended head, the chrome and the ten questions', async () => {
  const res = await get(HANDOVER_CHECK_PATH);
  assert.equal(res.status, 200, res.body);
  assert.match(
    res.body,
    /<title>Software handover checklist and bus factor check — Handover Works<\/title>/,
    'the title names the page and the site',
  );
  assert.match(
    res.body,
    /<h1 class="display" style="max-width:30ch">The software handover checklist\.<\/h1>/,
    'amendment 1: the de-stuffed h1',
  );
  assert.ok(
    res.body.includes(`<meta name="description" content="${HANDOVER_CHECK_DESCRIPTION}">`),
    'amendment 1: the exact amended meta description',
  );
  assert.match(
    res.body,
    /<link rel="canonical" href="https:\/\/hc\.test\/tools\/handover-check">/,
    'the canonical for this host',
  );

  const faq = faqJsonLd(res.body);
  assert.equal(faq.length, 4, 'four Q&As in the FAQPage JSON-LD');
  assert.deepEqual(faq.map((entry) => entry.name), HANDOVER_CHECK_FAQ.map((entry) => entry.q));
  assert.deepEqual(faq.map((entry) => entry.text), HANDOVER_CHECK_FAQ.map((entry) => entry.a));
  assert.match(
    faq[3]!.text,
    /this site's own cookieless analytics records the address a page was loaded with/,
    'amendment 2: the amended Q4 answer is in the JSON-LD',
  );
  assert.doesNotMatch(faq[3]!.text, /nothing is sent, stored or logged/, 'amendment 2 dropped the old claim');

  // The site's own chrome: the shell, not a copy of it.
  assert.match(res.body, /<header class="site-header site-header--sticky">/, 'the site header');
  assert.match(res.body, /<nav aria-label="Main">/, 'the main menu');
  assert.match(res.body, /<a href="\/pricing">Pricing<\/a>/, 'the Pricing menu item');
  assert.match(
    res.body,
    /<a href="\/tools\/handover-check"[^>]*>Handover check<\/a>/,
    'the Handover check menu item resolves for a tenant with the setting',
  );
  assert.match(res.body, /<footer class="site-footer">/, 'the site footer');
  assert.match(res.body, /<link rel="stylesheet" href="\/theme\.css\?v=[0-9a-f]{6,64}">/, 'the tenant sheet');
  assert.match(res.body, /<main>/, 'the page inside <main>');

  const main = mainOf(res.body);
  assert.match(main, /Free tool · Handover risk check/, 'the hero eyebrow');
  assert.match(
    main,
    /Ten questions about who can change your system if the person who built it leaves — a bus factor check/,
    'amendment 1: the amended lede',
  );
  assert.doesNotMatch(main, /nothing stored/, 'amendment 1 dropped the "nothing stored" claim');
  assert.match(
    main,
    /Scored in the browser\. The result is written into the address so you can copy or share it\./,
    'amendment 2: the privacy line beside the submit',
  );
  assert.match(main, /<form class="form-card" action="\/tools\/handover-check" aria-label="Handover risk check" method="get" novalidate>/, 'the GET form');

  assert.equal([...main.matchAll(/<fieldset\b/g)].length, 10, 'ten fieldsets');
  for (const question of HANDOVER_CHECK_QUESTIONS) {
    const n = String(question.n);
    assert.ok(
      main.includes(
        `<fieldset aria-labelledby="q${n}-q" id="q${n}" style="border:0;border-top:1px solid var(--rule);padding:1.1rem 0 1.05rem;margin:0;min-width:0">`,
      ),
      `q${n}: the fieldset and its labelledby`,
    );
    const values = [...main.matchAll(new RegExp(`name="q${n}"[^>]*value="(\\d)"`, 'g'))].map((m) => String(m[1]));
    assert.deepEqual(values, ['2', '1', '0'], `q${n} carries the three options, strongest first`);
  }
  assert.match(main, /<script defer src="\/_js\/handover-check\.js"><\/script>/, 'the page loads its script');
});

test('HC-2. a tenant without the setting has no tool: 404, and the sitemap follows the same predicate', async () => {
  const res = await get(HANDOVER_CHECK_PATH, OFF);
  assert.equal(res.status, 404, res.body);
  assert.equal((res.json as { error?: { code?: string } }).error?.code, 'SKW_E_RT_PAGE_NOT_FOUND');
  const run = await get(`${HANDOVER_CHECK_PATH}?a=1221222202`, OFF);
  assert.equal(run.status, 404, 'a shared result link on a site without the tool is still the ordinary 404');

  const offSitemap = await get('/sitemap.xml', OFF);
  assert.equal(offSitemap.status, 200, offSitemap.body);
  assert.ok(
    !offSitemap.body.includes(`${HANDOVER_CHECK_PATH}</loc>`),
    `the setting is off, so the sitemap omits the tool: ${offSitemap.body}`,
  );

  const sitemap = await get('/sitemap.xml');
  assert.equal(sitemap.status, 200, sitemap.body);
  const locs = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) =>
    String(m[1]).replace(`https://${ON}`, ''),
  );
  assert.ok(locs.includes(HANDOVER_CHECK_PATH), `the tool is in the enabled tenant's sitemap: ${JSON.stringify(locs)}`);
  assert.ok(locs.length > 0, 'a sitemap with no URLs proves nothing');
  for (const path of locs) {
    const page = await get(path);
    assert.equal(page.status, 200, `${path} is invited to a crawler but answers ${String(page.status)}`);
  }
});

test('HC-3. one CTA in <main>, carrying its flag: no email field and no off-site form', async () => {
  const res = await get(HANDOVER_CHECK_PATH);
  assert.equal(res.status, 200, res.body);
  const main = mainOf(res.body);
  const contacts = [...main.matchAll(/<a\b[^>]*href="\/contact"[^>]*>/g)].map((m) => m[0]);
  assert.equal(contacts.length, 1, 'exactly one anchor to /contact in <main>');
  assert.ok(contacts[0]!.includes('data-handover-check-cta'), 'the CTA carries data-handover-check-cta');
  assert.ok(contacts[0]!.includes('class="btn"'), 'the CTA is the theme button');
  assert.ok(main.includes(`>${HANDOVER_CHECK_CTA_LABEL}</a>`), 'the exact CTA text');
  assert.equal(
    [...main.matchAll(/<a\b[^>]*class="btn"[^>]*>/g)].length,
    1,
    'the CTA is the only button-shaped link in <main>',
  );
  const buttons = [...main.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((m) => String(m[1]));
  assert.deepEqual(
    buttons,
    ['Show the missing property', 'Copy the summary'],
    'the submit and the copy control are the only buttons',
  );
  assert.doesNotMatch(main, /type="email"/, 'there is no email field on the page');
  assert.doesNotMatch(main, /action="https?:/, 'the form never posts off-site');
  assert.equal(HANDOVER_CHECK_CTA_HREF, '/contact');
});

test('HC-4. the page writes nothing: the rows, the version and the data version are unchanged', async () => {
  // Warm-up: the first render a tenant serves loads its plugin registry, and that is boot cost.
  await get(HANDOVER_CHECK_PATH);

  const db = new Database(fixture.sitePath(ON_KEY));
  db.pragma('busy_timeout = 5000');
  try {
    const counts = (): Record<string, number> => ({
      pages: (db.prepare('SELECT COUNT(*) AS n FROM cms_page').get() as { n: number }).n,
      settings: (db.prepare('SELECT COUNT(*) AS n FROM cms_settings').get() as { n: number }).n,
    });
    const before = counts();
    const versionBefore = Number(db.pragma('user_version', { simple: true }));
    const dataBefore = Number(db.pragma('data_version', { simple: true }));

    for (const path of [
      HANDOVER_CHECK_PATH,
      `${HANDOVER_CHECK_PATH}?a=1221222202`,
      `${HANDOVER_CHECK_PATH}?a=2222222222`,
      `${HANDOVER_CHECK_PATH}?a=0000100000`,
      HANDOVER_CHECK_SCRIPT_PATH,
    ]) {
      const res = await get(path);
      assert.equal(res.status, 200, `${path}: ${res.body}`);
    }

    assert.deepEqual(counts(), before, 'no page or settings row is written by a request');
    assert.equal(Number(db.pragma('user_version', { simple: true })), versionBefore, 'the schema version is unchanged');
    assert.equal(Number(db.pragma('data_version', { simple: true })), dataBefore, 'no other connection committed a write');
  } finally {
    db.close();
  }
});

test('HC-5. the script route answers 200 text/javascript with an ETag, and the page loads it', async () => {
  const res = await get(HANDOVER_CHECK_SCRIPT_PATH);
  assert.equal(res.status, 200, res.body);
  assert.match(String(res.headers['content-type'] ?? ''), /^text\/javascript; charset=utf-8$/);
  assert.equal(res.headers['cache-control'], 'public, max-age=0, must-revalidate');
  assert.match(String(res.headers['etag'] ?? ''), /^"[0-9a-f]{32}"$/);
  assert.match(res.body, /window\.dataLayer = window\.dataLayer \|\| \[\];/, 'the GA4-shaped dataLayer');
  assert.match(res.body, /data-handover-check-result/, 'it reads the result marker');
  assert.match(res.body, /tool_run/);
  assert.match(res.body, /cta_click/);
  assert.match(res.body, /window\.skwaTrack\('tool_run'/, 'the site analytics tracker gets the run');
  assert.match(res.body, /window\.skwaTrack\('cta_click'/, 'the site analytics tracker gets the CTA press');
  assert.match(res.body, /handover-check:' \+ result\.missingKey/, 'skwaTrack receives the missing-property key, not the digits');
  assert.match(res.body, /data-handover-check-cta/);
  assert.match(res.body, /data-handover-check-copy/);
  assert.match(res.body, /navigator\.clipboard\.writeText/);
  assert.match(res.body, /__skwHandoverCheckBound/, 'the document listener flag guards a double init');

  const page = await get(HANDOVER_CHECK_PATH);
  assert.match(page.body, /<script defer src="\/_js\/handover-check\.js"><\/script>/);
});

test('HC-6. the question data: ten questions, two per property, three options each, ask-first', () => {
  assert.equal(HANDOVER_CHECK_QUESTIONS.length, 10);
  assert.deepEqual(
    HANDOVER_CHECK_QUESTIONS.map((question) => question.n),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  );
  assert.deepEqual(
    HANDOVER_CHECK_QUESTIONS.map((question) => question.property),
    ['auditable', 'guarded', 'bounded', 'measured', 'owned', 'guarded', 'owned', 'bounded', 'auditable', 'measured'],
    'the property mapping, in page order',
  );
  assert.deepEqual(
    HANDOVER_CHECK_PROPERTIES.map((property) => property.name),
    ['Measured', 'Guarded', 'Bounded', 'Auditable', 'Owned'],
    'the tie-break order',
  );
  for (const property of HANDOVER_CHECK_PROPERTIES) {
    assert.equal(
      HANDOVER_CHECK_QUESTIONS.filter((question) => question.property === property.key).length,
      2,
      `${property.name} owns two questions`,
    );
    assert.ok(property.definition.length > 0, `${property.name} has a handover definition`);
  }
  for (const question of HANDOVER_CHECK_QUESTIONS) {
    assert.deepEqual(question.options.map((option) => option.value), [2, 1, 0], `q${String(question.n)} three options`);
    assert.equal(new Set(question.options.map((option) => option.label)).size, 3, `q${String(question.n)} labels are distinct`);
    assert.ok(question.statement.endsWith('.'), `q${String(question.n)} statement ends with a full stop`);
    assert.ok(question.askFirst.endsWith('?'), `q${String(question.n)} ask-first is a question`);
  }
  assert.deepEqual(
    HANDOVER_CHECK_QUESTIONS.map((question) => question.summaryLabel),
    ['Documentation', 'Access', 'Deployment', 'Tests', 'Data', 'Incident response', 'Domain and accounts', 'Second maintainer', 'Runbook', 'Rollback'],
  );

  // The worked example (DESIGN.md §6): 1,2,2,1,2,2,2,2,0,2 → 3·4·4·1·4, missing Auditable, Ask first Q1.
  const worked = scoreDigits('1221222202');
  assert.deepEqual(worked.scores, { measured: 3, guarded: 4, bounded: 4, auditable: 1, owned: 4 });
  assert.equal(worked.missing, 'auditable');
  assert.equal(worked.ask, HANDOVER_CHECK_QUESTIONS[0]!.askFirst);
  // The one-person example: tie at 0 goes to Measured; Ask first is Q4's sentence.
  const one = scoreDigits('0000100000');
  assert.deepEqual(one.scores, { measured: 0, guarded: 0, bounded: 0, auditable: 0, owned: 1 });
  assert.equal(one.missing, 'measured');
  assert.equal(one.ask, HANDOVER_CHECK_QUESTIONS[3]!.askFirst);
  // All strong: the none result.
  const strong = scoreDigits('2222222222');
  assert.equal(strong.missing, null);
  assert.equal(strong.ask, HANDOVER_CHECK_ALL_STRONG_ASK);

  assert.equal(handoverCheckTitle('Arnavia'), 'Software handover checklist and bus factor check — Arnavia');
  assert.equal(handoverCheckTitle('   '), 'Software handover checklist and bus factor check');
});

test('HC-7. the setting: absent / wrong type / invalid JSON is disabled, true is enabled', () => {
  const probe = new Database(join(fixture.dir, 'setting-probe.db'));
  try {
    probe.exec(
      `CREATE TABLE cms_settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, type TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT '')`,
    );
    assert.equal(handoverCheckEnabled(probe), false, 'absent row: disabled');
    const put = probe.prepare(
      `INSERT INTO cms_settings (key, value_json, type) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, type = excluded.type`,
    );
    put.run(HANDOVER_CHECK_SETTING, 'true', 'bool');
    assert.equal(handoverCheckEnabled(probe), true, 'true → enabled');
    put.run(HANDOVER_CHECK_SETTING, 'false', 'bool');
    assert.equal(handoverCheckEnabled(probe), false);
    put.run(HANDOVER_CHECK_SETTING, 'true', 'string');
    assert.equal(handoverCheckEnabled(probe), false, 'wrong type: disabled');
    put.run(HANDOVER_CHECK_SETTING, '{nope', 'bool');
    assert.equal(handoverCheckEnabled(probe), false, 'invalid JSON: disabled');
    put.run(HANDOVER_CHECK_SETTING, '1', 'bool');
    assert.equal(handoverCheckEnabled(probe), false, 'a non-boolean JSON value: disabled');
    put.run(HANDOVER_CHECK_SETTING, '"true"', 'bool');
    assert.equal(handoverCheckEnabled(probe), false, 'a JSON string: disabled');
  } finally {
    probe.close();
  }
  const empty = new Database(join(fixture.dir, 'setting-empty.db'));
  try {
    assert.equal(handoverCheckEnabled(empty), false, 'no cms_settings table: disabled, no throw');
  } finally {
    empty.close();
  }
});

test('HC-8. sitePageExists: the header nav row resolves only where the setting is on', async () => {
  const on = await get(HANDOVER_CHECK_PATH);
  assert.equal(on.status, 200, on.body);
  assert.match(
    on.body,
    /<a href="\/tools\/handover-check" aria-current="page">Handover check<\/a>/,
    'on the tool page the nav row renders and marks itself current',
  );
  const onPricing = await get('/pricing');
  assert.equal(onPricing.status, 200, onPricing.body);
  assert.match(
    onPricing.body,
    /<a href="\/tools\/handover-check">Handover check<\/a>/,
    'the same header row renders on every page of a tenant with the setting',
  );

  // Off: the tool is a 404 and the seeded nav row is refused, not rendered — the /jobs precedent
  // (loadNav refuses a menu entry pointing at a page the site does not have).
  const off = await get(HANDOVER_CHECK_PATH, OFF);
  assert.equal(off.status, 404, off.body);
  const offPricing = await get('/pricing', OFF);
  assert.equal(offPricing.status, 500, 'the unresolved nav row refuses the render');
  assert.equal((offPricing.json as { error?: { code?: string } }).error?.code, 'SKW_E_RT_NAV_TARGET_MISSING');
});

test('HC-9. no request input reaches the document, and the body has the one script tag', async () => {
  const bare = await get(HANDOVER_CHECK_PATH);
  assert.equal(bare.status, 200, bare.body);
  const attack = `<script>alert(1)</script>`;
  const query =
    `?a=${encodeURIComponent(attack)}&q=${encodeURIComponent(attack)}` +
    `&statement=${encodeURIComponent('</script><script>alert(2)</script>')}`;
  const res = await get(`${HANDOVER_CHECK_PATH}${query}`);
  assert.equal(res.status, 200, 'the route takes no input and still answers the page');
  assert.doesNotMatch(res.body, /<script>alert\(1\)<\/script>/, 'the query string never reaches the document as markup');
  assert.ok(!res.body.includes('alert(1)'), 'the query string is not reflected at all');
  assert.ok(!res.body.includes('alert(2)'), 'a </script> attempt is not reflected either');
  const main = mainOf(res.body);
  assert.equal(mainOf(bare.body), main, 'the body is byte-identical for any query string');
  assert.equal([...main.matchAll(/<script\b/g)].length, 1, 'exactly one script tag in <main>');
  assert.equal([...main.matchAll(/<\/script>/g)].length, 1, 'exactly one closing script tag in <main>');
  assert.match(main, /<script defer src="\/_js\/handover-check\.js"><\/script>/);

  // An invalid ?a= is ignored by the server too: the page is the same empty form.
  const invalid = await get(`${HANDOVER_CHECK_PATH}?a=9999999999`);
  assert.equal(invalid.status, 200, invalid.body);
  assert.equal(mainOf(invalid.body), main);
});

test('HC-10. the nav pilot re-creates a script with src on a swap, and chromeCss carries the footer rule', () => {
  assert.match(NAV_PILOT_JS, /if \(old\.src\) \{/, 'the pilot has an external-script branch');
  assert.match(
    NAV_PILOT_JS,
    /s\.src = old\.getAttribute\('src'\) \|\| old\.src/,
    'the fresh element carries the same src',
  );
  assert.match(NAV_PILOT_JS, /old\.parentNode\.replaceChild\(s, old\)/, 'inline and external both replace the inert node');

  const chrome: SiteChrome = {
    title: 'Handover Works',
    logoKey: '',
    headerSticky: true,
    footerSticky: false,
    footerText: '',
    themeCss: '',
    description: '',
  };
  const css = chromeCss(chrome);
  const start = css.indexOf('@media (max-width:46rem){');
  assert.ok(start >= 0, 'the chrome declares the phone breakpoint');
  const end = css.indexOf('\n}', start);
  assert.ok(end > start, 'the phone block is closed');
  const phoneBlock = css.slice(start, end);
  assert.ok(
    phoneBlock.includes('.site-footer .site-menu{width:auto!important;flex-wrap:wrap!important}'),
    'amendment 3: the footer wrap rule lives inside the phone block',
  );
});

test('HC-11. the four FAQ answers are the same strings in the visible band and the JSON-LD', async () => {
  const res = await get(HANDOVER_CHECK_PATH);
  assert.equal(res.status, 200, res.body);
  const main = mainOf(res.body);
  const faqBand = /<section class="band" id="questions">([\s\S]*?)<\/section>/.exec(main);
  assert.ok(faqBand !== null, 'the FAQ band is a section of its own');
  for (const entry of HANDOVER_CHECK_FAQ) {
    assert.ok(faqBand[1]!.includes(`>${entry.q}</summary>`), `the question is visible: ${entry.q}`);
    assert.ok(faqBand[1]!.includes(`>${entry.a}</p>`), `the answer is visible: ${entry.q}`);
  }
  const ld = faqJsonLd(res.body);
  assert.equal(ld.length, 4);
  for (let i = 0; i < HANDOVER_CHECK_FAQ.length; i += 1) {
    assert.equal(ld[i]!.name, HANDOVER_CHECK_FAQ[i]!.q, 'the JSON-LD question is the visible question');
    assert.equal(ld[i]!.text, HANDOVER_CHECK_FAQ[i]!.a, 'the JSON-LD answer is the visible answer');
  }
});

test('HC-12. ?a= restores the answers and renders the worked result — exact scores, summary and events', async () => {
  const page = await get(`${HANDOVER_CHECK_PATH}?a=1221222202`);
  assert.equal(page.status, 200, page.body);
  const h = clientHarness(mainOf(page.body), '?a=1221222202');
  try {
    h.run();
    const doc = h.window.document;

    for (const [n, value] of [
      [1, 1],
      [2, 2],
      [3, 2],
      [4, 1],
      [5, 2],
      [6, 2],
      [7, 2],
      [8, 2],
      [9, 0],
      [10, 2],
    ] as [number, number][]) {
      assert.equal(radio(h.window, n, value).checked, true, `q${String(n)} checks the ${String(value)} radio`);
    }

    const sheet = doc.getElementById('check');
    const band = doc.querySelector('[data-handover-check-result]') as HTMLElement;
    assert.equal(sheet?.hidden, true, 'the sheet is hidden');
    assert.equal(band.hidden, false, 'the result band is unhidden');

    assert.equal(band.querySelector('[data-handover-check-heading]')?.textContent, 'The missing property is Auditable.');
    assert.equal(
      band.querySelector('[data-handover-check-definition]')?.textContent,
      'Auditable: what the system is, and what was done to it, can be read from records.',
    );
    assert.equal(
      band.querySelector('[data-handover-check-ask]')?.textContent,
      'Where is the document that explains how the system fits together, and who other than its author has read it?',
    );

    const rows = [...band.querySelectorAll('[data-handover-check-scores] li')].map((li) => ({
      text: li.textContent,
      style: li.getAttribute('style'),
    }));
    assert.deepEqual(rows, [
      { text: 'Measured3 of 4', style: null },
      { text: 'Guarded4 of 4', style: null },
      { text: 'Bounded4 of 4', style: null },
      { text: 'Auditable1 of 4 · missing', style: 'color:var(--ink);font-weight:600' },
      { text: 'Owned4 of 4', style: null },
    ]);

    const expectedSummary = [
      'Handover risk check',
      '',
      'Missing property: Auditable',
      'Auditable: what the system is, and what was done to it, can be read from records.',
      '',
      'Ask first: Where is the document that explains how the system fits together, and who other than its author has read it?',
      '',
      'Answers',
      '1. Documentation — Partly',
      '2. Access — Yes',
      '3. Deployment — Yes',
      '4. Tests — Partly',
      '5. Data — Yes',
      '6. Incident response — Yes',
      '7. Domain and accounts — Yes',
      '8. Second maintainer — Yes',
      '9. Runbook — No',
      '10. Rollback — Yes',
      '',
      HANDOVER_CHECK_DID_NOT,
    ].join('\n');
    assert.equal(doc.getElementById('summary')?.textContent, expectedSummary, 'the exact §7 summary');
    assert.equal(h.window.location.search, '?a=1221222202', 'the address carries the ten digits');
    assert.equal(band.getAttribute('data-handover-check-counted'), '1');

    const layer = h.dataLayer();
    const runs = layer.filter((entry) => entry[1] === 'tool_run');
    assert.equal(runs.length, 1, 'one tool_run pushed');
    assert.deepEqual(plain(runs[0]![2]), { tool: 'handover-check' });
    assert.ok(!JSON.stringify(layer).includes('1221222202'), 'no answer digits in the dataLayer payload');
    assert.deepEqual(
      plain(h.skwa.filter((call) => call.name === 'tool_run')),
      [{ name: 'tool_run', payload: { t: 'handover-check:auditable', tk: 'tool' } }],
      'skwaTrack receives the missing-property key only',
    );

    // The CTA click: one cta_click, the CTA's words and resolved URL.
    const cta = doc.querySelector('[data-handover-check-cta]') as HTMLAnchorElement;
    cta.addEventListener('click', (event) => event.preventDefault());
    cta.click();
    const ctaRuns = h.dataLayer().filter((entry) => entry[1] === 'cta_click');
    assert.equal(ctaRuns.length, 1, 'one cta_click pushed');
    assert.deepEqual(plain(ctaRuns[0]![2]), {});
    assert.deepEqual(
      plain(h.skwa.filter((call) => call.name === 'cta_click')),
      [
        {
          name: 'cta_click',
          payload: { t: HANDOVER_CHECK_CTA_LABEL, tu: 'https://handover.test/contact', tk: 'internal' },
        },
      ],
    );

    // The copy control: the summary text, and the label reads Copied.
    const copy = doc.querySelector('[data-handover-check-copy]') as HTMLButtonElement;
    copy.click();
    await Promise.resolve();
    assert.deepEqual(h.copied, [expectedSummary], 'the clipboard receives the summary');
    assert.equal(copy.textContent, 'Copied.');
  } finally {
    h.dom.window.close();
  }
});

test('HC-13. an unanswered question blocks scoring: exact alert, invalid fieldset, focus', async () => {
  const page = await get(HANDOVER_CHECK_PATH);
  assert.equal(page.status, 200, page.body);
  const h = clientHarness(mainOf(page.body));
  try {
    h.run();
    const doc = h.window.document;

    // Nine answered, question 3 left out.
    for (const [n, value] of [
      [1, 1],
      [2, 2],
      [4, 1],
      [5, 2],
      [6, 2],
      [7, 2],
      [8, 2],
      [9, 0],
      [10, 2],
    ] as [number, number][]) {
      radio(h.window, n, value).checked = true;
    }

    submit(h.window);

    const form = doc.querySelector('form[aria-label="Handover risk check"]') as HTMLFormElement;
    const errors = [...form.querySelectorAll('p[role="alert"]')];
    assert.equal(errors.length, 1, 'one alert for the one unanswered question');
    const alert = errors[0]!;
    assert.equal(alert.id, 'err-3');
    assert.equal(
      alert.textContent,
      "Question 3 is unanswered: A change can be released to production by someone who did not write it, following written steps, from a machine that is not the builder's laptop.",
      'the exact sentence, the statement own full stop',
    );
    assert.equal(form.firstElementChild, alert, 'the alert is at the top of the form');
    assert.equal(alert.getAttribute('style'), 'margin:0 0 1rem;padding:.75rem 1rem;border:1px solid var(--accent);border-radius:14px;background:color-mix(in srgb,var(--accent) 9%,var(--surface));font-size:.92rem;font-weight:600;color:var(--ink)');

    const fieldset = doc.getElementById('q3') as HTMLElement;
    assert.equal(fieldset.getAttribute('aria-invalid'), 'true');
    assert.equal(fieldset.getAttribute('aria-describedby'), 'err-3');
    assert.ok(fieldset.getAttribute('style')?.startsWith('border:1px solid var(--accent);border-radius:14px'), 'the invalid block');
    assert.equal(doc.querySelectorAll('[aria-invalid="true"]').length, 1, 'only the unanswered fieldset is marked');
    assert.equal(doc.activeElement?.id, 'err-3', 'focus moved to the first message');
    assert.equal(doc.querySelector('[data-handover-check-result]')?.hasAttribute('hidden'), true, 'no result is shown');
    assert.equal((doc.getElementById('check') as HTMLElement).hidden, false, 'the sheet stays');
    assert.equal(h.window.location.search, '', 'no ?a= is written on an incomplete form');
    assert.equal(h.dataLayer().filter((entry) => entry[1] === 'tool_run').length, 0, 'no tool_run for an incomplete form');

    // Two unanswered: two alerts, in question order, before the strip.
    radio(h.window, 1, 1).checked = false;
    submit(h.window);
    const two = [...form.querySelectorAll('p[role="alert"]')];
    assert.deepEqual(two.map((p) => p.id), ['err-1', 'err-3'], 'question order');
    assert.ok(
      (two[0]!.compareDocumentPosition(two[1]!) & h.window.Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
      'err-1 precedes err-3',
    );
    assert.equal(form.firstElementChild, two[0]);

    // Answer both and submit: errors clear, the result renders, ?a= is written.
    radio(h.window, 1, 1).checked = true;
    radio(h.window, 3, 2).checked = true;
    submit(h.window);
    assert.equal(form.querySelectorAll('p[role="alert"]').length, 0, 'errors are cleared on a complete submit');
    assert.equal(doc.getElementById('q3')?.getAttribute('aria-invalid'), null);
    assert.equal(doc.getElementById('q3')?.getAttribute('aria-describedby'), null);
    assert.equal(doc.getElementById('check')?.hidden, true);
    assert.equal((doc.querySelector('[data-handover-check-result]') as HTMLElement).hidden, false);
    assert.equal(
      doc.querySelector('[data-handover-check-heading]')?.textContent,
      'The missing property is Auditable.',
    );
    assert.equal(h.window.location.search, '?a=1221222202');
    assert.equal(h.dataLayer().filter((entry) => entry[1] === 'tool_run').length, 1, 'one tool_run on the rendered result');
  } finally {
    h.dom.window.close();
  }
});

test('HC-14. ?a=2222222222 is the all-strong result: no property missing, exact summary, none event', async () => {
  const page = await get(`${HANDOVER_CHECK_PATH}?a=2222222222`);
  assert.equal(page.status, 200, page.body);
  const h = clientHarness(mainOf(page.body), '?a=2222222222');
  try {
    h.run();
    const doc = h.window.document;
    const band = doc.querySelector('[data-handover-check-result]') as HTMLElement;
    assert.equal(band.querySelector('[data-handover-check-heading]')?.textContent, 'No property is missing.');
    assert.equal(
      band.querySelector('[data-handover-check-definition]')?.textContent,
      HANDOVER_CHECK_ALL_STRONG_DEFINITION,
    );
    assert.equal(band.querySelector('[data-handover-check-ask]')?.textContent, HANDOVER_CHECK_ALL_STRONG_ASK);
    const rows = [...band.querySelectorAll('[data-handover-check-scores] li')].map((li) => ({
      text: li.textContent,
      style: li.getAttribute('style'),
    }));
    assert.deepEqual(rows, [
      { text: 'Measured4 of 4', style: null },
      { text: 'Guarded4 of 4', style: null },
      { text: 'Bounded4 of 4', style: null },
      { text: 'Auditable4 of 4', style: null },
      { text: 'Owned4 of 4', style: null },
    ]);
    const expectedSummary = [
      'Handover risk check',
      '',
      'Missing property: none. Every answer was the strongest option; all five properties score 4 of 4.',
      '',
      'Ask first: Ask for the last release: who deployed it, from which machine, and where the rollback is written down.',
      '',
      'Answers',
      '1. Documentation — Yes',
      '2. Access — Yes',
      '3. Deployment — Yes',
      '4. Tests — Yes',
      '5. Data — Yes',
      '6. Incident response — Yes',
      '7. Domain and accounts — Yes',
      '8. Second maintainer — Yes',
      '9. Runbook — Yes',
      '10. Rollback — Yes',
      '',
      HANDOVER_CHECK_DID_NOT,
    ].join('\n');
    assert.equal(doc.getElementById('summary')?.textContent, expectedSummary, 'the exact §8 summary');
    assert.deepEqual(
      plain(h.skwa.filter((call) => call.name === 'tool_run')),
      [{ name: 'tool_run', payload: { t: 'handover-check:none', tk: 'tool' } }],
      'the all-strong run is handover-check:none, never the digits',
    );
  } finally {
    h.dom.window.close();
  }
});

test('HC-15. the three example links produce the three documented results', async () => {
  const expectations: { digits: string; missing: string; ask: string; summaryLine: string }[] = [
    {
      digits: '0000100000',
      missing: 'Measured',
      ask: 'What runs before a release, and what does it tell you when it fails?',
      summaryLine: 'Missing property: Measured',
    },
    {
      digits: '2222222222',
      missing: 'No property is missing.',
      ask: HANDOVER_CHECK_ALL_STRONG_ASK,
      summaryLine: 'Missing property: none.',
    },
    {
      digits: '1221222202',
      missing: 'Auditable',
      ask: 'Where is the document that explains how the system fits together, and who other than its author has read it?',
      summaryLine: 'Missing property: Auditable',
    },
  ];
  for (const expectation of expectations) {
    const page = await get(`${HANDOVER_CHECK_PATH}?a=${expectation.digits}`);
    assert.equal(page.status, 200, page.body);
    assert.ok(
      mainOf(page.body).includes(
        `<a data-skw-noajax href="${HANDOVER_CHECK_PATH}?a=${expectation.digits}">`,
      ),
      `the example link for ${expectation.digits} carries data-skw-noajax`,
    );
    const h = clientHarness(mainOf(page.body), `?a=${expectation.digits}`);
    try {
      h.run();
      const doc = h.window.document;
      const heading = doc.querySelector('[data-handover-check-heading]')?.textContent;
      assert.equal(
        heading,
        expectation.missing === 'No property is missing.'
          ? 'No property is missing.'
          : `The missing property is ${expectation.missing}.`,
        `${expectation.digits}: the heading`,
      );
      assert.equal(doc.querySelector('[data-handover-check-ask]')?.textContent, expectation.ask, `${expectation.digits}: Ask first`);
      assert.ok(
        doc.getElementById('summary')?.textContent?.startsWith(`Handover risk check\n\n${expectation.summaryLine}`),
        `${expectation.digits}: the summary says what is missing`,
      );
    } finally {
      h.dom.window.close();
    }
  }
});

test('HC-16. a second execution on the same DOM re-wires and never double-counts', async () => {
  const page = await get(`${HANDOVER_CHECK_PATH}?a=1221222202`);
  assert.equal(page.status, 200, page.body);
  const h = clientHarness(mainOf(page.body), '?a=1221222202');
  try {
    h.run();
    const doc = h.window.document;
    assert.equal(h.dataLayer().filter((entry) => entry[1] === 'tool_run').length, 1);

    // A re-run of the script on the same DOM (not a swap): no second tool_run, no second listener.
    h.run();
    h.run();
    assert.equal(h.dataLayer().filter((entry) => entry[1] === 'tool_run').length, 1, 'tool_run fires once per result');

    const cta = doc.querySelector('[data-handover-check-cta]') as HTMLAnchorElement;
    cta.addEventListener('click', (event) => event.preventDefault());
    cta.click();
    cta.click();
    assert.equal(h.dataLayer().filter((entry) => entry[1] === 'cta_click').length, 2, 'one listener, one event per click');
    assert.equal(h.skwa.filter((call) => call.name === 'cta_click').length, 2);

    // The copy button still works after the re-runs (wired once, not zero times).
    const copy = doc.querySelector('[data-handover-check-copy]') as HTMLButtonElement;
    copy.click();
    await Promise.resolve();
    assert.equal(h.copied.length, 1, 'one copy per click');
    assert.equal(copy.textContent, 'Copied.');
  } finally {
    h.dom.window.close();
  }
});
