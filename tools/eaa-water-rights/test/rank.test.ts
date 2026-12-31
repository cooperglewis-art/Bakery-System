import { expect, it } from 'vitest';
import { indexTaxpayers, toTaxpayer } from '../src/comptroller';
import type { Permit } from '../src/eaa';
import { buildReport, COLUMNS } from '../src/rank';

const permit = (permitNo: string, holder: string, base: number, unrestricted: number): Permit => ({
  permitNo, oldPermit: '', holder, entityNo: '', county: 'Medina', use: 'Irrigation', base, unrestricted, authorized: base + unrestricted,
});
const onFile = (taxpayer_number: string, taxpayer_name: string, right: string, sos = 'A') =>
  toTaxpayer({ taxpayer_number, taxpayer_name, right_to_transact_business_code: right, sos_status_code: sos });

const report = buildReport(
  [
    permit('P1', 'Live Farms, LLC', 0, 900),
    permit('P2', 'Small Dead, Inc.', 5, 10),
    permit('P3', 'Big Dead, Ltd.', 20, 100),
    permit('P4', 'Jane Doe', 0, 500),
    permit('P5', 'Missing Co.', 0, 300),
    permit('P6', 'Sam Lee, Trustee of the Bankruptcy Estate of Broke Labs, Inc.', 0, 9),
    permit('P7', 'Old Brothers, a Texas General Partnership', 0, 400),
    permit('P8', 'Changed Form, LLC', 0, 700),
  ],
  indexTaxpayers([
    onFile('1', 'LIVE FARMS LLC', 'A'),
    onFile('2', 'SMALL DEAD INC', 'N', 'F'),
    onFile('3', 'BIG DEAD, LTD.', 'N'),
    onFile('4', 'BROKE LABS, INC.', 'N', 'F'),
    onFile('5', 'CHANGED FORM, INC.', 'A'),
  ]),
  '2026-12-24',
);

it('puts only high-confidence dead entities in leads, largest unrestricted water first', () => {
  expect(report.leads.map((r) => [r.rank, r.permit, r.label])).toEqual([[1, 'P3', 'LEAD'], [2, 'P2', 'LEAD']]);
});

it('orders review by how strong the evidence is', () => {
  expect(report.review.map((r) => r.permit)).toEqual(['P6', 'P5', 'P7', 'P8']);
  expect(report.review.map((r) => r.label)).toEqual(['LEAD, unconfirmed', 'LEAD, unconfirmed', 'LEAD, unconfirmed', 'CHECK MATCH']);
});

it('leaves out people and active companies', () => {
  const all = [...report.leads, ...report.review].map((r) => r.permit);
  expect(all).not.toContain('P1');
  expect(all).not.toContain('P4');
  expect(report.counts).toEqual({ permits: 8, businessHolders: 7, activeHolders: 1 });
});

it('explains a missing record, and flags trustees', () => {
  expect(report.review[0].notes).toContain('trustee');
  expect(report.review[1].notes).toContain('rename, merger or typo');
  expect(report.review[2].notes).toContain('general partnerships');
});

it('fills every column', () => {
  for (const row of [...report.leads, ...report.review]) expect(Object.keys(row).sort()).toEqual([...COLUMNS].sort());
});
