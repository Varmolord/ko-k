import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  const icon = (size: number, purpose: "any" | "maskable") => ({ src: `/icons/${purpose}-${size}.png`, sizes: `${size}x${size}`, type: "image/png", purpose });
  return {
    id: "/", name: "Košík", short_name: "Košík", description: "Chytré nákupy: seznam, porovnání, karty a slevy", lang: "cs",
    start_url: "/", scope: "/", display: "standalone", background_color: "#e8eff1", theme_color: "#e8eff1", categories: ["shopping", "food", "lifestyle"],
    icons: [icon(192, "any"), icon(512, "any"), icon(192, "maskable"), icon(512, "maskable")],
    shortcuts: [
      { name: "Nákupní seznam", url: "/seznam" },
      { name: "Karty", url: "/penezenka" },
      { name: "Porovnat", url: "/porovnavac" },
    ],
    // Android: "Sdílet" u produktu v prohlížeči nebo aplikaci obchodu otevře porovnávač.
    share_target: { action: "/porovnavac", method: "GET", params: { title: "title", text: "text", url: "url" } },
  };
}
