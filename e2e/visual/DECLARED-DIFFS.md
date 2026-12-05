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
