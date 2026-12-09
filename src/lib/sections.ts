import { BookOpen, Calendar, Globe, Home, Package, Shield, User, type LucideIcon } from "lucide-react";

export type Section = {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
  dmOnly?: boolean;
  inMobileNav?: boolean;
  status: "ready" | "soon";
};

export const APP_NAME = "Хроники стола";
export const APP_TAGLINE = "Кабинет вашей кампании";

export const SECTIONS: Section[] = [
  {
    href: "/characters",
    label: "Персонажи",
    description: "Личные персонажи игроков и общие NPC кампании",
    icon: User,
    inMobileNav: true,
    status: "ready",
  },
  {
    href: "/items",
    label: "Предметы",
    description: "Свойства, редкость и описания игровых предметов",
    icon: Package,
    inMobileNav: true,
    status: "ready",
  },
  {
    href: "/world",
    label: "Мир",
    description: "Расы, государства, боги, история и бестиарий кампании",
    icon: Globe,
    inMobileNav: true,
    status: "ready",
  },
  {
    href: "/notes",
    label: "Заметки",
    description: "Личные записи и заметки, открытые для группы",
    icon: BookOpen,
    inMobileNav: true,
    status: "ready",
  },
  {
    href: "/calendar",
    label: "Календарь",
    description: "Даты игр, итоги прошедших встреч и запросы между участниками",
    icon: Calendar,
    inMobileNav: true,
    status: "ready",
  },
  {
    href: "/dm",
    label: "Кабинет мастера",
    description: "Монстры, карты, сценарии битв и сюжетные заметки",
    icon: Shield,
    dmOnly: true,
    status: "soon",
  },
];

export const MOBILE_NAV = [
  { href: "/", label: "Главная", icon: Home },
  ...SECTIONS.filter((section) => section.inMobileNav).map((section) => ({
    href: section.href,
    label: section.label,
    icon: section.icon,
  })),
];
