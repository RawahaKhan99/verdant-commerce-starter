import { saveCategory } from "./save-category";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return saveCategory(request);
}
