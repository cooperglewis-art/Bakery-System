import { describe, expect, it } from 'vitest';
import {
  classify,
  describeStatus,
  fetchCandidates,
  indexTaxpayers,
  likePatterns,
  matchHolder,
  toTaxpayer,
  type Taxpayer,
} from '../src/comptroller';
import { businessNames } from '../src/names';

const taxpayer = (name: string, over: Partial<Taxpayer> = {}): Taxpayer => ({
  number: '32000000001', name, city: 'SAN ANTONIO', state: 'TX', zip: '78205', orgType: '', sosFileNumber: '1',
  sosStatusDate: '2020-01-01', sosCode: 'A', rightCode: 'A', exempt: false, ...over,
});

const match = (holder: string, list: Taxpayer[]) => {
  const [name] = businessNames(holder);
  return matchHolder(name, holder, indexTaxpayers(list));
};

/** Same meaning as SQL LIKE, to check patterns without the server. */
const like = (pattern: string, value: string) =>
  new RegExp(`^${pattern.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&').replace(/%/g, '.*')}$`).test(value);

describe('classify', () => {
  it.each([
    ['N', 'F', 'CHARTER_FORFEITED'],
    ['A', 'F', 'CHARTER_FORFEITED'],
    ['N', 'A', 'RIGHT_FORFEITED'],
    ['N', '', 'RIGHT_FORFEITED'],
    ['A', 'T', 'SOS_INACTIVE'],
    ['I', 'A', 'SOS_INACTIVE'],
    ['', 'A', 'SOS_INACTIVE'],
    ['U', 'A', 'NOT_ESTABLISHED'],
    ['A', 'A', 'ACTIVE'],
    ['D', 'R', 'ACTIVE'],
  ])('right %j and SOS %j is %s', (rightCode, sosCode, status) => {
    expect(classify({ rightCode, sosCode })).toBe(status);
  });

  it('names a code that the record layout does not define', () => {
    expect(describeStatus(taxpayer('X', { sosCode: 'V' }))).toContain('code V, not in the record layout');
  });
});

describe('likePatterns', () => {
  it.each([
    ["J&K Ranch D'Angelo, Ltd.", "J & K RANCH D'ANGELO, LTD."],
    ['Sample Land Mgmt., Ltd.', 'SAMPLE LAND MANAGEMENT, LTD.'],
    ['Example Rd. Partners LLC', 'EXAMPLE ROAD PARTNERS LLC'],
    ['Hwy 99 Sampleville Partners, Ltd.', 'HWY 99 SAMPLEVILLE PARTNERS, LTD.'],
    ['The Acme Company', 'THE ACME COMPANY'],
    ['QX777 Partners, LLC', 'QX 777 PARTNERS, LLC'],
    ['QX 7, LTD', 'Q X 7, LTD.'],
    ['Q.R.S. Ministries, Inc.', 'Q.R.S. MINISTRIES, INC.'],
    ['Q.H. Example & Son, Inc.', 'Q. H. EXAMPLE & SON LLC'],
    ['Q-Bar Ranch, LLC', 'Q BAR RANCH LLC'],
    ['Q9 Land and Cattle, LP', 'Q9 LAND & CATTLE, LP'],
  ])('%s finds %s', (holder, onFile) => {
    expect(likePatterns(holder).some((p) => like(p, onFile))).toBe(true);
  });

  it('never lets a quote into the query', () => {
    expect(likePatterns("O'Brien's Farm, Inc.").join('')).not.toContain("'");
  });
});

describe('matchHolder', () => {
  it('is high for one exact match', () => {
    const m = match('Example Farms, Ltd.', [taxpayer('EXAMPLE FARMS, LTD.', { rightCode: 'N' }), taxpayer('EXAMPLE ENTERPRISES, LLC')]);
    expect(m).toMatchObject({ status: 'RIGHT_FORFEITED', confidence: 'high', score: 1 });
  });

  it('drops to medium when two taxpayers share the name, and lists both statuses', () => {
    const m = match('Example Investments, LLC', [
      taxpayer('EXAMPLE INVESTMENTS LLC', { number: '1' }),
      taxpayer('EXAMPLE INVESTMENTS, LLC', { number: '2', rightCode: 'N' }),
    ]);
    expect(m.confidence).toBe('medium');
    expect(m.reason).toContain('2 taxpayers match equally well (ACTIVE, RIGHT_FORFEITED)');
  });

  it('uses the stated home state to choose between two companies with one name', () => {
    const m = match('QQX Investments, LLC, a Louisiana limited liability company', [
      taxpayer('QQX INVESTMENTS LLC', { number: '1', orgType: 'CL', rightCode: 'N' }),
      taxpayer('QQX INVESTMENTS LLC', { number: '2', orgType: 'CI' }),
    ]);
    expect(m).toMatchObject({ status: 'ACTIVE', confidence: 'high' });
    expect(m.taxpayer?.number).toBe('2');
  });

  it('keeps a different entity type out of high confidence', () => {
    expect(match('Dos Ejemplos, LLC', [taxpayer('DOS EJEMPLOS LP', { rightCode: 'N' })]).confidence).toBe('medium');
  });

  it('keeps a name inside a longer holder text out of high confidence', () => {
    const m = match('John Q. Sample and Example Money, LLC', [taxpayer('EXAMPLE MONEY LLC')]);
    expect(m).toMatchObject({ name: 'Example Money, LLC', confidence: 'medium', score: 1 });
  });

  it('keeps a cut-off EAA name out of high confidence', () => {
    const holder = `Example Farms, Ltd. c/o ${'x'.repeat(80)}`;
    expect(match(holder, [taxpayer('EXAMPLE FARMS, LTD.')]).confidence).toBe('medium');
  });

  it('tries the other registered name after "aka"', () => {
    const m = match('QXZ Enterprises, LLC aka QXZ Land Holdings, LLC', [taxpayer('QXZ LAND HOLDINGS, LLC')]);
    expect(m).toMatchObject({ name: 'QXZ Land Holdings, LLC', confidence: 'high' });
  });

  it('reports no record without claiming the entity is dead', () => {
    expect(match('Sample Investments, LP', [taxpayer('SAMPLER HOLDINGS LP')])).toMatchObject({
      taxpayer: null, status: 'NO_ACTIVE_RECORD', confidence: 'none',
    });
  });
});

describe('fetchCandidates', () => {
  const row = { taxpayer_number: ' 1 ', taxpayer_name: 'EXAMPLE FARMS, LTD.', sos_status_date: '2008-10-16T00:00:00.000', right_to_transact_business_code: 'N\n' };
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  it('trims padded codes and removes duplicates', async () => {
    const found = await fetchCandidates(['Example Farms, Ltd.', 'Sample Investments, LP'], async () => reply([row, row]));
    expect(found).toEqual([toTaxpayer(row)]);
    expect(found[0]).toMatchObject({ number: '1', rightCode: 'N', sosStatusDate: '2008-10-16' });
  });

  it('fails instead of using a cut-off answer', async () => {
    await expect(fetchCandidates(['Example Farms'], async () => reply(Array(50_000).fill(row)))).rejects.toThrow(/row limit/);
  });

  it('fails on a refused query', async () => {
    await expect(fetchCandidates(['Example Farms'], async () => reply({ message: 'bad' }, 400))).rejects.toThrow(/answered 400/);
  });
});
