/**
 * NairaLoanCalc calculation engine.
 *
 * Conventions (documented on /methodology):
 * - Money is rounded to kobo (2 dp) per schedule row, the way lenders print statements.
 *   The final instalment absorbs rounding so the closing balance is exactly ₦0.00.
 * - Reducing balance: standard annuity (equal instalments), interest = opening balance × periodic rate.
 * - Flat: interest = principal × periodic rate × number of periods, spread evenly.
 * - Quoted rates are NOMINAL for their period. Converting between periods is simple scaling
 *   (e.g. 24% a year = 2% a month), which is how Nigerian lenders quote.
 * - Day-count for daily rates: actual/365 (1 month = 365/12 days).
 * - "True cost" APR is computed from the cash the borrower actually RECEIVES (after upfront
 *   fees/deductions) and every payment made, solved by IRR, then annualised:
 *     nominal APR = r × periods-per-year;  effective annual rate (EAR) = (1 + r)^ppy − 1.
 */

export type RatePeriod = 'day' | 'week' | 'month' | 'year';
export type Frequency = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly';
export type Method = 'reducing' | 'flat';

export const DAYS_PER_YEAR = 365;

export const PERIODS_PER_YEAR: Record<Frequency, number> = {
  weekly: 52,
  biweekly: 26,
  monthly: 12,
  quarterly: 4,
  yearly: 1,
};

const RATE_PERIODS_PER_YEAR: Record<RatePeriod, number> = {
  day: DAYS_PER_YEAR,
  week: 52,
  month: 12,
  year: 1,
};

export const round2 = (x: number): number => Math.round((x + Number.EPSILON) * 100) / 100;

/** Convert a quoted nominal rate (as a fraction, e.g. 0.24) to the nominal rate per repayment period. */
export function ratePerPeriod(rate: number, quotedPer: RatePeriod, frequency: Frequency): number {
  const annual = rate * RATE_PERIODS_PER_YEAR[quotedPer];
  return annual / PERIODS_PER_YEAR[frequency];
}

/** Equal instalment for a reducing-balance (annuity) loan. */
export function annuityPayment(principal: number, r: number, n: number): number {
  if (n <= 0) throw new Error('n must be positive');
  if (r === 0) return principal / n;
  return (principal * r) / (1 - Math.pow(1 + r, -n));
}

/** Principal that a fixed instalment can support on a reducing balance (inverse annuity). */
export function principalFromPayment(payment: number, r: number, n: number): number {
  if (r === 0) return payment * n;
  return (payment * (1 - Math.pow(1 + r, -n))) / r;
}

export interface ScheduleRow {
  n: number;
  date?: string; // ISO yyyy-mm-dd
  opening: number;
  payment: number;
  principal: number;
  interest: number;
  closing: number;
}

export interface LoanInput {
  principal: number;
  /** quoted rate as a fraction (0.24 = 24%) */
  rate: number;
  quotedPer: RatePeriod;
  method: Method;
  frequency: Frequency;
  /** number of repayments */
  n: number;
  /** interest-only periods before amortisation starts (reducing only) */
  gracePeriods?: number;
  /** fees deducted from the disbursed amount */
  upfrontFees?: number;
  /** fees added and repaid with instalments (not deducted upfront) */
  financedFees?: number;
  startDate?: string;
}

export interface LoanResult {
  payment: number; // regular instalment after any grace period
  schedule: ScheduleRow[];
  totalInterest: number;
  totalRepayment: number;
  cashReceived: number;
  totalFees: number;
  costOfBorrowing: number; // interest + all fees
  periodicIrr: number;
  apr: number; // nominal, annualised
  ear: number; // effective annual
}

function addPeriods(iso: string, frequency: Frequency, k: number): string {
  const d = new Date(iso + 'T00:00:00Z');
  switch (frequency) {
    case 'weekly':
      d.setUTCDate(d.getUTCDate() + 7 * k);
      break;
    case 'biweekly':
      d.setUTCDate(d.getUTCDate() + 14 * k);
      break;
    default: {
      const months = { monthly: 1, quarterly: 3, yearly: 12 }[frequency] * k;
      const day = d.getUTCDate();
      d.setUTCDate(1);
      d.setUTCMonth(d.getUTCMonth() + months);
      const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      d.setUTCDate(Math.min(day, last));
    }
  }
  return d.toISOString().slice(0, 10);
}

/** Solve periodic IRR for: received at t0, then payments[i] at t=i+1. Bisection: robust & monotonic. */
export function periodicIrr(received: number, payments: number[]): number {
  const total = payments.reduce((a, b) => a + b, 0);
  if (received <= 0) return NaN;
  if (total <= received) return total === received ? 0 : -Infinity;
  const pv = (r: number) => payments.reduce((acc, p, i) => acc + p / Math.pow(1 + r, i + 1), 0);
  let lo = 0;
  let hi = 1;
  while (pv(hi) > received && hi < 1e6) hi *= 2;
  for (let i = 0; i < 300; i++) {
    const mid = (lo + hi) / 2;
    if (pv(mid) > received) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function calculateLoan(input: LoanInput): LoanResult {
  const { principal, method, frequency, n } = input;
  if (!(principal > 0)) throw new Error('principal must be positive');
  if (!(n >= 1)) throw new Error('n must be at least 1');
  const grace = method === 'reducing' ? Math.max(0, Math.min(input.gracePeriods ?? 0, n - 1)) : 0;
  const r = ratePerPeriod(input.rate, input.quotedPer, frequency);
  const upfront = input.upfrontFees ?? 0;
  const financed = input.financedFees ?? 0;
  const rows: ScheduleRow[] = [];
  let balance = round2(principal);

  let payment: number;
  if (method === 'flat') {
    const totalInterest = round2(principal * r * n);
    payment = round2((principal + totalInterest + financed) / n);
    const interestPer = round2(totalInterest / n);
    const feePer = round2(financed / n);
    let interestLeft = totalInterest;
    let feeLeft = financed;
    for (let i = 1; i <= n; i++) {
      const last = i === n;
      const interest = last ? round2(interestLeft) : interestPer;
      const fee = last ? round2(feeLeft) : feePer;
      const princ = last ? balance : round2(payment - interest - fee);
      const pay = round2(princ + interest + fee);
      rows.push({ n: i, opening: balance, payment: pay, principal: princ, interest, closing: round2(balance - princ) });
      balance = round2(balance - princ);
      interestLeft = round2(interestLeft - interest);
      feeLeft = round2(feeLeft - fee);
    }
  } else {
    const amortN = n - grace;
    // financed fees are amortised with principal at the same rate
    const amortBase = principal + financed;
    payment = round2(annuityPayment(amortBase, r, amortN));
    balance = round2(amortBase);
    for (let i = 1; i <= n; i++) {
      const interest = round2(balance * r);
      let princ: number;
      let pay: number;
      if (i <= grace) {
        princ = 0;
        pay = interest;
      } else if (i === n) {
        princ = balance;
        pay = round2(princ + interest);
      } else {
        princ = round2(payment - interest);
        pay = payment;
      }
      rows.push({ n: i, opening: balance, payment: pay, principal: princ, interest, closing: round2(balance - princ) });
      balance = round2(balance - princ);
    }
  }

  if (input.startDate) rows.forEach((row) => (row.date = addPeriods(input.startDate!, frequency, row.n)));

  const totalRepayment = round2(rows.reduce((a, b) => a + b.payment, 0));
  const totalInterest = round2(rows.reduce((a, b) => a + b.interest, 0));
  const totalFees = round2(upfront + financed);
  const cashReceived = round2(principal - upfront);
  const irr = periodicIrr(cashReceived, rows.map((x) => x.payment));
  const ppy = PERIODS_PER_YEAR[frequency];
  return {
    payment,
    schedule: rows,
    totalInterest,
    totalRepayment,
    cashReceived,
    totalFees,
    costOfBorrowing: round2(totalRepayment - cashReceived),
    periodicIrr: irr,
    apr: irr * ppy,
    ear: Math.pow(1 + irr, ppy) - 1,
  };
}

/** Equivalent annual reducing-balance (nominal) rate for a flat monthly rate over n months. */
export function flatToReducingAnnual(flatMonthly: number, months: number): number {
  const payment = (1 + flatMonthly * months) / months;
  return periodicIrr(1, Array(months).fill(payment)) * 12;
}

export interface DigitalLoanInput {
  principal: number;
  dailyRate: number; // fraction, e.g. 0.005
  days: number;
  upfrontFee?: number;
  compound?: boolean;
}

/** Single-repayment short loan (typical loan-app product). */
export function digitalLoan(i: DigitalLoanInput) {
  const interest = i.compound
    ? round2(i.principal * (Math.pow(1 + i.dailyRate, i.days) - 1))
    : round2(i.principal * i.dailyRate * i.days);
  const fee = i.upfrontFee ?? 0;
  const received = round2(i.principal - fee);
  const repay = round2(i.principal + interest);
  const growth = repay / received; // over `days`
  return {
    interest,
    received,
    repay,
    costOfBorrowing: round2(repay - received),
    simpleAnnual: (growth - 1) * (DAYS_PER_YEAR / i.days),
    effectiveAnnual: Math.pow(growth, DAYS_PER_YEAR / i.days) - 1,
  };
}

export interface AffordabilityInput {
  netMonthlyIncome: number;
  existingMonthlyDebt: number;
  maxShare: number; // fraction of net income, e.g. 1/3
  annualRate: number; // reducing
  months: number;
}

export function affordability(i: AffordabilityInput) {
  const maxPayment = Math.max(0, round2(i.netMonthlyIncome * i.maxShare - i.existingMonthlyDebt));
  const maxLoan = round2(principalFromPayment(maxPayment, i.annualRate / 12, i.months));
  return { maxPayment, maxLoan };
}

/** Interest saved by a lump-sum prepayment on a reducing loan, keeping the instalment and shortening tenure. */
export function earlyRepayment(p: { principal: number; annualRate: number; months: number; paidSoFar: number; lumpSum: number }) {
  const base = calculateLoan({ principal: p.principal, rate: p.annualRate, quotedPer: 'year', method: 'reducing', frequency: 'monthly', n: p.months });
  const r = p.annualRate / 12;
  const balanceNow = p.paidSoFar === 0 ? p.principal : base.schedule[p.paidSoFar - 1].closing;
  const remainingInterestBefore = round2(base.schedule.slice(p.paidSoFar).reduce((a, b) => a + b.interest, 0));
  let bal = round2(Math.max(0, balanceNow - p.lumpSum));
  let interestAfter = 0;
  let months = 0;
  while (bal > 0 && months < 1200) {
    const int = round2(bal * r);
    const princ = Math.min(bal, round2(base.payment - int));
    interestAfter += int;
    bal = round2(bal - princ);
    months++;
  }
  return {
    balanceNow,
    interestSaved: round2(remainingInterestBefore - interestAfter),
    monthsSaved: p.months - p.paidSoFar - months,
    newRemainingMonths: months,
  };
}

/** Months and interest to clear a debt with a fixed monthly payment. */
export function debtPayoff(balance: number, annualRate: number, monthlyPayment: number) {
  const r = annualRate / 12;
  if (monthlyPayment <= round2(balance * r)) return { months: Infinity, totalInterest: Infinity };
  let b = balance;
  let months = 0;
  let interest = 0;
  while (b > 0 && months < 1200) {
    const i = round2(b * r);
    interest += i;
    b = round2(b + i - Math.min(monthlyPayment, b + i));
    months++;
  }
  return { months, totalInterest: round2(interest) };
}

/** Future value of a lump sum plus end-of-month contributions, compounded monthly. */
export function futureValue(lump: number, monthly: number, annualRate: number, months: number) {
  const r = annualRate / 12;
  const fvLump = lump * Math.pow(1 + r, months);
  const fvContrib = r === 0 ? monthly * months : monthly * ((Math.pow(1 + r, months) - 1) / r);
  const total = round2(fvLump + fvContrib);
  const invested = round2(lump + monthly * months);
  return { total, invested, growth: round2(total - invested) };
}

/** Monthly saving needed to reach a goal (end-of-month deposits). */
export function savingsNeeded(goal: number, current: number, annualRate: number, months: number) {
  const r = annualRate / 12;
  const remaining = goal - current * Math.pow(1 + r, months);
  if (remaining <= 0) return 0;
  return round2(r === 0 ? remaining / months : (remaining * r) / (Math.pow(1 + r, months) - 1));
}
