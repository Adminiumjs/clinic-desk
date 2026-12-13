/**
 * The desk's sidebar: its twelve screens in the design's order, each with the
 * table it reads, its icon, and the count beside it.
 *
 * An item shows when the signed-in person may read what the screen shows
 * (their role's grants, as the server sent them). A clinician sees the day
 * sheet, the waiting room and the patients, and nothing else — the week,
 * money, recalls and the desk's own running are the front desk's. Desk
 * settings shows only to someone who may change them. The Arrivals kiosk is
 * not here at all: only the kiosk's own sign-in reaches it.
 */
import { outboxWaiting } from "../../lib/outbox.ts";
import type { LucideIcon } from "lucide-react";
import { Armchair, BellRing, CalendarDays, CalendarRange, Clock, Inbox, ListOrdered, MoonStar, Palette, Send, Settings2, Star, Users, Wallet } from "lucide-react";

import type { Appointment, Day, DeskRole, DeskView, TableRef } from "../../data/types.ts";
import type { MessageKey } from "../../i18n/index.tsx";
import type { StaffAccess, TableAction } from "../../staffConnection.ts";
import type { DeskState } from "../../state/desk.ts";
import { dayOf } from "../../lib/format.ts";
import { owes } from "../../lib/desk.ts";
import { inBuilding, standing } from "../../screens/daysheet/model.ts";

export interface NavItem {
  view: Exclude<DeskView, "notfound">;
  labelKey: MessageKey;
  icon: LucideIcon;
  /** What the person must be allowed to do for the item to show. */
  needs: [TableRef, TableAction];
}

export const NAV: readonly NavItem[] = [
  { view: "daysheet", labelKey: "nav.daysheet", icon: CalendarDays, needs: ["appointments", "read"] },
  { view: "waiting", labelKey: "nav.waiting", icon: Armchair, needs: ["appointments", "read"] },
  { view: "patients", labelKey: "nav.patients", icon: Users, needs: ["patients", "read"] },
  { view: "registrations", labelKey: "nav.registrations", icon: Inbox, needs: ["registrations", "read"] },
  { view: "week", labelKey: "nav.week", icon: CalendarRange, needs: ["appointments", "read"] },
  { view: "waitlist", labelKey: "nav.waitlist", icon: ListOrdered, needs: ["waiting_list", "read"] },
  { view: "accounts", labelKey: "nav.accounts", icon: Wallet, needs: ["payments", "read"] },
  { view: "recalls", labelKey: "nav.recalls", icon: BellRing, needs: ["recalls", "read"] },
  { view: "hours", labelKey: "nav.hours", icon: Clock, needs: ["opening_hours", "read"] },
  { view: "outbox", labelKey: "nav.outbox", icon: Send, needs: ["messages", "read"] },
  // Patients' reviews (plan 91): the front desk's and the manager's, who answer for the visits (Forms' table is not one
  // of the app's, so the item goes by the visits; a clinician never sees it).
  { view: "reviews", labelKey: "nav.reviews", icon: Star, needs: ["appointments", "update"] },
  { view: "endofday", labelKey: "nav.endofday", icon: MoonStar, needs: ["day_closes", "read"] },
  { view: "settings", labelKey: "nav.settings", icon: Settings2, needs: ["settings", "update"] },
  { view: "look", labelKey: "nav.look", icon: Palette, needs: ["settings", "update"] },
];

/** The screens a clinician works from. */
const CLINICIAN_VIEWS: readonly DeskView[] = ["daysheet", "waiting", "patients"];

/** The items this person sees. With no word from the server on what they may do, every item shows. */
export function visibleNav(access: StaffAccess | null, role: DeskRole | null): NavItem[] {
  return NAV.filter((item) => {
    if (role === "clinician" && !CLINICIAN_VIEWS.includes(item.view)) return false;
    if (access === null) return true;
    const [table, action] = item.needs;
    return (access.tables[table] ?? []).includes(action);
  });
}

/**
 * Whether this person may open a screen: exactly what puts its item in the
 * sidebar. The rule used to live in the sidebar alone, so a screen left out
 * of it still opened by its address — a clinician read every patient's
 * balance on Accounts, under a "Taken today £0" their role could not fill in.
 * A screen with no item (the kiosk, "no such view") is nobody's to refuse.
 */
export function mayOpen(access: StaffAccess | null, role: DeskRole | null, view: string): boolean {
  if (!NAV.some((item) => item.view === view)) return true;
  return visibleNav(access, role).some((item) => item.view === view);
}

/** The count beside each item; an item without one shows none. */
export function navCounts(s: DeskState, today: Day, now: number): Partial<Record<DeskView, number>> {
  const all = Object.values(s.visits);
  const todays: Appointment[] = standing(all.filter((v) => dayOf(v.starts_at) === today));
  return {
    daysheet: todays.length,
    waiting: todays.filter(inBuilding).length,
    registrations:
      Object.values(s.registrations).filter((r) => r.status === "new").length + all.filter((v) => v.check_status === "to_check" && v.status !== "cancelled").length,
    waitlist: Object.values(s.waiting).filter((w) => w.status === "waiting").length,
    accounts: all.filter(owes).length,
    recalls: Object.values(s.recalls).filter((r) => (r.status === "due" || r.status === "noted") && r.due_on < today).length,
    outbox: outboxWaiting(s, now),
  };
}
