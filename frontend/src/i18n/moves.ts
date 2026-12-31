/**
 * The sentences of core/explain.ts and core/scout.ts in Arabic, in two voices: written Arabic, and Iraqi as it is spoken.
 * Reviews are saved in English, so this reads the English sentence, and older reviews are translated as well.
 *
 * One line per sentence: English | written | Iraqi. What stands in braces is looked up again:
 *   {m} {o} moves   {i} an idea   {p} what a line wins   {s} how the game stands   {c} a colour
 *   {n} the piece   {a} a piece   {l} several pieces     {q} a square   {1} to {4} numbers   {t} a name
 */
export type Voice = 'written' | 'iraqi';

const MOVE = '(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?';
const PIECES = 'pawn|knight|bishop|rook|queen|king';
const HOLE: Record<string, string> = {
  m: MOVE, o: MOVE, i: '.+?', p: '.+?', s: 'a winning position|the better position|a level game|the worse position|a losing position',
  c: 'White|Black', n: PIECES, a: `a (?:${PIECES})`, l: `(?:${PIECES})(?:, (?:${PIECES}))*(?: and (?:${PIECES}))?`, q: '[a-h][1-8]', t: '.+?', 1: '\\d+', 2: '\\d+', 3: '\\d+', 4: '\\d+',
};
type Line = { find: RegExp; keys: string[]; put: Partial<Record<string, string>> };
/** A sentence with holes in it, as something to look for. */
const shape = (en: string) => {
  const keys: string[] = [], find = en.replace(/[.?()[\]^$*+]/g, '\\$&').replace(/\{(\w)\}/g, (_, k: string) => { keys.push(k); return `(${HOLE[k]})`; });
  return { find: new RegExp(`^${find}$`, 'i'), keys };
};
const read = (text: string): Line[] => text.trim().split('\n').map((l) => {
  const [en, written, iraqi] = l.split('|');
  return { ...shape(en), put: { written, iraqi } };
});

const PAYS = read(`
is mate|تنهي اللعبة بكش مات|تخلّص اللعبة بكش مات
forces mate in {1}|تفرض كش مات خلال {1} نقلة|تجبره على كش مات بـ {1} نقلة
wins the queen|تكسب الوزير|تاخذ الوزير
wins a rook|تكسب قلعة|تاخذ قلعة
wins a piece|تكسب قطعة|تاخذ قطعة
wins material|تكسب قطعاً أكثر مما تعطي|تربح قطع أكثر من اللي تنطيها
wins a pawn|تكسب بيدقاً|تاخذ جندي`);

const IDEAS = read(`
it is checkmate|إنها كش مات|كش مات
it forks the {l}|تهاجم معاً {l}|تضرب سوية {l}
it threatens {m}|تهدد بـ {m}|تهدد بـ {m}
it takes back|تستردّ ما أُخذ|ترجّع القطعة اللي راحت
it wins {a}|تكسب {a}|تاخذ {a}
the pawn becomes {a}|البيدق يصبح {a}|الجندي يصير {a}
it pins the {n} on {q} to the {n}|تثبّت {n} على {q} أمام {n}|تقيّد {n} على {q} لأن وراه {n}
it gives check|تعطي كشاً|تنطي كش
it attacks the {n} on {q}|تهاجم {n} على {q}|تهجم على {n} بـ {q}
it brings the king to safety and a rook into play|تؤمّن الملك وتُدخل قلعة إلى اللعب|تأمّن الملك وتدخّل القلعة باللعب
it saves the {n}|تنقذ {n}|تنقذ {n}
it takes the {n}|تأخذ {n}|تاخذ {n}
it develops the {n}|تُخرج {n} إلى اللعب|تطلّع {n} للّعب
it takes space in the centre|تأخذ مساحة في الوسط|تاخذ مساحة بالنص
it puts the rook on the open {t}-file|تضع القلعة على العمود المفتوح {t}|تحط القلعة على العمود المفتوح {t}
it {p}|{p}|{p}`);

const SAYS = read(`
Checkmate.|كش مات.|كش مات.
The only legal move, and it is checkmate.|النقلة القانونية الوحيدة، وهي كش مات.|ماكو غيرها، وطلعت كش مات.
The only legal move.|النقلة القانونية الوحيدة.|ماكو نقلة غيرها أصلاً.
The only sensible move.|النقلة المعقولة الوحيدة.|النقلة الوحيدة اللي تنلعب.
Anything else leads to {s}.|أي نقلة أخرى تؤدي إلى {s}.|أي شي غيرها يوصلك لـ {s}.
{c} gives up the {n}, and it works.|{c} يضحّي بـ {n}، والتضحية ناجحة.|{c} يضحّي بـ {n}، وتنجح وياه.
{c} gives up the {n} on {q}, and it works.|{c} يضحّي بـ {n} على {q}، والتضحية ناجحة.|{c} يضحّي بـ {n} على {q}، وتنجح وياه.
If {m}, then {o} keeps {s}.|إذا جاء الرد {m}، فالنقلة {o} تحافظ على {s}.|إذا ردّ بـ {m}، فـ {o} تخليك على {s}.
If {m}, then {o} {p}.|إذا جاء الرد {m}، فالنقلة {o} {p}.|إذا ردّ بـ {m}، فـ {o} {p}.
{c} keeps {s}.|{c} يحافظ على {s}.|{c} يبقى على {s}.
The only move that keeps {s}: {i}.|النقلة الوحيدة التي تحافظ على {s}: {i}.|النقلة الوحيدة اللي تخليك على {s}: {i}.
The only move that keeps {s}.|النقلة الوحيدة التي تحافظ على {s}.|النقلة الوحيدة اللي تخليك على {s}.
The next best, {m}, gives much of it away.|التي تليها، {m}، تضيّع كثيراً من ذلك.|اللي بعدها، {m}، تضيّع هواية منه.
The next best, {m}, leads to {s}.|التي تليها، {m}، تؤدي إلى {s}.|اللي بعدها، {m}، توصلك لـ {s}.
The strongest move in the position.|أقوى نقلة في هذه الوضعية.|أقوى نقلة بهالموقف.
The strongest move: {i}.|أقوى نقلة: {i}.|أقوى نقلة: {i}.
The game was already lost, but {m} would have lasted longer.|كانت اللعبة خاسرة أصلاً، لكن {m} كانت ستصمد أطول.|اللعبة خسرانة من قبل، بس {m} جان طوّلت أكثر.
Almost as strong as the best move: {i}.|تكاد تساوي أفضل نقلة: {i}.|تقريباً بقوة أحسن نقلة: {i}.
Almost as strong as the best move.|تكاد تساوي أفضل نقلة.|تقريباً بقوة أحسن نقلة.
A solid move: {i}.|نقلة متينة: {i}.|نقلة زينة: {i}.
A solid move.|نقلة متينة.|نقلة زينة.
{m} was stronger: {i}.|كانت {m} أقوى: {i}.|{m} جانت أقوى: {i}.
{m} was stronger.|كانت {m} أقوى.|{m} جانت أقوى.
Opening theory.|نقلة افتتاح معروفة.|نقلة افتتاح معروفة.
Not the strongest move, but it sets a trap.|ليست أقوى نقلة، لكنها تنصب فخاً.|مو أقوى نقلة، بس بيها فخ.
The natural {m} runs into {o}, which {p}.|الرد الطبيعي {m} يصطدم بـ {o} التي {p}.|الرد الطبيعي {m} يوكّعه بـ {o} اللي {p}.
The natural {m} runs into {o}.|الرد الطبيعي {m} يصطدم بـ {o}.|الرد الطبيعي {m} يوكّعه بـ {o}.
{c} should play {m}.|على {c} أن يلعب {m}.|{c} لازم يلعب {m}.
{m} is the answer.|الرد الصحيح {m}.|الرد الصحيح {m}.
{c} had slipped, and the chance went by.|أخطأ {c}، لكن الفرصة ضاعت.|{c} غلط، بس الفرصة راحت.
This lets the game end in a draw.|هذه النقلة تسمح بالتعادل.|هاي النقلة تخلي اللعبة تعادل.
{c} has {m}, which {p}.|لدى {c} النقلة {m} التي {p}.|عند {c} النقلة {m} اللي {p}.
After {m} {c} is left with {s}.|بعد {m} يبقى {c} في {s}.|بعد {m} يبقى {c} على {s}.
This gives up part of {c}'s position.|هذه النقلة تُضعف وضع {c}.|هاي النقلة تضعّف وضع {c}.
{m} is the best move.|{m} هي أفضل نقلة.|{m} هي أحسن نقلة.
{m} is what happened in the game.|{m} هي ما لُعب في اللعبة.|{m} هي اللي انلعبت باللعبة.
{m} is just as strong as {o}.|{m} بقوة {o}.|{m} بنفس قوة {o}.
{m} is good too.|{m} جيدة أيضاً.|{m} هم زينة.
{m} was a little stronger.|كانت {m} أقوى قليلاً.|{m} جانت أقوى شوية.
{m} lets the advantage go.|{m} تضيّع الأفضلية.|{m} تضيّع التفوّق.
{m} gives something away.|{m} تخسر شيئاً.|{m} تخسّرك شي.
Scores {1}% as White and {2}% as Black.|يحقق {1}% بالأبيض و{2}% بالأسود.|يجيب {1}% بالأبيض و{2}% بالأسود.
That is over {1} and {2} games.|وذلك من {1} لعبة و{2} لعبة.|وهذا من {1} لعبة و{2} لعبة.
Opens with 1. {m} in {1} of {2} games as White.|يفتتح بـ {m} في {1} من {2} لعبة بالأبيض.|يفتح بـ {m} بـ {1} من {2} لعبة بالأبيض.
Answers 1. {m} with {o} in {1} of {2} games.|يرد على {m} بـ {o} في {1} من {2} لعبة.|يرد على {m} بـ {o} بـ {1} من {2} لعبة.
Scores least in the {t}: {1} wins in {2} games.|أقل نتائجه في {t}: فاز {1} من {2} لعبة.|أضعف نتائجه بـ {t}: فاز {1} من {2} لعبة.
{1} of {2} losses came before move 25.|{1} من {2} خسارات جاءت قبل النقلة 25.|{1} من {2} خسارات صارت قبل النقلة 25.
Never castled in {1} of {2} games.|لم يبيّت في {1} من {2} لعبة.|ما بيّت بـ {1} من {2} لعبة.
{1} games, {2} moves on average.|{1} لعبة، بمعدل {2} نقلة.|{1} لعبة، بمعدل {2} نقلة.
1 game, {2} moves on average.|لعبة واحدة، بمعدل {2} نقلة.|لعبة وحدة، بمعدل {2} نقلة.`);

const WORDS: Record<Voice, Record<string, string>> = {
  written: {
    white: 'الأبيض', black: 'الأسود', pawn: 'بيدق', knight: 'حصان', bishop: 'فيل', rook: 'قلعة', queen: 'وزير', king: 'ملك',
    'a pawn': 'بيدقاً', 'a knight': 'حصاناً', 'a bishop': 'فيلاً', 'a rook': 'قلعة', 'a queen': 'وزيراً', 'a king': 'ملكاً',
    'a winning position': 'وضع فائز', 'the better position': 'وضع أفضل', 'a level game': 'لعبة متكافئة', 'the worse position': 'وضع أسوأ', 'a losing position': 'وضع خاسر',
  },
  iraqi: {
    white: 'الأبيض', black: 'الأسود', pawn: 'جندي', knight: 'حصان', bishop: 'فيل', rook: 'قلعة', queen: 'وزير', king: 'ملك',
    'a pawn': 'جندي', 'a knight': 'حصان', 'a bishop': 'فيل', 'a rook': 'قلعة', 'a queen': 'وزير', 'a king': 'ملك',
    'a winning position': 'موقف فايز', 'the better position': 'موقف أحسن', 'a level game': 'لعبة متعادلة', 'the worse position': 'موقف أضعف', 'a losing position': 'موقف خسران',
  },
};
/** Moves, squares and names of openings read from the left, also inside an Arabic sentence. */
const ltr = (s: string) => `\u2066${s}\u2069`;

/**
 * The sentences in one of the other languages. The same holes stand in braces, and a capital letter asks for the form that a
 * thing takes when something is done to it, such as {N} for "atı" beside {n} for "at".
 */
export interface Says { pays: string; ideas: string; says: string; /** English | the word | its other form */ names: string; opening: string; rtl: boolean }
export interface Spoken { pays: Line[]; ideas: Line[]; says: Line[]; names: Record<string, [string, string]>; opening: string; rtl: boolean }
const only = (text: string): Line[] => text.trim().split('\n').map((l) => { const [en, said] = l.split('|'); return { ...shape(en), put: { said } }; });
export const readSays = (s: Says): Spoken => ({ pays: only(s.pays), ideas: only(s.ideas), says: only(s.says), opening: s.opening, rtl: s.rtl, names: Object.fromEntries(s.names.trim().split('\n').map((l) => { const [en, a, b] = l.split('|'); return [en, [a, b ?? a]]; })) });

/** The whole text in another language, or undefined when any sentence of it is not known. */
export function sayIn(book: Spoken, text: string): string | undefined {
  const plain = (s: string) => (book.rtl ? ltr(s) : s), opening = text.match(/^Opening theory: (.+)\.$/);
  const word = (kind: string, t: string, other: boolean): string | undefined => {
    const name = (w: string) => book.names[w.toLowerCase()]?.[Number(other)];
    switch (kind) {
      case 'm': case 'o': case 'q': case 't': return plain(t);
      case 'i': return find(book.ideas, t);
      case 'p': return find(book.pays, t);
      case 'l': { const all = t.split(/, | and /).map(name); return all.length < 2 ? all[0] : `${all.slice(0, -1).join(book.names.comma[0])} ${book.names.and[0]} ${all[all.length - 1]}`; }
      case 'n': case 'c': case 'a': case 's': return name(t);
      default: return t;
    }
  };
  const find = (lines: Line[], t: string): string | undefined => {
    for (const { find: look, keys, put } of lines) {
      const m = t.match(look); if (!m) continue;
      const used: Record<string, number> = {}; let whole = true;
      const said = put.said!.replace(/\{(\w)\}/g, (_, k: string) => {
        const low = k.toLowerCase(), at = keys.map((x, i) => (x === low ? i : -1)).filter((i) => i >= 0), n = Math.min(used[low] ?? 0, at.length - 1); used[low] = n + 1;
        const w = at.length ? word(low, m[at[n] + 1], k !== low) : undefined; if (w === undefined) whole = false; return w ?? '';
      });
      if (whole) return said;
    }
    return undefined;
  };
  if (opening) return book.opening.replace('{t}', plain(opening[1]));
  const out: string[] = [];
  for (const s of parts(text)) {
    const idea = find(book.says, s) ?? find(book.ideas, s.replace(/\.$/, '')); if (idea === undefined) return undefined;
    const said = /^[a-h][x1-8]/.test(idea) ? idea : idea[0].toLocaleUpperCase(book.rtl ? 'en' : 'tr') + idea.slice(1); out.push(said.endsWith('.') ? said : `${said}.`);
  }
  return out.join(' ');
}
// "1. e4" is not the end of a sentence.
const parts = (text: string) => text.split(/(?<=\.)(?<!(?:with|Answers) 1\.) (?=[A-Za-z\d])/);

function match(lines: Line[], text: string, voice: Voice): string | undefined {
  for (const { find, keys, put } of lines) {
    const m = text.match(find);
    if (!m) continue;
    const got: Record<string, string[]> = {};
    let whole = true;
    keys.forEach((k, i) => { const said = fill(k, m[i + 1], voice); if (said === undefined) whole = false; else (got[k] ??= []).push(said); });
    if (whole) return put[voice]!.replace(/\{(\w)\}/g, (_, k: string) => (got[k].length > 1 ? got[k].shift()! : got[k][0])).replace(/([لب])ـ ال(?=[\u0600-\u06ff])/g, (_, l: string) => (l === 'ل' ? 'لل' : 'بال')).replace(/([لب])ـ (?=[\u0621-\u064a])/g, '$1');
  }
  return undefined;
}
function fill(kind: string, text: string, voice: Voice): string | undefined {
  const w = WORDS[voice], t = text.toLowerCase();
  switch (kind) {
    case 'm': case 'o': case 'q': case 't': return ltr(text);
    case 'i': return match(IDEAS, text, voice);
    case 'p': return match(PAYS, text, voice);
    case 'n': return `ال${w[t]}`;
    case 'l': return t.split(/, | and /).map((p) => `ال${w[p]}`).join(' و');
    case 'c': case 'a': case 's': return w[t];
    default: return text;
  }
}

/** The whole text in Arabic, or undefined when any sentence of it is not known. */
export function sayInArabic(text: string, voice: Voice): string | undefined {
  const opening = text.match(/^Opening theory: (.+)\.$/);
  if (opening) return `نقلة افتتاح معروفة: ${ltr(opening[1])}.`;
  const out: string[] = [];
  for (const s of parts(text)) {
    const said = match(SAYS, s, voice) ?? match(IDEAS, s.replace(/\.$/, ''), voice);
    if (said === undefined) return undefined;
    out.push(said.endsWith('.') ? said : `${said}.`);
  }
  return out.join(' ');
}
