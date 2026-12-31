/** The words of chess, each shown by moves on the board. */
export interface Term { id: string; name: string; what: string; fen: string; moves: string; mark?: string[] }
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const TERMS: { name: string; terms: Term[] }[] = [
  { name: 'The rules', terms: [
    { id: 'check', name: 'Check', what: 'The king is attacked. The next move has to end the attack.', fen: '4k3/8/8/8/8/8/8/R3K3 w Q - 0 1', moves: 'Ra8+ Kd7', mark: ['e8'] },
    { id: 'checkmate', name: 'Checkmate', what: 'The king is attacked and no move can save it. The game is over.', fen: 'k7/8/1K6/8/8/8/8/7R w - - 0 1', moves: 'Rh8#', mark: ['a8'] },
    { id: 'stalemate', name: 'Stalemate', what: 'It is your turn, you are not in check, and you have no move at all. The game is a draw.', fen: 'k7/8/2K5/8/8/8/1Q6/8 w - - 0 1', moves: 'Qb6', mark: ['a8'] },
    { id: 'castling', name: 'Castling', what: 'The king steps two squares to the side and the rook jumps over it. Neither may have moved before.', fen: 'r3k2r/pppq1ppp/8/8/8/8/PPPQ1PPP/R3K2R w KQkq - 0 1', moves: 'O-O O-O-O' },
    { id: 'en-passant', name: 'En passant', what: 'A pawn that has just gone two squares can be taken as if it had gone one. Only at once.', fen: '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', moves: 'd5 exd6', mark: ['d6'] },
    { id: 'promotion', name: 'Promotion', what: 'A pawn that reaches the far side becomes a queen, a rook, a bishop or a knight.', fen: '8/P5k1/8/8/8/8/6K1/8 w - - 0 1', moves: 'a8=Q' },
  ] },
  { name: 'Tactics', terms: [
    { id: 'fork', name: 'Fork', what: 'One piece attacks two others at the same time. Only one can run.', fen: 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', moves: 'Nc7+ Kd7 Nxa8', mark: ['a8', 'e8'] },
    { id: 'pin', name: 'Pin', what: 'A piece cannot move, because something more valuable stands behind it.', fen: '4k3/3n4/8/8/8/8/8/4KB2 w - - 0 1', moves: 'Bb5', mark: ['d7', 'e8'] },
    { id: 'skewer', name: 'Skewer', what: 'A pin the other way round. The valuable piece stands in front and has to step aside.', fen: 'r7/8/8/3k4/8/8/8/4KB2 w - - 0 1', moves: 'Bg2+ Kd6 Bxa8', mark: ['a8', 'd5'] },
    { id: 'discovered', name: 'Discovered attack', what: 'One piece steps away and opens the line of another behind it.', fen: '3q2k1/8/8/8/8/3B4/8/3R2K1 w - - 0 1', moves: 'Bh7+ Kxh7 Rxd8', mark: ['d8'] },
    { id: 'double-check', name: 'Double check', what: 'Two pieces give check at once. Only a king move helps.', fen: '3qk3/5p2/8/8/4N3/8/8/4R1K1 w - - 0 1', moves: 'Nf6+ Kf8', mark: ['e8'] },
    { id: 'sacrifice', name: 'Sacrifice', what: 'You give a piece away because you get something bigger back. Here it is mate.', fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 1', moves: 'Qb8+ Nxb8 Rd8#', mark: ['b8'] },
    { id: 'underpromotion', name: 'Underpromotion', what: 'Sometimes a knight is worth more than a queen.', fen: '8/3q1P1k/8/8/8/8/8/6K1 w - - 0 1', moves: 'f8=N+ Kg8 Nxd7', mark: ['d7', 'h7'] },
    { id: 'perpetual', name: 'Perpetual check', what: 'Check after check without an end. It saves a draw in a lost position.', fen: '6k1/6p1/8/7Q/8/8/rr6/7K w - - 0 1', moves: 'Qe8+ Kh7 Qh5+ Kg8 Qe8+' },
  ] },
  { name: 'Mates with a name', terms: [
    { id: 'back-rank', name: 'Back rank mate', what: 'The king is locked in by its own pawns.', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', moves: 'Rd8#', mark: ['f7', 'g7', 'h7'] },
    { id: 'smothered', name: 'Smothered mate', what: 'A knight gives mate to a king that its own pieces have walled in.', fen: '5r1k/6pp/7N/8/2Q5/8/8/6K1 w - - 0 1', moves: 'Qg8+ Rxg8 Nf7#', mark: ['h8'] },
    { id: 'scholar', name: 'Scholar’s mate', what: 'Mate on move four, against someone who does not look at f7.', fen: START_FEN, moves: 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#', mark: ['f7'] },
    { id: 'fool', name: 'Fool’s mate', what: 'The fastest mate there is. It takes two moves.', fen: START_FEN, moves: 'f3 e5 g4 Qh4#', mark: ['e1'] },
  ] },
  { name: 'Plans', terms: [
    { id: 'gambit', name: 'Gambit', what: 'A pawn given in the opening for quick development or an attack.', fen: START_FEN, moves: 'e4 e5 f4', mark: ['f4'] },
    { id: 'fianchetto', name: 'Fianchetto', what: 'The bishop goes to the long diagonal beside its king.', fen: START_FEN, moves: 'g3 d5 Bg2', mark: ['g2'] },
    { id: 'outpost', name: 'Outpost', what: 'A square deep in the other camp that no enemy pawn can attack.', fen: '6k1/pp4pp/4p3/3p4/3P1P2/5N2/6PP/6K1 w - - 0 1', moves: 'Ne5', mark: ['e5'] },
    { id: 'open-file', name: 'The open file', what: 'A file without pawns. Rooks belong there.', fen: 'r5k1/pp3ppp/8/8/8/8/PP3PPP/R5K1 w - - 0 1', moves: 'Rd1', mark: ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8'] },
    { id: 'battery', name: 'Battery', what: 'Two pieces on the same line, one behind the other. Together they break through.', fen: '5rk1/5ppp/8/8/8/3B4/3Q1PPP/6K1 w - - 0 1', moves: 'Qc2 Rd8 Bxh7+', mark: ['h7'] },
    { id: 'doubled', name: 'Doubled pawns', what: 'Two pawns of one side on the same file. They cannot protect each other.', fen: '4k3/ppp2ppp/2n5/1B6/8/8/PP3PPP/4K3 w - - 0 1', moves: 'Bxc6+ bxc6', mark: ['c6', 'c7'] },
  ] },
  { name: 'Endgames', terms: [
    { id: 'passed', name: 'Passed pawn', what: 'No enemy pawn can stop it any more. It wants to run.', fen: '8/6k1/8/P7/8/8/6K1/8 w - - 0 1', moves: 'a6 Kf7 a7 Ke7 a8=Q', mark: ['a5'] },
    { id: 'opposition', name: 'Opposition', what: 'The kings face each other with one square between them. Whoever has to move gives way.', fen: '4k3/8/8/4K3/4P3/8/8/8 w - - 0 1', moves: 'Ke6 Kd8 Kf7', mark: ['e6', 'e8'] },
    { id: 'zugzwang', name: 'Zugzwang', what: 'Any move makes things worse, and you still have to make one.', fen: '1k6/8/1PK5/8/8/8/8/8 w - - 0 1', moves: 'b7 Ka7 Kc7 Ka6 b8=Q', mark: ['b8'] },
  ] },
];
