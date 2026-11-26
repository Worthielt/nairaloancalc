import { describe, expect, it } from 'vitest';
import {
  affordability,
  annuityPayment,
  calculateLoan,
  debtPayoff,
  digitalLoan,
  earlyRepayment,
  flatToReducingAnnual,
  futureValue,
  principalFromPayment,
  ratePerPeriod,
  savingsNeeded,
} from './finance';

describe('annuity (textbook reference values)', () => {
  it('₦100,000 at 12%/yr over 12 months = ₦8,884.88', () => {
    expect(annuityPayment(100_000, 0.01, 12)).toBeCloseTo(8884.88, 2);
  });
  it('₦1,000,000 mortgage at 6%/yr over 30 years = ₦5,995.51', () => {
    expect(annuityPayment(1_000_000, 0.005, 360)).toBeCloseTo(5995.51, 2);
  });
  it('zero rate divides evenly', () => {
    expect(annuityPayment(120_000, 0, 12)).toBe(10_000);
  });
  it('principalFromPayment is the inverse of annuityPayment', () => {
    expect(principalFromPayment(annuityPayment(750_000, 0.025, 18), 0.025, 18)).toBeCloseTo(750_000, 6);
  });
});

describe('rate conversion', () => {
  it('24% a year = 2% a month', () => expect(ratePerPeriod(0.24, 'year', 'monthly')).toBeCloseTo(0.02, 12));
  it('0.5% a day = 15.208% a month (actual/365)', () => expect(ratePerPeriod(0.005, 'day', 'monthly')).toBeCloseTo(0.152083, 5));
  it('4% a month = 48% a year', () => expect(ratePerPeriod(0.04, 'month', 'yearly')).toBeCloseTo(0.48, 12));
});

describe('calculateLoan — reducing balance', () => {
  const res = calculateLoan({ principal: 500_000, rate: 0.24, quotedPer: 'year', method: 'reducing', frequency: 'monthly', n: 12, upfrontFees: 5_000, startDate: '2026-01-31' });
  it('instalment ₦47,279.80', () => expect(res.payment).toBe(47279.8));
  it('closing balance is exactly zero', () => expect(res.schedule.at(-1)!.closing).toBe(0));
  it('principal column sums to the loan amount', () => {
    expect(res.schedule.reduce((a, b) => a + b.principal, 0)).toBeCloseTo(500_000, 2);
  });
  it('every row: payment = principal + interest', () => {
    for (const r of res.schedule) expect(r.payment).toBeCloseTo(r.principal + r.interest, 2);
  });
  it('first row interest is 2% of ₦500,000', () => expect(res.schedule[0].interest).toBe(10_000));
  it('total interest ≈ ₦67,357.58', () => expect(res.totalInterest).toBeCloseTo(67357.58, 0));
  it('cash received excludes upfront fees', () => expect(res.cashReceived).toBe(495_000));
  it('cost of borrowing = repayments − cash received', () => expect(res.costOfBorrowing).toBeCloseTo(res.totalRepayment - 495_000, 2));
  it('APR with no fees equals the quoted rate', () => {
    const noFee = calculateLoan({ principal: 500_000, rate: 0.24, quotedPer: 'year', method: 'reducing', frequency: 'monthly', n: 12 });
    expect(noFee.apr).toBeCloseTo(0.24, 6);
    expect(noFee.ear).toBeCloseTo(Math.pow(1.02, 12) - 1, 6);
  });
  it('APR rises above the quoted rate once fees are deducted (~26%)', () => expect(res.apr).toBeCloseTo(0.2597, 3));
  it('month-end dates clamp (31 Jan → 28 Feb)', () => expect(res.schedule[0].date).toBe('2026-02-28'));
});

describe('calculateLoan — flat rate', () => {
  const res = calculateLoan({ principal: 500_000, rate: 0.04, quotedPer: 'month', method: 'flat', frequency: 'monthly', n: 12 });
  it('instalment ₦61,666.67', () => expect(res.payment).toBe(61666.67));
  it('total interest ₦240,000 exactly', () => expect(res.totalInterest).toBe(240_000));
  it('total repayment ₦740,000 exactly (rounding absorbed)', () => expect(res.totalRepayment).toBe(740_000));
  it('closes at zero', () => expect(res.schedule.at(-1)!.closing).toBe(0));
  it('true APR ≈ 79.4%', () => expect(res.apr).toBeCloseTo(0.7938, 3));
});

describe('grace period (interest-only)', () => {
  const res = calculateLoan({ principal: 5_000_000, rate: 0.27, quotedPer: 'year', method: 'reducing', frequency: 'monthly', n: 24, gracePeriods: 3 });
  it('first 3 payments are interest only', () => {
    for (const r of res.schedule.slice(0, 3)) {
      expect(r.principal).toBe(0);
      expect(r.interest).toBe(112_500);
    }
  });
  it('amortises the full principal over the remaining 21 months', () => {
    expect(res.payment).toBeCloseTo(annuityPayment(5_000_000, 0.0225, 21), 2);
    expect(res.schedule.at(-1)!.closing).toBe(0);
  });
});

describe('flat → reducing equivalence', () => {
  it('4% flat monthly over 12 months ≈ 79.38% annual reducing (not 86%)', () => {
    expect(flatToReducingAnnual(0.04, 12)).toBeCloseTo(0.7938, 3);
  });
});

describe('digital (loan app) loans', () => {
  const d = digitalLoan({ principal: 100_000, dailyRate: 0.0015, days: 30, upfrontFee: 2_000 });
  it('simple daily interest', () => expect(d.interest).toBe(4_500));
  it('cash received after fee', () => expect(d.received).toBe(98_000));
  it('simple annualised ≈ 80.7%', () => expect(d.simpleAnnual).toBeCloseTo(0.807, 3));
  it('effective annual ≈ 118.4%', () => expect(d.effectiveAnnual).toBeCloseTo(1.184, 2));
  it('daily compounding grows faster', () => {
    const c = digitalLoan({ principal: 100_000, dailyRate: 0.0015, days: 30, compound: true });
    expect(c.interest).toBeCloseTo(100_000 * (Math.pow(1.0015, 30) - 1), 2);
    expect(c.interest).toBeGreaterThan(4_500);
  });
});

describe('affordability', () => {
  it('one-third rule with existing debt', () => {
    const a = affordability({ netMonthlyIncome: 300_000, existingMonthlyDebt: 20_000, maxShare: 1 / 3, annualRate: 0.24, months: 12 });
    expect(a.maxPayment).toBe(80_000);
    expect(a.maxLoan).toBeCloseTo(principalFromPayment(80_000, 0.02, 12), 2);
  });
  it('never negative', () => {
    expect(affordability({ netMonthlyIncome: 100_000, existingMonthlyDebt: 60_000, maxShare: 1 / 3, annualRate: 0.24, months: 12 }).maxPayment).toBe(0);
  });
});

describe('early repayment', () => {
  it('lump sum saves interest and shortens tenure', () => {
    const e = earlyRepayment({ principal: 1_000_000, annualRate: 0.24, months: 24, paidSoFar: 6, lumpSum: 200_000 });
    expect(e.interestSaved).toBeGreaterThan(0);
    expect(e.monthsSaved).toBeGreaterThan(0);
    expect(e.newRemainingMonths).toBeLessThan(18);
  });
});

describe('debt payoff', () => {
  it('payment below monthly interest never clears', () => expect(debtPayoff(1_000_000, 0.36, 30_000).months).toBe(Infinity));
  it('₦120,000 at 0% with ₦10,000/month takes 12 months', () => expect(debtPayoff(120_000, 0, 10_000)).toEqual({ months: 12, totalInterest: 0 }));
});

describe('savings & investment', () => {
  it('FV of ₦10,000/month at 12% for 12 months = ₦126,825.03', () => expect(futureValue(0, 10_000, 0.12, 12).total).toBeCloseTo(126825.03, 2));
  it('savingsNeeded inverts futureValue', () => {
    const m = savingsNeeded(126825.03, 0, 0.12, 12);
    expect(m).toBeCloseTo(10_000, 1);
  });
});
