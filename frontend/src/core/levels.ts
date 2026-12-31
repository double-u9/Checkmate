/** How strong the engine plays, from the easiest up. `slip` is how often it picks a lesser move. */
export const LEVELS = [
  { name: 'Pawn', skill: 0, ms: 40, slip: 0.45 }, { name: 'Knight', skill: 1, ms: 60, slip: 0.22 }, { name: 'Bishop', skill: 4, ms: 100, slip: 0.08 },
  { name: 'Rook', skill: 9, ms: 200, slip: 0 }, { name: 'Queen', skill: 14, ms: 400, slip: 0 }, { name: 'King', skill: 20, ms: 1200, slip: 0 },
];
