import { cfg, query } from "./store";
export const formats = {
  ga: /^G-[A-Z0-9]{4,24}$/,
  pixel: /^[0-9]{5,25}$/,
  gtm: /^GTM-[A-Z0-9]{4,24}$/,
  verification: /^[A-Za-z0-9_-]{10,200}$/,
};
export type Settings = Record<keyof typeof formats, string> & {
  enabled: number;
  updated: number;
};
export async function marketing() {
  const row = await query(
    "SELECT * FROM marketing WHERE id=1",
  ).first<Settings>();
  return (
    row ?? {
      ga: formats.ga.test(cfg.GA_ID) ? cfg.GA_ID : "",
      pixel: "",
      gtm: "",
      verification: "",
      enabled: 0,
      updated: 0,
    }
  );
}
