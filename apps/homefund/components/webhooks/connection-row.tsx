"use client";

import type { ReactNode } from "react";

import { Badge, Button, Card, Dialog, Disc, Flex, Text } from "@/components/ui";

/**
 * One way to connect, as a card: its mark, what it does, whether it is on and the one
 * action. The long setup lives in a dialog opened on demand, so the screen's first view
 * never carries a step list.
 */
export function ConnectionCard({
  id,
  icon,
  name,
  description,
  connected,
  stateLabel,
  detail,
  action,
  onAction,
}: {
  id: string;
  icon: ReactNode;
  name: string;
  description: string;
  connected: boolean;
  // The state in words beside its colour, never the colour alone.
  stateLabel: string;
  detail: string | null;
  action: string;
  onAction: () => void;
}) {
  return (
    <Card id={id} size="2">
      <Flex direction="column" gap="3" height="100%">
        <Flex align="center" justify="between" gap="3">
          <Disc size={40} radius={3} surface="var(--accent-a3)" ink="var(--accent-11)">
            {icon}
          </Disc>
          {/* Only a connection that is on says so: «Sin conectar» would repeat the button. */}
          {connected && (
            <Badge color="green" variant="soft" radius="full">
              {stateLabel}
            </Badge>
          )}
        </Flex>
        <Flex direction="column" gap="1" flexGrow="1">
          <Text size="4" weight="medium">
            {name}
          </Text>
          <Text size="2" color="gray">
            {description}
          </Text>
        </Flex>
        <Flex align="center" justify="between" gap="3" wrap="wrap">
          <Text size="2" color="gray">
            {detail}
          </Text>
          <Button type="button" variant={connected ? "soft" : "solid"} onClick={onAction}>
            {action}
          </Button>
        </Flex>
      </Flex>
    </Card>
  );
}

// The setup of one connection, opened from its card.
export function SetupDialog({
  title,
  closeLabel,
  onClose,
  children,
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Content maxWidth="560px">
        <Flex direction="column" gap="3">
          <Dialog.Title>{title}</Dialog.Title>
          {children}
          <Flex justify="end">
            <Dialog.Close>
              <Button type="button" variant="soft" color="gray">
                {closeLabel}
              </Button>
            </Dialog.Close>
          </Flex>
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}
