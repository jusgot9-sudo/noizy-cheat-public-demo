export function lkr(value: number | string | null | undefined): string {
  const n = Math.max(0, Math.round(Number(value) || 0));
  return `Rs. ${n.toLocaleString("en-LK")}`;
}

export function digits(value: string | null | undefined): string {
  return String(value || "").replace(/\D/g, "");
}

export function waLink(number: string | null | undefined, message: string): string {
  return `https://wa.me/${digits(number)}?text=${encodeURIComponent(message)}`;
}

export function tgLink(user: string | null | undefined): string {
  return `https://t.me/${String(user || "").replace(/^@/, "")}`;
}

export function prettyPhone(value: string | null | undefined): string {
  const d = digits(value);
  const local = d.startsWith("94") ? `0${d.slice(2)}` : d;
  return local.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3");
}

export function safeSrc(value: string | null | undefined): string {
  const v = String(value || "");
  if (v.startsWith("/manus-storage/")) {
    const lower = v.toLowerCase();
    const legacyAssetMap: Array<[string, string]> = [
      ["noizy-logo", "/assets/noizy-logo.jpg"],
      ["x-reg", "/assets/products/x-reg.jpg"],
      ["vyrtx", "/assets/products/drip-wire.jpg"],
      ["drip-wire", "/assets/products/drip-wire.jpg"],
      ["phantom", "/assets/products/phantom.jpg"],
      ["razzx", "/assets/products/razzx-mod.jpg"],
      ["aimhacm", "/assets/products/aimhacm.jpg"],
      ["migul", "/assets/products/aimhacm.jpg"],
      ["fluorite", "/assets/products/fluorite-magic.jpg"],
      ["legend", "/assets/products/legend-wire.jpg"],
      ["likes", "/assets/products/fluorite-magic.jpg"],
      ["guild", "/assets/products/legend-wire.jpg"],
      ["esign", "/assets/products/esign-gbox.jpg"],
      ["airlift", "/assets/products/esign-gbox.jpg"],
    ];
    const mapped = legacyAssetMap.find(([needle]) => lower.includes(needle));
    if (mapped) return mapped[1];
  }
  if (/^\/(assets|manus-storage|api\/img|img)\/[\w./-]+$/.test(v)) return v;
  if (/^https:\/\/[^\s"'<>]+$/.test(v)) return v;
  return "";
}

export function slugify(value: string): string {
  return (
    String(value || "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "panel"
  );
}

export function timeAgo(iso: string): string {
  const date = new Date(iso);
  const diff = Date.now() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString("en-LK", { day: "numeric", month: "short" });
}

export function orderMessage(storeName: string, productName: string, packageLabel: string, price: number): string {
  return `Hello ${storeName}, I want ${productName}. Option: ${packageLabel}. Price: ${lkr(price)}.`;
}
