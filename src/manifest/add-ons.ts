/**
 * The add-ons this app works with, and the one part of it that needs one.
 *
 * Nothing here is REQUIRED: the desk runs a practice's day without either,
 * and a practice that never sends a receipt to an insurer is not made to
 * install an invoicing add-on. So both are offered at install, and one
 * feature switches off without its add-on.
 *
 *   Holiday calendars   a country's public holidays, shown on Hours &
 *                       closures as suggestions; "Add as a closure" writes
 *                       the practice's own closure row (`from_date`,
 *                       `to_date`, `label`), because only a closure row
 *                       shuts the diary.
 *   Invoices & Receipts draws the receipt a patient sends to their insurer
 *                       (the `receipt` document in `documents.ts`) and puts
 *                       it on the email that carries it. The desk's own
 *                       printed receipt stays the app's: instant, and there
 *                       whether or not this add-on is.
 *   Inventory           counts the practice's supplies. A clinician records
 *                       what a visit used on the visit itself (the rows of
 *                       `appointment_supplies`), and Inventory takes them off
 *                       the shelf when the visit is seen. The desk keeps no
 *                       stock of its own: every count is Inventory's.
 *   Forms & surveys     keeps the reviews patients send after a visit
 *                       (`reviews`, plan 91): offered ticked, and the review
 *                       e-mails go only while it is there. Step 1 keeps every
 *                       review private: only the practice's team reads them.
 *
 * The ranges are the first release of each add-on that does what this app
 * asks of it: Holiday calendars from 1.0.8 (an add-on that names the apps it
 * works with names their versions too, and 1.0.8 is the first to name this
 * app's 0.3), and the receipt of one
 * payment — its amount, a heading of the app's choosing, the day of the
 * visit, who saw the patient and their policy number — from Invoices &
 * Receipts 1.0.4; Inventory 1.0.8 is its first release.
 */
import { FEATURES, INSURER_RECEIPTS, REVIEWS, SUPPLIES } from "../lib/features.ts";
import { l } from "./labels.ts";

export const HOLIDAYS_RANGE = ">=1.0.8";
export const INVOICES_RANGE = ">=1.0.4";
export const INVENTORY_RANGE = ">=1.0.8";
/** Forms & surveys keeps the patients' reviews, from the release that hides one its author asked to take down. */
export const FORMS_RANGE = "^1.0.34";

export const ADD_ONS = {
  suggests: [
    { key: "holiday-calendars", range: HOLIDAYS_RANGE, checked: true, reason: l("Mark public holidays as closures") },
    { key: "invoices", range: INVOICES_RANGE, checked: false, reason: l("Email or print a receipt a patient can claim with") },
    { key: "inventory", range: INVENTORY_RANGE, checked: false, reason: l("Record the supplies a visit uses and keep the cupboard counted") },
    { key: "forms", range: FORMS_RANGE, checked: true, reason: l("Ask patients how their visit was, for your team to read") },
  ],
  features: [
    { id: INSURER_RECEIPTS, label: l("Receipts for insurers"), requires: [...FEATURES[INSURER_RECEIPTS]] },
    { id: SUPPLIES, label: l("Supplies used"), requires: [...FEATURES[SUPPLIES]] },
    // The review e-mails and the review page they open, while Forms & surveys keeps the reviews.
    { id: REVIEWS, label: l("Reviews"), requires: [...FEATURES[REVIEWS]] },
  ],
};
