import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMessage } from '../parser';
import { needsReason, parseReason } from '../reasons';

const base = { type: 'expense', category: 'other', source: 'sms', note: 'ASB INNOVATION (PVT) L KA', merchant: 'ASB INNOVATION (PVT) L KA' } as const;

test('asks about SMS cash-outs that land in Other', () => {
  assert.equal(needsReason(base), true);
  assert.equal(needsReason({ ...base, note: 'Bank payment', merchant: null }), true);
});

test('does not ask about cash in or entries that already have a category', () => {
  assert.equal(needsReason({ ...base, type: 'income', category: 'income' }), false);
  assert.equal(needsReason({ ...base, category: 'food' }), false);
});

test('chat: asks for a bare amount or a pasted bank SMS, not when you said what it was', () => {
  const ask = (text: string) => needsReason({ ...parseMessage(text)[0], source: 'chat' });
  assert.equal(ask('2000'), true);
  assert.equal(ask('LKR 6,985.00 debited from AC **2750 via POS at ASB INNOVATION (PVT) L KA 20400902 08/11/2026 14:16:47'), true);
  assert.equal(ask('birthday cake 2000'), false);
  assert.equal(ask('lunch 1200'), false);
});

test('an answer becomes the note and picks a category', () => {
  assert.deepEqual(parseReason('  lunch with  saman '), { note: 'Lunch with saman', category: 'food' });
  assert.deepEqual(parseReason('Entertainment'), { note: 'Entertainment', category: 'entertainment' });
  assert.deepEqual(parseReason('loan to a friend'), { note: 'Loan to a friend', category: 'other' });
  assert.equal(parseReason('   '), null);
});
