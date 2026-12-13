import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Garimpeiro",
    short_name: "Garimpeiro",
    description: "Produtos para afiliada e estúdio de conteúdo com IA",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fafafa",
    theme_color: "#ffffff",
    icons: [
      { src: "/icones/192.png", sizes: "192x192", type: "image/png" },
      { src: "/icones/512.png", sizes: "512x512", type: "image/png" },
      { src: "/icones/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Adicionar produto", url: "/produtos/novo", icons: [{ src: "/icones/192.png", sizes: "192x192" }] },
      { name: "Virais", url: "/virais", icons: [{ src: "/icones/192.png", sizes: "192x192" }] },
    ],
  };
}
