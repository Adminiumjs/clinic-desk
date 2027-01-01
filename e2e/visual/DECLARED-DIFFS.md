# Declared visual diffs

Every change that moves a baseline under `__screenshots__/linux/` is listed here, in the commit that moves it: which
shots, what moved and why. A shot that moves without a line here is a regression.

## A1 §1: the shared tokens, literals mapped 1:1

Every font size, weight, radius, face and shadow of the patient side (`PatientShell`, `PatientOverlays`, the shared
`components/ui.tsx`, `screens/patient/*`, `rh.css`, `base.css`) now reads a token whose value is the literal it replaced
(505 literals, no merges). Zero-tolerance compare: **63 of 67 identical**. Four moved one word to the next line:
`faq-open--light-1280-en-US`, `details-found--light-390-ar-EG`, `visits-in--light-390-ar-EG`, `team--light-390-ar-EG`.
Each holds a paragraph with `text-wrap: pretty` and an inline mono figure (the practice's phone, a date). Chrome breaks
such a paragraph differently when the figure's `font-family` is read from a `var()` (any var, even one holding the same
family list; a literal list gives the old break). Same face, size, weight and colour; measured with the A0 build beside
this one. The mono face has to be a token (a look may change it on a free screen), so the four moves are declared.

## A1 §2: the fee booking's press is the kit's contract button

"Book and pay" / "Zahlungspflichtig buchen" (every booking with a fee, paid now or at the desk) is the kit's
`ContractButton` (`screens/patient/law.tsx`), words from legal-kit `buttonWords("book")`; a visit with no fee keeps the
plain "Book this time". Same size, place, colours and icon; the kit sets `letter-spacing: normal` on its words (the
practice's button had `-.01em`), so the words are a few pixels wider. Moved (zero tolerance, the button's box only):
`details`, `details-not-found`, `details-found` (all six looks), `details-desk` (three), `details-first` (two).

## A1 §3: every control's own edge at 3:1 (comp map O1, ruled A)

`--border-control` is `#84848f` light / `#8b8b96` dark (was `--border-strong` `#e2e2e8` / white 13%, 1.1–1.5:1; now
3.28–3.70:1 light, 4.57–5.87:1 dark). Moved onto it: the header's theme button; every field (the lookups, the booking
form's details, the visit's reason and the desk note, registering, the earlier-time list, reminders), the code step's
six boxes, the unpressed chips and segments, the visit-type and clinician cards when not chosen, the days and times of
Find a time, the time chips (the nearest times, a clinician's next three), the pay choice's ring. Kept: text buttons
(their words identify them), cards, the pay choice's outer card, the rail, dashed empty states, dialogs. Scoped to the
patient side (`.rh-patient`, drawing no box): the desk's shared fields, chips and icon buttons keep their old edge.
Every state moves (the theme button is on every page); 29 past the 0.2% tolerance at A1's compare. Axe stays green.

## A1 §4: the frame cut into slots

The announcement (none drawn yet), the header and the footer are the kit's slots (`src/skin/`), drawn by the
practice's own look (`rowan.tsx`) from typed props; the header's nav and theme switch are hosts. The legal band sits
after the footer, outside every slot (nothing drawn until LW). Zero-tolerance compare against the O1 commit's own
full Mac set: **62 of 67 identical**; five Arabic 390 shots differ in one 7×10 px run of one glyph in the footer's
"earlier-time list" link (40 px, the same in all five; under the 0.2% tolerance). No box moved.

## A1 §5: the practice's brand (logo, tagline, accent held to AA)

Settings gain `logo`, `tagline`, `accent`, `accent_dark` (manifest, public read, settings page, labels in 8 locales).
The header draws the logo in the letters' place and the tagline under the name when given; the owner's accent is held
by the kit's `holdOwnerTheme` and written as `--rh-accent`/`--rh-accent-fg` while the patients' pages are drawn
(`--accent-soft` is now `color-mix()` of the accent at 10% / 20%, the same colours). The demo sets none: no move
(zero tolerance: the same 62 of 67 as §4, the same five glyph pixels).

## A1 §6: Linux

All 67 remade in the Playwright image on the PC (`--update-snapshots=all`), then compared without update: 67 passed.

## LW §7: the practice's legal texts (band, pages, the booking's legal lines)

The demo practice publishes sample texts (version 1, `src/demo/legal.ts`), so every patients' screen draws the legal
band after the footer (Legal notice · Terms and conditions · Privacy; the terms because the sample practice has not
said it sells outside the EU, so `eu_on` is 1, now worked out by the sample loader as Adminium does). Moved: every
shot whose viewport reaches the footer (37 of A0's 67; the phone shots that end above the footer are unchanged).
Booking with a fee (`details`, `details-found`, `details-desk`, `details-first`, `details-not-found`,
`details-gone`): "How your contract is made" folded above the fee, the § 630c cost line under it, "Before you book,
read: Terms · Privacy" above the press. `confirm` with a fee: the § 312i receipt line under the reference. Added
(7): `legal-notice` (1280 light and dark, 390 Arabic), `legal-privacy` (1280, 390), `legal-terms` (1280, 390 German).
Axe: nothing new (one heading-order hit in the first run, the text's `##` drawn as `h3`, fixed before the baselines).

## A3 §8: the two built-in looks (tokens only)

A practice picks a look on its settings (`look`: its own, Editorial, Clear; `styles/looks.css`), worn on
`html[data-look]` while the patients' pages are drawn (never with a skin package, never on the desk). Only token values
change: colours, shadows, corners, faces, and Clear's text scale (about 3 px up) and calmer weights. The patient side's
headings now read `--font-heading` (`.rh-patient :where(h1, h2, h3)`): the practice's own is its text face, so none of
its 61 shots moved (zero moved at the compare). Added (16): `editorial-*` and `clear-*` (find 1280 light and dark, 390
Arabic; the booking form found, 390 light and dark; the confirmation 1280 light and dark; the legal notice 390
Arabic). Axe green on all.

## A4-lite §9: the desk's Look screen and its preview

A manager's Look screen on the desk (`src/screens/Look.tsx`, nav row `look`, offered only to who may write the settings,
`requires: table:@settings:update`): the logo, the tagline, the accent pair with the colour each is drawn as after
the kit's hold (and a line when it was moved), the look (the practice's own, Editorial, Clear), Save and Preview. In
the website's demo, Preview shows the patients' pages in place under "Preview: not live" (Make it live, Close
preview); hosted, it opens them in a new tab through the kit's handshake. No existing shot moved. Added (4):
`desk-look` (1280 light and dark), `look-preview` (Clear chosen, 1280 and 390). Axe green.

## F4 §10: the surface's gate

The patients' pages behind their customer surface's gate (`src/app/gate.ts`, the engine's `@adminiumjs/public-client/gate`):
closed, or for invited patients only, draw the gated screen; the legal pages stay open. No existing shot moved.
Added (3): `gated-closed` (1280, 390 Arabic), `gated-invited` (390). Axe green.

## Plan 91 §11: review requests, step 1 (private)

The page a review e-mail's link opens (`/review#<code>&star=n`, a rules screen of skin contract 1.3; its `<main>` is
the shared reviews module's, so the shell draws a plain frame there and no pay band), the desk's private Reviews
(nav row `reviews`), and the practice's privacy notice. The demo says Forms & surveys is connected (as it says
Inventory is) and answers from its own sample reviews (`src/demo/reviews.ts`); the install sample has none.
Moved (2): `legal-privacy` (1280, 390): the sample privacy notice gains "Review requests" (asked after a visit, with one
reminder; say no as you book, by the e-mail's link or by writing; only the team reads a review, none is published),
so "How long" and "Your rights" move down. Added (11): `review-link` (4 stars chosen from the mail; 1280 light and
dark, 390, 390 Arabic), `review-link-sent` (1280, 390 Arabic), `review-link-gone` (a link that no longer works),
`reviews` (1280 light and dark, 390 Arabic: the private note, "You aren't asking patients for reviews" with Desk
settings, To read / Hidden; no way back for a hidden one, as Forms & surveys moves a hidden review only to published),
`reviews-hide` (a review's hide reasons, and that a hidden review stays hidden). Axe green.

## The review requests' screenshot review

Every new screen of the review requests seen at a desktop and a phone, light and dark, and right to left. Two words
changed: the review page says "Sent as" before the patient's shown name, not "Shown as" (nothing is published, and the
page says so a line below), and the desk's read-out on "Book a visit" names the practice's own address to say no to,
as the patients' line does (its phone where it keeps none). Moved (4): `review-link` (1280 light and dark, 390, 390
Arabic): "Sent as". Added (14): `details-reviews` (the line and the box right above the booking button while the
practice asks; 1280 light and dark, 390, 390 Arabic), `book-told` (the desk's read-out and its tick for a patient on
file with an e-mail address; 1280 light and dark, 390 Arabic), `settings-reviews` (the switch in Desk settings; 1280
light and dark, 390 Arabic), `review-link-sent` dark, `review-link-gone` 390 Arabic, `reviews-hide` dark and 390
Arabic. A review's own words on the desk are drawn in their own direction (`dir="auto"`): no shot moved. Axe green.

## Review requests, step 2: why a review waits, and Delete

The desk's Reviews say why each review waits (Adminium's filter's findings, and "stays private" for one taken while
the site showed none or whose patient didn't say it may be shown), and offer Delete to the server's Super Admin and
Admin (a reason from Forms & surveys' list, "This can't be undone"). The demo gains a fourth review (one the filter
found a phone number in) and spreads the reviews' times. Hide starts with no reason picked, and says so when pressed
with none. Moved (8): `reviews` (1280 light and dark, 390 Arabic: the held notes, Delete, the new review),
`reviews-hide` (1280 light and dark, 390 Arabic: the same, and no reason picked), `review-link` (390, 390 Arabic: the
shared module's newer form). Added (5): `reviews-delete` (1280 light and dark, 390 Arabic), `reviews-hide-unpicked`
(1280, 390 Arabic). Made in the Playwright image on the PC. Axe green.

## A patient may say their review is shown

Adminium 0.4.0-rc.10 takes the patient's own "You may show my review" and name choice with their review, so Desk
settings shows the site switch behind its warning, the desk's Reviews offer Publish for a review whose patient said
yes, and the patients' pages show published reviews. The demo's reviews gain each patient's say (three yes, three no:
"The patient didn't say it may be shown: it stays private"), and its sample privacy notice says a review goes up only
with the tick. Moved (16): `settings-reviews` (1280 light and dark, 390 Arabic: the switch and its warning),
`reviews`, `reviews-hide`, `reviews-delete` (1280 light and dark, 390 Arabic), `reviews-hide-unpicked` (1280, 390
Arabic: Publish on the yes ones, the "stays private" notes), `legal-privacy` (1280: the sample notice's review
sentence). Added (19): `settings-reviews-shown` (the warning ticked and the switch on; 1280 light and dark, 390
Arabic), `reviews-shown` (1280, 390 Arabic), `reviews-published` (the Published tab after Publish; 1280 light and
dark, 390 Arabic), `review-link-consent` (the box ticked and the name choice; 1280 light and dark, 390, 390 Arabic),
`find-reviews` (the block at the foot of Find a time; 1280 light and dark, 390, 390 Arabic), `practice-reviews` (the
full page; 1280 light and dark, 390 Arabic). Made in the Playwright image on the PC. Axe green.

## Truer words: the privacy page, the desk's note, the warning about reviews

Nine shots, words only.

- `legal-privacy` (two): the sentence on health data says "Where the GDPR applies" and names the article after it.
- `settings-reviews` (three): the warning before reviews are shown is one line longer: France and China as examples, and
  what the United States ask for. Everything below it moves down by that line (the page is scrolled to its middle).
- `details-desk`, `details-found` (German, phone), `details-reviews` (English and Arabic, phone): the line under the
  desk's note is longer, above the part in view. The card below it lands on another fraction of a pixel, so a few lines
  of text sit one pixel higher or lower. Nothing else moved.
