/** Months and days in the language of the app. Browsers do not know the Kurdish names, so they stand here. */
import { langNow, type Lang } from './index.ts';

// The calendar and the digits stay the same in every language, so that a date means the same day.
const PLACE: Record<Lang, string> = { en: 'en-GB', ar: 'ar-IQ-u-nu-latn', tr: 'tr-TR', fa: 'fa-IR-u-ca-gregory-nu-latn', ckb: 'ar-IQ-u-nu-latn' };
const MONTHS = 'کانوونی دووەم|شوبات|ئازار|نیسان|ئایار|حوزەیران|تەمموز|ئاب|ئەیلوول|تشرینی یەکەم|تشرینی دووەم|کانوونی یەکەم'.split('|');
const DAYS = 'یەکشەممە|دووشەممە|سێشەممە|چوارشەممە|پێنجشەممە|هەینی|شەممە'.split('|');

export const monthName = (i: number, long = false) => (langNow() === 'ckb' ? (long ? MONTHS[i] : String(i + 1)) : new Date(2026, i, 1).toLocaleDateString(PLACE[langNow()], { month: long ? 'long' : 'narrow' }));
/** 0 is Sunday. */
export const dayName = (i: number) => (langNow() === 'ckb' ? DAYS[i % 7] : new Date(2026, 1, 1 + i).toLocaleDateString(PLACE[langNow()], { weekday: 'long' }));
export const dayAndMonth = (d: Date) => (langNow() === 'ckb' ? `${d.getDate()}ی ${MONTHS[d.getMonth()]}` : d.toLocaleDateString(PLACE[langNow()], { day: 'numeric', month: 'long' }));
