/** How the games search folds text, stored in `*_folded` columns since SQLite's lower() is ASCII-only. */
export function foldForSearch(text: string): string {
  return text.toLowerCase()
}
