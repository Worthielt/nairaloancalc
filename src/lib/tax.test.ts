import { describe, expect, it } from 'vitest';
import { paye2026, taxOnChargeable } from './tax';

describe('NTA 2025 bands (chargeable income → annual tax)', () => {
  const vectors: [number, number][] = [
    [772_800, 0],
    [800_000, 0],
    [3_000_000, 330_000],
    [3_102_000, 348_360], // BusinessDay example (₦300k/month)
    [12_000_000, 1_950_000],
    [23_988_000, 4_467_480],
    [25_000_000, 4_680_000],
    [50_000_000, 10_430_000],
    [60_000_000, 12_930_000],
  ];
  for (const [chargeable, tax] of vectors) {
    it(`₦${chargeable.toLocaleString()} → ₦${tax.toLocaleString()}`, () => expect(taxOnChargeable(chargeable).tax).toBe(tax));
  }
});

describe('paye2026', () => {
  it('minimum wage earner pays nothing', () => {
    expect(paye2026({ grossAnnual: 840_000 }).annualTax).toBe(0);
  });
  it('rent relief is capped at ₦500,000', () => {
    expect(paye2026({ grossAnnual: 10_000_000, annualRent: 5_000_000 }).rentRelief).toBe(500_000);
    expect(paye2026({ grossAnnual: 10_000_000, annualRent: 1_500_000 }).rentRelief).toBe(300_000);
  });
  it('₦3.6m gross, 8% pension, 2.5% NHF on gross', () => {
    const r = paye2026({ grossAnnual: 3_600_000 });
    expect(r.pension).toBe(288_000);
    expect(r.nhf).toBe(90_000);
    expect(r.chargeable).toBe(3_222_000);
    expect(r.annualTax).toBe(330_000 + 0.18 * 222_000);
  });
  it('band breakdown sums to total tax', () => {
    const r = paye2026({ grossAnnual: 30_000_000, annualRent: 2_000_000 });
    expect(r.bands.reduce((a, b) => a + b.tax, 0)).toBeCloseTo(r.annualTax, 2);
  });
});
