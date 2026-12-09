import "server-only";

import nodemailer from "nodemailer";

import { env } from "@/lib/env";

import type { SendMail } from "./alert";

// Gmail over SMTP, the account HomeFund's own mail uses. Null when the account is not configured.
export function revealSender(): SendMail | null {
  const user = env.SMTP_USER;
  const pass = env.SMTP_PASS;
  if (!user || !pass) return null;
  const transport = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
  return async (mail) => {
    await transport.sendMail({ from: { name: "Nodex", address: user }, ...mail });
  };
}
