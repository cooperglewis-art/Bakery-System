import { ABBREVIATIONS, normalizeName, scoreNames, squash, type HolderName, type NormalizedName } from './names';

/** "Active Franchise Taxpayers", published by the Texas Comptroller as public domain data. */
export const DATASET_URL = 'https://data.texas.gov/d/9cir-efmm';
const API_URL = 'https://data.texas.gov/resource/9cir-efmm.json';
const ROW_LIMIT = 50_000;
const BATCH = 10;

export interface Taxpayer {
  number: string;
  name: string;
  city: string;
  state: string;
  zip: string;
  orgType: string;
  sosFileNumber: string;
  sosStatusDate: string;
  sosCode: string;
  rightCode: string;
  exempt: boolean;
}

export type Status =
  | 'CHARTER_FORFEITED'
  | 'RIGHT_FORFEITED'
  | 'SOS_INACTIVE'
  | 'NOT_ESTABLISHED'
  | 'ACTIVE'
  | 'NO_ACTIVE_RECORD';

export const DEAD_STATUSES: Status[] = ['CHARTER_FORFEITED', 'SOS_INACTIVE', 'RIGHT_FORFEITED'];

// Meanings from the Comptroller's record layout, "Franchise Layout.docx", attached to the dataset.
const RIGHT: Record<string, string> = {
  A: 'Active',
  D: 'Active, eligible for termination or withdrawal',
  N: 'Forfeited',
  I: 'Franchise tax involuntarily ended',
  U: 'Franchise tax not established',
  '': 'Franchise tax ended',
};
const SOS: Record<string, string> = {
  A: 'Active', B: 'Consolidated', C: 'Converted', D: 'Dissolved', E: 'Expired', F: 'Forfeited franchise tax',
  G: 'Miscellaneous', I: 'Closed by FDIC', J: 'State charter pulled', K: 'Forfeited registered agent',
  L: 'Forfeited registered office', M: 'Merger', N: 'Forfeited hot check', P: 'Forfeited court order',
  R: 'Reinstated', T: 'Terminated', W: 'Withdrawn', Y: 'Dead at conversion 69', Z: 'Dead at conversion 83',
};
const SOS_FORFEITED = ['F', 'J', 'K', 'L', 'N', 'P'];
const SOS_ENDED = ['B', 'C', 'D', 'E', 'I', 'M', 'T', 'W', 'Y', 'Z'];

export function classify(t: Pick<Taxpayer, 'rightCode' | 'sosCode'>): Status {
  if (SOS_FORFEITED.includes(t.sosCode)) return 'CHARTER_FORFEITED';
  if (SOS_ENDED.includes(t.sosCode)) return 'SOS_INACTIVE';
  if (t.rightCode === 'N') return 'RIGHT_FORFEITED';
  if (t.rightCode === 'I' || t.rightCode === '') return 'SOS_INACTIVE';
  if (t.rightCode === 'U') return 'NOT_ESTABLISHED';
  return 'ACTIVE';
}

export function describeStatus(t: Taxpayer): string {
  const right = RIGHT[t.rightCode] ?? `code ${t.rightCode}, not in the record layout`;
  const sos = t.sosCode ? (SOS[t.sosCode] ?? `code ${t.sosCode}, not in the record layout`) : 'no code';
  const date = t.sosStatusDate ? ` (${t.sosStatusDate})` : '';
  return `Right to transact business: ${right}; Secretary of State: ${sos}${date}`;
}

export function taxpayerUrl(number: string): string {
  return `https://comptroller.texas.gov/taxes/franchise/account-status/search/${number}`;
}

const LONG_FORMS = new Set(Object.values(ABBREVIATIONS));

/**
 * SQL LIKE patterns that find a name despite punctuation, "&", a leading "The" and abbreviations.
 * They are deliberately loose. scoreNames() decides what counts as a match.
 * Each starts with as many fixed letters as it can, because the server is slow on "J%K%".
 */
export function likePatterns(name: string): string[] {
  // "QX777" may be on file as "QX 777".
  const tokens = normalizeName(name).core.replace(/([A-Z])(?=\d)|(\d)(?=[A-Z])/g, '$& ').split(' ');
  const [first] = tokens;
  let heads: string[];
  let used = 1;
  if (tokens.length > 2 && tokens[1] === 'AND' && first.length <= 2 && tokens[2].length <= 2) {
    heads = [`${first}&${tokens[2]}`, `${first} & ${tokens[2]}`, `${first} AND ${tokens[2]}`];
    used = 3;
  } else if (/^[A-Z]{1,2}$/.test(first) && /^\d/.test(tokens[1] ?? '')) {
    const dotted = `${first.split('').join('.')}.`;
    heads = ['', ' ', '-'].map((sep) => first + sep + tokens[1]).concat(dotted + tokens[1], `${dotted} ${tokens[1]}`, `${first.split('').join(' ')} ${tokens[1]}`);
    used = 2;
  } else if (/^[A-Z]$/.test(first)) {
    heads = [' ', '.', '-'].map((sep) => first + sep);
  } else if (/^[A-Z]{2,3}$/.test(first)) {
    const letters = first.split('');
    heads = [first, `${letters.join('.')}.`, `${letters.join('. ')}.`, letters.join(' '), letters.join('-')];
  } else if (LONG_FORMS.has(first)) {
    heads = [first, ...Object.keys(ABBREVIATIONS).filter((short) => ABBREVIATIONS[short] === first)];
  } else {
    heads = [tokens.length === 1 ? first : first.slice(0, 5)];
  }
  // A "%" after the first letter lets "DHANIS" find "D'HANIS" and "USA" find "U.S.A.".
  const tail = tokens
    .slice(used)
    .filter((t) => t !== 'AND' && !LONG_FORMS.has(t))
    .map((t) => (t.length <= 3 ? `${t.split('').join('%')}%` : `${t[0]}%${t.slice(1, 4)}%`))
    .join('');
  return [...heads, `THE ${heads[0]}`].map((h) => `${h}%${tail}`);
}

type Row = Record<string, string | undefined>;

export function toTaxpayer(r: Row): Taxpayer {
  const v = (k: string) => (r[k] ?? '').trim();
  return {
    number: v('taxpayer_number'),
    name: v('taxpayer_name'),
    city: v('taxpayer_city'),
    state: v('taxpayer_state'),
    zip: v('taxpayer_zip'),
    orgType: v('taxpayer_organizational_type'),
    sosFileNumber: v('secretary_of_state_sos_or_coa_file_number'),
    sosStatusDate: v('sos_status_date').slice(0, 10),
    sosCode: v('sos_status_code'),
    rightCode: v('right_to_transact_business_code'),
    exempt: v('current_exempt_reason_code') !== '' && v('current_exempt_reason_code') !== '00',
  };
}

async function fetchRows(where: string, fetcher: typeof fetch): Promise<Row[]> {
  const url = `${API_URL}?${new URLSearchParams({ $where: where, $limit: String(ROW_LIMIT) })}`;
  for (let attempt = 1; ; attempt++) {
    const res = await fetcher(url, { signal: AbortSignal.timeout(90_000) });
    if (res.ok) {
      const rows = (await res.json()) as Row[];
      if (rows.length >= ROW_LIMIT) throw new Error(`Query hit the ${ROW_LIMIT}-row limit, so results would be cut off: ${where}`);
      return rows;
    }
    if (attempt === 4 || (res.status !== 429 && res.status < 500)) {
      throw new Error(`data.texas.gov answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
    }
    await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
  }
}

/** Fetch every taxpayer whose name could match one of these, a few queries at a time. */
export async function fetchCandidates(names: string[], fetcher: typeof fetch = fetch): Promise<Taxpayer[]> {
  const patterns = [...new Set(names.flatMap(likePatterns))];
  const batches: string[][] = [];
  for (let i = 0; i < patterns.length; i += BATCH) batches.push(patterns.slice(i, i + BATCH));
  const found = new Map<string, Taxpayer>();
  const worker = async () => {
    for (let b = batches.shift(); b; b = batches.shift()) {
      const where = b.map((p) => `taxpayer_name like '${p}'`).join(' OR ');
      for (const row of await fetchRows(where, fetcher)) {
        const t = toTaxpayer(row);
        found.set(`${t.number}|${t.sosFileNumber}`, t);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return [...found.values()];
}

export type Confidence = 'high' | 'medium' | 'low' | 'none';

export interface Match {
  /** The part of the holder text that was matched. */
  name: string;
  taxpayer: Taxpayer | null;
  status: Status;
  confidence: Confidence;
  score: number;
  reason: string;
}

export interface IndexedTaxpayer {
  taxpayer: Taxpayer;
  normalized: NormalizedName;
}

// The record layout's organization types, reduced to the forms that a suffix can show.
function orgForm(orgType: string): NormalizedName['type'] {
  if (['CL', 'CI', 'L'].includes(orgType)) return 'LLC';
  if (['PL', 'PF'].includes(orgType)) return 'LP';
  if (['PX', 'PY'].includes(orgType)) return 'LLP';
  if (['P', 'PB', 'PI', 'PV', 'J'].includes(orgType)) return 'GP';
  if (['C', 'CT', 'CF', 'CN', 'CM', 'CP', 'CU'].includes(orgType)) return 'CORP';
  return null;
}

// Companies formed outside Texas.
const FOREIGN_ORGS = ['CI', 'CF', 'CM', 'CU', 'PF', 'PY', 'TF', 'AC'];

/** Index by the first two letters of the name, so that each holder is scored against few rows. */
export function indexTaxpayers(taxpayers: Taxpayer[]): Map<string, IndexedTaxpayer[]> {
  const index = new Map<string, IndexedTaxpayer[]>();
  for (const taxpayer of taxpayers) {
    const normalized = normalizeName(taxpayer.name, orgForm(taxpayer.orgType));
    const key = squash(normalized.core).slice(0, 2);
    const bucket = index.get(key);
    if (bucket) bucket.push({ taxpayer, normalized });
    else index.set(key, [{ taxpayer, normalized }]);
  }
  return index;
}

/** The EAA export cuts holder names at 100 characters. */
const EAA_NAME_LIMIT = 100;

function matchName(raw: string, name: HolderName, partial: boolean, holder: string, index: Map<string, IndexedTaxpayer[]>): Match {
  const wanted = normalizeName(raw, name.typeHint);
  const scored = (index.get(squash(wanted.core).slice(0, 2)) ?? [])
    .map((c) => ({ ...c, ...scoreNames(wanted, c.normalized) }))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score || a.taxpayer.number.localeCompare(b.taxpayer.number));
  if (scored.length === 0) {
    return {
      name: raw,
      taxpayer: null,
      status: 'NO_ACTIVE_RECORD',
      confidence: 'none',
      score: 0,
      reason: 'no similar name in the active franchise taxpayer list',
    };
  }
  let ties = scored.filter((c) => c.score === scored[0].score);
  // "a Louisiana limited liability company" settles which of two same-named companies this is.
  const sameOrigin = ties.filter((c) => FOREIGN_ORGS.includes(c.taxpayer.orgType) === name.foreign);
  if (sameOrigin.length > 0) ties = sameOrigin;
  const best = ties[0];
  const caveats: string[] = [];
  if (ties.length > 1) {
    const statuses = [...new Set(ties.map((c) => classify(c.taxpayer)))].join(', ');
    caveats.push(`${ties.length} taxpayers match equally well (${statuses})`);
  }
  if (partial) caveats.push('name taken from a longer holder text');
  if (holder.length >= EAA_NAME_LIMIT) caveats.push('EAA cuts long holder names');
  let confidence: Confidence = best.score >= 0.9 ? 'high' : best.score >= 0.6 ? 'medium' : 'low';
  if (caveats.length > 0 && confidence === 'high') confidence = 'medium';
  return {
    name: raw,
    taxpayer: best.taxpayer,
    status: classify(best.taxpayer),
    confidence,
    score: best.score,
    reason: [best.reason, ...caveats].join('; '),
  };
}

/** Match the whole name first. Fall back to another name for it, or a shorter one, only if that scores better. */
export function matchHolder(name: HolderName, holder: string, index: Map<string, IndexedTaxpayer[]>): Match {
  return [
    ...name.aliases.map((alias) => matchName(alias, name, name.partial, holder, index)),
    ...name.tails.map((tail) => matchName(tail, name, true, holder, index)),
  ].reduce((best, m) => (m.score > best.score ? m : best), matchName(name.name, name, name.partial, holder, index));
}

/** When the Comptroller last updated the list. */
export async function fetchListDate(fetcher: typeof fetch = fetch): Promise<string> {
  const res = await fetcher('https://data.texas.gov/api/views/9cir-efmm.json', { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`data.texas.gov answered ${res.status} for the list's description`);
  const { rowsUpdatedAt } = (await res.json()) as { rowsUpdatedAt: number };
  return new Date(rowsUpdatedAt * 1000).toISOString().slice(0, 10);
}
