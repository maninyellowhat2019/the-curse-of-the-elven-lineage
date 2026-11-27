import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/section-placeholder";

export const metadata: Metadata = { title: "Заметки" };

export default function NotesPage() {
  return (
    <SectionPlaceholder
      title="Заметки"
      description="Личные записи и заметки, которыми хочется поделиться с группой."
      planned={[
        "Личные заметки, видимые только автору",
        "Публикация заметки в общее пространство одним переключателем",
        "Теги и поиск",
        "История изменений",
      ]}
    />
  );
}
