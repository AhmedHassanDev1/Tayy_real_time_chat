export default function manifest() {
  return {
    name: "Tayy", short_name: "Tayy", description: "Fast, private-feeling messaging for people and groups.",
    start_url: "/chat", display: "standalone", background_color: "#09090a", theme_color: "#09090a",
    icons: [{ src: "/icon.png", sizes: "256x256", type: "image/png" }, { src: "/tayy-mark.png", sizes: "512x512", type: "image/png", purpose: "any" }]
  }
}
