import { describe, expect, it } from 'vitest';
import { businessNames, normalizeName, scoreNames, similarity } from '../src/names';

const names = (holder: string) => businessNames(holder).map((n) => n.name);
const score = (a: string, b: string) => scoreNames(normalizeName(a), normalizeName(b)).score;

describe('normalizeName', () => {
  it.each([
    ['Longhorn Ranch, Inc.', 'LONGHORN RANCH', 'LONGHORN RANCH INC', 'CORP'],
    ['The Acme Company', 'ACME', 'ACME CO', 'CORP'],
    ['XYZ Center L.L.C.', 'XYZ CENTER', 'XYZ CENTER LLC', 'LLC'],
    ['Q.R.S. Ministries, Inc. ', 'QRS MINISTRIES', 'QRS MINISTRIES INC', 'CORP'],
    ['J&K Ranch D\'Angelo, Ltd.', 'J AND K RANCH DANGELO', 'J AND K RANCH DANGELO LP', 'LP'],
    ['Example Land, Ltd. Co.', 'EXAMPLE LAND', 'EXAMPLE LAND LLC', 'LLC'],
    ['Sample Holding Co., Ltd.', 'SAMPLE HOLDING', 'SAMPLE HOLDING CO LP', 'LP'],
    ['Sample Group, LLP', 'SAMPLE GROUP', 'SAMPLE GROUP LLP', 'LLP'],
    ['Example Ranch Limited Partnership', 'EXAMPLE RANCH', 'EXAMPLE RANCH LP', 'LP'],
    ['Example Farms', 'EXAMPLE FARMS', 'EXAMPLE FARMS', null],
  ])('%s', (raw, core, full, type) => {
    expect(normalizeName(raw)).toEqual({ core, full, type });
  });

  it('keeps a name made only of suffix words', () => {
    expect(normalizeName('Company LLC').core).toBe('COMPANY');
  });

  it('handles an empty name', () => {
    expect(normalizeName(' ,. ')).toEqual({ core: '', full: '', type: null });
  });
});

describe('businessNames', () => {
  it('drops the state description', () => {
    expect(names('Test SPH, LTD., A Texas Limited Partnership')).toEqual(['Test SPH, LTD.']);
  });

  it('takes the form from the description when the name has no suffix', () => {
    expect(businessNames('Imaginary Brothers, a Texas General Partnership')).toMatchObject([
      { name: 'Imaginary Brothers', typeHint: 'GP', partial: false, foreign: false },
    ]);
  });

  it('splits joint holders', () => {
    expect(names('Sample Village, Ltd. and Q.C. Sample, Ltd.')).toEqual(['Sample Village, Ltd.', 'Q.C. Sample, Ltd.']);
    expect(names('Spoon Land & Cattle, LLC; and Sample Cattle Company, Inc.')).toEqual([
      'Spoon Land & Cattle, LLC',
      'Sample Cattle Company, Inc.',
    ]);
  });

  it('does not split a suffix word inside a name', () => {
    expect(names('Example Land and Cattle Company of Texas L.L.C.')[0]).toBe('Example Land and Cattle Company of Texas L.L.C.');
  });

  it('uses the registered name, not the trade name', () => {
    expect(names('Q.H. Example & Son, Inc. dba Sample Flour Mills')).toEqual(['Q.H. Example & Son, Inc.']);
    expect(names('Sample Concrete dba Example Aggregates Inc.')).toEqual(['Example Aggregates Inc.']);
  });

  it('keeps shorter names after "and" as fallbacks', () => {
    expect(businessNames('John Q. Sample and Example Money, LLC')[0].tails).toEqual(['Example Money, LLC']);
    expect(businessNames('Example Bowhunting and Ranching Company, LLC')[0].tails).toEqual([]);
  });

  it('marks the debtor in a bankruptcy estate as partial', () => {
    expect(businessNames('Pat Sample, Trustee of the Bankruptcy Estate of Example Labs, Inc.')).toMatchObject([
      { name: 'Example Labs, Inc.', partial: true },
    ]);
  });

  it('reads the home state', () => {
    expect(businessNames('QQX Investments, LLC, a Louisiana limited liability company')).toMatchObject([
      { name: 'QQX Investments, LLC', foreign: true },
    ]);
  });

  it('drops a manager named after "by"', () => {
    expect(names('Sampleville QX, Ltd. by QXTC, LLC')).toEqual(['Sampleville QX, Ltd.']);
    expect(names('Stand By Example Properties, LP')).toEqual(['Stand By Example Properties, LP']);
  });

  it.each([
    'Jane Q. Sample',
    'City of Sampleville, Texas, a Texas Municipal Corporation',
    'Sample County Hospital District',
    'Estate of John Q. Sample',
    'John Q. Sample Testamentary Trust, Jane Doe, Trustee',
    'First Example Church of Sampleville, Texas',
  ])('skips %s', (holder) => {
    expect(businessNames(holder)).toEqual([]);
  });
});

describe('scoreNames', () => {
  it('gives 1 only to the same name and suffix', () => {
    expect(score('Longhorn Ranch, Inc.', 'LONGHORN RANCH INC')).toBe(1);
    expect(score('Sample Conduit of Texas, LP', 'SAMPLE CONDUIT OF TEXAS, LTD.')).toBe(1);
  });

  it('scores a different suffix of the same type lower', () => {
    expect(score('Sample Garden, Inc.', 'SAMPLE GARDEN CORPORATION')).toBe(0.9);
  });

  it('treats a different entity type as uncertain, since it is a different entity', () => {
    expect(score('Dos Ejemplos, LP', 'DOS EJEMPLOS, LLC')).toBe(0.6);
  });

  it('does not match numbered siblings strongly', () => {
    expect(score('Example Water II, Ltd.', 'EXAMPLE WATER, LTD.')).toBeLessThan(0.6);
  });

  it('scores a one-letter typo as uncertain', () => {
    const s = score('Exampleton Farms, Inc.', 'EXAMPLTON FARMS, INC.');
    expect(s).toBeGreaterThan(0.5);
    expect(s).toBeLessThan(0.75);
  });

  it('gives 0 to unrelated names', () => {
    expect(score('Longhorn Ranch, Inc.', 'LONGVIEW FARMS, INC.')).toBe(0);
  });
});

describe('similarity', () => {
  it('measures edit distance', () => {
    expect(similarity('ABCD', 'ABCD')).toBe(1);
    expect(similarity('ABCD', 'ABCE')).toBe(0.75);
    expect(similarity('', 'A')).toBe(0);
  });
});
