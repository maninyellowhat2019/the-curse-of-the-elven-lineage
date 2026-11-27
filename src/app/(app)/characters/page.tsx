import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/section-placeholder";

export const metadata: Metadata = { title: "Персонажи" };

export default function CharactersPage() {
  return (
    <SectionPlaceholder
      title="Персонажи"
      description="Личные персонажи игроков и общие NPC кампании."
      planned={[
        "Лист персонажа с автоподсчётом модификаторов, спасбросков и навыков",
        "До 5 персонажей на аккаунт",
        "Вкладки «Личные персонажи» и «NPC»",
        "Портреты, история персонажа и экспорт в PDF/JSON",
      ]}
    />
  );
}
