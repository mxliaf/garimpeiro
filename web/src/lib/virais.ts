export type Viral = {
  slug: string;
  nome: string;
  nome_en: string | null;
  nicho: string | null;
  termos_busca: string | null;
  descricao: string | null;
  videos: number;
  canais: number;
  views_total: number;
  views_max: number;
  ultimo_video: string | null;
  capa: string | null;
  video_top: string | null;
};

export function termos(v: Pick<Viral, "termos_busca" | "nome">): string[] {
  const lista = (v.termos_busca ?? "").split("|").map((t) => t.trim()).filter(Boolean);
  return lista.length ? lista : [v.nome];
}

export const buscaShopee = (termo: string) => `https://shopee.com.br/search?keyword=${encodeURIComponent(termo)}`;
export const buscaTikTok = (termo: string) => `https://www.tiktok.com/search?q=${encodeURIComponent(termo)}`;

