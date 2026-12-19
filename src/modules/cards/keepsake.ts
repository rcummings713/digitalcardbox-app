export const relationships = ["Family", "Friends", "Work", "Neighbours", "Other"] as const;
export type Relationship = (typeof relationships)[number];
export const keepsakeActions = ["open", "favorite", "unfavorite", "thank", "unthank"] as const;
export type KeepsakeAction = (typeof keepsakeActions)[number];
