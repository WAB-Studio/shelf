// Three wheat bars on grey (the Nexus reskin), drawn for ImageResponse, which takes inline styles alone.
// `app/icon.svg` is the rooster, the app's logo in the header.
export function BrandMark({ size, radius }: { size: number; radius: number }) {
  const bar = (height: number) => ({ width: size * 0.16, height: size * height, borderRadius: size * 0.03, background: "#e3c590" });
  return (
    <div style={{ width: size, height: size, display: "flex", alignItems: "flex-end", justifyContent: "center", gap: size * 0.06, padding: size * 0.19, borderRadius: radius, background: "#1f1e1b" }}>
      <div style={bar(0.34)} />
      <div style={bar(0.62)} />
      <div style={bar(0.46)} />
    </div>
  );
}

// The share card: the mark beside the name, on the ground.
export function BrandCard() {
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 56, background: "#161513", color: "#eceae5" }}>
      <BrandMark size={280} radius={64} />
      <div style={{ display: "flex", fontSize: 150, fontWeight: 700, letterSpacing: -4 }}>TimeLog</div>
    </div>
  );
}
