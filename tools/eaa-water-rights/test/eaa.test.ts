import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from '../src/csv';
import { parseAcreFeet, parsePermits } from '../src/eaa';

const HEADER = '"Permit No","Old Permit","Entity Name","Entity No",County,Use,Base,Unrestrict,"Auth Use"';

describe('parsePermits', () => {
  it('reads the EAA export format', () => {
    const csv = `${HEADER}\nP000-001,XX00001,"City of Sampleville",E000-001,Comal,"Municipal ","=""0.000""","=""1234.567""","=""1234.567"""\n`;
    expect(parsePermits(csv)).toEqual([
      {
        permitNo: 'P000-001', oldPermit: 'XX00001', holder: 'City of Sampleville', entityNo: 'E000-001',
        county: 'Comal', use: 'Municipal', base: 0, unrestricted: 1234.567, authorized: 1234.567,
      },
    ]);
  });

  it('stops if the columns change', () => {
    expect(() => parsePermits('Permit,Name\n1,A\n')).toThrow(/columns changed/);
  });

  it('stops on an amount it cannot read', () => {
    expect(() => parseAcreFeet('="n/a"')).toThrow(/Not an acre-feet amount/);
    expect(() => parseAcreFeet('')).toThrow();
  });
});

describe('csv', () => {
  it('round-trips commas, quotes and newlines', () => {
    const out = toCsv([{ a: 'x, "y"\nz', b: 1.5 }], ['a', 'b']);
    expect(parseCsv(out)).toEqual([['a', 'b'], ['x, "y"\nz', '1.5']]);
  });

  it('defuses spreadsheet formulas in text', () => {
    expect(toCsv([{ a: '=1+1' }], ['a'])).toBe("a\n'=1+1\n");
  });
});
