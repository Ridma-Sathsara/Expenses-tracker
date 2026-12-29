/**
 * Decides which cash-outs the app should ask about ("What was this for?") and turns the answer
 * into a note and category. Pure TypeScript so it can be unit tested.
 */
import { CATEGORIES, type CategoryId, type EntryType, guessCategory } from './categories';

/** Notes the app makes up itself when a message doesn't say what the money was for. */
export const GENERIC_NOTES = ['Expense', 'Bank payment', 'Card / bank payment', 'POS payment', 'ATM payment'];

type Entry = { type: EntryType; category: string; source: string; note: string; merchant?: string | null };

/**
 * True for a cash-out that landed in "Other" without you having said what it was: it came from an SMS
 * or a pasted bank alert, or it was just an amount. "birthday cake 2000" is not asked about.
 */
export function needsReason(e: Entry): boolean {
  if (e.type !== 'expense' || e.category !== 'other') return false;
  return e.source === 'sms' || !!e.merchant || GENERIC_NOTES.includes(e.note.trim());
}

/** "lunch with Saman" -> note + Food & Dining. A category name ("transport") works too. Null if blank. */
export function parseReason(answer: string): { note: string; category: CategoryId } | null {
  const text = answer.replace(/\s+/g, ' ').trim();
  if (!text) return null;
  const lower = text.toLowerCase();
  const named = CATEGORIES.find((c) => c.id === lower || c.label.toLowerCase() === lower);
  return { note: text[0].toUpperCase() + text.slice(1), category: named?.id ?? guessCategory(text, 'expense') };
}

/** Up to this many new entries get a notification each; more than that share one summary. */
export const MAX_SINGLE_NOTIFICATIONS = 3;
