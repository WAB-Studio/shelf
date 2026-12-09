import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { TopicHints } from "@/components/screens/topic-hints";
import { ButtonLink, DiffView, EmptyState, FeedCard, FeedExcerpt, FeedSection, FolderChip, Notice, Page, PageHeader, Row, Text, WikiLink } from "@/components/ui";
import { agoUnit } from "@/lib/notes/ago";
import { bogotaNow } from "@/lib/notes/diary";
import { readChanges, readReview, type Change } from "@/lib/notes/review-queries";
import { reviewKey, type ReviewItem } from "@/lib/notes/review";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("changes") };
}

// The most changed lines an entry shows; «Ver todo» opens the rest in the history.
const SHOWN = 12;

// RC-61, RC-60: what Claude wrote lately, day by day, under what asks for a look.
export default async function ChangesPage() {
  const [nav, t, tReview, tNotes, format, changes, review] = await Promise.all([
    getTranslations("nav"),
    getTranslations("changes"),
    getTranslations("review"),
    getTranslations("notes"),
    getFormatter(),
    readChanges(),
    readReview(),
  ]);

  const now = new Date();
  const today = bogotaNow(now).date;
  const yesterday = bogotaNow(new Date(now.getTime() - 86_400_000)).date;
  // Noon keeps the day the same in every zone the server may run in.
  const label = (day: string) =>
    day === today ? t("today") : day === yesterday ? t("yesterday") : format.dateTime(new Date(`${day}T12:00:00-05:00`), { weekday: "long", day: "numeric", month: "long", timeZone: "America/Bogota" });
  const days = new Map<string, Change[]>();
  for (const change of changes) {
    const day = bogotaNow(change.savedAt).date;
    days.set(day, [...(days.get(day) ?? []), change]);
  }

  const item = (entry: ReviewItem) => {
    const link = (id: string, title: string, before?: string) => ({ href: `/notas/${id}`, label: title, before });
    switch (entry.kind) {
      case "hint":
        return <TopicHints key={reviewKey(entry)} noteId={entry.noteId} about={entry.title} hints={[{ id: entry.otherId, title: entry.otherTitle }]} />;
      case "stale":
        return <Notice key={reviewKey(entry)} text={tReview("stale", { lines: entry.lines, since: entry.since })} links={[link(entry.noteId, entry.title)]} />;
      case "replaced":
        return (
          <Notice
            key={reviewKey(entry)}
            text=""
            links={[link(entry.noteId, entry.title), link(entry.replacedId, entry.replacedTitle, tReview("replacedLinks")), link(entry.byId, entry.byTitle, tReview("replacedBy"))]}
          />
        );
      case "pending":
        return (
          <Notice key={reviewKey(entry)} text={tReview("pending")} links={[link(entry.noteId, entry.title)]}>
            <Text>{tReview("pendingHelp", { count: entry.targets.length })}</Text>
            <Row>
              {entry.targets.map((target) => (
                <WikiLink key={target} pending href={`/notas/nueva?${new URLSearchParams({ titulo: target, ...(entry.folder ? { folder: entry.folder } : {}) })}`}>
                  {tReview("pendingCreate", { title: target })}
                </WikiLink>
              ))}
            </Row>
          </Notice>
        );
    }
  };

  return (
    <Page>
      <PageHeader title={nav("changes")} meta={t("intro")} />
      {review.length > 0 ? <FeedSection title={tReview("title")}>{review.map(item)}</FeedSection> : null}
      {changes.length === 0 ? (
        <EmptyState>
          <Text>{t("empty")}</Text>
        </EmptyState>
      ) : (
        [...days].map(([day, entries]) => (
          <FeedSection key={day} title={label(day)}>
            {entries.map((change) => (
              <FeedCard
                key={`${change.noteId}:${change.version}`}
                href={`/notas/${change.noteId}`}
                title={change.title}
                chip={<FolderChip folder={change.folder}>{change.folder || tNotes("noFolder")}</FolderChip>}
                meta={t(change.created ? "created" : "edited", { when: format.relativeTime(change.savedAt, { now, unit: agoUnit(change.savedAt, now) }) })}
              >
                {change.created ? (
                  change.opening ? <FeedExcerpt>{change.opening}</FeedExcerpt> : null
                ) : change.diff.length === 0 ? (
                  <Text>{t("noText")}</Text>
                ) : (
                  <DiffView label={t("diff")} lines={change.diff.slice(0, SHOWN)} />
                )}
                {!change.created && change.diff.length > SHOWN ? (
                  <div>
                    <ButtonLink href={`/notas/${change.noteId}/historial?v=${change.version}`}>{t("seeAll")}</ButtonLink>
                  </div>
                ) : null}
              </FeedCard>
            ))}
          </FeedSection>
        ))
      )}
    </Page>
  );
}
