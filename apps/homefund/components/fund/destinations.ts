import type { LucideIcon } from "lucide-react";
import {
  ArrowRightLeft,
  CalendarDays,
  ChartColumnBig,
  ChartLine,
  CreditCard,
  Database,
  House,
  Contact,
  Inbox,
  Settings,
  Tag,
  Tags,
  Target,
  Users,
  UsersRound,
  Wallet,
  Webhook,
} from "lucide-react";

/**
 * Every destination the shell can reach, written once. Each surface below picks
 * an order out of it; none of them owns a path or an icon. A screen shipped
 * without an entry here is a screen no surface offers, which is how `/movements`
 * and `/reports` stayed unreachable on a laptop.
 *
 * The key is also its own message key under the `nav` namespace.
 */
const CATALOGUE = {
  home: { href: "/", icon: House },
  movements: { href: "/movements", icon: ArrowRightLeft },
  budgets: { href: "/planning/budgets", icon: ChartColumnBig },
  goals: { href: "/planning/goals", icon: Target },
  upcoming: { href: "/planning/upcoming", icon: CalendarDays },
  debts: { href: "/planning/debts", icon: CreditCard },
  reports: { href: "/reports", icon: ChartLine },
  inbox: { href: "/inbox", icon: Inbox },
  members: { href: "/settings/members", icon: Users },
  createFund: { href: "/onboarding", icon: UsersRound },
  accounts: { href: "/settings/accounts", icon: Wallet },
  categories: { href: "/settings/categories", icon: Tags },
  labels: { href: "/settings/labels", icon: Tag },
  webhooks: { href: "/settings/webhooks", icon: Webhook },
  recipients: { href: "/settings/recipients", icon: Contact },
  data: { href: "/settings/data", icon: Database },
} as const satisfies Record<string, { href: string; icon: LucideIcon }>;

export type DestinationKey = keyof typeof CATALOGUE;

export type Destination = {
  key: DestinationKey;
  href: string;
  icon: LucideIcon;
};

// The phone's bottom bar: the frequent three, around the raised action. Bandeja is
// daily, so it holds a tab and its count; Planeación and Reportes lead the settings sheet.
export const TAB_KEYS = ["home", "movements", "inbox"] as const;

// The sidebar's own list, in the order the desktop design fixes.
// Planeación opens in place: a laptop has the height to offer its screens directly.
export const PRIMARY_KEYS = [
  "home",
  "movements",
  "budgets",
  "goals",
  "upcoming",
  "debts",
  "reports",
  "inbox",
] as const;

// Planeación's own four, in the order the sidebar and `PlanningSubNav`'s chips
// both keep.
export const PLANNING_KEYS = [
  "budgets",
  "goals",
  "upcoming",
  "debts",
] as const;

// What the sidebar keeps under its rule, above the Ajustes row: the three lists a
// person keeps up. The rest lives in the Ajustes sheet.
export const SIDEBAR_SECONDARY_KEYS = ["accounts", "categories", "labels"] as const;

// The Ajustes sheet. The phone has no rail, so its sheet leads with Planeación's
// four and Reportes, then the lists; the sidebar's sheet holds only what the rail
// leaves out.
export const SHEET_KEYS = {
  phone: {
    lead: ["budgets", "goals", "upcoming", "debts", "reports"],
    rest: ["accounts", "categories", "labels", "members", "createFund", "webhooks", "recipients", "data"],
  },
  sidebar: {
    lead: [],
    rest: ["members", "createFund", "webhooks", "recipients", "data"],
  },
} as const satisfies Record<string, { lead: readonly DestinationKey[]; rest: readonly DestinationKey[] }>;

/**
 * The fund's own settings sit outside the catalogue: on a laptop the chevron beside
 * the fund name reaches them. Only the phone, which has no rail, leads its sheet with
 * this row (`FUND_SETTINGS`).
 */
export const GROUP_SETTINGS_HREF = "/settings/group";

export const FUND_SETTINGS = {
  key: "fundSettings",
  href: GROUP_SETTINGS_HREF,
  icon: Settings,
} as const;

// Every path under /settings the sidebar names itself; any other one lights Ajustes.
export function isSidebarSettingsPath(pathname: string): boolean {
  return SIDEBAR_SECONDARY_KEYS.some((key) => isCurrent(pathname, CATALOGUE[key].href));
}

// One group per user with no switching (RF-55), so every destination is a fixed
// path. Members only exist inside a group, so that entry drops without one; «Crear un fondo»
// is the reverse and drops once there is one.
export function destinations(
  keys: readonly DestinationKey[],
  hasGroup: boolean,
): Destination[] {
  return keys
    .filter((key) => (key !== "members" || hasGroup) && (key !== "createFund" || !hasGroup))
    .map((key) => ({ key, ...CATALOGUE[key] }));
}

// A movement's detail page still lights Movimientos; only the root matches itself.
export function isCurrent(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}
