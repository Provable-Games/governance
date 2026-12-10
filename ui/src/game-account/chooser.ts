import { GAME_ACCOUNT_CONNECTOR_ID } from "./config";

/**
 * death-mountain-client's wallet chooser order: the Game Account first, then Controller, then
 * Ready (formerly Argent X) and Braavos, then anything else in registration order.
 */
function rank(id: string): number {
  const lower = id.toLowerCase();
  if (id === GAME_ACCOUNT_CONNECTOR_ID) return 0;
  if (lower === "controller") return 1;
  if (lower.includes("argent")) return 2;
  if (lower.includes("braavos")) return 3;
  return 4;
}

export function chooserOrder<T extends { id: string }>(connectors: readonly T[]): T[] {
  // Array.prototype.sort is stable, so equal ranks keep registration order.
  return [...connectors].sort((a, b) => rank(a.id) - rank(b.id));
}
