/**
 * The Role scoper: `GET /tools/role-scoper` over real HTTP, against a real tenant database.
 *
 * What this file proves, in the order the tests appear:
 *
 *   1. a tenant with the job board answers 200 with the page's own head — the amended description,
 *      the canonical, the FAQPage JSON-LD — the site's chrome, the empty form and the one script;
 *   2. a tenant with **no** job board has no scoper: the address is the site's ordinary 404 and the
 *      sitemap does not name it (the board is the feature, the tool is the board's);
 *   3. every failed check is one plain sentence naming its field, rendered at the top of the form
 *      with the field marked invalid — and `Budget from …` is `parseRateDollars`' own sentence;
 *   4. the example query renders the draft advert in the advert's own field set, with
 *      `jobDetailBody`'s markup and formatters (`$90/hour`, `2 days a week`, `Remote`,
 *      `Newcastle NSW`);
 *   5. the listing that produced it validates like a real role post, and a broken one is refused;
 *   6. exactly one anchor to `/portal/register?role=advertiser`, carrying `data-role-scoper-cta`;
 *   7. the same query twice is the same result block — the URL is the whole state;
 *   8. an empty budget says `rate on application` and no dollar figure is invented;
 *   9. a `place` (or `discipline`) carrying `<script>` is escaped;
 *  10. nothing is written: `p_jobboard_job`, `cms_page`, `user_version` and `data_version` are the
 *      same before and after a batch of runs;
 *  11. the script route answers 200 `text/javascript` and the page loads it;
 *  12. the sitemap names `/tools/role-scoper` on the board tenant and every `<loc>` answers 200;
 *  13. 20 runs an hour from one address are answered, the 21st is a 429 with the plain sentence
 *      on the site's own page, and a bare page view is not a run.
 *
 * The board is installed through `installPlugin()` — the same call `skwctl plugin install` makes —
 * so the facade grant, the tables and the manifest row are the real ones.
 */
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';

import { loadEnv } from '../app/env.ts';
import { buildApp, type AppHandle } from '../app/main.ts';
import { installPlugin } from '../app/plugins/install.ts';
import { packageRootHash } from '../app/plugins/manifest.ts';
import type { WorkMode } from '../app/accounts/policy.ts';
import {
  ROLE_SCOPER_CTA_HREF,
  ROLE_SCOPER_DESCRIPTION,
  ROLE_SCOPER_MAX_RUNS,
  ROLE_SCOPER_PATH,
  ROLE_SCOPER_RATE_LIMIT_MESSAGE,
  ROLE_SCOPER_SCRIPT_PATH,
  buildListing,
  readRoleScoper,
  validateListing,
  type RoleScoperListing,
  type RoleScoperQuery,
} from '../app/render/role-scoper.ts';
import { REPO, makeFixture, type Fixture } from './helpers/fixture.ts';
import { installMenuPackage } from './helpers/menu-package.ts';
import { call, type Res } from './helpers/http.ts';

const JOBBOARD = join(REPO, 'plugins', 'jobboard');
const DIGEST = 'sha256:role-scoper';
const BOARD = 'board.test';
const NOBOARD = 'noboard.test';

/** The brief's example run (DESIGN.md 3, first example). */
const EXAMPLE_QUERY =
  'discipline=ad-ops&discipline=analytics&hours=16&days=2&from=90&to=120&place=Newcastle+NSW&arrangement=remote';

let fixture: Fixture;
let handle: AppHandle;
let port = 0;

/** Install the board the way the CLI does: the copied tree, the tables, the enabled row. */
function installBoard(tenant: string): void {
  const { root } = packageRootHash(JOBBOARD);
  const report = join(fixture.dir, `jobboard-report-${tenant}.json`);
  writeFileSync(
    report,
    `${JSON.stringify({
      plugin: 'jobboard',
      version: '1.0.0',
      root_hash: root,
      runner_image_digest: DIGEST,
      ran_at: '2026-10-28T00:00:00.000Z',
      passed: 1,
      failed: 0,
    })}\n`,
  );
  installPlugin({
    siteDb: fixture.sitePath(tenant),
    pluginsRoot: join(fixture.dir, 'plugins'),
    sourceDir: JOBBOARD,
    allowUnsigned: true,
    testReportPath: report,
    runnerImageDigest: DIGEST,
    enable: true,
  });
}

/** The chrome and the menu a site has after an operator has opened the Site screen. */
function seedSite(tenant: string, title: string): void {
  const db = new Database(fixture.sitePath(tenant));
  db.pragma('busy_timeout = 5000');
  try {
    const setting = db.prepare(
      `INSERT INTO cms_settings (key, value_json, type, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
    );
    setting.run('site.title', JSON.stringify(title), 'string', '2026-10-01T00:00:00.000Z');
    setting.run('site.footer_text', JSON.stringify(`© 2026 ${title}`), 'string', '2026-10-01T00:00:00.000Z');
    setting.run('site.header_sticky', JSON.stringify(true), 'bool', '2026-10-01T00:00:00.000Z');
    setting.run('site.footer_sticky', JSON.stringify(false), 'bool', '2026-10-01T00:00:00.000Z');
    const nav = db.prepare(
      `INSERT INTO cms_nav (location, label, href_kind, href_target, position, visible)
       VALUES (?, ?, 'page', ?, ?, 1)`,
    );
    // `Role scoper` has no `cms_page` row: `sitePageExists` has to resolve it for a board tenant or
    // `loadNav` refuses the row and the whole site 500s on its own menu.
    nav.run('header', 'Jobs', '/jobs', 0);
    nav.run('header', 'Role scoper', ROLE_SCOPER_PATH, 1);
    nav.run('header', 'Pricing', '/pricing', 2);
    nav.run('footer', 'Privacy', '/pricing', 0);
  } finally {
    db.close();
  }
}

function get(path: string, host = BOARD): Promise<Res> {
  return call({ port, path, host });
}

/** The query string as Fastify hands it to a handler: one string, or several for a repeat. */
function queryOf(qs: string): RoleScoperQuery {
  const out: Record<string, string | string[]> = {};
  for (const [key, value] of new URLSearchParams(qs)) {
    const prev = out[key];
    if (prev === undefined) out[key] = value;
    else if (Array.isArray(prev)) prev.push(value);
    else out[key] = [prev, value];
  }
  return out;
}

/** The `<section id="result">` block of a page, or `''` when the page has no result. */
function resultBlock(html: string): string {
  // The served body is re-serialised by `renderStoredBody`, whose attribute order is the house rule
  // (`sortAttrs` in app/editor/html.ts): `class`, then `data-*` alphabetically, then the rest
  // alphabetically — so the result marker is matched on `data-role-scoper-result`, not on `id`.
  const match = /<section[^>]*data-role-scoper-result[^>]*>[\s\S]*?<\/section>/.exec(html);
  return match === null ? '' : match[0];
}

function countAnchors(html: string, href: string): number {
  return [...html.matchAll(new RegExp(`href="${href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'g'))].length;
}

before(async () => {
  fixture = makeFixture({
    specs: [
      { key: 'board', hosts: [BOARD], displayName: 'Board' },
      { key: 'noboard', hosts: [NOBOARD], displayName: 'No board' },
    ],
  });
  installBoard('board');
  // The site bar is the `menu` package's feature; the header assertions need it installed.
  const site = new Database(fixture.sitePath('board'));
  installMenuPackage(site, fixture.dir);
  site.close();
  seedSite('board', 'Board Works');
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

// Every run in this file comes from 127.0.0.1; a test that runs the form must not inherit another
// test's runs. The limiter itself is exercised deliberately in RS-13, which starts from zero.
beforeEach(() => {
  handle.roleScoperLimiter.reset();
});

test('RS-1. a board tenant answers 200 with the page, its head and the site chrome', async () => {
  const res = await get(ROLE_SCOPER_PATH);
  assert.equal(res.status, 200, res.body);
  assert.match(res.body, /<title>Role scoper: fractional job descriptions — Board Works<\/title>/, 'the title names the page and the site');
  assert.match(res.body, /<h1 class="fw-h2">Write a fractional job description\.<\/h1>/, 'the h1');
  assert.match(
    res.body,
    new RegExp(`<meta name="description" content="${ROLE_SCOPER_DESCRIPTION.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}">`),
    'amendment 1: the meta description carries the three target queries verbatim',
  );
  assert.match(res.body, new RegExp(`<link rel="canonical" href="https://${BOARD}${ROLE_SCOPER_PATH}">`), 'the canonical');
  assert.match(res.body, /<script type="application\/ld\+json">/, 'the FAQPage JSON-LD block');
  assert.match(res.body, /"@type":"FAQPage"/);
  assert.match(res.body, new RegExp(`"@id":"https://${BOARD}${ROLE_SCOPER_PATH}#faq"`));
  assert.equal([...res.body.matchAll(/"@type":"Question"/g)].length, 4, 'four questions in the JSON-LD');
  assert.match(res.body, /"name":"How much does a fractional specialist cost\?"/);
  assert.match(res.body, /"name":"What does a fractional ad ops job description look like\?"/);

  // The site's own chrome: the shell, not a copy of it.
  assert.match(res.body, /<header class="site-header site-header--sticky">/, 'the site header');
  assert.match(res.body, /<nav aria-label="Main">/, 'the main menu');
  assert.match(res.body, /<a href="\/jobs">Jobs<\/a>/, 'the Jobs menu item');
  assert.match(res.body, /<a href="\/tools\/role-scoper"[^>]*>Role scoper<\/a>/, 'the Role scoper menu item resolves for a board tenant');
  assert.match(res.body, /<footer class="site-footer">/, 'the site footer');
  assert.match(res.body, /<link rel="stylesheet" href="\/theme\.css\?v=[0-9a-f]{6,64}">/, 'the tenant sheet');
  assert.match(res.body, /<main>/, 'the page inside <main>');

  // The empty state: the amended lede, the budget fields of amendment 3, no result, no CTA.
  assert.match(res.body, /and post the role when you are ready\. No account and no email\.<\/p>/, 'the amended lede');
  assert.doesNotMatch(res.body, /Nothing you type is stored/, 'amendment 2 dropped the sentence');
  assert.match(res.body, /<form class="fw-form" action="\/tools\/role-scoper" aria-label="Role scoper" method="get" novalidate>/, 'the empty form posts to the page with no fragment');
  assert.match(
    res.body,
    /<input id="from" inputmode="numeric" min="1" name="from" step="0\.01" type="number">/,
    'amendment 3: budget fields take cents',
  );
  assert.match(res.body, /<input id="to" inputmode="numeric" min="1" name="to" step="0\.01" type="number">/, 'the budget to field too');
  assert.match(res.body, /<input name="discipline" style="[^"]*" type="checkbox" value="ad-ops">/, 'the discipline checkboxes are unticked on a fresh page');
  assert.match(res.body, /<p class="fw-card__body">Optional\. Dollars an hour, e\.g\. 95 or 95\.50\.<\/p>/, 'the budget hint');
  assert.doesNotMatch(res.body, /data-role-scoper-result/, 'no result before a run');
  assert.equal(countAnchors(res.body, ROLE_SCOPER_CTA_HREF), 0, 'no CTA before a run');
  assert.match(res.body, /Start from an example: /, 'the examples strip');

  // The page's own script, at the foot of the fragment.
  assert.match(res.body, /<script defer src="\/_js\/role-scoper\.js"><\/script>/, 'the page loads its script');
});

test('RS-2. a tenant with no job board has no scoper: 404, and the sitemap omits it', async () => {
  const res = await get(ROLE_SCOPER_PATH, NOBOARD);
  assert.equal(res.status, 404, res.body);
  assert.equal((res.json as { error?: { code?: string } }).error?.code, 'SKW_E_RT_PAGE_NOT_FOUND');
  const run = await get(`${ROLE_SCOPER_PATH}?${EXAMPLE_QUERY}`, NOBOARD);
  assert.equal(run.status, 404, 'a run on a site with no board is still the ordinary 404');

  const sitemap = await get('/sitemap.xml', NOBOARD);
  assert.equal(sitemap.status, 200, sitemap.body);
  assert.ok(!sitemap.body.includes(`${ROLE_SCOPER_PATH}</loc>`), `no board, no scoper in the sitemap: ${sitemap.body}`);
});

test('RS-3. the incomplete form answers one exact plain sentence per missing field', async () => {
  const cases: [string, string, string][] = [
    [
      'hours=16&days=2&arrangement=remote',
      'discipline',
      'Discipline is missing: tick at least one.',
    ],
    [
      'discipline=ad-ops&days=2&arrangement=remote',
      'hours',
      'Hours a week is missing: enter a whole number from 1 to 40.',
    ],
    [
      'discipline=ad-ops&hours=16&arrangement=remote',
      'days',
      'Days a week is missing: enter a whole number from 1 to 5.',
    ],
    [
      'discipline=ad-ops&hours=16&days=2',
      'arrangement',
      'Work arrangement is missing: choose on-site, hybrid or remote.',
    ],
  ];
  for (const [qs, field, message] of cases) {
    const res = await get(`${ROLE_SCOPER_PATH}?${qs}`);
    assert.equal(res.status, 200, `${field}: a missing field is a page, not an error: ${res.body}`);
    assert.ok(
      res.body.includes(`<p class="skw-form__error" id="err-${field}" role="alert">${message}</p>`),
      `${field}: the exact sentence at the top of the form, got: ${message}`,
    );
    assert.match(
      res.body,
      /<form class="fw-form" action="\/tools\/role-scoper#scoper" aria-label="Role scoper" method="get" novalidate>/,
      'an error lands on the form',
    );
    assert.doesNotMatch(res.body, /data-role-scoper-result/, `${field}: no draft from an incomplete form`);
  }

  // The failed field is marked invalid and described by its error paragraph.
  const hours = await get(`${ROLE_SCOPER_PATH}?discipline=ad-ops&days=2&arrangement=remote`);
  assert.match(
    hours.body,
    /<input aria-describedby="err-hours" aria-invalid="true" id="hours" inputmode="numeric" max="40" min="1" name="hours" required step="1" style="border-color:var\(--warm\)" type="number">/,
    'the failed input carries aria-invalid, aria-describedby and the warm border',
  );

  // Present but invalid — each field's own sentence.
  const invalid: [string, string][] = [
    ['discipline=ad-ops&hours=99&days=2&arrangement=remote', 'Hours a week must be a whole number from 1 to 40.'],
    ['discipline=ad-ops&hours=16.5&days=2&arrangement=remote', 'Hours a week must be a whole number from 1 to 40.'],
    ['discipline=ad-ops&hours=16&days=9&arrangement=remote', 'Days a week must be a whole number from 1 to 5.'],
    ['discipline=ad-ops&hours=16&days=2&arrangement=anywhere', 'Work arrangement must be on-site, hybrid or remote.'],
    ['discipline=ad-ops&hours=16&days=2&arrangement=remote&from=95.505', 'Budget from is dollars and cents, to at most two decimal places — 95 or 95.50.'],
    ['discipline=ad-ops&hours=16&days=2&arrangement=remote&to=abc', 'Budget to is dollars and cents, to at most two decimal places — 95 or 95.50.'],
    ['discipline=ad-ops&hours=16&days=2&arrangement=remote&from=90&to=50', 'Budget to is lower than budget from: raise it, or leave it empty.'],
    ['discipline=ad-ops&hours=16&days=2&arrangement=remote&place=' + 'x'.repeat(81), 'Location is too long: 80 characters at most.'],
  ];
  for (const [qs, message] of invalid) {
    const res = await get(`${ROLE_SCOPER_PATH}?${qs}`);
    assert.equal(res.status, 200, res.body);
    assert.ok(
      res.body.includes('class="skw-form__error" id="err-') && res.body.includes('role="alert">') && res.body.includes(`>${message}</p>`),
      `expected ${JSON.stringify(message)} for ${qs}`,
    );
    assert.doesNotMatch(res.body, /data-role-scoper-result/, `no draft for ${qs}`);
  }

  // An unknown discipline is ignored; with none of the eight ticked the missing sentence applies.
  const unknown = await get(`${ROLE_SCOPER_PATH}?discipline=wizardry&hours=16&days=2&arrangement=remote`);
  assert.match(unknown.body, /<p class="skw-form__error" id="err-discipline" role="alert">Discipline is missing: tick at least one\.<\/p>/);
});

test('RS-4. the example query renders the draft advert in the advert’s own field set', async () => {
  const res = await get(`${ROLE_SCOPER_PATH}?${EXAMPLE_QUERY}`);
  assert.equal(res.status, 200, res.body);
  assert.match(
    res.body,
    /<form class="fw-form" action="\/tools\/role-scoper#result" aria-label="Role scoper" method="get" novalidate>/,
    'a result lands on #result',
  );
  const block = resultBlock(res.body);
  assert.notEqual(block, '', 'the result band is present');
  assert.match(
    block,
    /^<section class="fw-band" data-days="2" data-disciplines="ad-ops,analytics" data-hours="16" data-role-scoper-result id="result" style="scroll-margin-top:4\.5rem">/,
    'the result marker and its three data attributes',
  );
  assert.match(block, /<p class="fw-kicker">Draft advert · not posted<\/p>/);
  assert.match(block, /<h2 class="fw-h2">Fractional ad operations and analytics specialist<\/h2>/, 'the title');
  assert.match(block, /<p class="fw-lede">Two days a week \(16 hours\) of ad operations and analytics, remote\.<\/p>/, 'the one line');
  // Four fact cards, jobDetailBody's own labels and formatters.
  assert.match(block, /<article class="fw-card"><p class="fw-card__mark">Hourly rate<\/p><p class="fw-card__body">\$90\/hour<\/p><\/article>/);
  assert.match(block, /<article class="fw-card"><p class="fw-card__mark">Days a week<\/p><p class="fw-card__body">2 days a week<\/p><\/article>/);
  assert.match(block, /<article class="fw-card"><p class="fw-card__mark">Work arrangement<\/p><p class="fw-card__body">Remote<\/p><\/article>/);
  assert.match(block, /<article class="fw-card"><p class="fw-card__mark">Location<\/p><p class="fw-card__body">Newcastle NSW<\/p><\/article>/);
  assert.doesNotMatch(block, /Posted<\/p>/, 'there is no Posted card: the role is not posted');
  assert.match(
    block,
    /<p class="fw-note">The board takes one hourly rate: this listing shows \$90 an hour, the bottom of your \$90 to \$120 range\. The range is stated in the scope\.<\/p>/,
    'the range line',
  );
  assert.match(block, /<p>The work\. Own the ad platforms, the tracking, the pacing and the reporting; the events, the dashboards and the monthly reporting\.<\/p>/);
  assert.match(block, /<p>The week\. 16 hours over 2 days, remote, Newcastle NSW\.<\/p>/);
  assert.match(block, /<p>The rate\. \$90 an hour on the listing, from a budget of \$90 to \$120 an hour\.<\/p>/);
  assert.match(block, /<pre id="scope-summary" style="[^"]*">Fractional ad operations and analytics specialist\nTwo days a week \(16 hours\) of ad operations and analytics, remote\.\n\nHourly rate: \$90\/hour\nDays a week: 2 days a week\nWork arrangement: Remote\nLocation: Newcastle NSW\n\nThe work\. /, 'the summary block');
  assert.match(block, /<button class="fw-btn fw-btn--ghost" data-role-scoper-copy="scope-summary" type="button">Copy the summary<\/button>/, 'the copy button');
  assert.match(block, /<p class="fw-note">This advert is a draft\. Nothing is posted on the board until you post it\.<\/p>/, 'the not-posted sentence');

  // The listing itself: the same field set the advert form would post, derived from the same query.
  const result = readRoleScoper(queryOf(EXAMPLE_QUERY));
  assert.deepEqual(result.problems, []);
  assert.ok(result.listing !== undefined, 'a complete run builds a listing');
  assert.deepEqual(result.listing, {
    title: 'Fractional ad operations and analytics specialist',
    slug: 'fractional-ad-operations-and-analytics-specialist',
    summary: 'Two days a week (16 hours) of ad operations and analytics, remote.',
    body:
      'The work. Own the ad platforms, the tracking, the pacing and the reporting; the events, the dashboards and the monthly reporting.\n\n' +
      'The week. 16 hours over 2 days, remote, Newcastle NSW.\n\n' +
      'The rate. $90 an hour on the listing, from a budget of $90 to $120 an hour.',
    hourlyRateCents: 9000,
    currency: 'AUD',
    daysPerWeek: 2,
    location: 'Newcastle NSW',
    workMode: 'remote',
  } satisfies RoleScoperListing);
  assert.equal(result.scopeSummary?.startsWith('Fractional ad operations and analytics specialist\nTwo days a week'), true);
});

test('RS-5. the generated listing validates like a real role post, and a broken one is refused', async () => {
  const result = readRoleScoper(queryOf(EXAMPLE_QUERY));
  assert.ok(result.listing !== undefined);
  assert.deepEqual(validateListing(result.listing), { ok: true }, 'a generated listing passes the admin’s field rules');

  // No rate is a valid listing: the board stores a null rate as `rate on application`.
  const noRate = buildListing(readRoleScoper(queryOf('discipline=seo&hours=8&days=1&arrangement=remote')).input);
  assert.equal(noRate.hourlyRateCents, null);
  assert.deepEqual(validateListing(noRate), { ok: true });

  const breaks: [string, Partial<RoleScoperListing>][] = [
    ['title is required', { title: '   ' }],
    ['slug is lower-case letters, digits and hyphens', { slug: 'Not A Slug!' }],
    ['slug is at most 80 characters', { slug: 'a'.repeat(81) }],
    ['summary is required', { summary: '' }],
    ['body is required', { body: ' ' }],
    ['hourlyRateCents is a whole number of cents', { hourlyRateCents: 0 }],
    ['hourlyRateCents is a whole number of cents', { hourlyRateCents: 500_001 }],
    ['hourlyRateCents is a whole number of cents', { hourlyRateCents: 9550.5 }],
    ['currency is three upper-case letters', { currency: 'aud' }],
    ['daysPerWeek is 1 to 5', { daysPerWeek: 6 }],
    ['daysPerWeek is 1 to 5', { daysPerWeek: 0 }],
    ['workMode is on-site, hybrid or remote', { workMode: 'sometimes' as WorkMode }],
  ];
  for (const [message, patch] of breaks) {
    const verdict = validateListing({ ...result.listing, ...patch });
    assert.equal(verdict.ok, false, `a broken listing must be refused: ${JSON.stringify(patch)}`);
    assert.ok(
      verdict.ok === false && verdict.problems.some((problem) => problem.includes(message)),
      `expected a problem containing ${JSON.stringify(message)}, got ${JSON.stringify(verdict)}`,
    );
  }
});

test('RS-6. exactly one anchor to the register path, and it carries data-role-scoper-cta', async () => {
  const res = await get(`${ROLE_SCOPER_PATH}?${EXAMPLE_QUERY}`);
  assert.equal(res.status, 200, res.body);
  assert.equal(countAnchors(res.body, ROLE_SCOPER_CTA_HREF), 1, 'one CTA, and only one');
  assert.match(
    res.body,
    /<a class="fw-btn fw-btn--primary" data-role-scoper-cta href="\/portal\/register\?role=advertiser">Post the role with its hourly rate and days a week<\/a>/,
    'the CTA is the gate’s label on the register path',
  );
  // No email field, no login form, no second button: the one control is the copy button.
  assert.doesNotMatch(res.body, /type="email"/, 'there is no email field on the page');
  assert.equal([...res.body.matchAll(/<button\b/g)].length, 2, 'the submit and the copy button are the only buttons');
});

test('RS-7. the same query twice renders the same result block — the URL is the whole state', async () => {
  const first = await get(`${ROLE_SCOPER_PATH}?${EXAMPLE_QUERY}`);
  const second = await get(`${ROLE_SCOPER_PATH}?${EXAMPLE_QUERY}`);
  assert.equal(first.status, 200, first.body);
  const block = resultBlock(first.body);
  assert.notEqual(block, '', 'the first answer has a result');
  assert.equal(block, resultBlock(second.body), 'two runs of one URL are one block, byte for byte');

  // A different ordering of the same ticks (and a duplicate) is the same set: the brief's order.
  const reordered = await get(
    `${ROLE_SCOPER_PATH}?discipline=analytics&discipline=ad-ops&discipline=ad-ops&hours=16&days=2&from=90&to=120&place=Newcastle+NSW&arrangement=remote`,
  );
  assert.equal(resultBlock(reordered.body), block, 'the ticked set is a set, in the brief’s order');
});

test('RS-8. an empty budget says rate on application and invents no dollar figure', async () => {
  const res = await get(`${ROLE_SCOPER_PATH}?discipline=seo&discipline=content&hours=12&days=2&place=Melbourne+VIC&arrangement=hybrid`);
  assert.equal(res.status, 200, res.body);
  const block = resultBlock(res.body);
  assert.match(block, /<h2 class="fw-h2">Fractional SEO and content specialist<\/h2>/);
  assert.match(block, /<article class="fw-card"><p class="fw-card__mark">Hourly rate<\/p><p class="fw-card__body">rate on application<\/p><\/article>/);
  assert.match(block, /<p>The rate\. Rate on application\.<\/p>/);
  assert.match(block, /<pre id="scope-summary" style="[^"]*">[\s\S]*Hourly rate: rate on application\nDays a week: 2 days a week\nWork arrangement: Hybrid\nLocation: Melbourne VIC\n\n/, 'the summary states the empty rate honestly');
  assert.doesNotMatch(block, /\$\d/, 'no dollar figure appears in the draft the visitor did not type');
  assert.doesNotMatch(block, /The board takes one hourly rate/, 'no range line without a range');

  // A budget to on its own is not turned into a listing rate: the card says rate on application,
  // the scope states the budget, and the listing field set still carries the number the visitor set.
  const toOnlyQ = 'discipline=paid-media&hours=24&days=3&to=120&place=Sydney+NSW&arrangement=hybrid';
  const toOnly = await get(`${ROLE_SCOPER_PATH}?${toOnlyQ}`);
  const toBlock = resultBlock(toOnly.body);
  assert.match(toBlock, /<p class="fw-card__body">rate on application<\/p>/, 'no from, no card rate');
  assert.match(toBlock, /<p>The rate\. Rate on application, with a budget to \$120 an hour\.<\/p>/);
  const toListing = readRoleScoper(queryOf(toOnlyQ)).listing;
  assert.ok(toListing !== undefined);
  assert.equal(toListing.hourlyRateCents, 12000, 'the listing field set takes the budget to when there is no from');

  // Dollars and cents (amendment 3) parse the way the advert's money field does.
  const cents = await get(`${ROLE_SCOPER_PATH}?discipline=ad-ops&hours=8&days=1&from=95.5&to=95.50&arrangement=remote`);
  const centsBlock = resultBlock(cents.body);
  assert.match(centsBlock, /<p class="fw-card__body">\$95\.50\/hour<\/p>/, 'cents are kept, not rounded');
  assert.match(centsBlock, /<p>The rate\. \$95\.50 an hour\.<\/p>/, 'to equal to from is no range');
  assert.doesNotMatch(centsBlock, /The board takes one hourly rate/, 'there is no range line when to is not above from');
});

test('RS-9. a place or discipline carrying script markup is escaped', async () => {
  const place = encodeURIComponent('<script>alert(1)</script>');
  const res = await get(`${ROLE_SCOPER_PATH}?discipline=ad-ops&hours=8&days=1&arrangement=remote&place=${place}`);
  assert.equal(res.status, 200, res.body);
  assert.doesNotMatch(res.body, /<script>alert\(1\)<\/script>/, 'the script tag never reaches the document as markup');
  assert.ok(res.body.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), 'the place is escaped text');
  const block = resultBlock(res.body);
  assert.match(
    res.body,
    /<input autocomplete="off" id="place" maxlength="80" name="place" type="text" value="&lt;script&gt;alert\(1\)&lt;\/script&gt;">/,
    'the escaped value is in the input',
  );
  assert.match(block, /<p class="fw-card__body">&lt;script&gt;alert\(1\)&lt;\/script&gt;<\/p>/, 'and in the Location card');
  assert.match(block, /The week\. 8 hours over 1 day, remote, &lt;script&gt;alert\(1\)&lt;\/script&gt;\./, 'and in the scope');
  assert.match(block, /Location: &lt;script&gt;alert\(1\)&lt;\/script&gt;/, 'and in the summary');

  // A quote in the place cannot break out of the attribute.
  const quoted = await get(`${ROLE_SCOPER_PATH}?discipline=ad-ops&hours=8&days=1&arrangement=remote&place=New%22+York`);
  assert.match(quoted.body, /value="New&quot; York"/, 'the value attribute is escaped');

  // A discipline value is matched against the eight, never echoed.
  const badDiscipline = await get(`${ROLE_SCOPER_PATH}?discipline=${encodeURIComponent('<script>alert(1)</script>')}&hours=8&days=1&arrangement=remote`);
  assert.doesNotMatch(badDiscipline.body, /<script>alert\(1\)<\/script>/);
  assert.doesNotMatch(badDiscipline.body, /alert\(1\)/, 'an unknown discipline is dropped, not printed back');
  assert.match(badDiscipline.body, /Discipline is missing: tick at least one\./);
});

test('RS-10. a run writes nothing: the rows, the version and the data version are unchanged', async () => {
  // A warm-up request first: the first render a tenant serves loads its plugin registry, and that
  // is a boot cost, not what a run writes.
  await get(ROLE_SCOPER_PATH);

  const db = new Database(fixture.sitePath('board'));
  db.pragma('busy_timeout = 5000');
  try {
    const counts = (): Record<string, number> => ({
      jobs: (db.prepare('SELECT COUNT(*) AS n FROM p_jobboard_job').get() as { n: number }).n,
      companies: (db.prepare('SELECT COUNT(*) AS n FROM p_jobboard_company').get() as { n: number }).n,
      pages: (db.prepare('SELECT COUNT(*) AS n FROM cms_page').get() as { n: number }).n,
    });
    const before = counts();
    const versionBefore = Number(db.pragma('user_version', { simple: true }));
    const dataBefore = Number(db.pragma('data_version', { simple: true }));

    for (const path of [
      ROLE_SCOPER_PATH,
      `${ROLE_SCOPER_PATH}?${EXAMPLE_QUERY}`,
      `${ROLE_SCOPER_PATH}?discipline=ad-ops`,
      `${ROLE_SCOPER_PATH}?discipline=seo&hours=8&days=1&arrangement=remote`,
    ]) {
      const res = await get(path);
      assert.equal(res.status, 200, `${path}: ${res.body}`);
    }
    const blocked = await get(ROLE_SCOPER_PATH);

    assert.deepEqual(counts(), before, 'no advert, company or page row is written by a run');
    assert.equal(Number(db.pragma('user_version', { simple: true })), versionBefore, 'the schema version is unchanged');
    assert.equal(Number(db.pragma('data_version', { simple: true })), dataBefore, 'no other connection committed a write');
    assert.equal(blocked.status, 200, 'the page still answers after the runs');
  } finally {
    db.close();
  }
});

test('RS-11. the script route answers 200 text/javascript and the result page loads it', async () => {
  const res = await get(ROLE_SCOPER_SCRIPT_PATH);
  assert.equal(res.status, 200, res.body);
  assert.match(String(res.headers['content-type'] ?? ''), /^text\/javascript; charset=utf-8$/);
  assert.equal(res.headers['cache-control'], 'public, max-age=0, must-revalidate');
  assert.match(String(res.headers['etag'] ?? ''), /^"[0-9a-f]{32}"$/);
  assert.match(res.body, /window\.dataLayer = window\.dataLayer \|\| \[\];/, 'the GA4-shaped dataLayer');
  assert.match(res.body, /data-role-scoper-result/, 'it reads the result marker');
  assert.match(res.body, /tool_run/);
  assert.match(res.body, /cta_click/);
  assert.match(res.body, /window\.skwaTrack\('tool_run'/, 'the site analytics tracker gets the run');
  assert.match(res.body, /window\.skwaTrack\('cta_click'/, 'the site analytics tracker gets the CTA press');
  assert.match(res.body, /data-role-scoper-cta/);
  assert.match(res.body, /data-role-scoper-copy/);
  assert.match(res.body, /navigator\.clipboard\.writeText/);
  assert.match(res.body, /__skwRoleScoperLoaded/, 'a window flag guards against a double init');

  const page = await get(`${ROLE_SCOPER_PATH}?${EXAMPLE_QUERY}`);
  assert.match(page.body, /<script defer src="\/_js\/role-scoper\.js"><\/script>/);
});

test('RS-12. the sitemap names the scoper on a board tenant and every <loc> answers 200', async () => {
  const res = await get('/sitemap.xml');
  assert.equal(res.status, 200, res.body);
  const locs = [...res.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => String(m[1]).replace(`https://${BOARD}`, ''));
  assert.ok(locs.includes(ROLE_SCOPER_PATH), `the scoper is in the sitemap: ${JSON.stringify(locs)}`);
  assert.ok(locs.includes('/jobs'), 'the board is in the sitemap too');
  assert.ok(locs.length > 0, 'a sitemap with no URLs proves nothing');
  for (const path of locs) {
    const page = await get(path);
    assert.equal(page.status, 200, `${path} is invited to a crawler but answers ${String(page.status)}`);
  }
});

test('RS-13. twenty runs an hour are answered; the 21st is a 429 with the plain sentence', async () => {
  handle.roleScoperLimiter.reset();
  const run = `${ROLE_SCOPER_PATH}?discipline=ad-ops&hours=8&days=1&arrangement=remote`;
  for (let i = 0; i < ROLE_SCOPER_MAX_RUNS; i += 1) {
    const res = await get(run);
    assert.equal(res.status, 200, `run ${String(i + 1)} of ${String(ROLE_SCOPER_MAX_RUNS)}: ${res.body}`);
  }
  // A bare page view is not a run and is not counted.
  const bare = await get(ROLE_SCOPER_PATH);
  assert.equal(bare.status, 200, 'a bare page view is never rate limited');

  const refused = await get(run);
  assert.equal(refused.status, 429, 'the 21st run in the hour is refused');
  assert.match(refused.body, /<header class="site-header site-header--sticky">/, 'the 429 is still the site’s own page');
  assert.ok(
    refused.body.includes(`<p class="skw-form__error" id="err-rate" role="alert">${ROLE_SCOPER_RATE_LIMIT_MESSAGE}</p>`),
    'the exact sentence, in the form’s error block',
  );
  assert.doesNotMatch(refused.body, /data-role-scoper-result/, 'no draft is rendered over the limit');
  assert.match(refused.body, /action="\/tools\/role-scoper#scoper"/, 'the form comes back for the next visit');
  assert.match(refused.body, /<form class="fw-form" action="\/tools\/role-scoper#scoper"/);

  // More bare views stay 200: a crawler and a reader looking at the page are not runs.
  for (let i = 0; i < 5; i += 1) {
    const view = await get(ROLE_SCOPER_PATH);
    assert.equal(view.status, 200, 'bare views never consume the run budget');
  }
  handle.roleScoperLimiter.reset();
});
