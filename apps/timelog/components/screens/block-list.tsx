import { getTranslations } from "next-intl/server";

import { BarRows, type BarRow } from "@/components/screens/app-rows";
import { Section } from "@/components/ui";
import { classOfBlock, type Block } from "@/lib/blocks";
import { sum } from "@/lib/totals";
import type { calendarWords } from "@/lib/words";

type Words = Awaited<ReturnType<typeof calendarWords>>;

// The meetings and study sessions Nexus logged (RT-38), each in its class's colour, in the order they started.
// `withDay` names the day too, for «Semana».
export async function BlockList({ blocks, words, withDay }: { blocks: Block[]; words: Words; withDay?: boolean }) {
  if (blocks.length === 0) return null;
  const t = await getTranslations("time.blocks");
  const row = (block: Block): BarRow => {
    const when = withDay ? `${words.weekdayShort(block.day)} ${words.dayOfMonth(block.day)}, ${words.clock(block.startedAt)}` : words.clock(block.startedAt);
    return {
      key: block.id,
      name: block.title,
      tone: classOfBlock(block),
      figure: words.duration(block.seconds),
      seconds: block.seconds,
      note: t(block.kind, { when }),
      label: t("bar", { title: block.title, duration: words.duration(block.seconds) }),
    };
  };
  return (
    <Section panel title={t("title")} figure={words.duration(sum(blocks))}>
      <BarRows rows={blocks.map(row)} />
    </Section>
  );
}
