import type { ReactNode } from "react";
import { Box, Flex, Text } from "@radix-ui/themes";

// Matches the dashboard's empty state so no screen invents its own.
// `filtered` is the same stack without the page-filling growth, for a list that is
// not a `DataTable`. Inside a `DataTable`'s `empty` pass no variant: the table's
// frame spaces it (RF-23, RF-125).
export function EmptyState({
  icon,
  title,
  description,
  action,
  variant = "first",
  align = "center",
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  variant?: "first" | "filtered";
  // `start` sets the stack on its screen's own left edge, under a title that sits there.
  align?: "center" | "start";
}) {
  return (
    <Flex
      direction="column"
      flexGrow="1"
      align={align === "start" ? "start" : "center"}
      justify={align === "start" ? "start" : "center"}
      gap="2"
      py={variant === "filtered" ? "7" : undefined}
      // Inside the table's frame the stack keeps its own height; only the
      // first-run state stretches to fill the content pane.
      style={variant === "filtered" ? { flexGrow: 0 } : undefined}
    >
      {icon && (
        <Flex
          align="center"
          justify="center"
          mb="2"
          style={{
            width: 96,
            height: 96,
            borderRadius: "9999px",
            background: "var(--gray-a3)",
            color: "var(--gray-9)",
          }}
        >
          {icon}
        </Flex>
      )}
      <Text size="4" weight="medium" align={align === "start" ? "left" : "center"}>
        {title}
      </Text>
      {description && (
        <Box maxWidth="65ch">
          <Text color="gray" align={align === "start" ? "left" : "center"}>
            {description}
          </Text>
        </Box>
      )}
      {action}
    </Flex>
  );
}
