import { Deferred, Flex, Skeleton } from "@/components/ui";

// The consent's column: the mark, the question, the list of what the client may do and the two answers.
export default function Loading() {
  return (
    <Deferred>
      <Flex direction="column" flexGrow="1" align="center" justify="center" p="4">
        <Flex direction="column" gap="4" width="100%" maxWidth="28rem">
          <Skeleton width="56px" height="56px" />
          <Skeleton width="80%" height="var(--font-size-8)" />
          <Skeleton width="100%" height="var(--font-size-3)" />
          <Skeleton width="100%" height="16rem" />
          <Skeleton width="100%" height="var(--space-7)" />
          <Skeleton width="100%" height="var(--space-7)" />
        </Flex>
      </Flex>
    </Deferred>
  );
}
