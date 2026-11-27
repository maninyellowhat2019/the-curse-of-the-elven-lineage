import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/section-placeholder";

export const metadata: Metadata = { title: "Мир" };

export default function WorldPage() {
  return (
    <SectionPlaceholder
      title="Мир"
      description="Устройство мира: государства, расы, локации, боги и история."
      planned={[
        "Разделы по государствам, расам и локациям",
        "Вложенная структура записей (дерево разделов)",
        "Тексты с форматированием и изображениями",
        "Связи между записями и общий поиск",
      ]}
    />
  );
}
