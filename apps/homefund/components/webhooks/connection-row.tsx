"use client";

import type { ReactNode } from "react";

import { Button, Dialog, Flex, PanelBlock, Text } from "@/components/ui";

/**
 * One way to connect, on one line: its name, how it stands and the one action. The
 * long setup lives in a dialog opened on demand, so the screen's first view
 * never carries a step list.
 */
export function ConnectionRow({
  id,
  name,
  status,
  warn,
  action,
  onAction,
}: {
  id: string;
  name: string;
  status: string;
  // The status needs a person's eyes (an alert channel gone silent).
  warn?: boolean;
  action: string;
  onAction: () => void;
}) {
  return (
    <PanelBlock>
      <Flex id={id} align="center" justify="between" gap="3">
        <Flex direction="column" minWidth="0">
          <Text weight="medium">{name}</Text>
          <Text size="2" color={warn ? "orange" : "gray"}>
            {status}
          </Text>
        </Flex>
        <Button type="button" variant="soft" onClick={onAction}>
          {action}
        </Button>
      </Flex>
    </PanelBlock>
  );
}

// The setup of one connection, opened from its row.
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
