import { getTranslations } from "next-intl/server";

import { AppNav } from "@/components/screens/app-nav";
import { LocaleSwitch } from "@/components/screens/locale-switch";
import { ThemeSwitch } from "@/components/screens/theme-switch";
import { Header, HeaderTools } from "@/components/ui";

// The header every screen shares; /entrar has no sections to show yet.
export async function AppHeader({ signedIn }: { signedIn: boolean }) {
  const t = await getTranslations("common");
  return (
    <Header brand={t("brand")} href={signedIn ? "/" : "/entrar"}>
      {signedIn ? <AppNav /> : null}
      <HeaderTools>
        <ThemeSwitch />
        <LocaleSwitch />
      </HeaderTools>
    </Header>
  );
}
