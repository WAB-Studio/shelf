import "server-only";

import { cookies } from "next/headers";

import { PRIVACY_COOKIE } from "@/lib/privacy";

// The «hide amounts» choice as the request carries it, so the server draws the mask itself (RF-174).
export async function readHiddenCookie(): Promise<boolean> {
  return (await cookies()).get(PRIVACY_COOKIE)?.value === "1";
}
