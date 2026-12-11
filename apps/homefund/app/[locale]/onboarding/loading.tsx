import { Deferred, Flex, Skeleton } from "@/components/ui";

// The three steps share one shape: the stepper, a title over its line, then the step's form.
export default function Loading() {
  return (
    <Deferred>
      <Flex direction="column" gap="5">
        <Skeleton width="100%" height="var(--space-2)" />
        <Flex direction="column" gap="2">
          <Skeleton width="70%" height="var(--font-size-8)" />
          <Skeleton width="90%" height="var(--font-size-3)" />
        </Flex>
        <Flex direction="column" gap="4">
          <Skeleton width="100%" height="var(--space-8)" />
          <Skeleton width="100%" height="var(--space-8)" />
          <Skeleton width="100%" height="var(--space-8)" />
        </Flex>
      </Flex>
    </Deferred>
  );
}
