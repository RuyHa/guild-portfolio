export type TitleColor = "gold" | "mint" | "rose" | "sky" | "violet";
export type MemberTitle = { text: string; color: TitleColor };
export type Statue = {
  style: "hero" | "trophy" | "star";
  material: "gold" | "bronze" | "stone";
  label: string;
  honoreeId: string | null;
};
export type IslandDecor = {
  version: number;
  prisoners: string[];
  statue: Statue;
  titles: Record<string, MemberTitle>;
};
export const defaultDecor: IslandDecor = {
  version: 0,
  prisoners: [],
  statue: {
    style: "hero",
    material: "gold",
    label: "연합의 수호자",
    honoreeId: null,
  },
  titles: {},
};
export const titleColors: Record<TitleColor, string> = {
  gold: "#846418",
  mint: "#286953",
  rose: "#9d4d69",
  sky: "#326b97",
  violet: "#7856a5",
};
