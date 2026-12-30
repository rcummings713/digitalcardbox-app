export const reviewFileLimit = 450_000;
export const reviewFileCount = 3;
export const reviewFileTypes = ["pdf", "docx", "txt"];

export type ReviewNote = {
  id: string;
  kind: "comment" | "changes";
  revision: number;
  text: string;
  at: string;
  author: string;
  files: { id: string; name: string; size: number }[];
};
