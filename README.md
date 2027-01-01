# Clinic Desk

An appointment desk for a small practice, installed into
[Adminium](https://adminium.dev): the front desk's day, the patients' own
booking pages, an arrivals tablet at the door, and emailed reminders — all
running on your own database, as the people signed in to Adminium.

It is **not** a medical record system, and it is never a source of health
guidance. What it knows is who is coming, when, with which clinician, for how
long, whether they have arrived, how long they have waited, what they owe and
when they should be seen again. The reason for a visit is one short plain line
— "annual check", "knee follow-up", "dressing change" — and there is nothing
behind it; the one clinical-looking field is a short allergies note the front
desk needs to see. That boundary is in the tables, not just in this paragraph.

The sample practice is **Rowan Health**, a fictional four-clinician
neighbourhood practice, so the day reads like a real Tuesday morning.

**Live demo → [adminium.dev/demo/clinic-desk](https://adminium.dev/demo/clinic-desk)**

## What it is

- **The desk**, inside Adminium's Clinic section: the day sheet (one column
  per clinician, the time grid, the now line), the waiting room with its
  waits, patients, the week diary, the waiting list, registrations to check,
  accounts, recalls, hours & closures, the reminders outbox, end of day and
  the desk's settings. Every save is the signed-in person's, under their role
  and Adminium's audit trail. Another desk's changes arrive within a second.
- **The patients' pages**, at their own address: find a time (only times that
  are really free — the same booking rule the server applies when it saves),
  book as a returning patient (found by mobile number and date of birth) or as
  a first visit, a confirmation with an `.ics` file, My visits (after a code
  emailed to the address on file) to move or cancel, reminders & details, the
  earlier-time list, the clinicians, what a visit costs, find us, questions,
  and a register-with-us form. They use a browser key Adminium makes at
  install, which opens only those doors.
- **The arrivals kiosk**, on a tablet at the door: date of birth and mobile,
  "Thank you, Cormac — you're checked in", and back to the start. Nobody's name
  is ever listed.
- **The Overview**, the Clinic section's first page: the day's numbers, who is
  in the building, visits by clinician and hour, money taken and owed, what is
  waiting on the desk, and the week — drawn by Adminium's own dashboard widgets
  from your tables.
- **Texts**, for patients who ask: a visit reminder and a missed-visit note
  by text message, through the practice's own Twilio or Telnyx account set up
  in Adminium. Each says only the practice's name, the date and the time.
- **Emails**: a confirmation, a reminder at each patient's own lead time, a
  missed-visit note, a recall, a closure's cancellation and — with Invoices &
  Receipts — a receipt for an insurer, each in the patient's language (eight
  languages). Adminium sends them from the app's outbox table; the desk shows
  what went, what failed and what is coming.
- **Eight languages**, including Arabic right to left: English, German, French,
  Danish, Czech, Egyptian Arabic, Simplified and Traditional Chinese. Light and
  dark, desktop and phone width.

## Install

Clinic Desk needs **Adminium 0.4.34 or later** and a database Adminium is
connected to (Postgres, MySQL or SQLite).

1. In Adminium, open **Admin → Apps** and install **Clinic Desk**
   ([Installing apps](https://docs.adminium.dev/self-hosting/installing-apps/)).
   It creates its eighteen `clinic_*` tables, the Clinic section's pages, four
   roles and two browser keys. It offers three add-ons, none of them needed
   ([Add-ons](#add-ons)): tick them, or add them later.
2. Optionally tick **Add sample data** (or add it later from the app's settings
   page) — Rowan Health's clinicians, patients and a busy day, with statuses
   that match the clock when you add it, on working days (added on a Saturday,
   "today" is Monday). Removing it takes out only what it added; a sample
   clinician you have booked your own visit with is kept
   ([Sample data](https://docs.adminium.dev/guides/apps/sample-data/)).
3. Fill in **Practice settings** (Manage): the practice's name, address, phone,
   opening hours, the booking window and notice, the cancellation window,
   reminders, the currency.
4. Give people their roles (below), and set up email in Adminium so reminders
   can go out ([Emails](https://docs.adminium.dev/guides/apps/emails/)).
5. To open the patients' pages to the public, give them an address and switch
   them on on the app's settings page
   ([App addresses](https://docs.adminium.dev/self-hosting/app-domains/),
   [Public access](https://docs.adminium.dev/guides/apps/public-access/)).
   **Online booking** in the desk settings switches booking off without taking
   the pages down.

## Roles

| Role | What it may do |
| --- | --- |
| **Clinic reception** | The desk and the Records pages: book, move, check in, send off, take payments, registrations, recalls, the waiting list, closures, the outbox, end of day. Not: void a payment, write off, change opening hours or the desk settings. |
| **Clinic clinician** | The day sheet, the waiting room and patients (reading), moving a visit along (in the room, with them, ready to go), and — with Inventory — recording what the visit used. |
| **Clinic manager** | Everything, the Manage pages included: voiding, write-offs, hours, settings. |
| **Clinic kiosk** | The arrivals kiosk and nothing else — no table at all. |

The desk shows each person the buttons their role allows, but the server is
what refuses: a hidden button is not a lock. A clinician's moves are locked:
the server takes a visit from them only while it is checked in, in the room
or with them, so a visit that is ready or seen is not theirs to move — taking
a seen visit back, which puts its supplies back on the shelf, is a manager's.
One thing is the desk's alone: a clinician is offered **Add an item** and the
kits only while the patient is with them or ready to go. That is a button the
desk does not show, not a lock: the server would take a supply line from a
clinician for a visit in any state.

## The arrivals kiosk

1. Make a user for the tablet and give it only the **Clinic kiosk** role.
2. Sign that user in on the tablet, at the desk's address. It opens straight
   on the kiosk; there is no other screen to reach. **Staff** signs it out.
3. Switch **Arrivals kiosk** on in the desk settings.

A patient types their date of birth and mobile and is checked in for today's
visit, from an hour before it; earlier, the screen says when to come back.
The tablet's key answers only beside the kiosk sign-in, so a key copied off
the tablet opens nothing elsewhere. If a tablet goes missing, suspend its user
or switch the kiosk off.

## Reminders and the outbox

Reminders go by email at each patient's chosen lead (12, 24 or 48 hours; the
practice's default otherwise), once per visit time — a moved visit gets a fresh
one. The desk's **Send now** sends one early, and the automatic one does not
follow. Switching reminders off in the desk settings stops reminders and
missed-visit notes, not booking confirmations. A first visit booked online is
confirmed only once the desk has checked it (an address nobody has proved gets
no mail). Sample rows never produce a message, and addresses on reserved
domains (`example.com`) are never sent to.

Every email the practice sends is service mail: a confirmation, a reminder, a
missed-visit note, a recall, a closure's cancellation and a receipt are each
about the patient's own care or money, so Adminium's do-not-email list never
stops them. *Remind me by email* is the patient's switch for reminders only; it
is not a yes to any other mail, and the practice sends no newsletter.

Adminium knows the patients as the practice's people: their address, name and
language, and the copies of them on a registration and on a first visit booked
online. Finding, exporting or erasing a person by their address reaches all of
it. A patient's record, their visits, the notes on them and their recalls are
health records the law makes the practice keep, and the payments and
write-offs are kept for tax: an erasure leaves those as they are and says so,
and blanks the name, email address and mobile copied onto a registration (the
postal address, date of birth and person to ring typed on it stay: Adminium
0.3.38 blanks only an address, a name or a phone copied there).

## Texts

With a text provider set up in Adminium (**Admin → Texts**, from Adminium
0.3.76), the practice can send two texts: a reminder before a visit, at the
same lead as the email reminder, and a note after a missed one. Turn
**Visit texts** on in the desk settings. Until then nothing is sent, and the
patients' pages show no box.

- **Only the practice's name, the date and the time.** A text shows on a
  locked phone and passes through the provider's logs, so it never names a
  clinician, a visit type, a reason or anything a stranger could read as
  medical. Adminium adds the way to stop: "Reply STOP" from a number, the
  desk's phone from a sender name. Its own texts (the "not read" answer, a
  STOP's confirmation) name the practice by *Name in texts* too.
- **A plain name for a sensitive practice.** *Name in texts* is what the texts
  call the practice. If the practice's name says what it treats, write a
  plain one there, and give the texts the same plain sender name in Adminium.
- **Only to patients who asked.** A first booking, the register form and the
  Reminders page each have a box of their own, unticked, never required:
  *Text me reminders for my visits*. The box shows only while texts are set up
  in Adminium. *Remind me by email* never turns texts on or off. Adminium keeps
  each yes in its text consent log for that exact number, with the words shown
  and their version, and the desk reads where a patient stands on their page.
  The desk can record a yes a patient gives in person, by phone or on paper,
  having read them the box's words. A patient switches texts off on the
  Reminders page, or by replying STOP; after a STOP only their own START text
  turns texts back on. No text goes to a number in mainland China (+86).
- **Replies are not read.** A patient who answers a text gets one answer: the
  number is not read, with the desk's phone. Nothing they write is kept.

## Paying online

Clinic Desk can take payments for visits through the payments Adminium
takes (Admin → Payments, with a card or wallet service connected). It arrives
**switched off**: installing or updating the app needs no payments right, and
nothing changes until someone who manages payments switches **Clinic Desk** on
in Payments. Until then every page — the patients' and the desk's — reads
exactly as it always has.

Once it is on:

- **After a visit**, a patient pays what a seen visit still owes from **My
  visits** ("£25 still to pay" · **Pay now**), or from the link the desk emails
  when it sends a visit off with a balance (once). The desk can copy the same
  link from the visit, and from Accounts.
- **Ahead of a visit**, a patient already on file may choose **Pay now** as
  they book (desk setting **Patients may pay when they book**, on by default).
  The visit is made waiting for its payment and its time is held for a few
  minutes (**Time held while a patient pays**, 15 by default); the payment
  books it. A patient who does not finish may try again or pay at the desk on
  the day; a time not paid for in time goes back on the board and nothing is
  taken — never while a payment for it is still on its way. A first visit by
  someone not yet on file books as before: the desk checks it first.
- The money lands in the practice's own **payments** table as `Online`, with
  the service it went through, in the practice's own currency (the settings
  row's), and Adminium emails the receipt. Accounts and Close the desk count
  online money apart from the desk's card, cash and transfers ("Online
  payments aren't in the drawer").
- **Refunds** are Adminium's own two steps, from the visit, for someone who
  may give money back (the clinic manager role carries the right; the install
  review shows it and you may untick it). A visit paid ahead and cancelled
  before the cancellation window — by the patient, or by someone who may
  refund — is refunded by itself, unless the manager turns **Refund
  cancellations automatically** off in the desk settings (it is there while
  payments are on, and while a visit paid ahead is still to come). Off, or for a late cancellation, a no-show, or a
  cancel by someone who may not refund, the visit shows **Refund owed** on the
  desk and in Accounts' **Refunds owed**, and a person decides.

The patients' pages read only what was paid of their own visits and what went
back — never the payments themselves.

## Add-ons

Clinic Desk runs a practice's day on its own. Three add-ons are offered when
you install it; you may leave out any of them, and add it later from
Adminium's add-ons.

- **Holiday calendars** — *Mark public holidays as closures.* A country's
  public holidays, shown on **Hours & closures** as suggestions. **Add as a
  closure** writes the practice's own closure for that day (from and to the
  same date, labelled with the holiday's name), because only a closure shuts
  the diary: a day in the add-on's list never does by itself.
- **Invoices & Receipts** — *Email or print a receipt a patient can claim
  with.* With it connected, a payment's receipt on the desk gains **For their
  insurer**: the payment on the practice's letterhead, with the patient's name,
  address and policy number, the kind of visit (never the reason typed for
  it), the day of the visit and the clinician who saw them, the amount, how
  and when it was paid, and what the visit still owes. **Email it** queues an
  email to the patient with that receipt attached; **Open to print** opens it
  in a new tab, in the patient's language, ready for the browser's print
  dialog. The letterhead is Invoices & Receipts' own: fill its
  business name and address lines in its settings. Every payment on a
  patient's page opens its receipt again, so a receipt can be sent long after
  the visit.

  Without it, **For their insurer** is not there, and an email already queued
  fails with the reason rather than going without its receipt. The desk's
  own receipt — the slip it prints on the spot — needs no add-on and does not
  change. A payment taken before 0.2.1 prints without the patient's name,
  address, policy number and clinician: the receipt reads them from links a
  payment has carried since. Clinic Desk 0.2.1 needs Invoices & Receipts 1.0.4
  or later for this.

- **Inventory** — *Record the supplies a visit uses and keep the cupboard
  counted.* With it connected, a visit has a **Supplies** tab. The clinician
  records what the visit used while the patient is with them: a kit pressed
  (the kits linked to the kind of visit are offered; any other is found by
  search), an item added by hand, how many, a line marked **Not used**, and
  for an item kept in batches the batch, which they confirm and nobody
  confirms for them. Reception sees the same list, read-only, on the visit
  and on the send-off sheet. Nothing leaves the shelf until the visit is
  **seen**; then Inventory takes every line that is not marked not used, and
  puts it all back if the visit is taken back.

  A visit is never held up by a count. If the books say there is none left,
  the visit is seen all the same and Inventory marks the shelf for a count.
  Once a visit is seen its lines are closed. A manager can still add what was
  forgotten, or use **Correct supplies**: the visit goes back to Ready to go,
  the list is put right, and **Done** marks it seen again — the visit's
  payment and recall are not touched, but its "seen at" time becomes the time
  of the correction.

  What the practice keeps is a link: a supply line names an item of Inventory
  and holds no name, batch code or cost of its own, and no stock record says
  which visit or patient a supply was for. No clinic role reads what anything
  cost. While Inventory is disconnected the lines stay, shown by number.

  **Setting it up.** In Inventory, make the items and (if you use them) the
  kits. Every kit and every item is found by search on a visit's **Supplies**
  tab, whatever the kind of visit. A kind of visit can also *offer* kits, so
  they show first without a search, but no screen sets that up yet: only the
  sample practice's nurse visit comes with offered kits. In **Desk
  settings**, *Where supplies are taken from* names the shelf; left empty,
  Inventory's own default place is used.
  The shelf is written on each line as it is recorded — nobody who records
  chooses it — so a change of the setting moves the lines recorded after it,
  never one already on a visit. The sample practice comes with its nurse's
  kind of visit (*Nurse — dressing or vaccination*) linked to two of
  Inventory's sample kits, Flu vaccination and Dressing change.

  **Taking it away.** Switch Inventory off for Clinic Desk first (Adminium
  refuses to remove it while the desk's supplies are on), then remove it. If
  Inventory is switched off, updating or without its files while still
  connected, a visit is still seen and its supplies are worked out when
  Inventory is back (**Record them now**, on Inventory's rules page) — unless
  one of its items is set to stop when there is none, which stops the visit
  being seen until Inventory answers or the owner switches the stock rule off
  on that same page.

  Without Inventory the tab, the section and the setting are not there, and
  the desk is the desk it was. Clinic Desk 0.3.0 needs Inventory 1.0.8 or
  later for this.

## This app's words

Every word the app shows is in `translations/`, the folder Adminium reads from
0.3.99 (format `adminium-translations/1`), in eight languages: English (US),
German, French, Danish, Czech, Arabic (Egypt) and Chinese (Simplified and
Traditional). On a server, the people who run it can change any of these
words, add a language of their own, and switch one off; the app reads what
they wrote over its own words, offers the server's languages on the desk and
on the patients' pages, and shows English for a word nobody wrote in a
language. Adminium is updated first: an older one never names a change, and
the app's own words stand.

- **The parts.** `translations/customer/<tag>.json` holds the patients'
  pages' words, `staff/` the desk's, `shared/` the words both show (and any
  word no screen names in its source), and `manifest/` the dashboard's labels
  for this app, keyed by their English. A key is in one part only.
- **Changing a word.** Edit it in every language's file and run `npm test`.
  The build writes `manifest.json`'s labels from `translations/manifest`
  (`npm run manifest`), and a test fails when the two differ.
- **A new key.** Add it to every language's file of a part, then run
  `npm run words`: it moves the key to the part its screens name (a key the
  patients' pages and the desk both name goes to `shared`), and
  `npm run words -- --check` says whether a file would change.
- **Plurals.** A word that counts is written `{count} visit|{count} visits`:
  one form for each of the language's plural categories as `Intl` names them,
  in the order zero, one, two, few, many, other. English, German and Danish
  take two forms, French three, Czech four, Arabic six and Chinese one.
- **The legal words.** The words on the booking button for a visit with a fee
  are the legal kit's, locked in its eight languages. In a language the server
  added they read the words written there for the kit, else the English.
- **An add-on's words** (Holiday calendars') stay the add-on's own: it brings
  them when it is registered, and they are not in this folder.
- **The e-mails' words** stay in `src/manifest/email-words.ts`, written into
  `manifest.json` with the e-mail templates.
- **Checking it.** `adminium words check .` reads the folder as a server does;
  `src/i18n/translations-folder.test.ts` runs a copy of the server's reader
  over it.

`npm run words` is the shared app kit's `adminium-app words`
(`@adminiumjs/app-kit`). `scripts/words/config.mjs` says which source files
are the patients' pages' and which the desk's, and which sentences are locked.

## Points to check

The law or the tax office may ask things of a practice that no app can answer
for it: who sees health data, how long a record is kept, who may agree for a
child, whether doctors may ask for reviews. The app brings a list of them.
Adminium shows it to you beside your legal texts, in your language: what the
app does, why it can matter, what we chose, and whether a lawyer or a tax
adviser is the one to ask. Nothing is blocked. They are product research, not
legal advice, and no lawyer or tax adviser has read them.
The list itself is `src/legal/points-to-check.json`.

## Updating to the next version

It needs **Adminium 0.4.34 or later**: update Adminium first. It updates a
0.3.13 practice in place, changes no table and keeps every row. Add-ons you
have go on working.

- **A cancelled visit names each sum.** Where only a part of what was paid ahead has gone back, My visits says what is on
  its way and what the clinic still refunds. It said that the whole sum was on its way.
- **A stopped batch is no longer offered.** With Inventory, the desk left out a
  batch that is past its date but not one the stock manager had stopped. It now
  leaves out both. This needs Inventory 1.0.65 or later. Adminium asks you to
  allow it as you update, also without Inventory: clinicians and managers may
  then read whether a batch was stopped.
- **Truer words for your patients.** The note for the desk said it was "not
  part of your record", though it is kept with the booking; the privacy page
  named the GDPR wherever you are; the price list promised that nothing is ever
  added to a fee. If you have changed one of these sentences in Adminium, yours
  stays: look whether it is still true.
- **Points to check** appear in Adminium beside your legal texts.
- **If you come from 0.3.9 or older,** Adminium asks you to allow what the
  patients' pages may read and write. Allow it in the same step: without it,
  online booking can stop until you do.
- Reload every desk that is open after the update.

## Updating to 0.3.13

0.3.13 needs **Adminium 0.4.0-rc.10 or later**, as 0.3.12 did. It updates a
0.3.12 practice in place, changes no table and keeps every row.

- **One currency.** The app's settings started with US dollars. A practice
  whose Adminium is set to another currency, and that never changed the app's
  own, asked its patients for dollars on the pages and online, while the
  e-mails named the same number in Adminium's currency.
- **Reload every desk that is open** after the update: until then it still runs
  0.3.12. Do the same after you change the currency of the database in Adminium.
- A new practice now takes the currency of your Adminium: until the first kind
  of visit exists, each time a manager opens the desk while the settings still
  say US dollars.
- If the two differ in your practice, the desk says so on top. Until a manager
  has chosen one, patients cannot pay online on your pages, and the desk sends
  no payment link. Prices, visits, payments and receipts you already have stay
  as they are. Choose when nobody is paying: a payment begun before the choice
  and finished after it is taken, but not written to its visit. Adminium then
  says so under Payments, Activity, and you can give it back there.
- Until one is chosen, send no payment link from Adminium's own Payments pages:
  it asks in the currency of the app's settings.
- **Does Bookings use the same database, with memberships that run?** Update
  Adminium to 0.4.34 or later before you choose: earlier ones took Bookings'
  next membership payments in the new currency and didn't write them down.
- **Were you affected?** Look at **Practice settings › Currency** and at the
  currency of the database in Adminium. If they differ and you took payments
  online, open Payments, then Activity: the currency column says what was really
  charged. Settle the difference with the patient, or refund the payment and ask
  again. On newer versions of Adminium a receipt for money taken at the desk
  names the currency of the app's settings too: if it names the wrong one, void
  the payment, record it again, and send the new receipt.

## Updating to 0.3.12

0.3.12 needs **Adminium 0.4.0-rc.10 or later**, as 0.3.11 did. It updates a
0.3.11 practice in place, changes no table and keeps every row.

- Licensed under MIT from this version (earlier versions stay AGPL-3.0);
  built on Adminium's MIT packages 0.4.4.

## Updating to 0.3.11

0.3.11 needs **Adminium 0.4.0-rc.10 or later**: update Adminium first, then
the app. It updates a 0.3.10 practice in place. It changes no table and keeps
every row, every setting and every review as it was. The update is checked
against a released 0.3.10 practice with its data and a review on SQLite,
Postgres and MySQL.

- **Showing reviews on your pages is now possible.** Adminium 0.4.0-rc.10
  takes the patient's own "You may show my review" and their name choice with
  their review, and reads their yes again when someone presses Publish. It
  stays off until a manager reads the warning in **Desk settings › Review
  requests**, ticks it, and turns on "Show reviews on our site". Adminium keeps
  who ticked it and when. Turned off, the tick goes too.
- **Only reviews whose patient said yes go up.** With the switch on, the
  review page offers an unticked box, "You may show my review", and once it is
  ticked, the name to show: "A patient" (the default) or their first name and
  initial. Without the tick, the review stays with your team for good. The
  **Reviews** screen offers Publish only for a review whose patient said yes,
  and has a Published tab. A hidden review stays hidden.
- **Reviews from before stay private.** A review sent before 0.3.11, or while
  the switch was off, carries no yes from its patient: Adminium refuses to
  publish it, for every role and for the server's Admin.
- **What patients see.** Once a review is published, a short block at the foot
  of **Find a time** and a full page (`/reviews`) show the stars, the words and
  the name the patient chose, never the visit type or the clinician. Nothing
  shows while the switch is off.
- **The review e-mail** now says only your team reads a review unless the
  patient ticks the box that says it may be shown.
- **Allow the update in the dashboard.** The Clinic reception and Clinic
  manager roles may now publish a review on Forms & surveys' table (wider role
  grants). The update is refused until someone who may manage the app allows
  them.
- **Skins.** The patients' pages speak skin contract 1.4: it adds the reviews
  page as a rules screen and a route. A skin written for 1.0 to 1.3 fits
  unchanged.
- **Your privacy notice.** The sample notice now says a review goes on your
  pages only if the patient ticks the box, as "A patient" or with their first
  name and initial. Say the same in your own if you turn the switch on. This is
  product guidance, not legal advice.

## Updating to 0.3.10

0.3.10 needs **Adminium 0.4.0-rc.8 or later**. It updates a 0.3.9 practice in
place: it adds columns, lets four settings be empty, and keeps every row and
every review as it was. The update is checked against a released 0.3.9
practice with its data and a review on SQLite, Postgres and MySQL.

- **How new reviews go out.** A new setting: check each first, publish at
  once and hold the ones Adminium's filter flags, or publish at once with no
  filter. An updated practice checks each first, as before; a new install
  publishes at once and holds flagged ones. A change applies to reviews sent
  after it, and the update changes no review.
- **Why a review waits.** The **Reviews** screen says what Adminium's filter
  found in a review (a phone number, a web address, abuse), and when a review
  stays private for good.
- **Delete.** The server's Super Admin and Admin can delete a review for good,
  with a reason from Forms & surveys' list. This can't be undone. The Clinic
  roles can't delete one.
- **The thank-you** after a review says whether it went up or is waiting,
  as Adminium answers it.
- **Reviews still stay with your team.** Clinic shows a review on its pages
  only when the patient ticked "You may show my review", as "A patient" unless
  they chose their name, and never with the visit type or the clinician. The
  review page can't yet send that tick with a review, so no review is
  published, the review page and the e-mail still say only your team reads
  it, and the site switch and its warning stay hidden until an Adminium
  release takes the tick.
- **A new install starts with a settings row** asking for reviews, with how
  new reviews go out set as above. The practice's name, letters on the tile,
  address and desk phone start empty, for the owner to type; they may now be
  empty on an updated practice too. While the practice has no e-mail address
  or phone yet, the line above the booking button says a patient says no with
  the link in the e-mail.
- **Allow the update in the dashboard.** The patients' pages read two more
  settings: whether the practice's pages show reviews, and how new reviews go
  out (wider public columns: `reviews_public`, `reviews_publish`). The update
  is refused until someone who may manage the app allows them.
- **Forms & surveys.** If Forms & surveys was already on this server for
  another app, press Connect on this app's page (Admin › Apps › Clinic Desk).

## Updating to 0.3.9

0.3.9 needs **Adminium 0.3.99 or later**, as 0.3.8 did. It updates a 0.3.8
practice in place: it adds columns and keeps every row. The update is checked
against a released 0.3.8 practice with its data on SQLite, Postgres and MySQL.

- **Review requests.** The practice can now ask a patient how their visit
  went, by e-mail: at 10:00 the morning after a visit is marked seen, one
  e-mail with stars to tap and a "Write a review" button, and one reminder
  four days later if no review came. A visit taken back from seen is not
  asked about; one booked at the desk is asked about only when the desk read
  the line out and ticked "I read this out to them" as it booked. A patient
  says no with the box above the booking button, the link in the e-mail, or by
  writing to the practice.
- **Asking starts off,** after an update and on a new install alike. A manager
  turns it on in **Desk settings › Review requests**, once Forms & surveys is
  connected and the practice has an e-mail address. A visit booked before the
  update is never asked about.
- **Forms & surveys keeps the reviews.** It is a suggested add-on (1.0.34 or
  later), ticked when you install or update. The desk's new **Reviews** screen
  reads them: hide one with its reason, or in one step when the patient asks
  you to take it down, and keep a team note with it. A hidden review stays
  hidden.
- **Nothing is published.** Reviews stay with your team: no patient page shows
  a review or a rating, and the review page and the e-mail tell the patient so.
- **Allow the update in the dashboard.** It asks two things of someone who may
  manage the app, and is refused until both are allowed: the Clinic reception
  and Clinic manager roles read Forms & surveys' reviews (wider role tables), and
  the patients' pages read whether the practice asks and its review-site link,
  and send the booking's "no" box (wider public columns: `reviews_on`,
  `review_link`, `no_review_request`).
- **Your privacy notice.** The sample notice gains a "Review requests" part;
  add the same to your own: patients may be e-mailed after a visit (your
  legitimate interest), and only your team reads a review. This is product
  guidance, not legal advice.

## Updating to 0.3.8

0.3.8 needs **Adminium 0.3.99 or later** (0.3.7 needed 0.3.93): update Adminium
first, then the app; an older Adminium refuses the update and names what it
cannot read. It updates a 0.3.7 practice in place. It changes no table and
keeps every row, every setting and the practice's look.

- **Change the app's words on your server.** Every word on the desk, on the
  patients' pages and in the dashboard's labels for the app can be changed in
  Admin › Translations, for this install or for every install, and the change
  stays across updates.
- **Your server's languages.** A language your server adds is offered on the
  desk and on the patients' pages. Until someone writes its words, they read in
  English.
- **The words beside the texts box stay as shipped.** In the eight languages
  the app ships, the sentence beside "Text me reminders for my visits" cannot
  be changed, because Adminium's text consent log keeps it, word for word, with
  each yes.
- **The booking button's legal words.** In a language your server adds, the
  button that books a visit with a fee reads the legal words written on your
  server for that language, else the English. In the eight languages the app ships they stay the
  law's own.
- **Words that count.** When you change one, French takes three forms and
  Czech four, the way your server asks for them. Every count reads as it did.

## Updating to 0.3.7

0.3.7 needs **Adminium 0.3.93**: update Adminium first, then the app; an older
Adminium refuses the update and names what it cannot read. It changes no table
and keeps every row.

- **Any licence for a skin.** A skin that uses only the published skin contract
  may be under any licence: the AGPL's section 7 permission in `LICENSE-EXCEPTION` says
  so. The built-in looks' token and face files are MIT.
- **The patients' pages say who chose the look.** When a skin package is worn,
  or the server's admin chose it, the Look screen says so and links Admin's
  Skins tab.
- **Skin contract 1.2.** The contract minor adds the accent's tint per theme and
  pins the contract button's corner (12px), and lists the built-in looks (the
  practice's own, Editorial and Clear), so a skin package can name them. A skin
  written for 1.1 fits as it is.
- **A built-in look named by the server.** When the served configuration names
  one of the built-in looks, the patients' pages wear it for that load.

## Updating to 0.3.6

0.3.6 needs **Adminium 0.3.91**: update Adminium first, then the app; an older
Adminium refuses the update and names what it cannot read. It adds columns and
keeps every row: the update is checked against a 0.3.1 practice with its data
on SQLite, Postgres and MySQL, row by row, and two practices on one server, one
left on 0.3.5, each read only what its own version serves.

- **Your legal texts, kept by Adminium.** Write the legal notice, the privacy
  notice and (while you treat consumers from the EU) your terms in **Admin →
  Legal texts**, and publish them as a version. The patients' pages link them in
  a band under the footer, and each online booking keeps the version the patient
  was shown; its confirmation e-mail carries those terms. Name your business
  there too, with your **profession** (title, where it was granted, your
  chamber, and where your professional rules are read): the legal notice shows
  them. The privacy page opens with a short block on health data (Art. 9(2)(h)
  GDPR). Until you publish, **Desk settings** lists what is still missing, and
  your *Privacy notice link* keeps working.
- **A booking with a fee** now shows how the contract is made (folded, above the
  fee), a line that the patient pays the fee themselves, and a receipt line on
  the confirmation.
- **Your look.** A manager's new **Look** screen sets the logo, the line under
  your name, your accent colour (moved to read, where it would not, and the
  screen shows it) and the look: your own, **Editorial** or **Clear** (larger
  words, faces made for reading). **Preview** opens the patients' pages with the
  changes, marked "Preview: not live", until you make them live.
- **Your own skin package.** A practice may wear a skin package written for
  Clinic Desk's patients' pages (header, footer, announcement); the booking
  itself always keeps the practice's own faces and the law's words.
- **A closed address.** When you switch the patients' address off in Adminium,
  the page says the booking page is closed and shows your phone; the legal pages
  stay open.

Nothing changes for a practice that sets none of this, but the band under the
footer once texts are published. This is product guidance, not legal advice.

## Updating to 0.3.5

0.3.5 changes no table and needs no newer Adminium (0.3.76 or later, as
0.3.4). It changes two things on the patients' booking page:

- **The booking button reads the law's words on a visit with a fee.** In
  German law (§ 312j(3) BGB) a button that makes a booking the patient pays
  for must say so, or no contract is made; paying at the desk on the day
  counts too. So a visit type with a fee now books with "Book and pay"
  ("Zahlungspflichtig buchen"), whether the patient pays now or at the desk.
  A visit type with no fee keeps "Book this time". The button no longer shows
  the amount: the fee stands just above it.
- **A privacy line under "What is the visit for?"** The answer can be health
  data, so the form now says the practice team reads it to prepare the visit
  and keeps it with the booking, and links your privacy notice: the *Privacy
  notice link* in the desk's settings, or, if you have none, the privacy notice
  set in Adminium (**Admin → Privacy & public pages**). With neither, the line
  shows without a link. Only a full web address (`https://…`) is linked: a link
  saved without its `https://` is passed over for Adminium's. **After updating,
  set one of the two**, and make sure the notice covers health data. Registering
  with you links the same notice.

There is no "no right of withdrawal" line: treatment contracts sit outside
the withdrawal rules. This is product guidance, not legal advice; have your
notice and wording checked for your practice.

## Updating to 0.3.4

0.3.4 adds paying online and visit texts. **Update Adminium to 0.3.76 first,**
then the app; an older Adminium refuses the update and names what it cannot
read. It adds columns and keeps every row: the update is checked against a
0.3.3 practice with its data, on SQLite, Postgres and MySQL, row by row, with
Adminium itself updated in place from 0.3.70 to 0.3.76 first.

- **Paying online.** A visit gets what was paid online of it and what went
  back, and the address its receipts go to (the patient's, kept in step); a
  payment gets its online reference, the service, its currency, what went back
  of it and what it keeps; the practice's settings get the three paying
  switches; and a visit, a payment and a message each take new values
  (`paying` and `lapsed`, `online`, `paid_ahead` and `balance`). A visit's paid
  and balance are worked out again over what each payment keeps — the same
  figures, since nothing has gone back yet. A visit's steps are now kept by
  Adminium (booked → in → room → with the clinician → ready → seen, a no-show
  or a cancellation, and a seen visit back to ready to put its supplies right),
  so a write that skips them is refused. Nothing changes until the practice
  takes payments online.
- **Visit texts.** The practice's settings get *Send texts* (off) and *Name in
  texts* (empty); a patient, a first visit and a registration each get their
  box for texts (unticked, so no row says yes); a message gets the outcome
  Adminium writes for a text, and two new kinds (`reminder_text`,
  `missed_text`). No text goes, and the patients' pages show no box, until a
  provider is set up in Adminium (**Admin → Texts**), a name is saved, and
  *Visit texts* is switched on in the desk settings. Replies start off. See
  [Texts](#texts).
- **The patients' pages read a little more.** They may show what each visit was
  paid and given back, and whether the practice sends texts; the update asks
  someone who may manage the app's keys to allow that.
- **Add-ons need no change.** Holiday calendars 1.0.8 or later works with 0.3.4
  as it is, and so do Invoices & Receipts and Inventory.

## Moving from 0.2.x

0.3.3 changes no table: it updates in place whatever 0.3.2 did. Update
Adminium to 0.3.49 first, then the app. A practice may then install the desk
once per database: each install's screens open at their own address and say
which install they are on every call, so a second database's desk reads and
writes its own practice.

0.3.2 changes no table: it updates in place whatever 0.3.1 did. Update
Adminium to 0.3.38 first, then the app. It tells Adminium who the patients
are, that every email is service mail and which tables the law keeps; no row,
column or figure you have is changed, and the update is checked against a
0.3.1 practice with its data on SQLite, Postgres and MySQL, row by row.

0.3.1 changes no table: it updates a 0.3.0 install in place, with nothing to
do first. 0.3.0 updates a 0.2.0 – 0.2.3 install in place. It needs Adminium 0.3.20 or
later.

- **What the update adds:** one table (the supplies a visit used, empty), and
  one column on the practice's settings (where supplies are taken from,
  empty). Nothing else is created, and no row, column or figure you have is
  changed: the update is checked against a 0.2.3 practice with its data on
  SQLite, Postgres and MySQL, row by row.
- **Update Holiday calendars first.** Holiday calendars up to 1.0.7 says it
  works with Clinic Desk 0.2, and Adminium will not let an update leave an
  add-on behind: the update of Clinic Desk is refused, with nothing changed,
  until Holiday calendars is 1.0.8 or later. Update the add-on, then the app.
  Invoices & Receipts needs no change.
- **Nothing shows until Inventory is connected.** The update does not install
  Inventory. Connect it when you want a visit's supplies counted; no visit
  seen before then takes anything off a shelf, and nothing is worked out
  backwards.
- **Roles.** The clinician's role gains the right to record a visit's
  supplies, and each clinic role gains read-only access to the names, units,
  kits, batches and counts in Inventory — given when Inventory is connected,
  taken back when it is removed.

## The demo

The demo is the same screens on an in-browser copy of the sample practice,
pinned to Tuesday 28 July 2026, 09:20 in London. On the website it is driven
by the demo card: the **Patient** / **Clinic** switch, a screen for each page,
shortcuts that fill a form or make something happen, **+15 min** and back to
the start. Book a time as a patient, switch to Clinic, and it is on the day
sheet.

Locally:

```bash
npm install
```

```bash
npm run dev
```

Open the address Vite prints. One screen directly:
`?persona=clinic&view=waiting&theme=dark&lang=ar-EG`.

## Development

| Script | What it does |
| --- | --- |
| `npm run dev` | The demo, on Vite's dev server. |
| `npm test` | The unit, manifest and build tests. |
| `npm run build:surface` | The two sides Adminium serves: `dist-surface/clinic/staff` and `…/customer`. |
| `npm run build:demo` | The website's demo, at base `/demo/clinic-desk/app/`. |
| `npm run manifest` | Write `manifest.json` from `src/manifest/` and `translations/manifest` (never edit it by hand). |
| `npm run words` | File each screen word in `translations/` by the side that shows it; `-- --check` writes nothing. |
| `npm run sample` | Write the sample bundle, `db/schema.sql` and `db/seed.sql` from `src/data/sample.ts`. |

`manifest.json` — the tables and their rules (the booking rule, stamps, the
capped balance), pages, roles, public access, the outbox and the email
templates, the add-ons it offers and the receipt it ships — is generated from
typed modules in `src/manifest/`, with every label in eight languages from
`translations/manifest`; the drift test fails when the two disagree.

`src/contract/` installs this manifest on a built Adminium, with the add-ons
packed from a checkout of the add-ons repository, and drives it over HTTP on
SQLite, Postgres and MySQL: the install with its add-ons, the sample, a
receipt drawn from the desk's door and one emailed with its receipt attached,
the feature switched off, an update from 0.2.0 (`contract.test.ts`); a
visit's supplies with Inventory, as a clinician, reception and a manager
(`supplies.test.ts`); and the update of a live 0.2.3 practice, row by row
(`update.test.ts`). It skips unless `ADMINIUM_REPO` points at a built
Adminium checkout (`ADD_ONS_REPO` at the add-ons, `../add-ons` by default);
`TEST_POSTGRES_URL` and `TEST_MYSQL_URL` add the other two engines. The
update test also needs the published 0.2.3 package
(`CONTRACT_FROM_TARBALL`, from
`https://downloads.adminium.dev/apps/clinic/clinic-0.2.3.tgz`; it is refused
unless it matches `RELEASES.json`) and a built checkout of Adminium v0.3.9,
the release 0.2.3 was made for (`CONTRACT_FROM_ADMINIUM`).

## Self-host stack

[`docker-compose.yml`](docker-compose.yml) brings up Postgres seeded with the
sample practice (the design's Tuesday, fixed), an Adminium instance pointed at
it, and the demo on <http://localhost:8080>:

```bash
cp .env.example .env      # then set ADMINIUM_SECRET — e.g. openssl rand -hex 32
docker compose up
```

Adminium is on <http://localhost:4600>. `DEMO_DATA=0` in `.env` boots with the
schema and no rows; `npm run demo:status | demo:import | demo:wipe |
demo:reset` move the seeded rows in and out afterwards
([db/README.md](db/README.md)).

## Out of scope

- **Anything clinical**: no diagnoses, codes, medicines, results or notes.
- **Taking card payments**: the desk records what was taken, by card, cash or
  transfer; it does not charge anyone.
- **Text messages**: reminders are email only.

## License

[MIT](LICENSE) © 2026 Clinic Desk. An example app for Adminium.

## Building on this app with a coding agent

The Adminium skills teach Claude Code, Codex and other agents to build and change an app:
`npx skills add Adminiumjs/skills` — https://github.com/Adminiumjs/skills
