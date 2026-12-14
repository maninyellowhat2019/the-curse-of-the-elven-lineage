import { BookOpen, Calendar, Globe, Home, Package, Shield, User, type LucideIcon } from "lucide-react";

export type FolioMarkKind = "star" | "diamond" | "compass" | "quill" | "moon" | "shield";

export type Section = {
  href: string;
  label: string;
  chapter: string;
  ornament: FolioMarkKind;
  description: string;
  icon: LucideIcon;
  dmOnly?: boolean;
  inMobileNav?: boolean;
  status: "ready" | "soon";
};

export const APP_NAME = "Проклятье рода эльфийского";

export const SECTIONS: Section[] = [
  {
    href: "/characters",
    chapter: "I",
    ornament: "star",
    label: "Персонажи",
    description: "Личные персонажи игроков и общие NPC кампании",
    icon: User,
    inMobileNav: true,
    status: "ready",
  },
  {
    href: "/items",
    chapter: "II",
    ornament: "diamond",
    label: "Предметы",
    description: "Свойства, редкость и описания игровых предметов",
    icon: Package,
    inMobileNav: true,
    status: "ready",
  },
  {
    href: "/world",
    chapter: "III",
    ornament: "compass",
    label: "Мир",
    description: "Расы, государства, боги, история и бестиарий кампании",
    icon: Globe,
    inMobileNav: true,
    status: "ready",
  },
  {
    href: "/notes",
    chapter: "IV",
    ornament: "quill",
    label: "Заметки",
    description: "Личные записи и заметки, открытые для группы",
    icon: BookOpen,
    inMobileNav: true,
    status: "ready",
  },
  {
    href: "/calendar",
    chapter: "V",
    ornament: "moon",
    label: "Календарь",
    description: "Даты игр, итоги прошедших встреч и запросы между участниками",
    icon: Calendar,
    inMobileNav: false,
    status: "ready",
  },
  {
    href: "/dm",
    chapter: "VI",
    ornament: "shield",
    label: "Кабинет мастера",
    description: "Монстры, карты, сценарии битв и сюжетные заметки",
    icon: Shield,
    dmOnly: true,
    status: "soon",
  },
];

export const MOBILE_NAV = [
  { href: "/", label: "Главная", icon: Home, ornament: null },
  ...SECTIONS.filter((section) => section.inMobileNav).map((section) => ({
    href: section.href,
    label: section.label,
    icon: section.icon,
    ornament: section.ornament,
  })),
];
