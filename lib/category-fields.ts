export const CATEGORY_NAME_MAX_LENGTH = 150;
export const CATEGORY_SLUG_MAX_LENGTH = 180;
export const CATEGORY_SLUG_PATTERN = "[a-z0-9]+(?:-[a-z0-9]+)*";

export function isValidCategoryId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

export function suggestCategorySlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-/, "")
    .slice(0, CATEGORY_SLUG_MAX_LENGTH)
    .replace(/-$/, "");
}
