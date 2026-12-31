import {
  DATASET_URL,
  DEAD_STATUSES,
  describeStatus,
  matchHolder,
  taxpayerUrl,
  type IndexedTaxpayer,
  type Match,
} from './comptroller';
import { EAA_LIST_URL, type Permit } from './eaa';
import { businessNames, type HolderName } from './names';

export const COLUMNS = [
  'rank', 'label', 'permit', 'holder', 'county', 'use', 'base_acre_feet', 'unrestricted_acre_feet',
  'holder_total_unrestricted', 'entity_status', 'status_detail', 'confidence', 'match_score', 'matched_from',
  'matched_taxpayer', 'taxpayer_number', 'taxpayer_city', 'match_reason', 'notes', 'status_as_of',
  'permit_source', 'status_source', 'status_lookup',
];

export type Row = Record<string, string | number>;

export interface Report {
  /** High-confidence name match to an entity with a forfeited or ended status. */
  leads: Row[];
  /** Everything that a person has to settle first. */
  review: Row[];
  counts: { permits: number; businessHolders: number; activeHolders: number };
}

interface Found {
  permit: Permit;
  name: HolderName;
  match: Match;
  total: number;
  namesOnPermit: number;
}

function notes({ permit, name, match, namesOnPermit }: Found): string {
  const out: string[] = [];
  if (/\b(trustee|receiver|bankruptcy)\b/i.test(permit.holder)) out.push('holder text names a trustee, receiver or bankruptcy estate');
  if (namesOnPermit > 1) out.push(`one of ${namesOnPermit} businesses named on this permit`);
  if (match.status === 'NO_ACTIVE_RECORD') {
    out.push('the public list leaves out entities whose franchise tax account has ended, but a rename, merger or typo looks the same');
    if (expectedAbsent(name)) out.push('general partnerships of individuals owe no franchise tax, so absence says little');
  }
  if (permit.base > 0) out.push('base water passes with the irrigated land');
  return out.join('; ');
}

const expectedAbsent = (name: HolderName) => name.typeHint === 'GP' || /\bGP\s*$/i.test(name.name);

/** 0 is best: an official dead status, then no record, then no record that means little, then active. */
function tier({ match, name }: Found): number {
  if (DEAD_STATUSES.includes(match.status)) return 0;
  if (match.status === 'NO_ACTIVE_RECORD') return expectedAbsent(name) ? 2 : 1;
  return 3;
}

export function buildReport(permits: Permit[], index: Map<string, IndexedTaxpayer[]>, listDate: string): Report {
  const totals = new Map<string, number>();
  for (const p of permits) totals.set(p.holder, (totals.get(p.holder) ?? 0) + p.unrestricted);

  const matches = new Map<string, { name: HolderName; match: Match }[]>();
  for (const { holder } of permits) {
    if (!matches.has(holder)) {
      matches.set(holder, businessNames(holder).map((name) => ({ name, match: matchHolder(name, holder, index) })));
    }
  }
  const holders = [...matches.values()].filter((m) => m.length > 0);
  const settledActive = ({ match }: { match: Match }) => match.confidence === 'high' && !DEAD_STATUSES.includes(match.status);

  const found: Found[] = permits.flatMap((permit) => {
    const named = matches.get(permit.holder) ?? [];
    return named
      .filter((m) => !settledActive(m))
      .map((m) => ({ permit, ...m, total: totals.get(permit.holder) ?? 0, namesOnPermit: named.length }));
  });
  found.sort(
    (a, b) =>
      tier(a) - tier(b) ||
      b.total - a.total ||
      a.permit.holder.localeCompare(b.permit.holder) ||
      b.permit.unrestricted - a.permit.unrestricted ||
      b.permit.base - a.permit.base,
  );

  const isLead = (f: Found) => f.match.confidence === 'high' && DEAD_STATUSES.includes(f.match.status);
  const toRow = (f: Found, i: number): Row => {
    const { permit, match } = f;
    const t = match.taxpayer;
    return {
      rank: i + 1,
      label: isLead(f) ? 'LEAD' : tier(f) < 3 ? 'LEAD, unconfirmed' : 'CHECK MATCH',
      permit: permit.permitNo,
      holder: permit.holder,
      county: permit.county,
      use: permit.use,
      base_acre_feet: permit.base,
      unrestricted_acre_feet: permit.unrestricted,
      holder_total_unrestricted: Number(f.total.toFixed(3)),
      entity_status: match.status,
      status_detail: t ? describeStatus(t) : '',
      confidence: match.confidence,
      match_score: match.score,
      matched_from: match.name,
      matched_taxpayer: t?.name ?? '',
      taxpayer_number: t?.number ?? '',
      taxpayer_city: t ? `${t.city}, ${t.state}` : '',
      match_reason: match.reason,
      notes: notes(f),
      status_as_of: listDate,
      permit_source: EAA_LIST_URL,
      status_source: t ? `https://data.texas.gov/resource/9cir-efmm.json?taxpayer_number=${t.number}` : DATASET_URL,
      status_lookup: t ? taxpayerUrl(t.number) : 'https://comptroller.texas.gov/taxes/franchise/account-status/search',
    };
  };
  return {
    leads: found.filter(isLead).map(toRow),
    review: found.filter((f) => !isLead(f)).map(toRow),
    counts: {
      permits: permits.length,
      businessHolders: holders.length,
      activeHolders: holders.filter((m) => m.every(settledActive)).length,
    },
  };
}
