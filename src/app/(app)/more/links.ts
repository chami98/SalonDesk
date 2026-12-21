import { Compass, LifeBuoy, Star, ListOrdered, Ticket, Package, Coins, Gift, PartyPopper, Wallet, CalendarOff, CreditCard, BarChart3, History, Megaphone, MessageSquare, Banknote, Printer, ReceiptText, Globe, CalendarClock, Palette, QrCode, Scissors, ShieldCheck, Store, MapPin, UsersRound, type LucideIcon } from "lucide-react";
import type { Permission } from "@/domain/permissions";

export const moreGroups = ["daily", "clients", "catalog", "team", "money", "salon", "account"] as const;

export const moreLinks: { href: string; group: (typeof moreGroups)[number]; key: string; icon: LucideIcon; needs?: Permission }[] = [
  { href: "/more/services", group: "catalog", key: "services", icon: Scissors, needs: "catalog.manage" },
  { href: "/more/staff", group: "team", key: "staff", icon: UsersRound, needs: "staff.manage" },
  { href: "/more/schedule", group: "team", key: "schedule", icon: CalendarClock },
  { href: "/more/branches", group: "salon", key: "branches", icon: MapPin, needs: "branch.manage" },
  { href: "/bills", group: "daily", key: "bills", icon: ReceiptText, needs: "bill.create" },
  { href: "/cash-up", group: "daily", key: "cashUp", icon: Banknote, needs: "bill.create" },
  { href: "/more/billing", group: "salon", key: "billing", icon: Printer, needs: "branch.manage" },
  { href: "/reports", group: "money", key: "reports", icon: BarChart3, needs: "reports.view" },
  { href: "/more/audit", group: "account", key: "audit", icon: History, needs: "audit.view" },
  { href: "/marketing", group: "clients", key: "marketing", icon: Megaphone, needs: "salon.manage" },
  { href: "/more/messaging", group: "salon", key: "messaging", icon: MessageSquare, needs: "salon.manage" },
  { href: "/more/subscription", group: "account", key: "subscription", icon: CreditCard, needs: "salon.manage" },
  { href: "/more/holidays", group: "salon", key: "holidays", icon: CalendarOff, needs: "branch.manage" },
  { href: "/deposits", group: "daily", key: "deposits", icon: Wallet, needs: "booking.manage" },
  { href: "/more/deposits", group: "salon", key: "depositRules", icon: Wallet, needs: "salon.manage" },
  { href: "/events", group: "daily", key: "events", icon: PartyPopper, needs: "events.manage" },
  { href: "/more/packages", group: "catalog", key: "packages", icon: Gift, needs: "catalog.manage" },
  { href: "/more/support", group: "account", key: "support", icon: LifeBuoy, needs: "reports.view" },
  { href: "/feedback", group: "clients", key: "feedback", icon: Star, needs: "feedback.view" },
  { href: "/queue", group: "daily", key: "queue", icon: ListOrdered, needs: "queue.manage" },
  { href: "/loyalty", group: "clients", key: "loyalty", icon: Ticket, needs: "bill.create" },
  { href: "/stock", group: "catalog", key: "stock", icon: Package, needs: "catalog.manage" },
  { href: "/money", group: "money", key: "money", icon: Coins, needs: "money.manage" },
  { href: "/expenses", group: "money", key: "expenses", icon: Banknote, needs: "expenses.add" },
  { href: "/more/salon", group: "salon", key: "salon", icon: Store, needs: "salon.manage" },
  { href: "/more/page", group: "salon", key: "publicPage", icon: Globe, needs: "salon.manage" },
  { href: "/more/qr", group: "salon", key: "qr", icon: QrCode, needs: "branch.manage" },
  { href: "/more/appearance", group: "account", key: "appearance", icon: Palette },
  { href: "/more/security", group: "account", key: "security", icon: ShieldCheck },
  { href: "/today?tour=1", group: "account", key: "tour", icon: Compass, needs: "today.view" },
];
