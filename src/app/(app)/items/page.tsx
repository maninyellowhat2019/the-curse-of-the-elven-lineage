import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/section-placeholder";

export const metadata: Metadata = { title: "Предметы" };

export default function ItemsPage() {
  return (
    <SectionPlaceholder
      title="Предметы"
      description="Общий справочник игровых предметов: свойства, редкость, описание."
      planned={[
        "Карточка предмета: тип, редкость, свойства, вес и цена",
        "Изображения и отметка «найдено в игре»",
        "Поиск и фильтры по типу и редкости",
        "Связи с персонажами и заметками",
      ]}
    />
  );
}
