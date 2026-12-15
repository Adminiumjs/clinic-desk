/**
 * The sample practice's legal texts, as Adminium would keep them for an install (version 1): SAMPLE words, in English,
 * saying so; never a real practice's or a real body's. The demo's patients' pages draw them as a live install's.
 */
import type { LegalTexts } from "../data/legal.ts";

export const DEMO_LEGAL: LegalTexts = {
  version: 1,
  publishedAt: "2026-07-01T09:00:00Z",
  texts: {
    legal_notice: [
      "Rowan Health is a sample practice: every name, address and number on this page is made up for the demo.",
      "",
      "## Who runs this practice",
      "Rowan Health Practice Partnership (sample), 14 Rowan Street, Leeds LS2 7AB.",
      "",
      "Responsible for the content: Dr Amara Osei (sample).",
      "",
      "## VAT",
      "Medical treatment is exempt from VAT (sample text).",
      "",
      "## Disputes",
      "We do not take part in dispute resolution before a consumer arbitration board (sample text).",
    ].join("\n"),
    privacy: [
      "This is a sample privacy notice for the demo. A practice writes its own in Adminium.",
      "",
      "## What we keep",
      "Your name, date of birth, mobile and e-mail, the visits you book and what each visit is for.",
      "",
      "## Why",
      "To book and prepare your visits, to remind you of them, and to keep the records a practice must keep.",
      "",
      "## Review requests",
      "After a visit we may e-mail you to ask how it was, with one reminder (our legitimate interest). You can say no as you book, with the link in that e-mail, or by writing to us. Only our team reads a review you send, unless you tick “You may show my review”: then it may go on our pages, as “A patient” or with your first name and initial if you choose, never with what the visit was for or who saw you.",
      "",
      "## How long",
      "Your health records are kept for as long as the law asks a practice to keep them; the rest until you ask us to delete it.",
      "",
      "## Your rights",
      "You may ask what we keep about you, have it corrected or deleted, and complain to the data protection authority.",
    ].join("\n"),
    terms: [
      "These are sample terms for the demo. A practice writes its own in Adminium.",
      "",
      "## Booking",
      "A visit is booked when you see its reference. Cancel it in My visits up to the time the practice sets.",
      "",
      "## Fees",
      "A visit with a fee is paid when you book it, or at the desk on the day, as you choose.",
    ].join("\n"),
  },
  identity: {
    name: "Rowan Health",
    address: "14 Rowan Street, Leeds LS2 7AB",
    email: "desk@rowanhealth.example",
    phone: "+44 113 496 0000",
    representative: "Dr Amara Osei",
    profession: {
      title: "Doctor (general practice)",
      state: "United Kingdom",
      chamber: "Sample Medical Chamber",
      rulesUrl: "https://example.org/professional-rules",
    },
  },
};
