import { Coins, Gift, PartyPopper, Wallet, CalendarOff, CreditCard, BarChart3, History, Megaphone, MessageSquare, Banknote, Printer, ReceiptText, Globe, CalendarClock, Palette, QrCode, Scissors, ShieldCheck, Store, MapPin, UsersRound, type LucideIcon } from "lucide-react";
import type { Permission } from "@/domain/permissions";

export const moreLinks: { href: string; key: string; icon: LucideIcon; needs?: Permission }[] = [
  { href: "/more/services", key: "services", icon: Scissors, needs: "catalog.manage" },
  { href: "/more/staff", key: "staff", icon: UsersRound, needs: "staff.manage" },
  { href: "/more/schedule", key: "schedule", icon: CalendarClock },
  { href: "/more/branches", key: "branches", icon: MapPin, needs: "branch.manage" },
  { href: "/bills", key: "bills", icon: ReceiptText, needs: "bill.create" },
  { href: "/cash-up", key: "cashUp", icon: Banknote, needs: "bill.create" },
  { href: "/more/billing", key: "billing", icon: Printer, needs: "branch.manage" },
  { href: "/reports", key: "reports", icon: BarChart3, needs: "reports.view" },
  { href: "/more/audit", key: "audit", icon: History, needs: "audit.view" },
  { href: "/marketing", key: "marketing", icon: Megaphone, needs: "salon.manage" },
  { href: "/more/messaging", key: "messaging", icon: MessageSquare, needs: "salon.manage" },
  { href: "/more/subscription", key: "subscription", icon: CreditCard, needs: "salon.manage" },
  { href: "/more/holidays", key: "holidays", icon: CalendarOff, needs: "branch.manage" },
  { href: "/deposits", key: "deposits", icon: Wallet, needs: "booking.manage" },
  { href: "/more/deposits", key: "depositRules", icon: Wallet, needs: "salon.manage" },
  { href: "/events", key: "events", icon: PartyPopper, needs: "events.manage" },
  { href: "/more/packages", key: "packages", icon: Gift, needs: "catalog.manage" },
  { href: "/money", key: "money", icon: Coins, needs: "money.manage" },
  { href: "/expenses", key: "expenses", icon: Banknote, needs: "expenses.add" },
  { href: "/more/salon", key: "salon", icon: Store, needs: "salon.manage" },
  { href: "/more/page", key: "publicPage", icon: Globe, needs: "salon.manage" },
  { href: "/more/qr", key: "qr", icon: QrCode, needs: "branch.manage" },
  { href: "/more/appearance", key: "appearance", icon: Palette },
  { href: "/more/security", key: "security", icon: ShieldCheck },
];
