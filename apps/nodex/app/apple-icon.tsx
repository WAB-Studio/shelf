import { readFile } from "node:fs/promises";
import path from "node:path";

import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// The iPhone draws its own rounded corners, so the browser icon's are cut off by filling the square.
export default async function AppleIcon() {
  const svg = (await readFile(path.join(process.cwd(), "app/icon.svg"), "utf8")).replace('rx="115"', 'rx="0"');
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  return new ImageResponse(<img src={src} width={180} height={180} alt="" />, size);
}
