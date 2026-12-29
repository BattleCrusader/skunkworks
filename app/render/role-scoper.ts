/**
 * The Role scoper: `/tools/role-scoper`, the free tool that drafts an advert in the board's own
 * format from a handful of fields.
 *
 * ## Why this is a renderer and not a CMS page
 *
 * The page is computed from the query string and nothing is stored: a GET form posts its fields to
 * this path, the server reads them, and the same document comes back with the draft advert under
 * the form. There is no `cms_page` row and no table — a saved page could not answer a query string,
 * and a tool that wrote a row per run would be a tool that stores what a visitor typed. So the body
 * is built here and handed to `renderPage` the same way `/jobs` is: the shell, the header, the
 * footer, `/theme.css` and the CSP are the site's own.
 *
 * ## The listing is the advert's own field set
 *
 * `buildListing` produces exactly the columns `p_jobboard_job` holds for a post — title, slug,
 * summary, body, hourly_rate_cents, currency, days_per_week, location, work_mode — and
 * `validateListing` mirrors the admin's field rules for that screen, so the draft is a thing the
 * board would actually accept rather than a look-alike. The slug is derived by the same rule the
 * admin applies (`#applyFieldRules`), which is why it is spelled here and not imported: the admin
 * derivation is private to the admin surface, and this module's copy is the same four steps.
 *
 * ## What the page shows, and what it never invents
 *
 * Every fact card is `jobDetailBody`'s markup and its own formatters (`formatHourlyRate`,
 * `formatDays`, `formatWorkMode`) — the result cannot drift from `/jobs/<id>` because it is the
 * same code and the same vocabulary. A budget left empty says `rate on application`; a rate the
 * visitor did not type is never shown. When a range is given the listing takes its bottom as the
 * single hourly rate the board stores, and the page says so in one line and in the scope.
 *
 * ## Read-only
 *
 * No statement against a table appears here: the module reads a query string and writes HTML. The
 * route gates on `jobsBoardEnabled` (the tenant must have the board) and the page itself writes
 * nothing — no row, no cookie, nothing sent.
 */
import { escapeAttr, escapeText } from '../editor/html.ts';
import { hourlyRate, parseRateDollars, RATE_MAX_CENTS } from '../accounts/money.ts';
import { parseWorkMode, WORK_MODES, workModeLabel, type WorkMode } from '../accounts/policy.ts';

import { formatDays, formatHourlyRate, formatWorkMode } from './public-jobs.ts';

/** The page's path. Spelled once; the route, the sitemap and the body all read it. */
export const ROLE_SCOPER_PATH = '/tools/role-scoper';

/** The page's own script, served like `/_js/nav.js` (`script-src 'self'` — no inline script). */
export const ROLE_SCOPER_SCRIPT_PATH = '/_js/role-scoper.js';

/** Runs an IP may make in a window. A run is a request with a query string; a bare view is not. */
export const ROLE_SCOPER_MAX_RUNS = 20;

/** One hour. */
export const ROLE_SCOPER_RUN_WINDOW_MS = 60 * 60 * 1000;

/** The 429 sentence (design gate amendment 4). */
export const ROLE_SCOPER_RATE_LIMIT_MESSAGE =
  'Too many roles scoped from this connection. Try again in an hour.';

/** The register path the one CTA answers with. */
export const ROLE_SCOPER_CTA_HREF = '/portal/register?role=advertiser';
export const ROLE_SCOPER_CTA_LABEL = 'Post the role with its hourly rate and days a week';

/* ------------------------------------------------------------------------------- the copy */

/** Amendment 1: the three target queries appear verbatim in the meta description. */
export const ROLE_SCOPER_DESCRIPTION =
  'How much does a fractional specialist cost? Write a fractional ad ops job description or a fractional marketer job description in four fields. Free, no login.';

/** Amendment 2: no "Nothing you type is stored." — the analytics pageview carries the query string. */
const LEDE =
  "Describe the work in a few fields and the advert comes back in the board's own format: a title, one line, the hourly rate, the days a week, the work arrangement, the location and the role scope. Edit it, copy the summary, and post the role when you are ready. No account and no email.";

const EYEBROW = 'Role scoper · free tool';
const H1 = 'Write a fractional job description.';
const DRAFT_KICKER = 'Draft advert · not posted';
const NOT_POSTED = 'This advert is a draft. Nothing is posted on the board until you post it.';

export interface FaqEntry {
  readonly q: string;
  readonly a: string;
}

/** The four Q&As (DESIGN.md 6.8). The same text is the FAQ band and the FAQPage JSON-LD. */
export const ROLE_SCOPER_FAQ: readonly FaqEntry[] = [
  {
    q: 'What does a fractional ad ops job description look like?',
    a: 'It names the work, the week and the rate. An advert on this board carries a title, one line of summary, an hourly rate, the days a week, the work arrangement and the location, then the role scope: what the person owns and the reporting that comes with it. The Role scoper drafts all of it from your fields; edit the scope before you post.',
  },
  {
    q: 'What does a fractional marketer job description look like?',
    a: 'The same shape as any role on the board. The scope names the marketing plan, its channels and the reporting; the advert states the hours a week, the days, the hourly rate, the work arrangement and the location. Tick General marketing, or a discipline inside it such as paid media, SEO, content or lifecycle, and the Role scoper titles and scopes the role for you.',
  },
  {
    q: 'How much does a fractional specialist cost?',
    a: 'The advertiser sets the rate. A role states an hourly rate in Australian dollars and the days a week; an applicant states their own rate on their profile. The board takes no payment details and charges no listing fee. The Role scoper never suggests a rate: the listing shows the number you enter, and says rate on application when you leave the budget empty.',
  },
  {
    q: 'Is the role posted when I use the Role scoper?',
    a: 'No. The Role scoper makes a draft advert and a plain-text summary. Nothing is published on the board until you create an advertiser account and post the role.',
  },
];

/* ------------------------------------------------------------------------- the disciplines */

export interface Discipline {
  /** The checkbox value, as the form posts it. */
  readonly value: string;
  /** The label a visitor ticks. */
  readonly label: string;
  /** The words the title and the one line use. */
  readonly phrase: string;
  /** What the person owns, for the work sentence in the scope. */
  readonly clause: string;
}

/** The eight disciplines, in the brief's order — the order the form draws and the title joins. */
export const DISCIPLINES: readonly Discipline[] = [
  {
    value: 'ad-ops',
    label: 'Ad operations',
    phrase: 'ad operations',
    clause: 'the ad platforms, the tracking, the pacing and the reporting',
  },
  {
    value: 'paid-media',
    label: 'Paid media',
    phrase: 'paid media',
    clause: 'the paid campaigns, the channels they run on and the reporting',
  },
  {
    value: 'seo',
    label: 'SEO',
    phrase: 'SEO',
    clause: 'technical and on-page search work, and what it moves',
  },
  {
    value: 'analytics',
    label: 'Analytics',
    phrase: 'analytics',
    clause: 'the events, the dashboards and the monthly reporting',
  },
  {
    value: 'lifecycle',
    label: 'Email and lifecycle',
    phrase: 'email and lifecycle',
    clause: 'the email flows, the campaigns and the reporting',
  },
  {
    value: 'content',
    label: 'Content',
    phrase: 'content',
    clause: 'the writing, the editing and the content plan',
  },
  {
    value: 'cro',
    label: 'Conversion rate optimisation',
    phrase: 'conversion rate optimisation',
    clause: 'conversion tests on the pages that matter, and what they changed',
  },
  {
    value: 'marketing',
    label: 'General marketing',
    phrase: 'marketing',
    clause: 'the marketing plan, its channels and the reporting',
  },
];

/** The query keys the form posts. A request carrying none of them is the fresh page. */
const ROLE_SCOPER_PARAMS = ['discipline', 'hours', 'days', 'arrangement', 'from', 'to', 'place'] as const;

const MAX_PLACE = 80;

/* ---------------------------------------------------------------------------------- inputs */

/** What Fastify hands a handler for a query string: one string, or several for a repeated key. */
export type RoleScoperQuery = Readonly<Record<string, string | readonly string[] | undefined>>;

export interface RoleScoperProblem {
  readonly field: string;
  readonly message: string;
}

export interface RoleScoperInput {
  /** The ticked disciplines that are known values, in `DISCIPLINES` order. */
  readonly disciplines: readonly string[];
  /** The values as typed, kept so the form re-populates exactly what was posted. */
  readonly hoursRaw: string;
  readonly daysRaw: string;
  readonly fromRaw: string;
  readonly toRaw: string;
  readonly placeRaw: string;
  readonly arrangementRaw: string;
  readonly hours: number | null;
  readonly days: number | null;
  readonly fromCents: number | null;
  readonly toCents: number | null;
  /** Trimmed; `''` when not stated. */
  readonly place: string;
  readonly arrangement: WorkMode | null;
}

export interface RoleScoperListing {
  readonly title: string;
  readonly slug: string;
  readonly summary: string;
  readonly body: string;
  readonly hourlyRateCents: number | null;
  readonly currency: string;
  readonly daysPerWeek: number;
  readonly location: string;
  readonly workMode: WorkMode;
}

export interface RoleScoperResult {
  /** False when no role-scoper parameter was present (the fresh page). */
  readonly submitted: boolean;
  readonly problems: readonly RoleScoperProblem[];
  readonly input: RoleScoperInput;
  readonly listing?: RoleScoperListing;
  readonly scopeSummary?: string;
}

function one(query: RoleScoperQuery, name: string): string {
  const raw = query[name];
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) {
    const first = raw[0];
    return typeof first === 'string' ? first : '';
  }
  return '';
}

function many(query: RoleScoperQuery, name: string): string[] {
  const raw = query[name];
  if (typeof raw === 'string') return [raw];
  if (Array.isArray(raw)) return raw.filter((value): value is string => typeof value === 'string');
  return [];
}

/** A whole number in [min, max], or `null`. `'16.5'`, `'16a'` and `'1e1'` are not whole numbers. */
function wholeNumber(raw: string, min: number, max: number): number | null {
  const trimmed = raw.trim();
  if (!/^\d{1,4}$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < min || value > max) return null;
  return value;
}

/**
 * The query string as the page's state.
 *
 * Every check that fails is one plain sentence naming its field (DESIGN.md 5), in field order.
 * Unknown `discipline` values are dropped, not refused: the query is a visitor's and a hand-edited
 * URL should re-render the form rather than accuse them of a field they never saw.
 */
export function readRoleScoper(query: RoleScoperQuery): RoleScoperResult {
  const submitted = ROLE_SCOPER_PARAMS.some((name) => query[name] !== undefined);
  const problems: RoleScoperProblem[] = [];

  const ticked = new Set(many(query, 'discipline').map((value) => value.trim()));
  const disciplines = DISCIPLINES.filter((discipline) => ticked.has(discipline.value)).map((d) => d.value);

  const hoursRaw = one(query, 'hours');
  const daysRaw = one(query, 'days');
  const arrangementRaw = one(query, 'arrangement').trim();
  const fromRaw = one(query, 'from');
  const toRaw = one(query, 'to');
  const placeRaw = one(query, 'place');

  const hours = wholeNumber(hoursRaw, 1, 40);
  const days = wholeNumber(daysRaw, 1, 5);
  const arrangement = parseWorkMode(arrangementRaw);
  // Amendment 3: the budget fields take dollars and cents, and the sentence a bad value earns is
  // `parseRateDollars`' own — the same parser the advert's money field runs.
  const from = parseRateDollars(fromRaw, 'Budget from');
  const to = parseRateDollars(toRaw, 'Budget to');

  if (submitted) {
    if (disciplines.length === 0) {
      problems.push({ field: 'discipline', message: 'Discipline is missing: tick at least one.' });
    }
    if (hoursRaw.trim() === '') {
      problems.push({ field: 'hours', message: 'Hours a week is missing: enter a whole number from 1 to 40.' });
    } else if (hours === null) {
      problems.push({ field: 'hours', message: 'Hours a week must be a whole number from 1 to 40.' });
    }
    if (daysRaw.trim() === '') {
      problems.push({ field: 'days', message: 'Days a week is missing: enter a whole number from 1 to 5.' });
    } else if (days === null) {
      problems.push({ field: 'days', message: 'Days a week must be a whole number from 1 to 5.' });
    }
    if (arrangementRaw === '') {
      problems.push({ field: 'arrangement', message: 'Work arrangement is missing: choose on-site, hybrid or remote.' });
    } else if (arrangement === null) {
      problems.push({ field: 'arrangement', message: 'Work arrangement must be on-site, hybrid or remote.' });
    }
    if (!from.ok) problems.push({ field: 'from', message: from.problem });
    if (!to.ok) problems.push({ field: 'to', message: to.problem });
    if (from.ok && to.ok && from.cents !== null && to.cents !== null && to.cents < from.cents) {
      problems.push({
        field: 'to',
        message: 'Budget to is lower than budget from: raise it, or leave it empty.',
      });
    }
    if (placeRaw.trim().length > MAX_PLACE) {
      problems.push({ field: 'place', message: 'Location is too long: 80 characters at most.' });
    }
  }

  const input: RoleScoperInput = {
    disciplines,
    hoursRaw: hoursRaw.trim(),
    daysRaw: daysRaw.trim(),
    fromRaw: fromRaw.trim(),
    toRaw: toRaw.trim(),
    placeRaw: placeRaw.trim(),
    arrangementRaw,
    hours,
    days,
    fromCents: from.ok ? from.cents : null,
    toCents: to.ok ? to.cents : null,
    place: placeRaw.trim(),
    arrangement,
  };

  if (!submitted || problems.length > 0) {
    return { submitted, problems, input };
  }

  const listing = buildListing(input);
  return { submitted, problems, input, listing, scopeSummary: buildScopeSummary(input, listing) };
}

/* ---------------------------------------------------------------------------- the listing */

/** `a`, `a and b`, `a, b and c` — the title's phrase list, no Oxford comma. */
function joinPhrases(parts: readonly string[]): string {
  const first = parts[0];
  if (first === undefined) return '';
  if (parts.length === 1) return first;
  if (parts.length === 2) return `${first} and ${parts[1] ?? ''}`;
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1] ?? ''}`;
}

const DAY_WORDS: Readonly<Record<number, string>> = { 1: 'One', 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five' };

/** The arrangement as a sentence uses it: `on-site`, `hybrid`, `remote`. */
function workWord(mode: WorkMode): string {
  return mode === 'onsite' ? 'on-site' : mode;
}

function dayWord(days: number): string {
  return days === 1 ? 'day' : 'days';
}

/** `$90`, `$95.50` — a rate in the board's currency without the `/hour` suffix the card carries. */
function dollars(cents: number, currency: string): string {
  const rate = hourlyRate(cents, currency);
  return rate === null ? '' : rate.replace(/\/hour$/, '');
}

function tickedDisciplines(input: RoleScoperInput): Discipline[] {
  return DISCIPLINES.filter((discipline) => input.disciplines.includes(discipline.value));
}

/** `Fractional ad operations and analytics specialist` — the ticked phrases, brief order. */
export function roleScoperRoleTitle(input: RoleScoperInput): string {
  return `Fractional ${joinPhrases(tickedDisciplines(input).map((d) => d.phrase))} specialist`;
}

/** `Two days a week (16 hours) of ad operations and analytics, remote.` */
export function roleScoperOneLine(input: RoleScoperInput, days: number, hours: number, mode: WorkMode): string {
  const phrases = joinPhrases(tickedDisciplines(input).map((d) => d.phrase));
  return `${DAY_WORDS[days] ?? String(days)} ${dayWord(days)} a week (${String(hours)} hours) of ${phrases}, ${workWord(mode)}.`;
}

/**
 * The advert's own field set for the ticked fields.
 *
 * `hourlyRateCents` is the budget from when it is given, else the budget to, else `null` — the
 * board stores one hourly rate and the bottom of a range is the honest single number. (The page's
 * Hourly rate card follows DESIGN.md 6.3: it shows the budget from when there is one, and
 * `rate on application` otherwise — a budget to on its own is stated in the scope, not turned into
 * a rate the advertiser did not set.)
 */
export function buildListing(input: RoleScoperInput): RoleScoperListing {
  const { hours, days, arrangement, place } = input;
  if (input.disciplines.length === 0 || hours === null || days === null || arrangement === null) {
    throw new Error('buildListing needs a complete role scoper input');
  }
  const title = roleScoperRoleTitle(input);
  const summary = roleScoperOneLine(input, days, hours, arrangement);
  const scope = scopeParagraphs(input, days, hours, arrangement);
  return {
    title,
    // The admin's own derivation for the `slug` field (`#applyFieldRules` in app/admin/routes.ts).
    slug: title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80),
    summary,
    body: scope.join('\n\n'),
    hourlyRateCents: input.fromCents ?? input.toCents ?? null,
    currency: 'AUD',
    daysPerWeek: days,
    location: place,
    workMode: arrangement,
  };
}

export type ListingVerdict = { readonly ok: true } | { readonly ok: false; readonly problems: readonly string[] };

/**
 * The admin's field rules for a role post, as a verdict.
 *
 * Mirrors what the `p_jobboard_job` screen insists on: a title, a one-line summary and a body that
 * are not empty; a slug of lower-case letters, digits and hyphens; a rate that is a whole number of
 * cents in `1..RATE_MAX_CENTS`, or none at all (`parseRateDollars`' own bounds); a three-letter
 * currency; one to five days a week; an arrangement from `WORK_MODES`. A listing `buildListing`
 * produced passes; a broken one is refused with a sentence per field.
 */
export function validateListing(listing: RoleScoperListing): ListingVerdict {
  const problems: string[] = [];
  if (listing.title.trim() === '') problems.push('title is required');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(listing.slug)) {
    problems.push('slug is lower-case letters, digits and hyphens, beginning with a letter or a digit');
  }
  if (listing.slug.length > 80) problems.push('slug is at most 80 characters');
  if (listing.summary.trim() === '') problems.push('summary is required');
  if (listing.body.trim() === '') problems.push('body is required');
  if (
    listing.hourlyRateCents !== null &&
    (!Number.isInteger(listing.hourlyRateCents) || listing.hourlyRateCents < 1 || listing.hourlyRateCents > RATE_MAX_CENTS)
  ) {
    problems.push(
      `hourlyRateCents is a whole number of cents, more than zero and at most ${String(RATE_MAX_CENTS)} ($5,000 an hour)`,
    );
  }
  if (!/^[A-Z]{3}$/.test(listing.currency)) problems.push('currency is three upper-case letters');
  if (!Number.isInteger(listing.daysPerWeek) || listing.daysPerWeek < 1 || listing.daysPerWeek > 5) {
    problems.push('daysPerWeek is 1 to 5');
  }
  if (!WORK_MODES.includes(listing.workMode)) problems.push('workMode is on-site, hybrid or remote');
  return problems.length === 0 ? { ok: true } : { ok: false, problems };
}

/* -------------------------------------------------------------------------- the scope text */

/** The rate sentence of the scope (DESIGN.md 6.4, three). */
function rateSentence(input: RoleScoperInput, currency: string): string {
  const { fromCents, toCents } = input;
  if (fromCents !== null && toCents !== null && toCents > fromCents) {
    return `${dollars(fromCents, currency)} an hour on the listing, from a budget of ${dollars(fromCents, currency)} to ${dollars(toCents, currency)} an hour.`;
  }
  if (fromCents !== null) return `${dollars(fromCents, currency)} an hour.`;
  if (toCents !== null) return `Rate on application, with a budget to ${dollars(toCents, currency)} an hour.`;
  return 'Rate on application.';
}

/** The three scope paragraphs: the work, the week, the rate. */
function scopeParagraphs(input: RoleScoperInput, days: number, hours: number, mode: WorkMode): [string, string, string] {
  const clauses = tickedDisciplines(input).map((d) => d.clause);
  const work = `The work. Own ${clauses.join('; ')}.`;
  const place = input.place === '' ? '' : `, ${input.place}`;
  const week = `The week. ${String(hours)} hours over ${String(days)} ${dayWord(days)}, ${workWord(mode)}${place}.`;
  const rate = `The rate. ${rateSentence(input, 'AUD')}`;
  return [work, week, rate];
}

/** The plain-text summary block (DESIGN.md 6.5) — exactly the lines the page's `<pre>` carries. */
function buildScopeSummary(input: RoleScoperInput, listing: RoleScoperListing): string {
  const { hours, days, arrangement } = input;
  if (hours === null || days === null || arrangement === null) {
    throw new Error('buildScopeSummary needs a complete role scoper input');
  }
  const scope = scopeParagraphs(input, days, hours, arrangement);
  const hourlyCard = cardHourlyRate(input);
  const daysCard = formatDays(listing.daysPerWeek);
  const arrangementCard = formatWorkMode(listing.workMode);
  const locationCard = listing.location === '' ? 'Location not stated' : listing.location;
  return [
    listing.title,
    listing.summary,
    '',
    `Hourly rate: ${hourlyCard}`,
    `Days a week: ${daysCard}`,
    `Work arrangement: ${arrangementCard}`,
    `Location: ${locationCard}`,
    '',
    scope[0],
    scope[1],
    scope[2],
  ].join('\n');
}

/** The Hourly rate card: the budget from when given, else `rate on application` (DESIGN.md 6.3). */
function cardHourlyRate(input: RoleScoperInput): string {
  return input.fromCents === null ? 'rate on application' : formatHourlyRate(input.fromCents, 'AUD');
}

/** The one line saying the listing takes the bottom of a range (DESIGN.md 6.3, range line). */
function rangeLine(input: RoleScoperInput): string {
  if (input.fromCents === null || input.toCents === null || input.toCents <= input.fromCents) return '';
  const from = dollars(input.fromCents, 'AUD');
  const to = dollars(input.toCents, 'AUD');
  return `The board takes one hourly rate: this listing shows ${from} an hour, the bottom of your ${from} to ${to} range. The range is stated in the scope.`;
}

/* ------------------------------------------------------------------------------ the styles */

/**
 * The inline style attributes S1–S17 from DESIGN.md, character for character. The theme is not
 * changed; these attributes are the only styling the page adds and each uses the theme's own
 * variables (`style-src-attr 'unsafe-inline'` in the host's policy).
 */
const S1 =
  'display:flex;align-items:center;gap:.6rem;min-height:44px;font-family:var(--sans);font-size:.95rem;letter-spacing:0;text-transform:none;color:var(--ink-2)';
const S2 = 'width:1.05rem;height:1.05rem;margin:0;accent-color:var(--accent);flex:none';
const S3 =
  'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,max(8.5rem,calc(50% - .45rem))),1fr));gap:0 .9rem;margin-top:.1rem';
const S4 = 'border:0;padding:0;margin:0;min-width:0';
const S5 =
  'font-family:var(--mono);font-size:.68rem;letter-spacing:.18em;text-transform:uppercase;color:var(--muted);padding:0';
const S6 =
  'width:100%;padding:.7rem .75rem;font-family:var(--sans);font-size:1rem;color:var(--ink);background:var(--paper);border:1px solid var(--rule);border-radius:0;align-self:start';
const S7 = 'max-width:none';
const S8 = 'border-color:var(--warm)';
const S9 = 'margin-top:clamp(1.8rem,3vw,2.4rem)';
const S10 = 'margin-top:0';
const S11 = 'margin-top:clamp(1.8rem,3vw,2.4rem)';
const S12 =
  'display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:.6rem 1rem;margin-bottom:.8rem';
const S13 = 'margin-bottom:.25rem';
const S14 =
  'margin:0;padding:1rem 1.1rem;background:var(--paper-3);border-left:3px solid var(--accent);font-family:var(--mono);font-size:.78rem;line-height:1.65;color:var(--ink-2);white-space:pre-wrap;overflow-wrap:anywhere';
const S16 = 'scroll-margin-top:4.5rem';
const S17 =
  'display:grid;gap:1.1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,max(12rem,calc(50% - .55rem))),1fr))';

/* ------------------------------------------------------------------------------- the body */

/** The three example runs (DESIGN.md 3) — the brief's exact queries, labels as copy. */
const EXAMPLES: readonly { readonly href: string; readonly label: string }[] = [
  {
    href: `${ROLE_SCOPER_PATH}?discipline=ad-ops&discipline=analytics&hours=16&days=2&from=90&to=120&place=Newcastle+NSW&arrangement=remote`,
    label: 'Ad operations and analytics, two days a week, $90 to $120 an hour, remote',
  },
  {
    href: `${ROLE_SCOPER_PATH}?discipline=paid-media&hours=24&days=3&from=110&place=Sydney+NSW&arrangement=hybrid`,
    label: 'Paid media, three days a week, from $110 an hour, hybrid in Sydney',
  },
  {
    href: `${ROLE_SCOPER_PATH}?discipline=seo&discipline=content&hours=12&days=2&place=Melbourne+VIC&arrangement=hybrid`,
    label: 'SEO and content, two days a week, rate on application, hybrid in Melbourne',
  },
];

function valueAttr(raw: string): string {
  return raw === '' ? '' : ` value="${escapeAttr(raw)}"`;
}

function invalidAria(field: string, errs: ReadonlyMap<string, string>): string {
  return errs.has(field) ? ` aria-invalid="true" aria-describedby="err-${field}"` : '';
}

function invalidStyle(field: string, errs: ReadonlyMap<string, string>): string {
  return errs.has(field) ? ` style="${S8}"` : '';
}

function checkboxRow(discipline: Discipline, ticked: boolean): string {
  return `<label style="${S1}"><input type="checkbox" name="discipline" value="${escapeAttr(discipline.value)}"${
    ticked ? ' checked' : ''
  } style="${S2}"> ${escapeText(discipline.label)}</label>`;
}

function arrangementSelect(input: RoleScoperInput, errs: ReadonlyMap<string, string>): string {
  const options = [
    `<option value=""${input.arrangementRaw === '' ? ' selected' : ''}>Choose one</option>`,
    ...WORK_MODES.map(
      (mode) =>
        `<option value="${mode}"${input.arrangementRaw === mode ? ' selected' : ''}>${escapeText(workModeLabel(mode))}</option>`,
    ),
  ].join('');
  const style = errs.has('arrangement') ? `${S6};${S8}` : S6;
  return `<select id="arrangement" name="arrangement" required${invalidAria('arrangement', errs)} style="${style}">${options}</select>`;
}

function roleScoperForm(result: RoleScoperResult, errs: ReadonlyMap<string, string>): string {
  const action =
    result.listing !== undefined
      ? `${ROLE_SCOPER_PATH}#result`
      : result.submitted
        ? `${ROLE_SCOPER_PATH}#scoper`
        : ROLE_SCOPER_PATH;
  const errors = result.problems
    .map((problem) => `<p class="skw-form__error" role="alert" id="err-${escapeAttr(problem.field)}">${escapeText(problem.message)}</p>`)
    .join('');
  const ticked = new Set(result.input.disciplines);
  const rows = DISCIPLINES.map((discipline) => checkboxRow(discipline, ticked.has(discipline.value))).join('\n            ');
  const fieldset = errs.has('discipline') ? ` aria-invalid="true" aria-describedby="err-discipline"` : '';
  return `<form class="fw-form" method="get" action="${escapeAttr(action)}" novalidate aria-label="Role scoper">${errors}<fieldset class="fw-field" style="${S4}"${fieldset}><legend style="${S5}">Discipline</legend><p class="fw-card__body">Tick every one that applies.</p><div style="${S3}">
            ${rows}
          </div></fieldset><div style="${S17}"><div class="fw-field"><label for="hours">Hours a week</label><input id="hours" name="hours" type="number" min="1" max="40" step="1" inputmode="numeric"${valueAttr(result.input.hoursRaw)}${invalidAria('hours', errs)}${invalidStyle('hours', errs)} required><p class="fw-card__body">1 to 40.</p></div><div class="fw-field"><label for="days">Days a week</label><input id="days" name="days" type="number" min="1" max="5" step="1" inputmode="numeric"${valueAttr(result.input.daysRaw)}${invalidAria('days', errs)}${invalidStyle('days', errs)} required><p class="fw-card__body">1 to 5.</p></div></div><div class="fw-field"><label for="arrangement">Work arrangement</label>${arrangementSelect(result.input, errs)}</div><div style="${S17}"><div class="fw-field"><label for="from">Budget from (AUD an hour)</label><input id="from" name="from" type="number" min="1" step="0.01" inputmode="numeric"${valueAttr(result.input.fromRaw)}${invalidAria('from', errs)}${invalidStyle('from', errs)}><p class="fw-card__body">Optional. Dollars an hour, e.g. 95 or 95.50.</p></div><div class="fw-field"><label for="to">Budget to (AUD an hour)</label><input id="to" name="to" type="number" min="1" step="0.01" inputmode="numeric"${valueAttr(result.input.toRaw)}${invalidAria('to', errs)}${invalidStyle('to', errs)}><p class="fw-card__body">Optional. Dollars an hour, e.g. 95 or 95.50.</p></div></div><div class="fw-field"><label for="place">Location</label><input id="place" name="place" type="text" maxlength="80" autocomplete="off"${valueAttr(result.input.placeRaw)}${invalidAria('place', errs)}${invalidStyle('place', errs)}><p class="fw-card__body">Optional. Where the role is based.</p></div><button type="submit">Scope the role</button></form>`;
}

function examplesStrip(): string {
  const links = EXAMPLES.map(
    (example) => `<a href="${escapeAttr(example.href)}" data-skw-noajax>${escapeText(example.label)}</a>`,
  ).join(' · ');
  return `  <p class="fw-note" style="${S7}">Start from an example: ${links}</p>`;
}

function faqBand(): string {
  const items = ROLE_SCOPER_FAQ.map(
    (entry) =>
      `    <details class="fw-faq__item"><summary class="fw-faq__q">${escapeText(entry.q)}</summary><div class="fw-faq__a"><p>${escapeText(entry.a)}</p></div></details>`,
  ).join('\n');
  return `<section class="fw-band" id="questions">
  <p class="fw-num">Questions</p>
  <h2 class="fw-h2">Before you post.</h2>
  <div class="fw-faq">
${items}
  </div>
</section>`;
}

function resultBand(input: RoleScoperInput, listing: RoleScoperListing, scopeSummary: string): string {
  const { hours, days, arrangement } = input;
  if (hours === null || days === null || arrangement === null) {
    throw new Error('resultBand needs a complete role scoper input');
  }
  const scope = scopeParagraphs(input, days, hours, arrangement);
  const facts: [string, string][] = [
    ['Hourly rate', cardHourlyRate(input)],
    ['Days a week', formatDays(listing.daysPerWeek)],
    ['Work arrangement', formatWorkMode(listing.workMode)],
    ['Location', listing.location === '' ? 'Location not stated' : listing.location],
  ];
  const cards = facts
    .map(
      ([label, value]) =>
        `<article class="fw-card"><p class="fw-card__mark">${escapeText(label)}</p><p class="fw-card__body">${escapeText(value)}</p></article>`,
    )
    .join('\n    ');
  const range = rangeLine(input);
  const rangeNote = range === '' ? '' : `\n  <p class="fw-note">${escapeText(range)}</p>`;
  const disciplines = input.disciplines.join(',');
  return `<section class="fw-band" id="result" style="${S16}" data-role-scoper-result data-hours="${String(hours)}" data-days="${String(days)}" data-disciplines="${escapeAttr(disciplines)}">
  <p class="fw-kicker">${escapeText(DRAFT_KICKER)}</p>
  <h2 class="fw-h2">${escapeText(listing.title)}</h2>
  <p class="fw-lede">${escapeText(listing.summary)}</p>
  <div class="fw-cards">
    ${cards}
  </div>${rangeNote}
  <p class="fw-kicker" style="${S9}">Role scope</p>
  <div class="fw-prose" style="${S10}">
    <p>${escapeText(scope[0])}</p>
    <p>${escapeText(scope[1])}</p>
    <p>${escapeText(scope[2])}</p>
  </div>
  <div style="${S11}">
    <div style="${S12}">
      <div><p class="fw-kicker" style="${S13}">Scope summary</p><p class="fw-card__body">Plain text. Paste it in an email, a brief or a message.</p></div>
      <button type="button" class="fw-btn fw-btn--ghost" data-role-scoper-copy="scope-summary">Copy the summary</button>
    </div>
    <pre id="scope-summary" style="${S14}">${escapeText(scopeSummary)}</pre>
  </div>
  <p class="fw-note">${escapeText(NOT_POSTED)}</p>
  <div class="fw-actions"><a class="fw-btn fw-btn--primary" href="${ROLE_SCOPER_CTA_HREF}" data-role-scoper-cta>${escapeText(ROLE_SCOPER_CTA_LABEL)}</a></div>
</section>`;
}

/**
 * The page body: hero band with the form, the examples strip, the draft advert (when a run
 * produced one) and the FAQ. One document, three states — empty, error, result — chosen by what
 * the query string produced.
 *
 * The result band is the advert page's own markup (`jobDetailBody`'s kicker, `fw-h2`, `fw-lede`,
 * four `fw-card` fact cards in `fw-cards`, `fw-prose`), so the draft cannot look like anything the
 * board would not publish. The script tag rides at the foot of the fragment: the shell loads
 * `/_js/nav.js` on every page, and this page's own behaviour (`tool_run`, `cta_click`, the copy
 * button) is one more same-origin file rather than an inline script the CSP would block.
 */
export function roleScoperBody(result: RoleScoperResult): string {
  const errs = new Map(result.problems.map((problem) => [problem.field, problem.message]));
  const band =
    result.listing !== undefined && result.scopeSummary !== undefined
      ? `${resultBand(result.input, result.listing, result.scopeSummary)}\n`
      : '';
  return `<section class="fw-band" id="scoper" style="${S16}">
  <p class="fw-kicker">${escapeText(EYEBROW)}</p>
  <h1 class="fw-h2">${escapeText(H1)}</h1>
  <p class="fw-lede">${escapeText(LEDE)}</p>
  ${roleScoperForm(result, errs)}
${examplesStrip()}
</section>
${band}${faqBand()}
<script src="${ROLE_SCOPER_SCRIPT_PATH}" defer></script>`;
}

/* ---------------------------------------------------------------------------------- head */

/** `<title>`: the site's name is the tenant's own (`cms_settings`), never a constant. */
export function roleScoperTitle(siteName: string): string {
  const site = siteName.trim();
  return site === '' ? 'Role scoper: fractional job descriptions' : `Role scoper: fractional job descriptions — ${site}`;
}

export interface RoleScoperSeo {
  readonly description: string;
  readonly canonical?: string;
  readonly jsonLd: unknown;
}

/**
 * The page's search metadata: amendment 1's description, the canonical for this host, and the four
 * Q&As as a `FAQPage` JSON-LD document (the same shape `/how-it-works` carries) so the FAQ text is
 * the page's own.
 */
export function roleScoperSeo(origin: string | null): RoleScoperSeo {
  const url = `${origin ?? ''}${ROLE_SCOPER_PATH}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'FAQPage',
        '@id': `${url}#faq`,
        mainEntity: ROLE_SCOPER_FAQ.map((entry) => ({
          '@type': 'Question',
          name: entry.q,
          acceptedAnswer: { '@type': 'Answer', text: entry.a },
        })),
      },
    ],
  };
  return {
    description: ROLE_SCOPER_DESCRIPTION,
    ...(origin === null ? {} : { canonical: url }),
    jsonLd,
  };
}

/* ------------------------------------------------------------------------------- the limit */

/**
 * A fixed-window counter keyed by an opaque string (a keyed hash of the client address — the
 * address itself is never held). One instance per app; `reset()` and the `now` clock exist so a
 * gate can exercise the limit without waiting an hour and without poisoning the next test.
 */
export class RoleScoperLimiter {
  private readonly hits = new Map<string, number[]>();

  /** The clock. Replaceable so a gate can roll the window over without sleeping. */
  now: () => number = () => Date.now();

  count(key: string): number {
    const atMs = this.now();
    const kept = (this.hits.get(key) ?? []).filter((t) => atMs - t < ROLE_SCOPER_RUN_WINDOW_MS);
    if (kept.length === 0) this.hits.delete(key);
    else this.hits.set(key, kept);
    return kept.length;
  }

  hit(key: string): void {
    const atMs = this.now();
    this.hits.set(key, [...(this.hits.get(key) ?? []), atMs]);
  }

  /** Clear every counter. A gate calls this before and after the burst it counts. */
  reset(): void {
    this.hits.clear();
  }
}

/**
 * The state a rate-limited run renders: the form, re-populated, with the one 429 sentence at the
 * top and no draft. The status itself (429) is the route's to send.
 */
export function rateLimitedResult(query: RoleScoperQuery): RoleScoperResult {
  const parsed = readRoleScoper(query);
  return {
    submitted: true,
    problems: [{ field: 'rate', message: ROLE_SCOPER_RATE_LIMIT_MESSAGE }],
    input: parsed.input,
  };
}
