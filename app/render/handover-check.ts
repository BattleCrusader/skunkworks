/**
 * The Handover risk check: `/tools/handover-check`, the free tool that scores ten answers into
 * one missing property, the one question to ask first and a plain-text summary.
 *
 * ## Why this is a renderer and not a CMS page
 *
 * The whole instrument is client-side: the server renders the ten questions once and the result
 * band in the document, hidden, with empty values the script fills. A `cms_page` row could hold
 * the same markup, but a tool that is a host route is gated by one predicate (`handoverCheckEnabled`)
 * on every surface — the route, the sitemap and `sitePageExists` — and nothing a visitor types is
 * ever read by the server. So the body is built here and handed to `renderPage` the same way
 * `/jobs` and `/tools/role-scoper` are: the shell, the header, the footer, `/theme.css` and the
 * CSP are the site's own.
 *
 * ## Scored in the browser, written into the address
 *
 * There is no query handling here: the route takes no input, and the page is byte-identical for
 * every request. The client script (`handover-check-client.ts`) scores the radios, writes the ten
 * digits (`?a=`), restores an `?a=` link on load and pushes `tool_run` / `cta_click`. The result
 * is the summary the visitor copies; the address is the shareable copy of it (amendment 2).
 *
 * ## The setting
 *
 * `cms_settings` key `tools.handover_check`, `type = 'bool'`, `value_json = 'true'`. Absent, a
 * different type, invalid JSON or a non-boolean value is **disabled** — never a throw. arnavia is
 * the only tenant with the row today; every other tenant answers its ordinary 404.
 */
import type Database from 'better-sqlite3';

import { escapeAttr, escapeText } from '../editor/html.ts';

/** The page's path. Spelled once; the route, the sitemap, the nav and the body all read it. */
export const HANDOVER_CHECK_PATH = '/tools/handover-check';

/** The page's own script, served like `/_js/nav.js` (`script-src 'self'` — no inline script). */
export const HANDOVER_CHECK_SCRIPT_PATH = '/_js/handover-check.js';

/** The `cms_settings` key that turns the tool on for a tenant. */
export const HANDOVER_CHECK_SETTING = 'tools.handover_check';

/** The one CTA the result carries. */
export const HANDOVER_CHECK_CTA_HREF = '/contact';
export const HANDOVER_CHECK_CTA_LABEL = 'Tell us what is stuck — a real answer within one business day';

/** The amended meta description (design gate amendment 1; 171 chars, all three target phrases). */
export const HANDOVER_CHECK_DESCRIPTION =
  'Free software handover checklist and bus factor check: ten questions that name the missing property, the one question to ask first and a technical due diligence checklist you can copy.';

/** The all-strong Ask first sentence (DESIGN.md §8). */
export const HANDOVER_CHECK_ALL_STRONG_ASK =
  'Ask for the last release: who deployed it, from which machine, and where the rollback is written down.';

/** The all-strong definition line (DESIGN.md §8). */
export const HANDOVER_CHECK_ALL_STRONG_DEFINITION =
  'Every answer was the strongest option; all five properties score 4 of 4.';

/** The sentence every result carries about what the check did not do. */
export const HANDOVER_CHECK_DID_NOT =
  'This check scored ten answers. It did not read the repository, the tests or the accounts.';

/* -------------------------------------------------------------------------------- the gate */

export function handoverCheckEnabled(db: Database.Database): boolean {
  try {
    const row = db
      .prepare('SELECT value_json, type FROM cms_settings WHERE key = ?')
      .get(HANDOVER_CHECK_SETTING) as { value_json?: unknown; type?: unknown } | undefined;
    if (row === undefined || row.type !== 'bool' || typeof row.value_json !== 'string') return false;
    return JSON.parse(row.value_json) === true;
  } catch {
    // Absent table, closed handle, malformed JSON: all of it means "this tenant has no tool".
    return false;
  }
}

/* -------------------------------------------------------------------------------- the copy */

const EYEBROW = 'Free tool · Handover risk check';
const H1 = 'The software handover checklist.';

/** Design gate amendment 1: the de-stuffed lede. No "nothing stored" claim. */
const LEDE =
  'Ten questions about who can change your system if the person who built it leaves — a bus factor check, and the short technical due diligence checklist for a system someone else built. Each answer scores one of five properties: Measured, Guarded, Bounded, Auditable, Owned. Submit and see which property is missing, the one question to ask first, and a plain-text summary you can copy. No login, no email.';

/** Design gate amendment 2: the honest privacy line beside the submit (replaces "nothing stored"). */
const PRIVACY_LINE = 'Scored in the browser. The result is written into the address so you can copy or share it.';

/** DESIGN.md §4.3, stated on the page. */
const SCORING_RULE =
  'Scoring: each answer scores 2, 1 or 0, and each property is its two questions added out of four. The property with the lowest score is the missing property; a tie goes to the first in the order Measured, Guarded, Bounded, Auditable, Owned. Ask first is the first question in that property you did not answer with the strongest option.';

const RESULT_KICKER = 'Result · Handover risk check';
const ASK_FIRST_LABEL = 'Ask first';
const SCORES_EYEBROW = 'Scores, out of four';
const SUMMARY_EYEBROW = 'Summary';
const SUMMARY_HINT = 'Plain text. Copy it into a document, an email or a ticket.';
const COPY_LABEL = 'Copy the summary';

/* ------------------------------------------------------------------------ the properties */

export type HandoverPropertyKey = 'measured' | 'guarded' | 'bounded' | 'auditable' | 'owned';

export interface HandoverProperty {
  /** The analytics key (`handover-check:<key>`) and the property's identity in the script. */
  readonly key: HandoverPropertyKey;
  readonly name: string;
  /** The handover definition (DESIGN.md §4.5). */
  readonly definition: string;
}

/** The five properties in tie-break order — first wins a tie (DESIGN.md §4.5). */
export const HANDOVER_CHECK_PROPERTIES: readonly HandoverProperty[] = [
  {
    key: 'measured',
    name: 'Measured',
    definition: 'You can tell whether the system works, and get back to a version that did.',
  },
  {
    key: 'guarded',
    name: 'Guarded',
    definition: 'Access is held by named people, and a failure reaches someone who knows what to do.',
  },
  {
    key: 'bounded',
    name: 'Bounded',
    definition: 'A change goes out by written steps, and more than one person can make one.',
  },
  {
    key: 'auditable',
    name: 'Auditable',
    definition: 'What the system is, and what was done to it, can be read from records.',
  },
  {
    key: 'owned',
    name: 'Owned',
    definition: 'The domain, the accounts and the data are in your name, and you can take them.',
  },
];

const PROPERTY_BY_KEY = new Map(HANDOVER_CHECK_PROPERTIES.map((property) => [property.key, property]));

function propertyName(key: HandoverPropertyKey): string {
  return PROPERTY_BY_KEY.get(key)?.name ?? key;
}

/* ------------------------------------------------------------------------ the questions */

export interface HandoverCheckOption {
  /** The radio's value: 2 (strong), 1 (partial) or 0 (weak). */
  readonly value: 2 | 1 | 0;
  readonly label: string;
}

export interface HandoverCheckQuestion {
  /** 1..10 — the radio group `q{n}` and the summary line number. */
  readonly n: number;
  readonly property: HandoverPropertyKey;
  readonly statement: string;
  /** Strong, partial, weak — in that order. */
  readonly options: readonly HandoverCheckOption[];
  /** The Ask first sentence when this question is the first below 2 in the missing property. */
  readonly askFirst: string;
  /** The short label the summary's Answers block uses. */
  readonly summaryLabel: string;
}

/** The ten questions, in page order (DESIGN.md §4, Design A). */
export const HANDOVER_CHECK_QUESTIONS: readonly HandoverCheckQuestion[] = [
  {
    n: 1,
    property: 'auditable',
    statement:
      'How the system works — services, data, jobs and third-party accounts — is written down in the repository.',
    options: [
      { value: 2, label: 'Written down, and someone else has followed it' },
      { value: 1, label: 'Notes exist, but only the builder has used them' },
      { value: 0, label: "In the builder's head" },
    ],
    askFirst: 'Where is the document that explains how the system fits together, and who other than its author has read it?',
    summaryLabel: 'Documentation',
  },
  {
    n: 2,
    property: 'guarded',
    statement:
      'Someone other than the builder can sign in to production — repository, hosting, database, third-party consoles — with their own named account.',
    options: [
      { value: 2, label: 'Yes — named accounts, and access can be revoked' },
      { value: 1, label: "Only through the builder's account or a shared password" },
      { value: 0, label: 'Only the builder can get in' },
    ],
    askFirst: 'Who other than the builder has a named account in production, and who can revoke it?',
    summaryLabel: 'Access',
  },
  {
    n: 3,
    property: 'bounded',
    statement:
      "A change can be released to production by someone who did not write it, following written steps, from a machine that is not the builder's laptop.",
    options: [
      { value: 2, label: 'Yes — written steps, used by someone else' },
      { value: 1, label: 'Steps exist but only the builder has run them' },
      { value: 0, label: 'Only the builder can deploy' },
    ],
    askFirst: 'When did someone other than the builder last deploy this, and from which machine?',
    summaryLabel: 'Deployment',
  },
  {
    n: 4,
    property: 'measured',
    statement:
      'Something checks that a change did not break the system before it is released: tests, an evaluation set or a rehearsed procedure.',
    options: [
      { value: 2, label: 'Yes — automatic, on every change' },
      { value: 1, label: 'Some checks, run by hand' },
      { value: 0, label: 'No check; a customer would tell us' },
    ],
    askFirst: 'What runs before a release, and what does it tell you when it fails?',
    summaryLabel: 'Tests',
  },
  {
    n: 5,
    property: 'owned',
    statement:
      'You can take a copy of the production data — the database and the uploaded files — without going through the builder, and you know where it lives.',
    options: [
      { value: 2, label: 'Yes — we can take a copy ourselves' },
      { value: 1, label: 'The data is ours, but only the builder has exported it' },
      { value: 0, label: 'No copy, or we would not know how' },
    ],
    askFirst: 'Where does the production data live, and how would you take a copy of it today?',
    summaryLabel: 'Data',
  },
  {
    n: 6,
    property: 'guarded',
    statement:
      'When the system fails, someone other than the builder is alerted, and knows the first two things to check.',
    options: [
      { value: 2, label: 'Yes — an alert reaches a named person, with a plan' },
      { value: 1, label: 'Alerts exist, but only the builder acts on them' },
      { value: 0, label: 'The builder finds out, or a customer tells us' },
    ],
    askFirst: 'Who is alerted when it breaks at 2am, and what do they do first?',
    summaryLabel: 'Incident response',
  },
  {
    n: 7,
    property: 'owned',
    statement:
      'The domain, the hosting account, the repository and the third-party services are registered in your name, and you hold the credentials.',
    options: [
      { value: 2, label: 'Yes — all in our name; we hold the credentials' },
      { value: 1, label: "Some in our name, some in the builder's" },
      { value: 0, label: "All in the builder's name" },
    ],
    askFirst: 'Whose name is the domain registered to, and who holds the registrar login?',
    summaryLabel: 'Domain and accounts',
  },
  {
    n: 8,
    property: 'bounded',
    statement: 'More than one person has changed the system in the last six months.',
    options: [
      { value: 2, label: 'Yes — two or more people have released changes' },
      { value: 1, label: 'Someone else could, but has not' },
      { value: 0, label: 'One person has done everything' },
    ],
    askFirst: 'Who else has changed this system in the last six months?',
    summaryLabel: 'Second maintainer',
  },
  {
    n: 9,
    property: 'auditable',
    statement:
      'There is a written runbook for the common failures — the queue backing up, a failed deploy, an expired certificate or key.',
    options: [
      { value: 2, label: 'Written, and it has been used' },
      { value: 1, label: 'Written, never used' },
      { value: 0, label: 'Nothing written' },
    ],
    askFirst: 'Where is the runbook, and when was it last used?',
    summaryLabel: 'Runbook',
  },
  {
    n: 10,
    property: 'measured',
    statement:
      'A release can be rolled back to the previous version by someone other than the builder, and it has been tried.',
    options: [
      { value: 2, label: 'Yes — tried, and written down' },
      { value: 1, label: 'Possible, never tried' },
      { value: 0, label: 'A bad release would be fixed forward' },
    ],
    askFirst: 'How would you undo the last release, and who has done it?',
    summaryLabel: 'Rollback',
  },
];

/* -------------------------------------------------------------------------------- the FAQ */

export interface HandoverFaqEntry {
  readonly q: string;
  readonly a: string;
}

/**
 * The four Q&As (DESIGN.md §9, Q4 amended by the design gate amendment 2). The same strings are
 * the visible FAQ band and the FAQPage JSON-LD — one list, so the two cannot drift.
 */
export const HANDOVER_CHECK_FAQ: readonly HandoverFaqEntry[] = [
  {
    q: 'What is a software handover checklist?',
    a: 'It is the list of things a new owner needs to run a system without the person who built it: where the code and the data live, how a change is released, how a failure is noticed, and how a release is undone. This check asks ten of those questions, two for each of five properties — Measured, Guarded, Bounded, Auditable and Owned — and names the one that is missing.',
  },
  {
    q: 'How do I check the bus factor of a system?',
    a: 'The bus factor is the number of people who would have to disappear before nobody can run the system. Questions 2, 3 and 8 test it directly: who has a named account in production, who can deploy a change, and who else has changed the system in the last six months. Count the people, not the passwords.',
  },
  {
    q: 'Is this a technical due diligence checklist?',
    a: "It is the short one. A technical due diligence checklist for a codebase or a vendor covers the repository, the schema, the queue, the accounts and the contract. This page is ten questions you can answer in two minutes, and it returns one missing property and one question to ask first. Arnavia's review reads the repository, the schema and the queue themselves.",
  },
  {
    q: 'Does the check read my code, or store my answers?',
    a: "The ten answers are scored in the browser; there is no server call and no database row. The result is written into the page address so it can be copied or shared, and this site's own cookieless analytics records the address a page was loaded with — so a shared result link carries the answers you chose. The check does not read the repository, the tests or the accounts.",
  },
];

/* ------------------------------------------------------------------------------ the styles */

/**
 * The inline style attributes S2–S46 from DESIGN.md, character for character, on Design A's
 * elements. The theme is not changed; these attributes are the only styling the page adds and
 * each uses the theme's own variables (`style-src-attr 'unsafe-inline'` in the host's policy).
 * S1 is dropped: the footer fix is the `chromeCss()` phone rule (amendment 3).
 */
const S2 = 'color:var(--ink-2)';
const S3 = 'color:var(--ink-2);margin:0';
const S4 = 'color:var(--ink-2);margin:0 0 .35rem';
const S5 = 'color:var(--ink-2);margin:0 0 .4rem';
const S6 = 'color:var(--ink-2);margin:0 0 .25rem';
const S11 = 'color:var(--ink-2)';
const S13 = 'color:var(--ink-2);max-width:none;margin-top:1.2rem';
const S15 = 'max-width:30ch';
const S17 = 'max-width:54ch';
const S18 = 'max-width:46rem';
const S19 = 'border-left:3px solid var(--accent);padding-left:1rem;margin:1.1rem 0 1.2rem';
const S20 = 'margin:0;max-width:46ch';
const S22 = 'margin:1.2rem 0 0';
const S23 = 'color:var(--ink);font-weight:600';
const S25 = 'margin-top:1.5rem';
const S26 =
  'display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:.6rem 1rem;margin-bottom:.7rem';
const S28 = 'cursor:pointer';
const S29 =
  'margin:0;padding:1rem 1.1rem;background:var(--surface);border:1px solid var(--rule-strong);border-left:3px solid var(--accent);border-radius:14px;font-family:var(--font-mono);font-size:.76rem;line-height:1.65;color:var(--ink-2);white-space:pre-wrap;overflow-wrap:anywhere';
const S30 = 'max-width:56rem;border-top:1px solid var(--rule-strong)';
const S31 = 'border-bottom:1px solid var(--rule)';
const S32 = 'cursor:pointer;padding:.95rem 0;font-weight:700;color:var(--ink);font-size:1rem';
const S33 = 'padding:0 0 1.05rem;color:var(--ink-2)';
const S34 =
  'display:flex;justify-content:space-between;align-items:baseline;gap:.55rem;font-family:var(--font-mono);font-size:.62rem;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-2);font-weight:600';
const S35 = 'color:var(--accent-ink)';
const S37 = 'width:1.05rem;height:1.05rem;margin:.14rem 0 0;accent-color:var(--accent);flex:none';
const S38 =
  'margin:0 0 1rem;padding:.75rem 1rem;border:1px solid var(--accent);border-radius:14px;background:color-mix(in srgb,var(--accent) 9%,var(--surface));font-size:.92rem;font-weight:600;color:var(--ink)';
const S39 =
  'display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:.3rem;list-style:none;margin:0 0 1.2rem;padding:0';
const S40 =
  'display:block;padding:.38rem 0;text-align:center;text-decoration:none;font-family:var(--font-mono);font-size:.64rem;letter-spacing:.06em;color:var(--ink);background:color-mix(in srgb,var(--ink) 6%,transparent);border-radius:var(--radius-btn)';
const S41 = 'border:0;border-top:1px solid var(--rule);padding:1.1rem 0 1.05rem;margin:0;min-width:0';
const S42 =
  'border:1px solid var(--accent);border-radius:14px;padding:1rem .9rem .7rem;margin:0 0 .4rem;background:color-mix(in srgb,var(--accent) 6%,var(--surface));min-width:0';
const S43 =
  'display:block;margin-top:.35rem;font-family:var(--font-sans);font-size:1rem;font-weight:700;line-height:1.45;letter-spacing:-.005em;color:var(--ink)';
const S44 =
  'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,max(13rem,calc(33.333% - .5rem))),1fr));gap:.45rem;margin-top:.75rem';
const S45 =
  'display:flex;align-items:flex-start;gap:.6rem;min-height:44px;padding:.6rem .75rem;border:1px solid var(--rule);border-radius:14px;background:color-mix(in srgb,var(--surface) 60%,transparent);cursor:pointer;font-size:.9rem;line-height:1.4;color:var(--ink-2)';
const S46 =
  'display:flex;flex-wrap:wrap;align-items:center;gap:.8rem 1rem;border-top:1px solid var(--rule);padding-top:1.2rem;margin-top:1rem';

/* ------------------------------------------------------------------------------- the body */

/** The three example runs (DESIGN.md §3) — the brief's exact answers, labels as copy. */
const EXAMPLES: readonly { readonly href: string; readonly label: string }[] = [
  { href: `${HANDOVER_CHECK_PATH}?a=0000100000`, label: 'A one-person system' },
  { href: `${HANDOVER_CHECK_PATH}?a=2222222222`, label: 'A just-handovered system' },
  { href: `${HANDOVER_CHECK_PATH}?a=1221222202`, label: 'An inherited codebase' },
];

function examplesStrip(): string {
  const links = EXAMPLES.map(
    (example) => `<a href="${escapeAttr(example.href)}" data-skw-noajax>${escapeText(example.label)}</a>`,
  ).join(' · ');
  return `  <p class="note" style="${S13}">Start from an example: ${links}</p>`;
}

function numberedStrip(): string {
  const items = HANDOVER_CHECK_QUESTIONS.map(
    (question) =>
      `<li><a href="#q${String(question.n)}" style="${S40}">${String(question.n).padStart(2, '0')}</a></li>`,
  ).join('');
  return `<ol style="${S39}" aria-label="The ten questions">${items}</ol>`;
}

function questionFieldset(question: HandoverCheckQuestion): string {
  const n = String(question.n);
  const options = question.options
    .map(
      (option) =>
        `<label style="${S45}"><input type="radio" name="q${n}" value="${String(option.value)}" style="${S37}"><span>${escapeText(option.label)}</span></label>`,
    )
    .join('');
  return `<fieldset id="q${n}" aria-labelledby="q${n}-q" style="${S41}"><div><span style="${S34}"><span style="${S35}">${String(question.n).padStart(2, '0')}</span><span>${escapeText(propertyName(question.property))}</span></span><span id="q${n}-q" style="${S43}">${escapeText(question.statement)}</span></div><div style="${S44}">${options}</div></fieldset>`;
}

function heroBand(): string {
  return `<section class="band hero">
  <div class="page-wrap">
    <p class="eyebrow" style="${S2}">${escapeText(EYEBROW)}</p>
    <h1 class="display" style="${S15}">${escapeText(H1)}</h1>
    <p class="lede">${escapeText(LEDE)}</p>
${examplesStrip()}
  </div>
</section>`;
}

function sheetBand(): string {
  const fieldsets = HANDOVER_CHECK_QUESTIONS.map(questionFieldset).join('\n');
  return `<section class="band" id="check">
  <div class="page-wrap">
    <div class="section-head">
      <p class="eyebrow" style="${S2}">The sheet</p>
      <h2>Answer as the system is today.</h2>
      <p class="section-head__note" style="${S11}">${escapeText(SCORING_RULE)}</p>
    </div>
    <form class="form-card" method="get" action="${HANDOVER_CHECK_PATH}" novalidate aria-label="Handover risk check">
${numberedStrip()}
${fieldsets}
<div style="${S46}"><button type="submit" class="btn">Show the missing property</button><p class="note" style="${S3}">${escapeText(PRIVACY_LINE)}</p></div>
</form>
  </div>
</section>`;
}

/**
 * The result band, server-rendered in the document and `hidden`: the script fills the heading,
 * the definition, the Ask first sentence, the five score rows and the summary, then unhides it
 * and hides the sheet. Empty values on purpose — without the script the band stays hidden and
 * the form is the page, which is Design A's honest no-JS fallback.
 */
function resultBand(): string {
  return `<section class="band" id="result" hidden data-handover-check-result>
  <div class="page-wrap">
    <div class="section-head">
      <p class="eyebrow" style="${S2}">${escapeText(RESULT_KICKER)}</p>
      <h2 data-handover-check-heading></h2>
      <p class="lede" style="${S17}" data-handover-check-definition></p>
    </div>
    <div style="${S18}">
      <div style="${S19}"><p class="eyebrow" style="${S4}">${escapeText(ASK_FIRST_LABEL)}</p><p class="lede" style="${S20}" data-handover-check-ask></p></div>
      <div style="${S22}">
        <p class="eyebrow" style="${S5}">${escapeText(SCORES_EYEBROW)}</p>
        <ul class="spec" data-handover-check-scores></ul>
      </div>
      <div style="${S25}">
        <div style="${S26}"><div><p class="eyebrow" style="${S6}">${escapeText(SUMMARY_EYEBROW)}</p><p class="note" style="${S3}">${escapeText(SUMMARY_HINT)}</p></div><button type="button" class="btn btn--ghost" style="${S28}" data-handover-check-copy>${escapeText(COPY_LABEL)}</button></div>
        <pre id="summary" style="${S29}"></pre>
      </div>
      <p class="note" style="${S11}">${escapeText(HANDOVER_CHECK_DID_NOT)}</p>
      <div class="actions"><a class="btn" href="${HANDOVER_CHECK_CTA_HREF}" data-handover-check-cta>${escapeText(HANDOVER_CHECK_CTA_LABEL)}</a></div>
    </div>
  </div>
</section>`;
}

function faqBand(): string {
  const items = HANDOVER_CHECK_FAQ.map(
    (entry) =>
      `<details style="${S31}"><summary style="${S32}">${escapeText(entry.q)}</summary><p style="${S33}">${escapeText(entry.a)}</p></details>`,
  ).join('\n');
  return `<section class="band" id="questions">
  <div class="page-wrap">
    <div class="section-head">
      <p class="eyebrow" style="${S2}">Questions</p>
      <h2>Before you start.</h2>
    </div>
    <div style="${S30}">
${items}
    </div>
  </div>
</section>`;
}

/**
 * The page body: hero band, the sheet (the ten questions in one `form-card`), the hidden result
 * band, the FAQ and the page's own script tag. The server renders one state; the script swaps to
 * the result in place (Design A).
 */
export function handoverCheckBody(): string {
  return `${heroBand()}
${sheetBand()}
${resultBand()}
${faqBand()}
<script src="${HANDOVER_CHECK_SCRIPT_PATH}" defer></script>`;
}

/* ---------------------------------------------------------------------------------- head */

/** `<title>`: the site's name is the tenant's own (`cms_settings`), never a constant. */
export function handoverCheckTitle(siteName: string): string {
  const site = siteName.trim();
  return site === ''
    ? 'Software handover checklist and bus factor check'
    : `Software handover checklist and bus factor check — ${site}`;
}

export interface HandoverCheckSeo {
  readonly description: string;
  readonly canonical?: string;
  readonly jsonLd: unknown;
}

/**
 * The page's search metadata: amendment 1's description, the canonical for this host, and the
 * four Q&As as a `FAQPage` JSON-LD document (the same shape `/tools/role-scoper` carries).
 */
export function handoverCheckSeo(origin: string | null): HandoverCheckSeo {
  const url = `${origin ?? ''}${HANDOVER_CHECK_PATH}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'FAQPage',
        '@id': `${url}#faq`,
        mainEntity: HANDOVER_CHECK_FAQ.map((entry) => ({
          '@type': 'Question',
          name: entry.q,
          acceptedAnswer: { '@type': 'Answer', text: entry.a },
        })),
      },
    ],
  };
  return {
    description: HANDOVER_CHECK_DESCRIPTION,
    ...(origin === null ? {} : { canonical: url }),
    jsonLd,
  };
}
