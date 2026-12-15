import { roundCurrency } from './finance.js';

/**
 * Works out a shared cost. `paidBy` is 'me' or 'them'; `myShare` is what the user's own part
 * cost. Returns the expense to record (the user's share) and the balance it leaves:
 * positive when they owe the user, negative when the user owes them.
 */
export function planSplit({ total, myShare, paidBy = 'me' }) {
  const cost = roundCurrency(Number(total) || 0);
  const mine = roundCurrency(Number(myShare) || 0);
  if (!(cost > 0)) return { error: 'Enter the total above 0.' };
  if (!(mine >= 0) || mine > cost) return { error: 'Your share has to be between 0 and the total.' };
  const balance = paidBy === 'me' ? roundCurrency(cost - mine) : roundCurrency(-mine);
  if (balance === 0) return { error: 'Nothing is owed either way. Add it as a normal expense instead.' };
  return { myShare: mine, balance };
}

/** Open balance per person (unsettled rows only), largest amount first. */
export function getSplitBalances(splits = []) {
  const byPerson = new Map();
  for (const split of splits || []) {
    if (split?.settled_at) continue;
    const key = String(split?.person || '').trim();
    if (!key) continue;
    const entry = byPerson.get(key.toLowerCase()) || { person: key, balance: 0, count: 0 };
    entry.balance = roundCurrency(entry.balance + (Number(split.amount) || 0));
    entry.count += 1;
    byPerson.set(key.toLowerCase(), entry);
  }
  return [...byPerson.values()]
    .filter((entry) => entry.balance !== 0)
    .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
}

/** Ids of the unsettled rows for one person, so settling clears exactly what the balance shows. */
export function getOpenSplitIds(splits = [], person) {
  const key = String(person || '').trim().toLowerCase();
  return (splits || [])
    .filter((split) => !split?.settled_at && String(split?.person || '').trim().toLowerCase() === key)
    .map((split) => split.id);
}

export function getKnownPeople(splits = []) {
  const seen = new Map();
  for (const split of splits || []) {
    const name = String(split?.person || '').trim();
    if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
  }
  return [...seen.values()];
}
