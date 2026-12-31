/** Finds the move that was said, in English or Arabic, among the moves that are allowed. Speech arrives as rough text, so the board helps to understand it. */
export interface Can { san: string; from: string; to: string; piece: string; captured?: string; promotion?: string }

const PIECE: Record<string, string> = {};
const put = (into: Record<string, string>, v: string, words: string) => words.split(' ').forEach((w) => { into[w] = v; });
put(PIECE, 'k', 'king ملك'); put(PIECE, 'q', 'queen وزير ملكه فرزان'); put(PIECE, 'r', 'rook rock castle قلعه رخ طابيه'); put(PIECE, 'b', 'bishop فيل'); put(PIECE, 'n', 'knight night horse حصان خيل فرس'); put(PIECE, 'p', 'pawn pond بيدق جندي عسكري');
const FILE: Record<string, string> = {};
put(FILE, 'a', 'a ay hey ايه ا'); put(FILE, 'b', 'b be bee بي ب'); put(FILE, 'c', 'c see sea سي س'); put(FILE, 'd', 'd dee دي د'); put(FILE, 'e', 'e اي ي'); put(FILE, 'f', 'f ef eff اف ف'); put(FILE, 'g', 'g gee جي ج'); put(FILE, 'h', 'h aitch age اتش اج هه ه');
const RANK: Record<string, string> = {};
put(RANK, '1', '1 one won واحد وحده'); put(RANK, '2', '2 two اثنين ثنين اثنان اتنين'); put(RANK, '3', '3 three tree ثلاثه ثلاث تلاته تلته'); put(RANK, '4', '4 four اربعه اربع'); put(RANK, '5', '5 five خمسه خمس'); put(RANK, '6', '6 six sex سته ست'); put(RANK, '7', '7 seven سبعه سبع'); put(RANK, '8', '8 eight ate ثمانيه ثمنيه ثمان تمانيه');
const TAKES = new Set('takes take captures x ياخذ اخذ ياكل اكل ضرب يضرب'.split(' '));

/** One spelling for the many ways the same letter is written. */
const plain = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ').trim();

export function heard(said: string, can: Can[]): string[] {
  const words = plain(said).replace(/([a-h])\s*([1-8])/g, ' $1$2 ').replace(/\b([kqrbnp])([a-h][1-8])/g, '$1 $2').split(/\s+/).filter(Boolean).map((w) => w.replace(/^(و?ال|لل)(?=.{2})/, ''));
  if (words.some((w) => /^(castle|castles|castling|تبييت|تبيت|بيت)$/.test(w)) && !words.some((w) => /^[a-h][1-8]$/.test(w))) {
    const long = words.some((w) => /^(long|queenside|queen|طويل|كبير)$/.test(w));
    const san = can.filter((m) => (long ? /^O-O-O/ : /^O-O(?!-)/).test(m.san)).map((m) => m.san);
    if (san.length) return san;
  }
  const pieces: { k: string; i: number }[] = [], squares: { s: string; i: number }[] = []; let from = '';
  words.forEach((w, i) => {
    if (/^[a-h][1-8]$/.test(w)) return squares.push({ s: w, i });
    if (PIECE[w]) return pieces.push({ k: PIECE[w], i });
    const next = words[i + 1], file = FILE[w];
    if (file && next && (RANK[next] ?? (next === 'to' || next === 'too' ? '2' : ''))) {
      // "e to f3" names a file and then a square, while "e to" at the end is e2.
      const other = words[i + 2]; if ((next === 'to' || next === 'too') && other && (FILE[other] || /^[a-h][1-8]$/.test(other))) { from = file; return; }
      return squares.push({ s: file + (RANK[next] ?? '2'), i });
    }
    if (file && w.length < 4 && !RANK[words[i - 1]] && (i > 0 ? PIECE[words[i - 1]] || TAKES.has(next) : TAKES.has(next))) from = file;
  });
  const target = squares[squares.length - 1], start = squares.length > 1 ? squares[0].s : '', takes = words.some((w) => TAKES.has(w));
  const before = target ? pieces.filter((p) => p.i < target.i) : pieces, piece = before[0]?.k, becomes = target ? pieces.find((p) => p.i > target.i && p.k !== 'p' && p.k !== 'k')?.k : undefined;
  if (!target && !(takes && pieces.length > 1)) return [];
  let hits = can.filter((m) => (target ? m.to === target.s : m.captured === pieces[1].k) && (!start || m.from === start) && (!piece || m.piece === piece) && (!from || m.from[0] === from) && (!takes || !!m.captured));
  if (!piece && !start && target) { const pawns = hits.filter((m) => m.piece === 'p'); if (pawns.length) hits = pawns; }
  if (hits.some((m) => m.promotion)) hits = hits.filter((m) => m.promotion === (becomes ?? 'q'));
  return [...new Set(hits.map((m) => m.san))];
}
