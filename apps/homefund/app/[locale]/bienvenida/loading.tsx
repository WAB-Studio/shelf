import { Deferred, Flex, Skeleton } from "@/components/ui";

// The welcome's own column: the disc, the title, its line and the way in.
export default function Loading() {
  return (
    <Deferred>
      <Flex
        direction="column"
        align="center"
        justify="center"
        flexGrow="1"
        gap="4"
        p="6"
        width="100%"
        maxWidth={{ initial: "100%", md: "35rem" }}
        mx={{ md: "auto" }}
      >
        <Skeleton width="96px" height="96px" />
        <Skeleton width="70%" height="var(--font-size-8)" />
        <Skeleton width="85%" height="var(--font-size-3)" />
        <Skeleton width="8rem" height="var(--space-7)" />
      </Flex>
    </Deferred>
  );
}
