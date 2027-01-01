/** Everything the app can do, in plain words and in one place. The page "More" shows this list and searches it, the page
 *  "Puzzles" shows its part, and a test keeps every line translated. Nothing here runs: a line only says where to go. */
export type Glyph = 'play' | 'twin' | 'shuffle' | 'fog' | 'globe' | 'link' | 'day' | 'pair' | 'cup' | 'tower' | 'puzzle' | 'target' | 'timer' | 'heart' | 'one' | 'two' | 'three' | 'gauge' | 'gem' | 'shield' | 'crown' | 'scale' | 'boss' | 'flag' | 'up' | 'buoy' | 'star' | 'grid' | 'route' | 'blind'
  | 'learn' | 'openings' | 'words' | 'review' | 'archive' | 'legend' | 'film' | 'share' | 'scout' | 'board' | 'camera' | 'video' | 'wood' | 'notes' | 'me' | 'year' | 'about' | 'language' | 'look' | 'cube' | 'brush' | 'sound' | 'motion' | 'sight' | 'hand' | 'kids' | 'save' | 'badge' | 'strength' | 'code';
/** The parts of the settings sheet that a line can open. */
export type Part = 'language' | 'look' | 'sound' | 'play' | 'ease' | 'kids' | 'data';
export interface Feature { name: string; what: string; icon: Glyph; to?: string; set?: Part }
export interface Group { name: string; items: Feature[] }

/** The puzzles, in the order in which somebody new can use them. */
export const PUZZLES: Group[] = [
  { name: 'Against the clock', items: [
    { to: 'train/race', icon: 'timer', name: 'Race', what: 'As many as you can in three minutes' },
    { to: 'train/survival', icon: 'heart', name: 'Survival', what: 'Three mistakes and it is over' },
  ] },
  { name: 'Find the checkmate', items: [
    { to: 'train/mate-1', icon: 'one', name: 'Mate in one', what: 'One move ends the game' },
    { to: 'train/mate-2', icon: 'two', name: 'Mate in 2', what: 'You move, they answer, you mate' },
    { to: 'train/mate-3', icon: 'three', name: 'Mate in 3', what: 'For when two feels easy' },
  ] },
  { name: 'Judge like a master', items: [
    { to: 'train/test', icon: 'gauge', name: 'Find your level', what: 'Ten positions that adapt to you' },
    { to: 'train/brilliant', icon: 'gem', name: 'Where is the Brilliant?', what: 'A sacrifice is hidden in each position' },
    { to: 'train/steady', icon: 'shield', name: 'Do not blunder', what: 'Every move loses, except one' },
    { to: 'train/master', icon: 'crown', name: 'Guess the master’s move', what: 'Play through famous games' },
    { to: 'train/guess', icon: 'scale', name: 'Guess the evaluation', what: 'Who is better, and by how much?' },
  ] },
  { name: 'Play it to the end', items: [
    { to: 'train/boss', icon: 'boss', name: 'The boss of the week', what: 'A new position every Monday' },
    { to: 'train/endings', icon: 'flag', name: 'Endings', what: 'Eleven that everyone needs' },
    { to: 'train/convert', icon: 'up', name: 'Win the won game', what: 'You are better. Now prove it' },
    { to: 'train/hold', icon: 'buoy', name: 'Save the lost game', what: 'You are worse. Do not give up' },
    { to: 'train/famous', icon: 'star', name: 'Famous positions', what: 'Take over where the masters stood' },
  ] },
  { name: 'The board in your head', items: [
    { to: 'train/squares', icon: 'grid', name: 'Squares', what: 'Find them against the clock' },
    { to: 'train/knight', icon: 'route', name: 'The knight’s way', what: 'The fewest jumps to the target' },
    { to: 'train/blind', icon: 'blind', name: 'Blindfold', what: 'The pieces disappear, the puzzle stays' },
  ] },
];

export const FEATURES: Group[] = [
  { name: 'Play', items: [
    { to: 'play', icon: 'play', name: 'Play the computer', what: 'Six levels, from easy to very hard' },
    { to: 'play/new/twin', icon: 'twin', name: 'Play your twin', what: 'An opponent that plays the way you do' },
    { to: 'play/new/960', icon: 'shuffle', name: 'Chess960', what: 'The pieces start in a shuffled order' },
    { to: 'play/new/fog', icon: 'fog', name: 'Fog of war', what: 'You see only what your pieces see' },
    { to: 'tower', icon: 'tower', name: 'The Red Tower', what: 'A story of ten opponents, each with their own rules' },
    { to: 'online', icon: 'link', name: 'Play a friend', what: 'Send a link and sit down together' },
    { to: 'online', icon: 'globe', name: 'Find an opponent', what: 'Play somebody online, here or on Lichess' },
    { to: 'online', icon: 'day', name: 'One move a day', what: 'For two friends who are never free together' },
    { to: 'online', icon: 'pair', name: 'Two against two', what: 'Partners take turns on one board' },
    { to: 'online', icon: 'cup', name: 'A cup for four', what: 'Everyone plays everyone' },
  ] },
  { name: 'Puzzles', items: [
    { to: 'train/daily', icon: 'day', name: 'Puzzle of the day', what: 'One position, the same for everyone.' },
    { to: 'train/mine', icon: 'target', name: 'Your own mistakes', what: 'Made from the games you review' },
    // The bank holds no mate in three: one only turns up in your own games, and then the page Puzzles shows it.
    ...PUZZLES.flatMap((g) => g.items.filter((i) => i.to !== 'train/mate-3')),
  ] },
  { name: 'Learn', items: [
    { to: 'learn', icon: 'learn', name: 'Lessons from zero', what: 'Learn chess by playing it, from the first piece to the first mate' },
    { to: 'openings', icon: 'openings', name: 'Openings', what: 'Find the ones that suit you, and learn them by playing' },
    { to: 'terms', icon: 'words', name: 'The words of chess', what: 'Fork, pin, zugzwang: each one played out on a board' },
  ] },
  { name: 'Review a game', items: [
    { to: 'review', icon: 'review', name: 'Review a game', what: 'Paste it, open a file, or bring it from chess.com or Lichess' },
    { to: 'review', icon: 'archive', name: 'Your games', what: 'Every game you reviewed, ready to open again' },
    { to: 'review', icon: 'legend', name: 'Famous games', what: 'Six legends, to try a review without a game of your own' },
    { to: 'review', icon: 'film', name: 'Film and story', what: 'In the report of a game: watch it play itself, or save it as a video' },
    { to: 'review', icon: 'share', name: 'Poster, sticker and link', what: 'The share button of a review makes them' },
    { to: 'board', icon: 'board', name: 'Analysis board', what: 'Move the pieces yourself and ask the engine' },
    { to: 'board', icon: 'code', name: 'A board on your own site', what: '“Put it on a website” under the analysis board gives you one line of code' },
    { to: 'scout', icon: 'scout', name: 'Scout an opponent', what: 'What they open with, and where they lose' },
  ] },
  { name: 'Photos and real boards', items: [
    { to: 'scan', icon: 'camera', name: 'Photo to board', what: 'A screenshot or a diagram becomes a position' },
    { to: 'scan', icon: 'video', name: 'A moment in a video', what: 'Stop the video where you like, and read the board' },
    { to: 'wood', icon: 'wood', name: 'Photo of a real board', what: 'Wooden pieces on a table' },
    { to: 'follow', icon: 'video', name: 'Follow a real game', what: 'The camera writes down every move' },
    { to: 'notes', icon: 'notes', name: 'Read a score sheet', what: 'The moves that you wrote by hand' },
  ] },
  { name: 'You', items: [
    { to: 'me', icon: 'me', name: 'My chess', what: 'Your weak spots, your plan for today and your badges' },
    { to: 'me', icon: 'badge', name: 'My player card', what: 'Your level as a picture to send' },
    { to: 'year', icon: 'year', name: 'Your chess year', what: 'Every month, your best move and your opening, told in one go' },
    { set: 'data', icon: 'save', name: 'Save a backup', what: 'Take your games and progress to another device' },
  ] },
  { name: 'Settings', items: [
    { set: 'language', icon: 'language', name: 'Language', what: 'English, العربية, Türkçe, فارسی, کوردی' },
    { set: 'look', icon: 'look', name: 'Board look', what: 'The colours of the board' },
    { set: 'look', icon: 'cube', name: 'Board in 3D', what: 'A solid board that you can look at from the side' },
    { to: 'pieces', icon: 'brush', name: 'Design your own pieces', what: 'Other colours, your own drawing, or a picture' },
    { set: 'sound', icon: 'sound', name: 'Sound and music', what: 'Sounds, vibration and tense music' },
    { set: 'play', icon: 'strength', name: 'Review strength', what: 'Quick, standard or deep' },
    { set: 'ease', icon: 'motion', name: 'Calm screen', what: 'Less movement' },
    { set: 'ease', icon: 'sight', name: 'Colours for colour blindness', what: 'Blue in place of red' },
    { set: 'ease', icon: 'hand', name: 'One hand', what: 'Brings the top of the screen down to your thumb' },
    { set: 'kids', icon: 'kids', name: 'Kids mode', what: 'Pieces with faces, lessons first, and no strangers' },
    { to: 'about', icon: 'about', name: 'How it works', what: 'How a move gets its rating, and what stays on your device' },
  ] },
];

/** Letters that people type in more than one way count as one, so that "الغاز" finds "ألغاز". */
export const plain = (s: string) => s.toLocaleLowerCase('en').normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640\u200c-\u200f\u2066-\u2069]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/[ىیي]/g, 'ي').replace(/ة/g, 'ه').replace(/[کك]/g, 'ك').replace(/ı/g, 'i').replace(/[’']/g, '');

/** What people call a thing when they do not use the word that the app uses. Written plainly, in all the languages at once. */
const ALSO: Partial<Record<Glyph, string>> = {
  puzzle: 'puzzle tactics', day: 'daily puzzle يومي', target: 'puzzle لغز الغاز', timer: 'puzzle rush storm blitz لغز الغاز', heart: 'puzzle streak لغز الغاز', one: 'puzzle mate كش مات لغز الغاز', two: 'puzzle mate كش مات لغز الغاز', three: 'puzzle mate كش مات لغز الغاز',
  play: 'bot engine stockfish ai كومبيوتر كمبيوتر حاسوب محرك', link: 'friend whatsapp invite multiplayer صديق صديقي رابط', globe: 'online multiplayer lichess اونلاين', pair: 'team 2v2 bughouse فريق', cup: 'tournament بطوله', tower: 'story campaign قصه',
  review: 'analyse analyze analysis pgn fen chess.com lichess import تحليل', archive: 'history saved pgn سجل محفوظ', board: 'analyse analyze analysis engine editor fen setup تحليل', camera: 'scan picture image screenshot صوره مسح', wood: 'scan picture صوره', notes: 'scoresheet handwriting ورقه', video: 'camera كاميرا فيديو',
  learn: 'beginner rules tutorial start قواعد مبتدئ تعليم', openings: 'repertoire sicilian italian', words: 'glossary dictionary قاموس', scout: 'prepare profile opponent player لاعب خصم', film: 'gif video reel', share: 'poster gif print export',
  me: 'stats statistics profile rating level احصائيات مستوى', badge: 'profile achievements', year: 'wrapped recap', save: 'export import transfer backup نقل نسخه احتياطيه', code: 'iframe embed html',
  language: 'arabic turkish persian kurdish english عربي لغه', look: 'theme color skin لون الوان', cube: 'three dimensional مجسم', brush: 'skin colors custom شكل القطع', sound: 'mute volume صوت', motion: 'animation حركه', sight: 'accessibility', hand: 'accessibility', kids: 'children parental اطفال', strength: 'depth engine',
  fog: 'dark', shuffle: 'fischer random freestyle', twin: 'clone توأم', legend: 'classic morphy', about: 'privacy help accuracy خصوصيه مساعده', gauge: 'test rating elo اختبار مستوى', flag: 'endgame', blind: 'visualization memory', grid: 'coordinates',
};
/** Every word that was typed has to be somewhere in the line, in the language of the app or in English. */
export function findFeatures(text: string, say: (s: string) => string): Feature[] {
  const want = plain(text).split(/\s+/).filter(Boolean); if (!want.length) return [];
  const all = FEATURES.flatMap((g) => g.items.map((f) => {
    const name = plain(`${f.name} ${say(f.name)}`), hay = `${name} ${plain(`${f.what} ${say(f.what)} ${ALSO[f.icon] ?? ''} ${g.name} ${say(g.name)}`)}`;
    return { f, n: want.every((w) => hay.includes(w)) ? want.filter((w) => name.includes(w)).length + 1 : 0 };
  }));
  return all.filter((x) => x.n).sort((a, b) => b.n - a.n).map((x) => x.f);
}
