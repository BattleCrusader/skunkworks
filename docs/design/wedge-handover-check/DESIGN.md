# Arnavia — Handover risk check (`/tools/handover-check`) · three page designs

**Stage:** UI Design (before Develop). **Brief:** `SSC/arnavia/wedge-handover-check/design-brief.md`
(`Marketing — Free-Tool Wedge` §1 rules, §3 build pattern, §4.6). **Gate:** CEO sign-off, then Develop.

Previews for the public free-tool page: a visitor answers ten questions about who can change the system if
the person who built it leaves, and immediately gets the missing property of five with its handover definition,
the one question to ask first, a plain-text summary to copy, a sentence saying what the check did not do, and
**exactly one CTA**: `Tell us what is stuck — a real answer within one business day` → `/contact`. No login, no
email field, nothing stored; scoring is client-side (no backend).

## Files

| File | What it is | Bytes |
|---|---|---|
| `design-A.html` | Design A · **"The sheet"** — three states in one document | 115,713 |
| `design-B.html` | Design B · **"The interview"** — three states in one document | 102,234 |
| `design-C.html` | Design C · **"The ledger"** — three states in one document | 140,186 |
| `A-1440.png` | Design A result state, full page, 1440×2655 | 554,839 |
| `A-390.png` | Design A result state, full page, 390×2928 | 400,849 |
| `B-1440.png` | Design B result state, full page, 1440×2612 | 758,345 |
| `B-390.png` | Design B result state, full page, 390×2799 | 418,615 |
| `C-1440.png` | Design C result state, full page, 1440×4262 | 1,080,216 |
| `C-390.png` | Design C result state, full page, 390×6335 | 820,680 |
| `DESIGN.md` | This note — structure, conversion hypothesis, the copy deck, the inline style attributes, measurements | 52,017 |
| `assets/mark-tile.svg` | the theme's mark tile (the header wordmark); the embedded theme's `url(assets/mark-tile.svg)` resolves here | 403 |
| `assets/favicon.svg` | the site favicon, copied so the mockup head links a local icon | 403 |

## The three states in each document

Each HTML file is one static page showing three page states one after another, each opened by an HTML
comment and a preview-only ink bar (`.state-bar`, rules in a second `<style>` block that the built page drops):

| marker | state |
|---|---|
| `<!-- STATE: empty -->` | the empty form: all ten questions, the submit button, the examples, the FAQ |
| `<!-- STATE: error -->` | a submit with question 3 unanswered: `Question 3 is unanswered: A change can be released to production by someone who did not write it, following written steps, from a machine that is not the builder's laptop.` at the top of the form (`role="alert"`), the question 3 fieldset `aria-invalid="true"` + `aria-describedby`, a bordered invalid block |
| `<!-- STATE: result -->` | the result for the worked example (`?a=1221222202`): missing property **Auditable**, its definition, `Ask first`, the scores out of four, the copyable `<pre>` summary, the what-this-check-did-not-do sentence, the one CTA |

Each state repeats the site's full chrome: the live header (`site-header site-header--sticky`, `site-id` wordmark
"Arnavia", the `site-menu-disclosure` menu **with the new `Handover check` item added before `Contact`**, marked
`aria-current="page"`), `<main>`, the live footer. The header and footer markup is the live arnavia.com chrome byte
for byte; the one exception is one inline style on the footer menu list, explained under **390 px** below.

Because three states share one document (in the mockups) the ids carry a state prefix and the sections are
`<section class="page" id="a-empty|a-error|a-result">` (B: `b-…`, C: `c-…`); the ids are `ae-q1`, `ax-q3`, `ar-summary`,
`be-q1`, `bx-q3`, `br-summary`, `ce-q1`, `cx-q3`, `cr-summary`. The built page renders one state per document, so its ids
are `q1`…`q10`, `err-q3`, `summary`. The radio groups are `name="q1"`…`name="q10"` with values `2`, `1`, `0` in every
design and every state.

The mockup carries one two-line `<script>` at the foot of the document: it mirrors the site's own `/_js/nav.js`,
which closes the menu disclosure on a phone (the server ships it `open`). It is not part of the page's behaviour.

## Theme: no theme CSS changes

**The shared theme is not touched.** The mockups embed `/theme.css` as the site serves it — the chrome rules, the
arnavia base, the **liquid** skin and the `html:root` **sea-glass** palette prelude, verbatim (38,323 bytes) — with the
one theme asset URL rewritten from `url("/_theme/arnavia-liquid/assets/mark-tile.svg?v=6dda6722")` to
`url("assets/mark-tile.svg")` so it resolves beside the mockup. The built page links the same rules from `/theme.css`.

The page body uses the theme's own classes: `band`, `band--ink`, `page-wrap`, `section-head`, `section-head__note`,
`eyebrow`, `display`, `display--sm`, `lede`, `note`, `prose`, `spec`, `steps`, `cards`, `card`, `refuse`, `btn`,
`btn--ghost`, `actions`, `cta`, `binary`, `form-card`, `split`. Where the theme has no rule for a control (radio rows,
the numbered strip, the summary block, the FAQ, the ledger panel), the element carries an inline `style="…"` attribute —
allowed by the host's `style-src 'self'` + `style-src-attr 'unsafe-inline'`. Every one is listed under **Inline style**
**attributes** below, character for character; they use the theme's variables for every colour and font, so a palette
change re-tints the page.

One deliberate override: the theme's `.eyebrow` is `--muted` on the raw aurora ground, which computes to 3.68:1 on
`--bg` (`#4f6f69` on `#b3dccd`). Every eyebrow the tools page adds is darkened inline to `--ink-2` (6.37:1) on a light
ground and to `--band-ink-ink` (12.35:1) on the ink band; the accent rule before it is unchanged. The theme's `.note`
gets the same inline `--ink-2`. The site chrome (header, footer) is not changed.

## The three designs (structurally distinct, not colour variants)

| # | Name | Form | Result | Where the result appears |
|---|---|---|---|---|
| A | **The sheet** | one `form-card` sheet: a numbered strip `01`–`10` (anchors to each question), the ten questions in one column, each a `fieldset` with its number + property tag, statement and three options in a 3-column grid | a light `band`: `Result · Handover risk check` eyebrow → `h2` → definition `lede` → **Ask first** block → the five properties in the site's own `ul.spec` glass panel, scored out of four → `Summary` + copy button + `<pre>` → did-not `p.note` → the one CTA | the result band **replaces the sheet**, in the same page position |
| B | **The interview** | one `form-card` (48rem): `Question N of 10` + a ten-dot `.binary` progress + property tag → **one question at a time** with three large option rows → `Back` / `Next` row. The nine later questions stay in the form, `hidden` | a **`band--ink`** result band: the same blocks as A, set in ink with a white paper `<pre>` and the theme's ink-band button | the result band replaces the interview card, at the end of the interview |
| C | **The ledger** | a ruled ledger (no card): ten `fieldset` rows, single-column option rows, the submit at the foot, in the left column of a 2-column grid; a glass **live panel** (not sticky) on the right, the five properties with their definitions, two answers each, scores filling in (`0 of 4`… and `N of 10 answered`) | the panel becomes the result: eyebrow → `h2.display--sm` "The missing property is Auditable." → definition → **Ask first** → the same five-row ledger with `3 of 4`… and the missing row marked → `Summary` + copy + `<pre>` → did-not → CTA | in the **right-hand panel, beside the answered ledger** |

### Design A — "The sheet" · `design-A.html`

Structure: the site's own band rhythm — hero (`eyebrow` → `h1.display` → `lede` → examples `p.note`), then a band
with a `section-head` (`The sheet` · "Answer as the system is today." · the scoring rule) and one `form-card`: a
numbered strip `01`–`10` (each number is an anchor to its question), ten `fieldset`s separated by hairlines, each
headed by `NN` (mono, left) and the property tag (mono, right) over the bold question statement; the three options
sit in a `repeat(auto-fit, minmax(…, 33.333% - .5rem))` grid (three columns at 1440, one column at 390); a submit row
with `Show the missing property` and the privacy line. On a result the strip and the ten questions are replaced by a
result band: heading, definition, Ask first, the `ul.spec` panel of five scores (the home page's own properties panel),
the summary block, the did-not sentence and the CTA, in a 46rem column.

Conversion hypothesis: the visitor sees the whole instrument before answering, and can see how much work it is (ten
questions, the strip), so the commitment is explicit and the completion feels near. The result is the site's own
band rhythm and the site's own `ul.spec` five-property panel — the brand's frame, not a dashboard — and the CTA sits
directly under the sentence that says the check did not read the repository. Before the first run the page is a hero,
a form and a FAQ, like every page on the site. The cost: the form is long — the empty page is 3,448 px at 1440 and 5,114 px at 390;
the visitor scrolls past ten questions to the submit.

### Design B — "The interview" · `design-B.html`

Structure: hero (h1 at `display display--sm`), then one 48rem `form-card`: a head row (`Question 1 of 10` eyebrow, a
ten-dot `.binary` progress — one dot per question, filled up to the current one — and the property tag), one
`fieldset` visible at a time with the question at `clamp(1.35rem…1.75rem)` and three 48px option rows, then a `Back` /
`Next` row (Back ghost, disabled on question 1; Next the form's submit, relabelled `See the missing property` on
question 10). The examples and the scoring rule sit under the card. The result replaces the card with a full-bleed
**ink band** (`band--ink`): heading, definition, Ask first, the scores in an ink-tinted `ul.spec`, the summary as a
white paper `<pre>`, the did-not sentence in band-muted, the one CTA in the theme's ink-band button.

Conversion hypothesis: one decision at a time is the lowest-effort path to the result; the progress dots and the
property tag tell the visitor where they are and that the end is close. The ink band gives the answer the weight of
the site's closing CTA band — the result reads as the page's conclusion, not a widget. The cost: it needs the client
script to run for the interview; the server renders all ten questions and the script hides nine (so without JS the
visitor gets A's long form), and the error state has to reposition the visitor on the unanswered question.

### Design C — "The ledger" · `design-C.html`

Structure: split hero (`h1.display` left; `lede` and examples right), then a band with a `section-head` (`The ledger` ·
"Ten entries, scored as you go." · the scoring rule) and a two-column grid: the ruled ledger left (ten `fieldset` rows,
hairline rules, `NN` + property tag, the statement, three full-width option rows, the submit at the foot) and a glass
`form-card` panel right (`aria-live="polite"`). The panel is the live summary: `Your ledger`, the five properties with
their handover definitions and a score (`0 of 4`; `0 of 10 answered`), the scores filling as answers are chosen. On a
result the panel holds the whole result — heading `display--sm`, definition, Ask first, the same five rows now scored
(`3 of 4`, `4 of 4`, `4 of 4`, `1 of 4 · missing`, `4 of 4`, the missing row marked with an accent rule), the summary
block, the did-not sentence, the one CTA.

Conversion hypothesis: the summary is visible forming while the visitor answers, so the output is demonstrated before
the ask and the final panel feels like the ledger balancing rather than a reveal. Of the three it is the most
shareable screenshot and the most "instrument"-like; the five properties are on screen from the start, matching the
home page's properties panel. The cost: at 390 the result panel begins about 4,000 px down, after ten answered questions (the page is 6,335 px tall) —
the visitor who submits from the foot of the ledger gets the panel immediately after the button, but the result is
not visible until then; the live tally needs the client script.

## Recommended pick — Design A ("The sheet")

1. **It is the site's own page shape.** Hero → band → `form-card` → FAQ, with the result in a band and the five
   properties in the site's own `ul.spec` panel. No new result language; the Builder writes the summary block and
   the question rows and nothing else.
2. **It is the honest no-JS form.** All ten radio groups and the submit are on the page; the scoring is the only
   client-side part. Without JS the form still renders and posts; B and C depend on the script to hide panels or
   fill a panel, and their fallback is A anyway.
3. **One column, one CTA.** Definition → Ask first → scores → summary → did-not sentence → CTA closes the result
   in order, and the CTA sits directly under the sentence that admits what the check did not read.
4. **Least inline styling and the fewest states to script.** 34 distinct style values (B 38, C 39); one form, one
   submit, one result band.

Rejected: **B** is the strongest alternative if the CEO wants the page to read as a guided interview — the ink band
is the most striking result of the three, and one question at a time is the lowest-effort flow — at the price of a
client-driven panel switcher (and the nav-pilot script caveat applies) and an error state that has to jump the
visitor back to the unanswered question. **C** is the strongest for the product metaphor (the five properties and a
tally on screen from the start) but its result lands about 4,000 px down on a phone, and its
live tally is the most script-dependent.

---

# The copy deck

Everything in this section is the exact text the Builder implements. Body copy uses straight quotes; an em dash is
written `—` and the middle dot `·`. No emoji, no client names, no statistics.

## 1. Page head

| slot | text |
|---|---|
| `<title>` | `Software handover checklist: bus factor and technical due diligence checklist — Arnavia` (87 chars) |
| `<meta name="description">` | `A free software handover checklist: ten questions about your bus factor, scored into a technical due diligence checklist summary you can copy. No login.` (152 chars) |
| canonical | `https://arnavia.com/tools/handover-check` |

Indexing targets: *software handover checklist*, *bus factor*, *technical due diligence checklist*. All three phrases
appear in the title, the h1 and the meta description, and the FAQ answers them by name (§9).

## 2. Eyebrow, h1, lede

| slot | text |
|---|---|
| eyebrow (`p.eyebrow`) | `Free tool · Handover risk check` |
| `<h1>` | `Software handover checklist: the bus factor, and a technical due diligence checklist.` |
| lede (`p.lede`) | `Ten questions about who can change your system if the person who built it leaves. Each answer scores one of five properties — Measured, Guarded, Bounded, Auditable, Owned. Submit and see which property is missing, the one question to ask first, and a plain-text summary you can copy. No login, no email, nothing stored.` |

The h1 is `class="display"` in A and C and `class="display display--sm"` in B (same string). `style` on the h1 caps the
measure (`max-width:30ch` A/C, `32ch` B).

## 3. Examples

One `p.note` opening `Start from an example:` then three links separated by ` · ` (in HTML `&amp;` where needed — these
hrefs carry a single param):

| link text | href | answers (`?a=`) | scores M·G·B·A·O | result |
|---|---|---|---|---|
| `A one-person system` | `/tools/handover-check?a=0000100000` | `0000100000` | 0·0·0·0·1 | missing **Measured**; ask first: “What runs before a release, and what does it tell you when it fails?” |
| `A just-handovered system` | `/tools/handover-check?a=2222222222` | `2222222222` | 4·4·4·4·4 | no property missing; ask first: “Ask for the last release: who deployed it, from which machine, and where the rollback is written down.” |
| `An inherited codebase` | `/tools/handover-check?a=1221222202` | `1221222202` | 3·4·4·1·4 | missing **Auditable**; ask first: “Where is the document that explains how the system fits together, and who other than its author has read it?” |

`?a=` is ten digits, one per question in order, each `2` (strong), `1` (partial) or `0` (weak) — the same encoding the
built page writes into the query string on submit so a result is shareable. The examples are demo inputs, not claims.

## 4. The form

`<form method="get" action="/tools/handover-check" novalidate aria-label="Handover risk check">` — `novalidate` so the
plain messages in §5 are the ones shown. The ten radio groups are `name="q1"`…`name="q10"`, values `2`, `1`, `0`, the
strong answer first, then partial, then weak. Every radio is wrapped in its `<label>`. Each `fieldset` carries
`aria-labelledby` pointing at its question statement, and its property tag.

| # | Property (tag) | Question statement | 2 · strong | 1 · partial | 0 · weak | Ask first (when weak) | Summary label |
|---|---|---|---|---|---|---|---|
| 1 | Auditable | How the system works — services, data, jobs and third-party accounts — is written down in the repository. | Written down, and someone else has followed it | Notes exist, but only the builder has used them | In the builder's head | Where is the document that explains how the system fits together, and who other than its author has read it? | Documentation |
| 2 | Guarded | Someone other than the builder can sign in to production — repository, hosting, database, third-party consoles — with their own named account. | Yes — named accounts, and access can be revoked | Only through the builder's account or a shared password | Only the builder can get in | Who other than the builder has a named account in production, and who can revoke it? | Access |
| 3 | Bounded | A change can be released to production by someone who did not write it, following written steps, from a machine that is not the builder's laptop. | Yes — written steps, used by someone else | Steps exist but only the builder has run them | Only the builder can deploy | When did someone other than the builder last deploy this, and from which machine? | Deployment |
| 4 | Measured | Something checks that a change did not break the system before it is released: tests, an evaluation set or a rehearsed procedure. | Yes — automatic, on every change | Some checks, run by hand | No check; a customer would tell us | What runs before a release, and what does it tell you when it fails? | Tests |
| 5 | Owned | You can take a copy of the production data — the database and the uploaded files — without going through the builder, and you know where it lives. | Yes — we can take a copy ourselves | The data is ours, but only the builder has exported it | No copy, or we would not know how | Where does the production data live, and how would you take a copy of it today? | Data |
| 6 | Guarded | When the system fails, someone other than the builder is alerted, and knows the first two things to check. | Yes — an alert reaches a named person, with a plan | Alerts exist, but only the builder acts on them | The builder finds out, or a customer tells us | Who is alerted when it breaks at 2am, and what do they do first? | Incident response |
| 7 | Owned | The domain, the hosting account, the repository and the third-party services are registered in your name, and you hold the credentials. | Yes — all in our name; we hold the credentials | Some in our name, some in the builder's | All in the builder's name | Whose name is the domain registered to, and who holds the registrar login? | Domain and accounts |
| 8 | Bounded | More than one person has changed the system in the last six months. | Yes — two or more people have released changes | Someone else could, but has not | One person has done everything | Who else has changed this system in the last six months? | Second maintainer |
| 9 | Auditable | There is a written runbook for the common failures — the queue backing up, a failed deploy, an expired certificate or key. | Written, and it has been used | Written, never used | Nothing written | Where is the runbook, and when was it last used? | Runbook |
| 10 | Measured | A release can be rolled back to the previous version by someone other than the builder, and it has been tried. | Yes — tried, and written down | Possible, never tried | A bad release would be fixed forward | How would you undo the last release, and who has done it? | Rollback |

Refinements of the brief's wording, mapping unchanged: Q4 reads *"Something checks that a change did not break the
system before it is released: tests, an evaluation set or a rehearsed procedure."*; the Q8 summary label is
*Second maintainer* (the brief's sample block had *One person — Yes*, which contradicts a strong answer for Q8 —
see **Decisions for the CEO**).

### 4.1 Per-design shell

| # | form | submit | notes |
|---|---|---|---|
| A | `<form class="form-card">` — the sheet: numbered strip, ten fieldsets, submit row | `<button type="submit" class="btn">Show the missing property</button>` | strip `01`–`10` links to `#q1`…`#q10` (built page ids); `Show the missing property`, then `p.note`: `Nothing you choose is sent or stored.` |
| B | `<form class="form-card">` (48rem) — head row + one visible fieldset + nav row | `<button type="submit" class="btn">Next</button>` on questions 1–9, `See the missing property` on question 10 | head row: `Question {n} of 10` eyebrow · ten-dot `.binary` progress (dot filled up to and including the current question) · property tag; `Back` is `<button type="button" class="btn btn--ghost">`, `disabled` on question 1; the nine other fieldsets are in the form with `hidden` (Builder: render without `hidden`, the client adds it to all but the current one); examples + scoring rule under the card |
| C | `<form>` (ledger, no class) — ten ruled fieldsets + submit row | `<button type="submit" class="btn">Show the missing property</button>` | the panel is `<aside class="form-card" aria-live="polite">` beside the form; `Show the missing property`, then `p.note`: `Nothing you choose is sent or stored.` |

### 4.2 Section heads

| # | eyebrow | h2 | `section-head__note` |
|---|---|---|---|
| A | `The sheet` | `Answer as the system is today.` | the scoring rule (§4.3) |
| C | `The ledger` | `Ten entries, scored as you go.` | the scoring rule (§4.3) |

### 4.3 Scoring rule (stated on the page, `p.note` / `section-head__note`)

`Scoring: each answer scores 2, 1 or 0, and each property is its two questions added out of four. The property with the lowest score is the missing property; a tie goes to the first in the order Measured, Guarded, Bounded, Auditable, Owned. Ask first is the first question in that property you did not answer with the strongest option.`

### 4.4 The live ledger panel (C, empty and error states)

| slot | text |
|---|---|
| eyebrow | `Your ledger` |
| intro `p.note` | `Five properties, two answers each. The scores fill in as you answer.` |
| rows | the five properties in the order Measured · Guarded · Bounded · Auditable · Owned, each with its handover definition (§4.5) and a score: `0 of 4` before any answer |
| count, empty | `0 of 10 answered.` |
| count, error (question 3 unanswered) | `9 of 10 answered. The summary is shown when all ten are answered.` and the rows carry the partial sums: Measured `3 of 4`, Guarded `4 of 4`, Bounded `2 of 4`, Auditable `1 of 4`, Owned `4 of 4` |

### 4.5 The five properties — handover definitions and tie-break order

Tie-break order (first wins): Measured → Guarded → Bounded → Auditable → Owned.

| Property | One line |
|---|---|
| **Measured** | You can tell whether the system works, and get back to a version that did. |
| **Guarded** | Access is held by named people, and a failure reaches someone who knows what to do. |
| **Bounded** | A change goes out by written steps, and more than one person can make one. |
| **Auditable** | What the system is, and what was done to it, can be read from records. |
| **Owned** | The domain, the accounts and the data are in your name, and you can take them. |

## 5. Validation messages (server / client, blocking not scoring)

One plain sentence per unanswered question, in question order, at the **top of the form**, as
`<p role="alert" id="err-<n>">`; the question's `fieldset` gets `aria-invalid="true"`, `aria-describedby="err-<n>"` and
the bordered invalid block (a 1px `--accent` border, 14–16px radius, 6% accent wash). Template:

`Question {n} is unanswered: {question {n} statement}.`

The error state in the mockups shows question 3:

`Question 3 is unanswered: A change can be released to production by someone who did not write it, following written steps, from a machine that is not the builder's laptop.`

## 6. The result

Shown only when all ten are answered. Kicker: `Result · Handover risk check`.

| slot | text |
|---|---|
| heading (`h2`; C uses `h2.display--sm` in the panel) | `The missing property is {property}.` — worked example: `The missing property is Auditable.` |
| definition (`p.lede`) | `{Property}: {handover definition, first letter lower-case}` — worked example: `Auditable: what the system is, and what was done to it, can be read from records.` |
| Ask first label (`p.eyebrow`) | `Ask first` |
| Ask first sentence (`p.lede`) | the "ask first" sentence of the first question in the missing property that scored below 2 — worked example (Q1): `Where is the document that explains how the system fits together, and who other than its author has read it?` |
| scores eyebrow | `Scores, out of four` |
| scores (`ul.spec` in A and B; the ledger rows in C) | the five properties in tie-break order with `{score} of 4`; the missing property's row reads `1 of 4 · missing` and is emphasised (`--ink` bold; `--band-ink-ink` bold on the ink band) |
| summary eyebrow | `Summary` |
| summary hint (`p.note`) | `Plain text. Copy it into a document, an email or a ticket.` |
| copy control | `<button type="button" class="btn btn--ghost">Copy the summary</button>`; label becomes `Copied.` for about two seconds after a copy |
| summary block | `<pre id="summary">` with §7 |
| did-not sentence (`p.note`) | `This check scored ten answers. It did not read the repository, the tests or the accounts.` |
| CTA (the only one) | `<a class="btn" href="/contact">Tell us what is stuck — a real answer within one business day</a>` inside `div.actions` (on B's ink band the theme's `.band--ink .btn` styles it; A and C use the light `.btn`) |

Worked example scores (question order 1–10 = `1,2,2,1,2,2,2,2,0,2`): Measured 3 of 4 · Guarded 4 of 4 · Bounded 4 of 4 ·
Auditable 1 of 4 · Owned 4 of 4 → missing **Auditable**; ask first = Q1 (the first Auditable question below 2).

## 7. The summary block (`<pre>`, plain ASCII, copyable)

Template:

```text
Handover risk check

Missing property: {property}
{property}: {handover definition, first letter lower-case}

Ask first: {ask-first sentence}

Answers
1. Documentation — Yes|Partly|No
2. Access — Yes|Partly|No
3. Deployment — Yes|Partly|No
4. Tests — Yes|Partly|No
5. Data — Yes|Partly|No
6. Incident response — Yes|Partly|No
7. Domain and accounts — Yes|Partly|No
8. Second maintainer — Yes|Partly|No
9. Runbook — Yes|Partly|No
10. Rollback — Yes|Partly|No

This check scored ten answers. It did not read the repository, the tests or the accounts.
```

Filled (the mockups' worked example, `?a=1221222202`):

```text
Handover risk check

Missing property: Auditable
Auditable: what the system is, and what was done to it, can be read from records.

Ask first: Where is the document that explains how the system fits together, and who other than its author has read it?

Answers
1. Documentation — Partly
2. Access — Yes
3. Deployment — Yes
4. Tests — Partly
5. Data — Yes
6. Incident response — Yes
7. Domain and accounts — Yes
8. Second maintainer — Yes
9. Runbook — No
10. Rollback — Yes

This check scored ten answers. It did not read the repository, the tests or the accounts.
```

## 8. The all-strong result (`?a=2222222222`)

When every answer is the strongest: no property is missing. Heading `No property is missing.`; the definition line
becomes `Every answer was the strongest option; all five properties score 4 of 4.`; no score row is marked missing; the
Ask first sentence is `Ask for the last release: who deployed it, from which machine, and where the rollback is written
down.`; the summary block reads:

```text
Handover risk check

Missing property: none. Every answer was the strongest option; all five properties score 4 of 4.

Ask first: Ask for the last release: who deployed it, from which machine, and where the rollback is written down.

Answers
1. Documentation — Yes
2. Access — Yes
3. Deployment — Yes
4. Tests — Yes
5. Data — Yes
6. Incident response — Yes
7. Domain and accounts — Yes
8. Second maintainer — Yes
9. Runbook — Yes
10. Rollback — Yes

This check scored ten answers. It did not read the repository, the tests or the accounts.
```

## 9. FAQ — `Questions` eyebrow, `h2` `Before you start.`, four `details`

**Q1** `What is a software handover checklist?`
`It is the list of things a new owner needs to run a system without the person who built it: where the code and the data live, how a change is released, how a failure is noticed, and how a release is undone. This check asks ten of those questions, two for each of five properties — Measured, Guarded, Bounded, Auditable and Owned — and names the one that is missing.`

**Q2** `How do I check the bus factor of a system?`
`The bus factor is the number of people who would have to disappear before nobody can run the system. Questions 2, 3 and 8 test it directly: who has a named account in production, who can deploy a change, and who else has changed the system in the last six months. Count the people, not the passwords.`

**Q3** `Is this a technical due diligence checklist?`
`It is the short one. A technical due diligence checklist for a codebase or a vendor covers the repository, the schema, the queue, the accounts and the contract. This page is ten questions you can answer in two minutes, and it returns one missing property and one question to ask first. Arnavia's review reads the repository, the schema and the queue themselves.`

**Q4** `Does the check read my code, or store my answers?`
`No. The ten answers are scored in the browser; nothing is sent, stored or logged. The check does not read the repository, the tests or the accounts. It scores what you say about them, and it says so on every result.`

As `FAQPage` JSON-LD in the built page (the mockup head carries this exact block; the Builder emits the same
server-side):

```html
<script type="application/ld+json">{"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": "What is a software handover checklist?", "acceptedAnswer": {"@type": "Answer", "text": "It is the list of things a new owner needs to run a system without the person who built it: where the code and the data live, how a change is released, how a failure is noticed, and how a release is undone. This check asks ten of those questions, two for each of five properties — Measured, Guarded, Bounded, Auditable and Owned — and names the one that is missing."}}, {"@type": "Question", "name": "How do I check the bus factor of a system?", "acceptedAnswer": {"@type": "Answer", "text": "The bus factor is the number of people who would have to disappear before nobody can run the system. Questions 2, 3 and 8 test it directly: who has a named account in production, who can deploy a change, and who else has changed the system in the last six months. Count the people, not the passwords."}}, {"@type": "Question", "name": "Is this a technical due diligence checklist?", "acceptedAnswer": {"@type": "Answer", "text": "It is the short one. A technical due diligence checklist for a codebase or a vendor covers the repository, the schema, the queue, the accounts and the contract. This page is ten questions you can answer in two minutes, and it returns one missing property and one question to ask first. Arnavia's review reads the repository, the schema and the queue themselves."}}, {"@type": "Question", "name": "Does the check read my code, or store my answers?", "acceptedAnswer": {"@type": "Answer", "text": "No. The ten answers are scored in the browser; nothing is sent, stored or logged. The check does not read the repository, the tests or the accounts. It scores what you say about them, and it says so on every result."}}]}</script>
```

---

# Inline style attributes — the only styling the Builder adds

No theme CSS changes. Each attribute below goes on the element named; the value is exact (copy it character for
character). They use only existing theme variables for colour and font. The **used in** column is the design(s) whose
mockup contains the value.

| # | where | `style="…"` | used in |
|---|---|---|---|
| S1 | the footer `<ul class="site-menu site-menu--footer">` — the only change to the live footer chrome (§390 fix) | `width:auto;flex-wrap:wrap!important` | ABC |
| S2 | every `.eyebrow` on a light ground with its default 1.1rem bottom margin: hero, section heads, FAQ, A result band | `color:var(--ink-2)` | ABC |
| S3 | B card head `Question N of 10` eyebrow; `p.note` beside the submit button (privacy line); A/C summary hint; C panel count | `color:var(--ink-2);margin:0` | ABC |
| S4 | `Ask first` eyebrow in A and C; `Your ledger` and `Result · Handover risk check` eyebrows in the C panel | `color:var(--ink-2);margin:0 0 .35rem` | AC |
| S5 | A `Scores, out of four` eyebrow | `color:var(--ink-2);margin:0 0 .4rem` | A |
| S6 | A and C `Summary` eyebrow | `color:var(--ink-2);margin:0 0 .25rem` | AC |
| S7 | B result band eyebrow (`Result · Handover risk check`) | `color:var(--band-ink-ink)` | B |
| S8 | B `Ask first` eyebrow | `color:var(--band-ink-ink);margin:0 0 .35rem` | B |
| S9 | B `Scores, out of four` eyebrow | `color:var(--band-ink-ink);margin:0 0 .4rem` | B |
| S10 | B `Summary` eyebrow | `color:var(--band-ink-ink);margin:0 0 .25rem` | B |
| S11 | `p.note` on a light ground: section-head notes (scoring rule), A/C result `what this check did not do` sentence | `color:var(--ink-2)` | ABC |
| S12 | C panel intro note (`Five properties, two answers each…`) | `color:var(--ink-2);margin:0 0 .7rem` | C |
| S13 | the examples `p.note` (A hero, B under the card, C hero) | `color:var(--ink-2);max-width:none;margin-top:1.2rem` | ABC |
| S14 | B scoring `p.note` under the card | `color:var(--ink-2);max-width:none;margin-top:.4rem` | B |
| S15 | A and C `<h1 class="display">` | `max-width:30ch` | AC |
| S16 | B `<h1 class="display display--sm">` | `max-width:32ch` | B |
| S17 | A definition `p.lede` | `max-width:54ch` | A |
| S18 | the result content column `<div>` (A band, B band) | `max-width:46rem` | AB |
| S19 | the ask-first block `<div>` (A, B, C) | `border-left:3px solid var(--accent);padding-left:1rem;margin:1.1rem 0 1.2rem` | ABC |
| S20 | the ask-first sentence `p.lede` in A and C | `margin:0;max-width:46ch` | AC |
| S21 | the ask-first sentence `p.lede` in B | `margin:0;max-width:46ch;color:var(--band-ink-ink)` | B |
| S22 | the scores block `<div>` (A, B) | `margin:1.2rem 0 0` | AB |
| S23 | the missing row `<li>` in the A `ul.spec`; the missing property name in the C ledger row | `color:var(--ink);font-weight:600` | AC |
| S24 | the missing row `<li>` in the B `ul.spec` | `color:var(--band-ink-ink);font-weight:600` | B |
| S25 | the summary block `<div>` (A, B, C) | `margin-top:1.5rem` | ABC |
| S26 | the summary head row (A, B, C) | `display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:.6rem 1rem;margin-bottom:.7rem` | ABC |
| S27 | the summary hint `p.note` in B | `margin:0` | B |
| S28 | the `Copy the summary` `<button type="button">` | `cursor:pointer` | ABC |
| S29 | the `<pre>` summary block (A, B, C) | `margin:0;padding:1rem 1.1rem;background:var(--surface);border:1px solid var(--rule-strong);border-left:3px solid var(--accent);border-radius:14px;font-family:var(--font-mono);font-size:.76rem;line-height:1.65;color:var(--ink-2);white-space:pre-wrap;overflow-wrap:anywhere` | ABC |
| S30 | the FAQ list wrapper `<div>` | `max-width:56rem;border-top:1px solid var(--rule-strong)` | ABC |
| S31 | each FAQ `<details>` | `border-bottom:1px solid var(--rule)` | ABC |
| S32 | each FAQ `<summary>` | `cursor:pointer;padding:.95rem 0;font-weight:700;color:var(--ink);font-size:1rem` | ABC |
| S33 | each FAQ answer `<p>` | `padding:0 0 1.05rem;color:var(--ink-2)` | ABC |
| S34 | the `NN · Property` meta row `<span>` in the A and C question header | `display:flex;justify-content:space-between;align-items:baseline;gap:.55rem;font-family:var(--font-mono);font-size:.62rem;letter-spacing:.14em;text-transform:uppercase;color:var(--ink-2);font-weight:600` | AC |
| S35 | the question number `<span>` in A | `color:var(--accent-ink)` | A |
| S36 | the question number `<span>` in C (on the raw ground, so --ink not --accent-ink) | `color:var(--ink)` | C |
| S37 | each radio `<input>` in A and B | `width:1.05rem;height:1.05rem;margin:.14rem 0 0;accent-color:var(--accent);flex:none` | AB |
| S38 | the error `<p role="alert">` at the top of the form (A, B, C) | `margin:0 0 1rem;padding:.75rem 1rem;border:1px solid var(--accent);border-radius:14px;background:color-mix(in srgb,var(--accent) 9%,var(--surface));font-size:.92rem;font-weight:600;color:var(--ink)` | ABC |
| S39 | the A numbered strip `<ol>` | `display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:.3rem;list-style:none;margin:0 0 1.2rem;padding:0` | A |
| S40 | each number `<a>` in the A strip | `display:block;padding:.38rem 0;text-align:center;text-decoration:none;font-family:var(--font-mono);font-size:.64rem;letter-spacing:.06em;color:var(--ink);background:color-mix(in srgb,var(--ink) 6%,transparent);border-radius:var(--radius-btn)` | A |
| S41 | each A question `<fieldset>` | `border:0;border-top:1px solid var(--rule);padding:1.1rem 0 1.05rem;margin:0;min-width:0` | A |
| S42 | the invalid A question `<fieldset>` (question 3 in the error state) | `border:1px solid var(--accent);border-radius:14px;padding:1rem .9rem .7rem;margin:0 0 .4rem;background:color-mix(in srgb,var(--accent) 6%,var(--surface));min-width:0` | A |
| S43 | the A question statement `<span>` | `display:block;margin-top:.35rem;font-family:var(--font-sans);font-size:1rem;font-weight:700;line-height:1.45;letter-spacing:-.005em;color:var(--ink)` | A |
| S44 | the A options grid `<div>` | `display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,max(13rem,calc(33.333% - .5rem))),1fr));gap:.45rem;margin-top:.75rem` | A |
| S45 | each A option `<label>` | `display:flex;align-items:flex-start;gap:.6rem;min-height:44px;padding:.6rem .75rem;border:1px solid var(--rule);border-radius:14px;background:color-mix(in srgb,var(--surface) 60%,transparent);cursor:pointer;font-size:.9rem;line-height:1.4;color:var(--ink-2)` | A |
| S46 | the A submit row `<div>` | `display:flex;flex-wrap:wrap;align-items:center;gap:.8rem 1rem;border-top:1px solid var(--rule);padding-top:1.2rem;margin-top:1rem` | A |
| S47 | the B interview `<form class="form-card">` | `max-width:48rem` | B |
| S48 | the B card head row `<div>` | `display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.6rem 1.2rem;margin-bottom:1.1rem` | B |
| S49 | the B progress + property tag group `<div>` | `display:flex;align-items:center;gap:.8rem` | B |
| S50 | the B property tag `<span>` | `font-family:var(--font-mono);font-size:.62rem;letter-spacing:.14em;text-transform:uppercase;color:var(--accent-ink);font-weight:600` | B |
| S51 | each B question `<fieldset>` | `border:0;padding:0;margin:0;min-width:0` | B |
| S52 | the invalid B question `<fieldset>` (question 3 in the error state) | `border:1px solid var(--accent);border-radius:16px;padding:1rem .9rem .8rem;background:color-mix(in srgb,var(--accent) 6%,var(--surface));min-width:0` | B |
| S53 | the B question statement `<span>` | `display:block;font-family:var(--font-display);font-size:clamp(1.35rem,1.05rem + 1.2vw,1.75rem);font-weight:600;line-height:1.25;letter-spacing:-.02em;color:var(--ink)` | B |
| S54 | the B options grid `<div>` | `display:grid;gap:.55rem;margin-top:1.1rem` | B |
| S55 | each B option `<label>` | `display:flex;align-items:flex-start;gap:.75rem;min-height:48px;padding:.8rem .9rem;border:1px solid var(--rule);border-radius:16px;background:color-mix(in srgb,var(--surface) 66%,transparent);cursor:pointer;font-size:.98rem;line-height:1.45;color:var(--ink-2)` | B |
| S56 | the B Back / Next row `<div>` | `display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.7rem;margin-top:1.3rem;border-top:1px solid var(--rule);padding-top:1.1rem` | B |
| S57 | the B `Back` button on question 1 (`disabled`) | `opacity:.45;cursor:default` | B |
| S58 | the B definition `p.lede` on the ink band | `max-width:54ch;color:var(--band-ink-ink)` | B |
| S59 | the C ledger + panel grid `<div>` | `display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,max(22rem,calc(50% - 1.5rem))),1fr));gap:clamp(1.6rem,4vw,3rem);align-items:start` | C |
| S60 | the C ledger `<form>` | `min-width:0` | C |
| S61 | the C panel `<aside class="form-card">` | `min-width:0` | C |
| S62 | each C question `<fieldset>` | `border:0;border-top:1px solid var(--rule-strong);padding:.95rem 0 1rem;margin:0;min-width:0` | C |
| S63 | the invalid C question `<fieldset>` (question 3 in the error state) | `border:1px solid var(--accent);border-radius:14px;padding:.9rem .85rem .8rem;margin:0 0 .5rem;background:color-mix(in srgb,var(--accent) 6%,var(--surface));min-width:0` | C |
| S64 | the C question statement `<span>` | `display:block;margin-top:.28rem;font-family:var(--font-sans);font-size:.95rem;font-weight:700;line-height:1.42;color:var(--ink)` | C |
| S65 | the C options list `<div>` | `display:grid;gap:.35rem;margin-top:.6rem` | C |
| S66 | each C option `<label>` | `display:flex;align-items:flex-start;gap:.5rem;min-height:44px;padding:.5rem .6rem;border:1px solid var(--rule);border-radius:12px;background:color-mix(in srgb,var(--surface) 55%,transparent);cursor:pointer;font-size:.82rem;line-height:1.38;color:var(--ink-2)` | C |
| S67 | each radio `<input>` in C | `width:.95rem;height:.95rem;margin:.12rem 0 0;accent-color:var(--accent);flex:none` | C |
| S68 | the C submit row `<div>` | `display:flex;flex-wrap:wrap;align-items:center;gap:.8rem 1rem;border-top:1px solid var(--rule-strong);padding-top:1.1rem;margin-top:0` | C |
| S69 | the C property rows `<ul>` | `list-style:none;margin:0 0 1rem;padding:0` | C |
| S70 | each C property row `<li>` | `padding:.6rem 0;border-bottom:1px solid var(--rule)` | C |
| S71 | the C missing property row `<li>` | `padding:.6rem 0 .6rem .75rem;border-bottom:1px solid var(--rule);border-left:3px solid var(--accent)` | C |
| S72 | the C row head row `<div>` | `display:flex;align-items:baseline;justify-content:space-between;gap:.8rem` | C |
| S73 | the C property name `<span>` | `font-family:var(--font-mono);font-size:.66rem;letter-spacing:.12em;text-transform:uppercase;color:var(--ink);font-weight:600` | C |
| S74 | the C score `<span>` | `font-family:var(--font-mono);font-size:.68rem;color:var(--muted)` | C |
| S75 | the C property definition `<p>` | `margin:.15rem 0 0;font-size:.82rem;line-height:1.45;color:var(--muted)` | C |
| S76 | the C result heading `<h2 class="display--sm">` | `max-width:none;margin-bottom:.75rem;font-size:clamp(1.5rem,1.15rem + 1.1vw,1.9rem);line-height:1.12;letter-spacing:-.03em` | C |

Preview-only, not part of the page: the `.state-bar` rules in each mockup's second `<style>` block.

---

# Accessibility and verification

- **Contrast (WCAG 2.1 AA, computed from the sea-glass palette; glass panels are white-tinted over the aurora ground):**
  `--ink-2` on `--bg` 6.37:1 (eyebrows, notes, examples); `--ink` on `--bg` 9.34:1 (statements, numbers); `--ink-2` on
  `--surface` 9.54:1 (option rows, the `<pre>`); `--muted` on the white glass ≈5.1:1 (hints, ledger definitions, spec
  rows); `--accent-ink` on glass 5.83:1 (property tags, A question numbers); `--ink` on the 6–9% accent error wash
  12.6:1; white on the `.band--ink .btn` gradient 4.75:1 → 6.87:1 (B's CTA); the light `.btn` label `--btn-ink` on
  its white glass 13.4:1 → 15.1:1 (A/C CTA, submit, copy on light); `--band-ink-ink` on `--band-ink-bg` 12.35:1 and the
  band's muted text 7.13:1 (B's ink band). The theme's own `.eyebrow` is 3.68:1 on `--bg`, which is why every eyebrow
  the page adds is darkened inline (above). The live footer chrome keeps the theme's `--muted` footer links
  (≈3.7:1) — chrome, unchanged.
- **Keyboard:** every control is native (`input type="radio"` in a `<label>`, `button`, `details`/`summary`, anchors);
  each radio group is one tab stop with arrow-key selection; the error state's `role="alert"` is announced; focus
  outlines are the browser default (verified: `auto 1px` on every focused radio, button and link — the theme does not
  remove them); the B interview's hidden fieldsets are not in the tab order (verified: only q1's group is reachable).
- **Touch targets:** every option `<label>` is `min-height:44px` (A, C) and 48px (B) and takes the whole row
  (measured 44–73px); the submit, the copy control and the CTA are the theme's `.btn` — 44px tall (the CTA wraps to
  two lines at 390: 73px); the chrome's Menu pill is 44px.
- **Motion:** no new motion; the theme's transitions are off under `prefers-reduced-motion: reduce` (screenshots were
  taken with reduced motion).
- **390 px (measured, `document.documentElement.scrollWidth` vs `clientWidth`):**

| design | 390, all three states | 390, result state | 1440 | result height 1440 / 390 |
|---|---|---|---|---|
| A | 390 = 390 | 390 = 390 | 1440 = 1440 | 2655 / 2928 |
| B | 390 = 390 | 390 = 390 | 1440 = 1440 | 2612 / 2799 |
| C | 390 = 390 | 390 = 390 | 1440 = 1440 | 4262 / 6335 |

  No element extends past the viewport at 390 in any design (`getBoundingClientRect().right > innerWidth` found none).
- **390 px footer finding (live site bug).** The theme's `@media (max-width:720px)` rule sets
  `.site-menu{flex-wrap:nowrap!important;width:max-content}` on **every** `.site-menu`, including the footer's, so the
  live footer menu (7 links) overflows: `https://arnavia.com/` measures **scrollWidth 454 at 390** (footer nav 434px).
  The mockups (and the built page) add one inline style to the footer list — `style="width:auto;flex-wrap:wrap!important"`
  (S1) — and measure 390. Either keep that attribute on `/tools/handover-check` or fix the theme rule once
  (`.site-footer .site-menu{width:auto;flex-wrap:wrap!important}`), which would clear the site-wide overflow.
- **One CTA:** `a[href="/contact"]` with the CTA text = 1 in each document (in the result state's `<main>`); 0 in the
  empty and error states; no email field, no login, no newsletter, no second button (the copy control is a
  `<button type="button">`, not a link). Header and footer carry their own chrome links, unchanged.
- **Screenshots:** full-page captures of the result state only (the other states were removed for the capture, not in
  the files), device pixel ratio 1: A 1440×2655, A 390×2928, B 1440×2612, B 390×2799, C 1440×4262, C 390×6335.

# Implementation notes (Builder)

- **Shell.** Render through the site's own shell so the header, footer and `/theme.css` are the site's;
  `<html lang="en-AU">`, `<body data-page-path="/tools/handover-check">`. The header menu gains
  `<li><a href="/tools/handover-check" aria-current="page">Handover check</a></li>` before `Contact` (the last-child
  pill); the footer list gets the S1 style attribute (or fix the theme rule).
- **Route.** `GET /tools/handover-check` in `app/main.ts`, body in `app/render/handover-check.ts`, behaviour in
  `app/render/handover-check-client.ts` served at `/_js/handover-check.js` (`script-src 'self'`; no inline script).
  Gate on `cms_settings` key `tools.handover_check`, sitemap entry in `public-routes.ts`, nav validator — per the brief.
- **Form.** `method="get"` to `/tools/handover-check`, `novalidate`; the server renders the ten fieldsets and the
  submit. The client script (re-runnable after a nav-pilot swap: DOM wiring at every run, document listeners once) does
  the scoring, writes `?a=` (ten digits) into the query string on submit, renders the result, and restores the answers
  from `?a=` on load (so the three example links show a result in one click).
- **Error state.** Block the submit with one `<p role="alert" id="err-<n>">` per unanswered question at the top of the
  form, in question order; mark each unanswered `fieldset` `aria-invalid="true"` `aria-describedby="err-<n>"`; move
  focus to the first message (B: switch the panel to the first unanswered question first).
- **Result.** A: hide the sheet, render the result band in its place. B: hide the interview card, render the ink band.
  C: fill the panel (the answered ledger stays). The result appears once; the CTA is the only `<a>` in `<main>` in
  every state. On a rendered result push `tool_run`; on the CTA `cta_click` (GA4-shaped `dataLayer` +
  `window.skwaTrack`, the role-scoper client is the pattern).
- **Copy control.** `navigator.clipboard.writeText(pre.textContent)`; label → `Copied.` for ~2 s; `<button type="button">`,
  never an anchor; if the clipboard is unavailable, select the pre text instead.
- **No-JS.** A and C work as a plain form (score is client-side; the server can also compute it from `?a=` on
  load). B server-renders all ten fieldsets without `hidden`; the script adds `hidden` to all but the current one.
- **FAQ JSON-LD.** Emit the `FAQPage` block from §9 server-side (the mockup head carries it verbatim).
- **Copy button labels** and all strings: §4–§9 are the single source of truth.

# Decisions for the CEO at the gate

1. **Pick a design.** Recommended: **A ("The sheet")**; B is the strong alternative if the page should read as a
   guided interview; C if the live five-property ledger is the preferred metaphor.
2. **"Ask first" rule.** The brief's sentence ("the first question in that property that scored below 2 (the weakest
   one if both scored the same)") and the brief's worked example disagree when a property's two questions score 1 and
   0: the example asks Q1's question, not Q9's. The mockups follow the **worked example**: the first of the property's
   questions, in page order, that scored below 2. Confirm the Builder implements that reading.
3. **Q8 summary label.** The brief's sample block reads `8. One person — Yes` while Q8's strong answer is "two or
   more people have released changes". Refined to `8. Second maintainer — Yes` (the brief allows refining short labels).
   Confirm.
4. **Q4 wording.** Shortened to "Something checks that a change did not break the system before it is released: tests,
   an evaluation set or a rehearsed procedure." (mapping unchanged). Confirm.
5. **Scores in the result.** The result also prints each property `x of 4` (honest counts, no percentages). If the CEO
   prefers "name what is missing and stop", drop the score rows — the copy deck and styles still hold.
6. **Footer overflow at 390 is live on arnavia.com** (scrollWidth 454). Approve the one inline footer style on the tool
   page, or have Ops fix the theme rule site-wide and remove the attribute.
7. **`?a=` encoding** (ten digits, 2/1/0) is proposed for the example links and shareable results — confirm with the
   Builder.
