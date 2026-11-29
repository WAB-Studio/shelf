import { z } from "zod";

// The allow-list stores `lower(btrim(email))` (RC-27); the form and the action normalise the same way.
export const signInEmailSchema = z.string().trim().toLowerCase().pipe(z.email());

export const signInCodeSchema = z.string().trim().regex(/^\d{6}$/);
