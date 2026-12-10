import Image from "next/image";

// The app's logo tile: the ant on its lime square. Sized from one prop so the
// login screen and any header share the same mark; decorative, the app's name
// always sits beside it or in the page title.
export function AppMark({ size = 60 }: { size?: number }) {
  return (
    <Image
      src="/brand/homefund.svg"
      alt=""
      width={size}
      height={size}
      unoptimized
      priority
      style={{ display: "block", flexShrink: 0, borderRadius: size * 0.22 }}
    />
  );
}
