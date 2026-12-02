/** Entfernt Akzente und Tilden (á -> a, ñ -> n, ç -> c, ã -> a). */
export function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}
