import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/section-placeholder";

export const metadata: Metadata = { title: "Календарь" };

export default function CalendarPage() {
  return (
    <SectionPlaceholder
      title="Календарь игр"
      description="Даты встреч, итоги прошедших игр и запросы мастеру."
      planned={[
        "Создание даты игры и отметка участия",
        "Сюжет прошедшей игры",
        "Запросы мастеру и статус ответа",
        "Напоминания о ближайшей игре",
      ]}
    />
  );
}
