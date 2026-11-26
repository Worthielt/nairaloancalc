/**
 * Nigerian Personal Income Tax (PAYE) under the Nigeria Tax Act 2025, effective 1 January 2026.
 * Sources: PwC Tax Summaries – Nigeria (reviewed 29 May 2026); BusinessDay worked examples (14 Jan 2026);
 * Joint Revenue Board PIT Guidelines (7 Apr 2026).
 * - Consolidated Relief Allowance (CRA) abolished.
 * - Rent relief: lower of 20% of annual rent paid or ₦500,000 (tenants only).
 * - Deductible: pension (employee 8%), NHF (2.5% of basic), NHIS, life insurance/annuity premiums,
 *   interest on a loan for an owner-occupied home.
 * - Minimum-wage earners (≤ ₦70,000/month) are exempt.
 */
import { round2 } from './finance';

export const NTA_2026_BANDS: { width: number; rate: number }[] = [
  { width: 800_000, rate: 0 },
  { width: 2_200_000, rate: 0.15 },
  { width: 9_000_000, rate: 0.18 },
  { width: 13_000_000, rate: 0.21 },
  { width: 25_000_000, rate: 0.23 },
  { width: Infinity, rate: 0.25 },
];
export const RENT_RELIEF_CAP = 500_000;
export const RENT_RELIEF_RATE = 0.2;
export const MINIMUM_WAGE_MONTHLY = 70_000;

export interface BandRow { from: number; to: number; rate: number; amount: number; tax: number }

export function taxOnChargeable(chargeable: number): { tax: number; bands: BandRow[] } {
  let remaining = Math.max(0, chargeable);
  let from = 0;
  let tax = 0;
  const bands: BandRow[] = [];
  for (const b of NTA_2026_BANDS) {
    if (remaining <= 0) break;
    const amount = Math.min(remaining, b.width);
    const t = round2(amount * b.rate);
    bands.push({ from, to: from + amount, rate: b.rate, amount, tax: t });
    tax += t;
    remaining -= amount;
    from += b.width;
  }
  return { tax: round2(tax), bands };
}

export interface PayeInput {
  grossAnnual: number;
  /** pensionable pay (basic + housing + transport). Defaults to gross if not given. */
  pensionableAnnual?: number;
  /** basic salary for NHF. Defaults to gross if not given. */
  basicAnnual?: number;
  pensionRate?: number; // default 8%
  nhfRate?: number; // default 2.5%, set 0 if not contributing
  nhisAnnual?: number;
  lifeInsuranceAnnual?: number;
  mortgageInterestAnnual?: number;
  annualRent?: number;
}

export function paye2026(i: PayeInput) {
  const pension = round2((i.pensionableAnnual ?? i.grossAnnual) * (i.pensionRate ?? 0.08));
  const nhf = round2((i.basicAnnual ?? i.grossAnnual) * (i.nhfRate ?? 0.025));
  const rentRelief = round2(Math.min(RENT_RELIEF_CAP, (i.annualRent ?? 0) * RENT_RELIEF_RATE));
  const other = round2((i.nhisAnnual ?? 0) + (i.lifeInsuranceAnnual ?? 0) + (i.mortgageInterestAnnual ?? 0));
  const deductions = round2(pension + nhf + rentRelief + other);
  const chargeable = Math.max(0, round2(i.grossAnnual - deductions));
  const exempt = i.grossAnnual / 12 <= MINIMUM_WAGE_MONTHLY;
  const { tax, bands } = exempt ? { tax: 0, bands: [] as BandRow[] } : taxOnChargeable(chargeable);
  const net = round2(i.grossAnnual - tax - pension - nhf - (i.nhisAnnual ?? 0));
  return {
    pension, nhf, rentRelief, otherReliefs: other, deductions, chargeable, exempt,
    annualTax: tax, monthlyTax: round2(tax / 12), bands,
    effectiveRate: i.grossAnnual > 0 ? tax / i.grossAnnual : 0,
    netAnnual: net, netMonthly: round2(net / 12),
  };
}
