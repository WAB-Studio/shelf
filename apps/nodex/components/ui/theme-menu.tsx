"use client";

import { DropdownMenu, IconButton } from "@radix-ui/themes";
import { Monitor, Moon, Sun } from "lucide-react";

import { isTheme, THEMES, type Theme } from "@/lib/theme";
import styles from "./ui.module.css";

const ICONS = { system: Monitor, light: Sun, dark: Moon };

// The theme's choices behind one icon, the chosen one's. `phone` shows it only under 700, where the bar has no room.
export function ThemeMenu({ label, names, value, onChange, phone }: { label: string; names: Record<Theme, string>; value: Theme; onChange: (value: Theme) => void; phone?: boolean }) {
  const Icon = ICONS[value];
  return (
    <span className={phone ? styles.phoneOnly : undefined}>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger>
          <IconButton variant="ghost" aria-label={label} title={label}>
            <Icon size={18} />
          </IconButton>
        </DropdownMenu.Trigger>
        <DropdownMenu.Content align="end">
          <DropdownMenu.RadioGroup value={value} onValueChange={(next) => isTheme(next) && onChange(next)}>
            {THEMES.map((theme) => (
              <DropdownMenu.RadioItem key={theme} value={theme}>
                {names[theme]}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Root>
    </span>
  );
}
