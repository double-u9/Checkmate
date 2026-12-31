/** Notation as you would say it aloud. A voice that reads "Nxf6+" letter by letter helps nobody. */
const EN = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn', to: 'to', takes: 'takes on', check: 'check', mate: 'checkmate', short: 'castles short', long: 'castles long', becomes: 'and becomes a' };
const AR = { K: 'الملك', Q: 'الوزير', R: 'القلعة', B: 'الفيل', N: 'الحصان', P: 'البيدق', to: 'إلى', takes: 'يأخذ على', check: 'كش', mate: 'كش مات', short: 'تبييت قصير', long: 'تبييت طويل', becomes: 'ويصبح' };
const TR: typeof EN = { K: 'şah', Q: 'vezir', R: 'kale', B: 'fil', N: 'at', P: 'piyon', to: '', takes: 'alır', check: 'şah', mate: 'şah mat', short: 'kısa rok', long: 'uzun rok', becomes: 've dönüşür:' };
const FA: typeof EN = { K: 'شاه', Q: 'وزیر', R: 'رخ', B: 'فیل', N: 'اسب', P: 'سرباز', to: 'به', takes: 'می‌زند در', check: 'کیش', mate: 'کیش و مات', short: 'قلعهٔ کوچک', long: 'قلعهٔ بزرگ', becomes: 'و می‌شود' };
const CKB: typeof EN = { K: 'شا', Q: 'وەزیر', R: 'قەڵا', B: 'فیل', N: 'ئەسپ', P: 'سەرباز', to: 'بۆ', takes: 'دەگرێت لە', check: 'کش', mate: 'کش و مات', short: 'قەڵابەندی کورت', long: 'قەڵابەندی درێژ', becomes: 'و دەبێت بە' };
const SAY: Record<string, typeof EN> = { en: EN, ar: AR, tr: TR, fa: FA, ckb: CKB };
const FILES: Record<string, string> = { a: 'إيه', b: 'بي', c: 'سي', d: 'دي', e: 'إي', f: 'إف', g: 'جي', h: 'إتش' };

export function sayable(text: string, lang: string): string {
  const w = SAY[lang] ?? EN, square = (s: string) => (lang === 'ar' ? `${FILES[s[0]]} ${s[1]}` : `${s[0]} ${s[1]}`);
  return text.replace(/[\u2066-\u2069]/g, '').replace(/\b\d+\.(\.\.)?\s*(?=[KQRBNOa-h])/g, '')
    .replace(/\bO-O(-O)?([+#])?/g, (_, long, end) => `${long ? w.long : w.short}${end ? `, ${end === '#' ? w.mate : w.check}` : ''}`)
    .replace(/(?<![\w])([KQRBN])?([a-h]?[1-8]?)(x)?([a-h][1-8])(?:=([QRBN]))?([+#])?(?![\w])/g, (all, piece, from, x, to, up, end) => {
      if (!piece && !x && !up && !end && !from) return square(to);
      return `${w[(piece ?? 'P') as 'K']} ${x ? w.takes : w.to} ${square(to)}${up ? ` ${w.becomes} ${w[up as 'Q']}` : ''}${end ? `, ${end === '#' ? w.mate : w.check}` : ''}`;
    }).replace(/ {2,}/g, ' ');
}
