/** Opening names from the CC0 lichess chess-openings table (see scripts/build-openings.mjs). */
export interface Opening { eco: string; name: string }
export type OpeningTable = Record<string, [string, string]>;

export function openingLookup(table: OpeningTable) {
  return (fen: string): Opening | undefined => {
    const [board, turn] = fen.split(' ');
    const hit = table[`${board} ${turn}`];
    return hit && { eco: hit[0], name: hit[1] };
  };
}
