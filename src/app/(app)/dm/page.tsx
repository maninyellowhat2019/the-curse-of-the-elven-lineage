import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SectionPlaceholder } from "@/components/section-placeholder";
import { requireSession } from "@/lib/auth";
import { isDm } from "@/lib/permissions";

export const metadata: Metadata = { title: "Кабинет мастера" };

export default async function DmPage() {
  const { role } = await requireSession();

  if (!isDm(role)) {
    notFound();
  }

  return (
    <SectionPlaceholder
      chapterHref="/dm"
      title="Кабинет мастера"
      description="Закрытая часть приложения. Эти материалы не попадают в общее пространство."
      planned={[
        "Бестиарий: монстры и их характеристики",
        "Карты пространства",
        "Сценарии битв",
        "Сюжетные заметки",
      ]}
    />
  );
}
