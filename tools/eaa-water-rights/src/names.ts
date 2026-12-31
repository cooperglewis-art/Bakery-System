export type EntityType = 'LLC' | 'CORP' | 'LP' | 'LLP' | 'GP';

export interface NormalizedName {
  /** Name without its legal suffix, e.g. "LONGHORN RANCH". */
  core: string;
  /** Core plus a canonical suffix, e.g. "LONGHORN RANCH INC". */
  full: string;
  type: EntityType | null;
}

export interface HolderName {
  name: string;
  /** Set when the holder text says the form ("a Texas general partnership") but the name has no suffix. */
  typeHint: EntityType | null;
  /** The name was cut out of a longer holder text, so a match is never better than uncertain. */
  partial: boolean;
  /** "Jane Doe and Example Money, LLC" may hold a shorter name after each "and". Tried if the whole fails. */
  tails: string[];
  /** Other registered names for the same holder, from "aka" or "dba". */
  aliases: string[];
  /** Whether the holder text says it was formed outside Texas. Null when it does not say. */
  foreign: boolean | null;
}

const SUFFIX_WORDS: Record<string, string> = {
  INCORPORATED: 'INC', INC: 'INC',
  CORPORATION: 'CORP', CORP: 'CORP',
  COMPANY: 'CO', CO: 'CO',
  LLC: 'LLC', LC: 'LLC',
  LIMITED: 'LTD', LTD: 'LTD', LP: 'LP',
  LLP: 'LLP', GP: 'GP',
};

export const ABBREVIATIONS: Record<string, string> = {
  BROS: 'BROTHERS', MGMT: 'MANAGEMENT', MGT: 'MANAGEMENT', INVS: 'INVESTMENTS', PROP: 'PROPERTIES',
  PROPS: 'PROPERTIES', DEV: 'DEVELOPMENT', ASSOC: 'ASSOCIATION', ASSN: 'ASSOCIATION', INTL: 'INTERNATIONAL',
  ENT: 'ENTERPRISES', SAINT: 'ST', RD: 'ROAD', HWY: 'HIGHWAY',
};

const PHRASES: [RegExp, string][] = [
  [/\bLIMITED LIABILITY (COMPANY|CO)\b/g, 'LLC'],
  [/\bLIMITED LIABILITY PARTNERSHIP\b/g, 'LLP'],
  [/\bLIMITED PARTNERSHIP\b/g, 'LP'],
  [/\bGENERAL PARTNERSHIP\b/g, 'GP'],
  [/\bL L C\b/g, 'LLC'],
  [/\bL L P\b/g, 'LLP'],
  [/\bL P\b/g, 'LP'],
  [/\bL C\b/g, 'LC'],
];

/** Uppercase, drop accents and punctuation, spell out "&", and join split initials ("J. C." to "JC"). */
export function cleanTokens(raw: string): string[] {
  let s = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/['’`]/g, '')
    .replace(/&/g, ' AND ')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
  for (const [re, to] of PHRASES) s = s.replace(re, to);
  s = s.replace(/\b[A-Z](?: [A-Z])+\b/g, (run) => run.replace(/ /g, ''));
  return s === '' ? [] : s.split(' ');
}

function typeOf(suffix: string[]): EntityType | null {
  if (suffix.length === 0) return null;
  const last = suffix[suffix.length - 1];
  // "Ltd. Co." is an old style for a Texas LLC, while "Co., Ltd." is a limited partnership.
  if (last === 'CO' && suffix[suffix.length - 2] === 'LTD') return 'LLC';
  if (last === 'LLC' || last === 'LLP' || last === 'GP') return last;
  if (last === 'LTD' || last === 'LP') return 'LP';
  return 'CORP';
}

export function normalizeName(raw: string, typeHint: EntityType | null = null): NormalizedName {
  const tokens = cleanTokens(raw);
  if (tokens[tokens.length - 1] === 'THE') tokens.pop();
  if (tokens.length > 1 && tokens[0] === 'THE') tokens.shift();
  let end = tokens.length;
  while (end > 1 && tokens[end - 1] in SUFFIX_WORDS) end--;
  const suffix = tokens.slice(end).map((t) => SUFFIX_WORDS[t]);
  const core = tokens.slice(0, end).map((t) => ABBREVIATIONS[t] ?? t).join(' ');
  // Texas limited partnerships use "Ltd." and "LP" interchangeably, so both become LP.
  const canonical = suffix.join(' ').replace(/\bLTD CO\b/, 'LLC').replace(/\bLTD\b/g, 'LP').replace(/\bLP LP\b/, 'LP');
  const type = typeOf(suffix) ?? typeHint;
  return { core, full: `${core} ${canonical}`.trim(), type };
}

const SUFFIX = String.raw`(?:incorporated|inc|corporation|corp|company|co|l\.?l\.?c|l\.?l\.?p|l\.?c|limited\s+liability\s+company|limited\s+partnership|limited|ltd|l\.?p|gp)`;
const HAS_SUFFIX = new RegExp(String.raw`\b${SUFFIX}\b\.?\s*$`, 'i');
const SPLIT_AFTER_SUFFIX = new RegExp(
  String.raw`(\b${SUFFIX}\b\.?)(?:\s*[;/]\s*(?:and\s+)?|\s*,?\s+(?:and|&)\s+|\s*,\s+(?!${SUFFIX}\b))`,
  'gi',
);
const BY_MANAGER = new RegExp(String.raw`(\b${SUFFIX}\b\.?),?\s+by\s.*$`, 'i');
const DESCRIPTOR =
  /,?\s*\ban?\s+((?:[A-Z][a-z]+\s+){1,2})(?:non-?profit\s+)?(?:cemetery\s+)?(limited\s+liability\s+company|limited\s+partnership|general\s+partnership|corpor\w*)/gi;
const GENERAL_PARTNERSHIP = /,\s*a\s+general\s+partnership/i;
const GOVERNMENT = /\b(city|county|town|village) of\b(?!.*\b(inc|llc|ltd|lp)\b)|\bmunicipal corporation\b|\b(school|hospital|utility|improvement|services) district\b|\bcounty, texas\b/i;

function descriptorType(words: string): EntityType {
  const w = words.toLowerCase();
  if (w.includes('liability')) return 'LLC';
  if (w.startsWith('limited')) return 'LP';
  if (w.startsWith('general')) return 'GP';
  return 'CORP';
}

/** Pull the business names out of an EAA holder. Returns [] for people, trusts, churches and governments. */
export function businessNames(holder: string): HolderName[] {
  const text = holder.replace(/\s+/g, ' ').trim();
  if (GOVERNMENT.test(text)) return [];

  let typeHint: EntityType | null = GENERAL_PARTNERSHIP.test(text) ? 'GP' : null;
  let foreign: boolean | null = null;
  let s = text.replace(GENERAL_PARTNERSHIP, '').replace(DESCRIPTOR, (_m, state: string, kind: string) => {
    typeHint = typeHint ?? descriptorType(kind);
    foreign = !/texas/i.test(state);
    return '';
  });
  s = s.replace(/,?\s+(?:c\/o|managed by|acting by and through)\b.*$/i, '').replace(BY_MANAGER, '$1');

  const inOffice = s.match(/\b(?:trustee|receiver|estate)\b.*\bestate of\s+(.*)$/i) ?? s.match(/\breceiver (?:for|of)\s+(.*)$/i);
  let partial = false;
  if (inOffice) {
    s = inOffice[1];
    partial = true;
  }

  const spellings = s.split(/,?\s+(?:d\/b\/a|dba|aka|a\/k\/a)\s+/i);
  const named = spellings.filter((a) => HAS_SUFFIX.test(a) || SPLIT_AFTER_SUFFIX.test(resetRegex(a)));
  const legal = named.length > 0 ? named : typeHint ? [spellings[0]] : [];

  const found: HolderName[] = [];
  for (const [i, spelling] of legal.entries()) {
    if (i > 0 && found.length > 0) {
      found[found.length - 1].aliases.push(spelling.trim());
      continue;
    }
    for (const piece of spelling.replace(SPLIT_AFTER_SUFFIX, '$1\u0000').split('\u0000')) {
      const segments = piece.split('/');
      for (const segment of segments) {
        if (!HAS_SUFFIX.test(segment) && !(typeHint && legal.length === 1 && segments.length === 1)) continue;
        const name = segment.replace(/^[\s,;]*(?:and\s+)?/i, '').replace(/[\s,;]+$/, '');
        if (!name || found.some((f) => f.name === name)) continue;
        const parts = name.split(/,?\s+and\s+(?:the\s+)?/i);
        const tails = parts
          .map((_, i) => parts.slice(i).join(' and '))
          .slice(1)
          .filter((t) => normalizeName(t).core.includes(' '));
        found.push({ name, typeHint, partial: partial || segments.length > 1, tails, aliases: [], foreign });
      }
    }
  }
  return found;
}

function resetRegex(value: string): string {
  SPLIT_AFTER_SUFFIX.lastIndex = 0;
  return value;
}

/** 1 for equal strings, falling toward 0 with edit distance. */
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}

export interface NameScore {
  score: number;
  reason: string;
}

/** "QX777 PARTNERS" and "QX 777 PARTNERS" are one name. */
export function squash(core: string): string {
  return core.replace(/ /g, '');
}

export function scoreNames(a: NormalizedName, b: NormalizedName): NameScore {
  const sameType = a.type !== null && a.type === b.type;
  if (a.full === b.full && sameType) return { score: 1, reason: 'same name and suffix' };
  if (squash(a.core) === squash(b.core) && a.core !== b.core && sameType) return { score: 0.9, reason: 'same name, spaced differently' };
  if (a.core === b.core && sameType) return { score: 0.9, reason: 'same name, suffix written differently' };
  if (a.core === b.core && (a.type === null || b.type === null)) return { score: 0.75, reason: 'same name, entity type missing on one side' };
  if (a.core === b.core) return { score: 0.6, reason: `same name, different entity type (${a.type} and ${b.type})` };
  const sim = similarity(a.core, b.core);
  if (sim >= 0.85 && sameType) return { score: Number((sim * 0.65).toFixed(2)), reason: 'similar name' };
  return { score: 0, reason: 'different name' };
}
