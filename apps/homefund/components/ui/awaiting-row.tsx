import type { ReactNode } from "react";
import { Flex } from "@radix-ui/themes";

import styles from "./awaiting-row.module.css";

/**
 * A movement waiting for its other account: what it is, its amount, the field that
 * names the account and the action that completes it. One card row from the laptop
 * up, stacked on a phone.
 */
export function AwaitingRow({
  lead,
  amount,
  field,
  action,
}: {
  lead: ReactNode;
  amount: ReactNode;
  field: ReactNode;
  action: ReactNode;
}) {
  return (
    <div className={styles.row}>
      <Flex direction="column" gap="1" className={styles.center}>
        {lead}
      </Flex>
      <Flex justify="end" className={styles.center}>
        {amount}
      </Flex>
      {field}
      <Flex justify="end">{action}</Flex>
    </div>
  );
}
