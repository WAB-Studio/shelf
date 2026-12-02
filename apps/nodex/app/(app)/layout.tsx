import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { AppNav } from "@/components/screens/app-nav";
import { Shell } from "@/components/ui";
import { getPerson } from "@/lib/session";

// Every screen but /entrar is the person's own (RC-27), under one dock, so navigation never moves.
export default async function AppLayout({ children }: { children: ReactNode }) {
  if ((await getPerson()) === null) redirect("/entrar");
  return <Shell dock={<AppNav />}>{children}</Shell>;
}
