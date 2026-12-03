import { roundCurrency } from './finance.js';
import { suggestCategory } from './merchantMemory.js';

/** RFC 4180 CSV: quoted fields, doubled quotes, CRLF or LF, and a leading BOM. */
export function parseCsv(text = '') {
  const source = String(text).replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ''));
}

const HEADER_PATTERNS = {
  date: /^(transaction )?date|^posted|^processed/i,
  description: /description|details|payee|particulars|memo|narrative|merchant|transaction$|^name$/i,
  amount: /^amount|^value$|^transaction amount/i,
  debit: /debit|withdrawal|money out|paid out/i,
  credit: /credit|deposit|money in|paid in/i,
};

/**
 * Bank statements put the header on the first row that names a date column; anything above it
 * is account details. Returns that row's index and the guessed column for each field (-1 if none).
 */
export function detectColumns(rows = []) {
  const headerIndex = Math.max(0, rows.findIndex((cells) => cells.some((cell) => HEADER_PATTERNS.date.test(cell.trim()))));
  const header = (rows[headerIndex] || []).map((cell) => cell.trim());
  const find = (pattern, skip = []) => header.findIndex((cell, i) => !skip.includes(i) && pattern.test(cell));
  const date = find(HEADER_PATTERNS.date);
  const debit = find(HEADER_PATTERNS.debit, [date]);
  const credit = find(HEADER_PATTERNS.credit, [date, debit]);
  const amount = find(HEADER_PATTERNS.amount, [date, debit, credit]);
  // Several banks split the description over Payee / Particulars / Code / Reference; the first match wins.
  const description = find(HEADER_PATTERNS.description, [date, debit, credit, amount]);
  return { headerIndex, header, columns: { date, description, amount, debit, credit } };
}

/** "$1,234.50", "-12.00", "(12.00)", "12.00 DR" → number; blank or unreadable → null. */
export function parseAmount(value) {
  let text = String(value ?? '').trim();
  if (!text) return null;
  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  if (/\bDR$/i.test(text)) {
    negative = true;
    text = text.replace(/\bDR$/i, '');
  }
  text = text.replace(/\bCR$/i, '').replace(/[^0-9.-]/g, '');
  if (text.startsWith('-')) {
    negative = !negative;
    text = text.slice(1);
  }
  const number = Number(text);
  if (!text || !Number.isFinite(number)) return null;
  return roundCurrency(negative ? -number : number);
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n) => String(n).padStart(2, '0');
const validDate = (y, m, d) => {
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
};

/**
 * Day-first or month-first for slash dates. Month-first only when some first number can't be
 * a month and none of the second numbers can't; New Zealand banks are day-first otherwise.
 */
export function detectDateOrder(values = []) {
  let firstOver12 = false;
  let secondOver12 = false;
  for (const value of values) {
    const match = String(value).trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
    if (!match) continue;
    if (Number(match[1]) > 12) firstOver12 = true;
    if (Number(match[2]) > 12) secondOver12 = true;
  }
  return secondOver12 && !firstOver12 ? 'mdy' : 'dmy';
}

/** Bank date text → 'yyyy-MM-dd', or null. */
export function parseBankDate(value, order = 'dmy') {
  const text = String(value ?? '').trim();
  let match = text.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})/);
  if (match) return validDate(Number(match[1]), Number(match[2]), Number(match[3]));
  match = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (match) {
    const year = Number(match[3]) < 100 ? 2000 + Number(match[3]) : Number(match[3]);
    const [day, month] = order === 'mdy' ? [Number(match[2]), Number(match[1])] : [Number(match[1]), Number(match[2])];
    return validDate(year, month, day);
  }
  match = text.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[A-Za-z]*[\s-](\d{2,4})/);
  if (match) {
    const month = MONTHS.indexOf(match[2].toLowerCase()) + 1;
    const year = Number(match[3]) < 100 ? 2000 + Number(match[3]) : Number(match[3]);
    return month ? validDate(year, month, Number(match[1])) : null;
  }
  return null;
}

/**
 * Turns statement rows into spending to import. With one amount column, money out is the
 * negative side when the file has both signs; a file with only positive amounts is treated as
 * all spending. Money in is counted but not imported.
 */
export function buildImportCandidates(rows = [], { headerIndex = 0, columns = {}, dateOrder = 'dmy' } = {}, { memory = null, existing = [] } = {}) {
  const body = rows.slice(headerIndex + 1);
  const cell = (cells, index) => (index >= 0 ? cells[index] ?? '' : '');
  const useDebitColumn = columns.debit >= 0;
  const singleAmounts = useDebitColumn ? [] : body.map((cells) => parseAmount(cell(cells, columns.amount))).filter((n) => n !== null);
  const outIsNegative = singleAmounts.some((n) => n < 0) && singleAmounts.some((n) => n > 0) ? true : singleAmounts.every((n) => n <= 0);

  const existingKeys = new Set(
    (existing || []).map((expense) => `${String(expense.date).slice(0, 10)}|${roundCurrency(Number(expense.amount)).toFixed(2)}`),
  );
  const seenInFile = new Map();

  let skippedIncome = 0;
  let unreadable = 0;
  const candidates = [];
  body.forEach((cells, index) => {
    const date = parseBankDate(cell(cells, columns.date), dateOrder);
    let spent = null;
    if (useDebitColumn) {
      const debit = parseAmount(cell(cells, columns.debit));
      if (debit) spent = Math.abs(debit);
      else if (parseAmount(cell(cells, columns.credit))) {
        skippedIncome += 1;
        return;
      }
    } else {
      const amount = parseAmount(cell(cells, columns.amount));
      if (amount !== null && amount !== 0) {
        const isOut = outIsNegative ? amount < 0 : amount > 0;
        if (!isOut) {
          skippedIncome += 1;
          return;
        }
        spent = Math.abs(amount);
      }
    }
    if (!date || !spent) {
      unreadable += 1;
      return;
    }
    const description = cell(cells, columns.description).trim().replace(/\s+/g, ' ') || 'Bank transaction';
    const key = `${date}|${spent.toFixed(2)}`;
    // Two identical rows in one statement are both real; only the first can match an expense already saved.
    const occurrence = (seenInFile.get(key) || 0) + 1;
    seenInFile.set(key, occurrence);
    const duplicate = occurrence === 1 && existingKeys.has(key);
    const suggestion = memory ? suggestCategory(memory, description) : null;
    candidates.push({
      key: `${index}`,
      date,
      description,
      amount: roundCurrency(spent),
      category: suggestion?.category || 'Other',
      categoryFromMemory: Boolean(suggestion),
      duplicate,
      include: !duplicate,
    });
  });
  return { candidates, skippedIncome, unreadable };
}
