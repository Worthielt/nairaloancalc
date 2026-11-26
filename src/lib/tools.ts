/**
 * Calculator registry. Each tool is declarative: fields + a pure compute() that returns an Output.
 * The same compute() renders the default result on the server (indexable HTML) and live results in the browser.
 */
import {
  affordability, calculateLoan, debtPayoff, digitalLoan, earlyRepayment, flatToReducingAnnual,
  futureValue, savingsNeeded, round2, type Frequency, type Method, type RatePeriod, type ScheduleRow,
} from './finance';
import { paye2026 } from './tax';
import { naira, pct, int, fmtDate } from './format';
import { MARKET } from '../data/site';

export type FieldKind = 'money' | 'percent' | 'number' | 'select' | 'seg' | 'check' | 'date';
export interface Field {
  id: string;
  label: string;
  kind: FieldKind;
  default: number | string | boolean;
  suffix?: string;
  hint?: string;
  options?: [string, string][];
  full?: boolean;
  group?: string;
  min?: number;
  max?: number;
  step?: number;
}
export type Values = Record<string, number | string | boolean>;
export type Level = 'fair' | 'exp' | 'pred';
export interface Output {
  headlineLabel: string;
  headline: string;
  sub?: string;
  verdict?: { level: Level; label: string; text: string };
  stats: { label: string; value: string; hl?: boolean }[];
  bar?: { label: string; value: number; color: string }[];
  table?: { caption: string; head: string[]; rows: string[][]; numericFrom?: number };
  note?: string;
}
export type Category = 'loans' | 'pay' | 'home' | 'save';
export interface Tool {
  slug: string;
  name: string;
  title: string; // <title>
  description: string; // meta description
  h1: string;
  intro: string;
  category: Category;
  popular?: boolean;
  fields: Field[];
  presets?: { label: string; values: Values }[];
  compute: (v: Values) => Output;
  howItWorks: string; // HTML
  faqs: { q: string; a: string }[];
  related: string[];
  legacy?: string[]; // old URLs that should redirect here
}

export const CATEGORY_LABEL: Record<Category, string> = { loans: 'Loans', pay: 'Salary & tax', home: 'Home, car & school', save: 'Save & invest' };

const n = (v: Values, k: string) => Number(v[k]) || 0;
const s = (v: Values, k: string) => (v[k] === undefined || v[k] === null ? '' : String(v[k]));

/** Rate a loan by its true yearly cost (APR from cash received). */
export function rate(apr: number): Output['verdict'] {
  const cap = MARKET.maxLending.value / 100;
  if (!Number.isFinite(apr)) return undefined;
  if (apr <= cap)
    return { level: 'fair', label: 'Fair', text: `True yearly cost of ${pct(apr)}, within what Nigerian banks charge (average maximum lending rate ${MARKET.maxLending.value}% in ${MARKET.maxLending.month}).` };
  if (apr <= 1)
    return { level: 'exp', label: 'Expensive', text: `True yearly cost of ${pct(apr, 0)}, above typical bank lending (${MARKET.maxLending.value}%). Compare at least one other offer before you sign.` };
  return { level: 'pred', label: 'Very high cost', text: `True yearly cost above 100% (${pct(apr, 0)}). Rolling this loan over can quickly double what you owe. Consider a cooperative, employer advance or bank loan instead.` };
}

const scheduleTable = (rows: ScheduleRow[]): Output['table'] => ({
  caption: 'Payment schedule',
  head: ['#', 'Date', 'Opening balance', 'Payment', 'Principal', 'Interest', 'Closing balance'],
  rows: rows.map((r) => [String(r.n), fmtDate(r.date), naira(r.opening), naira(r.payment), naira(r.principal), naira(r.interest), naira(r.closing)]),
  numericFrom: 2,
});

const today = () => new Date().toISOString().slice(0, 10);

const ratePerOptions: [string, string][] = [['year', 'per year'], ['month', 'per month'], ['week', 'per week'], ['day', 'per day']];
const freqOptions: [string, string][] = [['monthly', 'Monthly'], ['weekly', 'Weekly'], ['biweekly', 'Every 2 weeks'], ['quarterly', 'Quarterly'], ['yearly', 'Yearly']];
const methodOptions: [string, string][] = [['reducing', 'Reducing balance'], ['flat', 'Flat rate']];

function loanOutput(v: Values, opts: { feeKeys?: string[]; financedKeys?: string[]; title?: string } = {}): Output {
  const fees = (opts.feeKeys ?? ['fees']).reduce((a, k) => a + n(v, k), 0);
  const financed = (opts.financedKeys ?? []).reduce((a, k) => a + n(v, k), 0);
  const freq = (s(v, 'frequency') || 'monthly') as Frequency;
  const res = calculateLoan({
    principal: n(v, 'amount'), rate: n(v, 'rate') / 100, quotedPer: (s(v, 'per') || 'year') as RatePeriod,
    method: (s(v, 'method') || 'reducing') as Method, frequency: freq, n: Math.max(1, Math.round(n(v, 'n'))),
    gracePeriods: n(v, 'grace'), upfrontFees: fees, financedFees: financed, startDate: s(v, 'start') || today(),
  });
  const per = { monthly: 'month', weekly: 'week', biweekly: '2 weeks', quarterly: 'quarter', yearly: 'year' }[freq];
  const sum = res.cashReceived + res.totalInterest + res.totalFees;
  return {
    headlineLabel: `Your repayment every ${per}`,
    headline: naira(res.payment),
    sub: `${res.schedule.length} payment${res.schedule.length === 1 ? '' : 's'}${n(v, 'grace') ? ` (first ${n(v, 'grace')} interest-only)` : ''} · ${s(v, 'method') === 'flat' ? 'flat rate' : 'reducing balance'}`,
    verdict: rate(res.apr),
    stats: [
      { label: 'True yearly cost (APR)', value: pct(res.apr), hl: true },
      { label: 'Cash you actually receive', value: naira(res.cashReceived) },
      { label: 'Total interest', value: naira(res.totalInterest) },
      { label: 'Total fees', value: naira(res.totalFees) },
      { label: 'Total you repay', value: naira(res.totalRepayment) },
      { label: 'Cost of borrowing', value: naira(res.costOfBorrowing) },
    ],
    bar: [
      { label: 'Cash received', value: res.cashReceived, color: '#E7E1D8' },
      { label: 'Interest', value: res.totalInterest, color: '#F97316' },
      { label: 'Fees', value: res.totalFees, color: '#DC2626' },
    ].map((b) => ({ ...b, value: b.value / sum })),
    table: scheduleTable(res.schedule),
  };
}

const amountField = (def = 500_000, label = 'Loan amount'): Field => ({ id: 'amount', label, kind: 'money', default: def, full: true, min: 1 });
const loanFields = (o: { amount?: number; rate?: number; per?: string; method?: string; n?: number; fees?: number } = {}): Field[] => [
  amountField(o.amount),
  { id: 'rate', label: 'Interest rate quoted', kind: 'percent', default: o.rate ?? 24, suffix: '%', step: 0.01 },
  { id: 'per', label: 'Rate is…', kind: 'select', default: o.per ?? 'year', options: ratePerOptions },
  { id: 'method', label: 'Interest method', kind: 'seg', default: o.method ?? 'reducing', options: methodOptions, hint: 'Not sure? Ask the lender. Flat costs far more.' },
  { id: 'n', label: 'Number of repayments', kind: 'number', default: o.n ?? 12, min: 1, max: 600 },
  { id: 'frequency', label: 'Repayment frequency', kind: 'select', default: 'monthly', options: freqOptions },
  { id: 'fees', label: 'Fees deducted before you get the money', kind: 'money', default: o.fees ?? 5_000, hint: 'Processing, management, insurance, upfront interest. Add them all.' },
  { id: 'start', label: 'Loan start date', kind: 'date', default: '' },
];

const bankPresets = [
  { label: 'Bank · 24%/yr', values: { amount: 500_000, rate: 24, per: 'year', method: 'reducing', n: 12, fees: 5_000 } },
  { label: 'Payroll loan · 39%/yr + 3% fees', values: { amount: 2_000_000, rate: 39, per: 'year', method: 'reducing', n: 36, fees: 60_000 } },
  { label: 'Microfinance · 4%/mo flat', values: { amount: 500_000, rate: 4, per: 'month', method: 'flat', n: 12, fees: 10_000 } },
  { label: 'Loan app · 0.5%/day', values: { amount: 100_000, rate: 0.5, per: 'day', method: 'flat', n: 1, fees: 2_000 } },
];

export const TOOLS: Tool[] = [
  {
    slug: 'loan-repayment', name: 'Loan repayment calculator', popular: true, category: 'loans',
    title: 'Loan Repayment Calculator Nigeria: Monthly Payment & APR',
    description: 'Calculate your monthly loan repayment in naira, the cash you actually receive after fees, total interest and the true yearly cost (APR) of any loan offer.',
    h1: 'Loan repayment calculator',
    intro: 'Enter what the lender quoted. See your repayment, a dated schedule, the cash that lands in your account and the true yearly cost in plain naira.',
    fields: loanFields(), presets: bankPresets,
    compute: (v) => loanOutput(v),
    howItWorks: `<p>For a <strong>reducing-balance</strong> loan we use the standard annuity formula, where each payment is the same and interest is charged only on what you still owe: <code>payment = P × r ÷ (1 − (1 + r)<sup>−n</sup>)</code>. For a <strong>flat-rate</strong> loan, interest is charged on the full amount for the whole tenure: <code>interest = P × r × n</code>, spread evenly.</p>
<p>The <strong>true yearly cost (APR)</strong> is worked out from the cash you actually receive after fees, and every payment you make. This is the single number that lets you compare a bank loan, a microfinance loan and a loan app fairly. See our <a href="/methodology">methodology</a>.</p>`,
    faqs: [
      { q: 'Why is my true yearly cost higher than the quoted rate?', a: 'Because fees taken before disbursement reduce the cash you receive while your repayments stay the same, and flat-rate interest is charged on money you have already paid back. Both push the real cost above the headline rate.' },
      { q: 'Does the CBN cap loan fees?', a: 'The CBN Guide to Charges (2020, still in force) caps the loan management fee at 1% of the principal, charged once. A 2026 exposure draft would require all lending costs to be quoted as an APR; check its final status before relying on it.' },
      { q: 'Is the schedule exactly what my bank will show?', a: 'It follows standard banking practice: interest on the opening balance, rounded to kobo, with the final payment adjusted so you finish at ₦0.00. Lenders may round or date payments slightly differently, so always ask for their schedule in writing.' },
    ],
    related: ['compare-loans', 'flat-vs-reducing', 'true-cost-apr', 'affordability'],
    legacy: ['/', '/tools/amortization'],
  },
  {
    slug: 'compare-loans', name: 'Compare loan offers', popular: true, category: 'loans',
    title: 'Compare Loan Offers Nigeria: Which Loan Is Cheapest?',
    description: 'Put up to three Nigerian loan offers side by side (bank, microfinance or loan app) and see which one really costs least once rates, method and fees are counted.',
    h1: 'Compare loan offers side by side',
    intro: 'Lenders quote rates in different ways. Enter up to three offers for the same amount and we convert each into what you repay and the true yearly cost.',
    fields: [
      amountField(500_000, 'Amount you need (same for all offers)'),
      ...(['a', 'b', 'c'] as const).flatMap((k, i) => {
        const d = [
          { rate: 24, per: 'year', method: 'reducing', n: 12, fees: 5_000 },
          { rate: 4, per: 'month', method: 'flat', n: 12, fees: 10_000 },
          { rate: 3, per: 'month', method: 'reducing', n: 6, fees: 15_000 },
        ][i];
        const g = `Offer ${k.toUpperCase()}`;
        return [
          { id: `${k}_rate`, label: 'Rate', kind: 'percent', default: d.rate, suffix: '%', group: g, step: 0.01 },
          { id: `${k}_per`, label: 'Rate is…', kind: 'select', default: d.per, options: ratePerOptions, group: g },
          { id: `${k}_method`, label: 'Method', kind: 'select', default: d.method, options: methodOptions, group: g },
          { id: `${k}_n`, label: 'Months', kind: 'number', default: d.n, group: g, min: 1 },
          { id: `${k}_fees`, label: 'Upfront fees', kind: 'money', default: d.fees, group: g },
        ] as Field[];
      }),
    ],
    compute: (v) => {
      const offers = (['a', 'b', 'c'] as const).map((k) => {
        const r = calculateLoan({ principal: n(v, 'amount'), rate: n(v, `${k}_rate`) / 100, quotedPer: s(v, `${k}_per`) as RatePeriod, method: s(v, `${k}_method`) as Method, frequency: 'monthly', n: Math.max(1, Math.round(n(v, `${k}_n`))), upfrontFees: n(v, `${k}_fees`) });
        return { k: k.toUpperCase(), r };
      }).filter((o) => n(v, `${o.k.toLowerCase()}_rate`) > 0);
      const best = [...offers].sort((x, y) => x.r.apr - y.r.apr)[0];
      const cheapestTotal = [...offers].sort((x, y) => x.r.costOfBorrowing - y.r.costOfBorrowing)[0];
      return {
        headlineLabel: 'Lowest true yearly cost',
        headline: `Offer ${best.k}`,
        sub: `${pct(best.r.apr)} a year · ${naira(best.r.payment)} a month`,
        verdict: rate(best.r.apr),
        stats: offers.map((o) => ({ label: `Offer ${o.k}: true cost`, value: `${pct(o.r.apr)} · ${naira(o.r.costOfBorrowing, 0)}`, hl: o === best })),
        note: cheapestTotal !== best ? `Offer ${cheapestTotal.k} costs fewer naira in total (${naira(cheapestTotal.r.costOfBorrowing, 0)}) because it is shorter, but it is more expensive per year. Shorter loans mean bigger repayments, so check you can afford them.` : undefined,
        table: {
          caption: 'Side by side', head: ['Offer', 'Monthly payment', 'Cash received', 'Total repaid', 'Cost of borrowing', 'True yearly cost'],
          rows: offers.map((o) => [`Offer ${o.k}`, naira(o.r.payment), naira(o.r.cashReceived), naira(o.r.totalRepayment), naira(o.r.costOfBorrowing), pct(o.r.apr)]), numericFrom: 1,
        },
      };
    },
    howItWorks: `<p>Each offer is turned into a full repayment schedule. We then compute the yearly rate that makes the cash you receive equal to the present value of every repayment (an internal rate of return). That is the true yearly cost, and the lowest one is the cheapest way to borrow, regardless of how the lender phrased its rate.</p>
<p>Total naira cost matters too: a shorter loan can cost fewer naira overall but more per year, with larger monthly payments.</p>`,
    faqs: [
      { q: 'Should I always pick the lowest APR?', a: 'It is the fairest price comparison. But also check the monthly payment fits your budget (see the affordability calculator), the lender is licensed by the CBN or approved by the FCCPC, and the contract has no hidden charges.' },
      { q: 'What if a lender will not tell me the method or fees?', a: 'Under the FCCPC DEON Regulations 2025 digital lenders must disclose all terms before the contract and give you a copy before disbursement. If a lender refuses, treat that as a warning sign.' },
    ],
    related: ['loan-repayment', 'true-cost-apr', 'loan-app-cost'],
    legacy: ['/tools/compare'],
  },
  {
    slug: 'loan-app-cost', name: 'Loan app true cost', popular: true, category: 'loans',
    title: 'Loan App Interest Calculator Nigeria: True Yearly Cost',
    description: '"Just 0.5% a day" sounds small. Convert any Nigerian loan app’s daily rate and fees into the true yearly cost, and see what happens if you roll the loan over.',
    h1: 'Loan app true cost calculator',
    intro: 'Loan apps quote small daily rates and take fees upfront. See what that costs per year, and how fast a rollover grows your debt.',
    fields: [
      amountField(100_000),
      { id: 'daily', label: 'Daily interest rate', kind: 'percent', default: 0.5, suffix: '% / day', step: 0.01, hint: 'If the app quotes monthly, divide by 30.' },
      { id: 'days', label: 'Loan length', kind: 'number', default: 30, suffix: 'days', min: 1 },
      { id: 'fee', label: 'Fees deducted upfront', kind: 'money', default: 2_000 },
      { id: 'rollovers', label: 'If you roll it over…', kind: 'number', default: 2, suffix: 'times', min: 0, max: 24, hint: 'Paying only the interest and fees to extend the loan.' },
      { id: 'compound', label: 'Unpaid interest is added daily (compounding)', kind: 'check', default: false, full: true },
    ],
    presets: [
      { label: '0.1%/day · 91 days', values: { amount: 100_000, daily: 0.1, days: 91, fee: 1_000 } },
      { label: '0.5%/day · 30 days', values: { amount: 100_000, daily: 0.5, days: 30, fee: 2_000 } },
      { label: '1%/day · 14 days', values: { amount: 50_000, daily: 1, days: 14, fee: 2_500 } },
    ],
    compute: (v) => {
      const d = digitalLoan({ principal: n(v, 'amount'), dailyRate: n(v, 'daily') / 100, days: Math.max(1, n(v, 'days')), upfrontFee: n(v, 'fee'), compound: Boolean(v.compound) });
      const k = Math.max(0, Math.round(n(v, 'rollovers')));
      const rollCost = round2((d.interest + n(v, 'fee')) * k);
      return {
        headlineLabel: 'You repay', headline: naira(d.repay), sub: `after ${int(n(v, 'days'))} days · you receive ${naira(d.received)}`,
        verdict: rate(d.effectiveAnnual),
        stats: [
          { label: 'True yearly cost (effective)', value: pct(d.effectiveAnnual), hl: true },
          { label: 'Simple yearly rate', value: pct(d.simpleAnnual) },
          { label: 'Interest', value: naira(d.interest) },
          { label: 'Cost of borrowing', value: naira(d.costOfBorrowing) },
          { label: `Extra cost of ${k} rollover${k === 1 ? '' : 's'}`, value: naira(rollCost) },
          { label: 'Total paid if rolled over', value: naira(d.repay + rollCost) },
        ],
        note: Number(n(v, 'days')) < 61 ? 'Google Play’s financial services policy does not allow personal-loan apps that require full repayment in 60 days or less. A loan this short may be offered outside the Play Store. Check the lender is on the FCCPC approved list.' : undefined,
      };
    },
    howItWorks: `<p>Interest is <code>amount × daily rate × days</code> (or compounded daily if the app adds unpaid interest to your balance). Because fees are deducted before you receive the money, we measure cost against the cash you <em>actually</em> receive.</p>
<p>The <strong>simple yearly rate</strong> scales the cost to 365 days. The <strong>effective yearly cost</strong> assumes you keep borrowing on the same terms, so the cost compounds. This is what a rollover does to your debt.</p>`,
    faqs: [
      { q: 'Is 0.5% a day really expensive?', a: 'Yes. 0.5% a day is about 15% a month and 182.5% a year before compounding. With fees and rollovers the effective yearly cost can exceed 400%. Typical bank maximum lending rates were about 33% a year in late 2026.' },
      { q: 'How do I know if a loan app is legal?', a: 'Check the FCCPC register of approved digital lenders on fccpc.gov.ng, and the lender’s licence (for example a CBN microfinance bank licence). See our loan app safety guide.' },
      { q: 'Can a loan app contact my friends if I am late?', a: 'No. The FCCPC DEON Regulations 2025 ban debt-shaming and contacting people in your phone book, and Google Play bans loan apps from reading contacts and photos. Report breaches to the FCCPC.' },
    ],
    related: ['compare-loans', 'flat-vs-reducing', 'debt-payoff'],
    legacy: ['/tools/digital'],
  },
  {
    slug: 'flat-vs-reducing', name: 'Flat vs reducing balance', category: 'loans',
    title: 'Flat Rate vs Reducing Balance Calculator Nigeria',
    description: 'See the naira difference between a flat-rate and a reducing-balance loan at the same quoted rate, and the equivalent annual reducing rate of any flat monthly rate.',
    h1: 'Flat rate vs reducing balance',
    intro: 'The same headline rate costs far more on a flat rate. Put both side by side and see the gap in naira.',
    fields: [
      amountField(500_000),
      { id: 'rate', label: 'Quoted monthly rate', kind: 'percent', default: 4, suffix: '% / month', step: 0.01 },
      { id: 'n', label: 'Tenure', kind: 'number', default: 12, suffix: 'months', min: 1, max: 120 },
    ],
    compute: (v) => {
      const base = { principal: n(v, 'amount'), rate: n(v, 'rate') / 100, quotedPer: 'month' as RatePeriod, frequency: 'monthly' as Frequency, n: Math.max(1, Math.round(n(v, 'n'))) };
      const flat = calculateLoan({ ...base, method: 'flat' });
      const red = calculateLoan({ ...base, method: 'reducing' });
      const eq = flatToReducingAnnual(n(v, 'rate') / 100, base.n);
      return {
        headlineLabel: 'Flat rate costs you extra', headline: naira(flat.totalInterest - red.totalInterest),
        sub: `A flat ${pct(n(v, 'rate') / 100, 2)} a month equals about ${pct(eq)} a year on a reducing balance.`,
        verdict: rate(flat.apr),
        stats: [
          { label: 'Flat: monthly payment', value: naira(flat.payment) },
          { label: 'Reducing: monthly payment', value: naira(red.payment) },
          { label: 'Flat: total interest', value: naira(flat.totalInterest), hl: true },
          { label: 'Reducing: total interest', value: naira(red.totalInterest) },
          { label: 'Flat: true yearly cost', value: pct(flat.apr) },
          { label: 'Reducing: true yearly cost', value: pct(red.apr) },
        ],
      };
    },
    howItWorks: `<p>On a <strong>flat rate</strong>, interest is charged on the original amount every month, even after you have repaid most of it. On a <strong>reducing balance</strong>, interest is charged only on what you still owe. We compute the reducing-balance rate that produces the same payments as the flat loan. That is the honest way to compare them.</p>
<p>Example: ₦500,000 at 4% a month flat for 12 months costs ₦240,000 in interest and is equivalent to about <strong>79.4% a year</strong> on a reducing balance (about 116% effective).</p>`,
    faqs: [
      { q: 'Which lenders use flat rates?', a: 'Flat monthly rates are common with microfinance banks, salary-advance and payday products and many digital lenders. Commercial bank term loans are usually priced on a reducing balance with an annual rate.' },
      { q: 'Is a flat rate illegal?', a: 'No. But lenders must disclose the full cost. Always ask which method applies and what the equivalent annual rate is.' },
    ],
    related: ['loan-repayment', 'compare-loans', 'true-cost-apr'],
    legacy: ['/tools/flat-vs-reducing'],
  },
  {
    slug: 'true-cost-apr', name: 'APR / true cost', category: 'loans',
    title: 'APR Calculator Nigeria: True Yearly Cost of Any Loan',
    description: 'Enter the cash you receive and what you must repay to get the annual percentage rate (APR) and effective annual rate of any Nigerian loan.',
    h1: 'APR calculator: the true yearly cost of a loan',
    intro: 'Ignore the headline rate. Enter what lands in your account and what you must pay back, and we give you one honest yearly rate.',
    fields: [
      { id: 'received', label: 'Cash you actually received', kind: 'money', default: 485_000, full: true },
      { id: 'payment', label: 'Each repayment', kind: 'money', default: 47_250 },
      { id: 'n', label: 'Number of repayments', kind: 'number', default: 12, min: 1 },
      { id: 'frequency', label: 'Repayment frequency', kind: 'select', default: 'monthly', options: freqOptions },
    ],
    compute: (v) => {
      const freq = s(v, 'frequency') as Frequency;
      const ppy = { weekly: 52, biweekly: 26, monthly: 12, quarterly: 4, yearly: 1 }[freq];
      const pays = Array(Math.max(1, Math.round(n(v, 'n')))).fill(n(v, 'payment'));
      const r = periodicIrrSafe(n(v, 'received'), pays);
      const apr = r * ppy;
      const total = pays.reduce((a, b) => a + b, 0);
      return {
        headlineLabel: 'True yearly cost (APR)', headline: pct(apr), sub: `Effective annual rate ${pct(Math.pow(1 + r, ppy) - 1)}`,
        verdict: rate(apr),
        stats: [
          { label: 'Rate per period', value: pct(r, 2), hl: true },
          { label: 'Total repaid', value: naira(total) },
          { label: 'Cost of borrowing', value: naira(total - n(v, 'received')) },
          { label: 'Cost per ₦100 received', value: naira((total / n(v, 'received')) * 100 - 100) },
        ],
      };
    },
    howItWorks: `<p>APR is the yearly interest rate at which the cash you received equals the present value of all your repayments. We solve for the periodic rate <em>r</em> numerically, then annualise it: nominal APR = <em>r</em> × periods per year; effective annual rate = (1 + <em>r</em>)<sup>periods</sup> − 1.</p>
<p>The FCCPC DEON Guidelines 2025 refer to disclosure of interest rates or APR, and a CBN 2026 exposure draft would require all lending costs to be quoted as APR. Ask every lender for it.</p>`,
    faqs: [
      { q: 'What is the difference between APR and effective annual rate?', a: 'APR scales the periodic rate by the number of periods in a year. The effective annual rate also counts interest-on-interest, so it is higher. Both are useful; we show both.' },
    ],
    related: ['loan-repayment', 'compare-loans', 'loan-fees'],
    legacy: ['/tools/apr'],
  },
  {
    slug: 'loan-fees', name: 'Loan fees & deductions', category: 'loans',
    title: 'Loan Fees Calculator Nigeria: What You Actually Receive',
    description: 'Add up management, processing and insurance fees on a Nigerian loan and see how much cash actually reaches your account. Checks the CBN 1% management fee cap.',
    h1: 'Loan fees and deductions calculator',
    intro: 'Approved for ₦1 million but received less? Add up every deduction and see the real amount you get.',
    fields: [
      amountField(1_000_000),
      { id: 'mgmt', label: 'Management fee', kind: 'percent', default: 1, suffix: '%', step: 0.01 },
      { id: 'ins', label: 'Credit life insurance', kind: 'percent', default: 1, suffix: '%', step: 0.01 },
      { id: 'proc', label: 'Processing / other %', kind: 'percent', default: 0, suffix: '%', step: 0.01 },
      { id: 'flatfee', label: 'Fixed charges (₦)', kind: 'money', default: 0 },
      { id: 'upint', label: 'Interest taken upfront (₦)', kind: 'money', default: 0, hint: 'Some lenders deduct the first month’s interest before paying out.' },
    ],
    compute: (v) => {
      const a = n(v, 'amount');
      const mg = round2((a * n(v, 'mgmt')) / 100), ins = round2((a * n(v, 'ins')) / 100), pr = round2((a * n(v, 'proc')) / 100);
      const total = round2(mg + ins + pr + n(v, 'flatfee') + n(v, 'upint'));
      return {
        headlineLabel: 'Cash you actually receive', headline: naira(a - total), sub: `${pct(total / a)} of your loan goes on deductions`,
        verdict: n(v, 'mgmt') > 1 ? { level: 'exp', label: 'Above CBN cap', text: 'The CBN Guide to Charges (2020) caps the management fee at 1% of the loan for banks and other CBN-regulated institutions. Ask the lender to justify anything higher.' } : undefined,
        stats: [
          { label: 'Total deductions', value: naira(total), hl: true },
          { label: 'Management fee', value: naira(mg) },
          { label: 'Insurance', value: naira(ins) },
          { label: 'Processing / other', value: naira(pr + n(v, 'flatfee')) },
          { label: 'Upfront interest', value: naira(n(v, 'upint')) },
          { label: 'You still repay', value: naira(a) + ' + interest' },
        ],
      };
    },
    howItWorks: `<p>Deductions taken before disbursement mean you repay interest on money you never received. Our <a href="/calculators/loan-repayment">repayment calculator</a> includes these fees in the true yearly cost.</p>
<p>The CBN Guide to Charges by Banks and Other Financial Institutions (effective 1 January 2020) caps the loan management fee at 1% of principal, charged once. Insurance premiums are separate and should be disclosed.</p>`,
    faqs: [
      { q: 'Is VAT charged on loan fees?', a: 'Interest on loans is exempt from VAT under the Nigeria Tax Act 2025. The Nigeria Revenue Service has said VAT applies to bank fees, commissions and charges, so some lenders add 7.5% VAT to fees.' },
    ],
    related: ['loan-repayment', 'true-cost-apr'],
    legacy: ['/tools/fees'],
  },
  {
    slug: 'affordability', name: 'How much can I borrow?', popular: true, category: 'loans',
    title: 'How Much Can I Borrow? Loan Affordability Calculator Nigeria',
    description: 'Find a safe loan amount from your net monthly salary using the one-third rule Nigerian banks apply to salary loans, after your existing repayments.',
    h1: 'How much can I borrow on my salary?',
    intro: 'Most Nigerian banks cap salary-loan repayments at about one third of net pay. Work out your safe limit before a lender does.',
    fields: [
      { id: 'income', label: 'Net monthly salary (take-home)', kind: 'money', default: 300_000, full: true },
      { id: 'debt', label: 'Existing monthly loan repayments', kind: 'money', default: 20_000 },
      { id: 'share', label: 'Maximum share of salary', kind: 'percent', default: 33.33, suffix: '%', step: 0.01, hint: 'Many banks use 33.3%; some allow up to 50% for certain employers.' },
      { id: 'rate', label: 'Interest rate (yearly, reducing)', kind: 'percent', default: 30, suffix: '%', step: 0.01 },
      { id: 'n', label: 'Tenure', kind: 'number', default: 24, suffix: 'months', min: 1 },
    ],
    compute: (v) => {
      const a = affordability({ netMonthlyIncome: n(v, 'income'), existingMonthlyDebt: n(v, 'debt'), maxShare: n(v, 'share') / 100, annualRate: n(v, 'rate') / 100, months: Math.max(1, n(v, 'n')) });
      return {
        headlineLabel: 'Maximum loan you can safely take', headline: naira(a.maxLoan, 0), sub: `with a repayment of ${naira(a.maxPayment)} a month for ${int(n(v, 'n'))} months`,
        stats: [
          { label: 'Max monthly repayment', value: naira(a.maxPayment), hl: true },
          { label: 'Left from salary after all loans', value: naira(n(v, 'income') - a.maxPayment - n(v, 'debt')) },
          { label: 'Total repaid', value: naira(a.maxPayment * n(v, 'n')) },
          { label: 'Total interest', value: naira(a.maxPayment * n(v, 'n') - a.maxLoan) },
        ],
        verdict: a.maxPayment <= 0 ? { level: 'pred', label: 'No room', text: 'Your existing repayments already use up the safe share of your salary. Taking another loan risks falling behind on all of them.' } : undefined,
      };
    },
    howItWorks: `<p>We take your safe share of salary, subtract existing repayments, and find the largest loan that payment can clear on a reducing balance: <code>P = payment × (1 − (1 + r)<sup>−n</sup>) ÷ r</code>.</p><p>Example: Sterling Bank’s published payroll loan terms cap repayments at 33.3% of net pay (40% for pensioners). There is no single CBN rule setting this cap; each lender sets its own.</p>`,
    faqs: [
      { q: 'Why one third?', a: 'It leaves room for rent, food, transport and emergencies. It is also the cap many Nigerian banks and the National Housing Fund use for repayments.' },
    ],
    related: ['salary-advance', 'loan-repayment', 'take-home-pay'],
    legacy: ['/tools/affordability'],
  },
  {
    slug: 'salary-advance', name: 'Salary advance & payday loan', category: 'loans',
    title: 'Salary Advance & Payday Loan Calculator Nigeria',
    description: 'Work out the cost of a Nigerian bank salary advance or payday loan (flat interest and fees taken upfront) and its true yearly cost.',
    h1: 'Salary advance and payday loan calculator',
    intro: 'Bank payday loans often charge a flat percentage plus fees, deducted upfront, for 30 days. See what that really costs.',
    fields: [
      amountField(200_000, 'Advance amount'),
      { id: 'rate', label: 'Interest for the period (flat)', kind: 'percent', default: 7, suffix: '%', step: 0.01 },
      { id: 'mgmt', label: 'Management + insurance fees', kind: 'percent', default: 2, suffix: '%', step: 0.01 },
      { id: 'days', label: 'Repay after', kind: 'number', default: 30, suffix: 'days', min: 1 },
      { id: 'upfront', label: 'Interest deducted upfront', kind: 'check', default: true, full: true },
    ],
    presets: [
      { label: 'Payday · 7% / 30 days', values: { amount: 200_000, rate: 7, mgmt: 0, days: 30, upfront: false } },
      { label: '15% upfront + 2% fees', values: { amount: 100_000, rate: 15, mgmt: 2, days: 30, upfront: true } },
    ],
    compute: (v) => {
      const a = n(v, 'amount');
      const interest = round2((a * n(v, 'rate')) / 100);
      const fees = round2((a * n(v, 'mgmt')) / 100);
      const received = round2(a - fees - (v.upfront ? interest : 0));
      const repay = round2(v.upfront ? a : a + interest);
      const days = Math.max(1, n(v, 'days'));
      const growth = repay / received;
      const eff = Math.pow(growth, 365 / days) - 1;
      return {
        headlineLabel: 'Cash you receive', headline: naira(received), sub: `you repay ${naira(repay)} after ${int(days)} days`,
        verdict: rate(eff),
        stats: [
          { label: 'True yearly cost (effective)', value: pct(eff), hl: true },
          { label: 'Simple yearly rate', value: pct((growth - 1) * (365 / days)) },
          { label: 'Interest', value: naira(interest) },
          { label: 'Fees', value: naira(fees) },
        ],
      };
    },
    howItWorks: `<p>When interest is taken upfront you receive less but repay the full amount, so the real rate is higher than the quoted percentage. Published examples (late 2025–2026): Access Bank PayDay loan about 7% flat for 30 days; UBA Click Credit 10–15% flat upfront plus 1% management and 1% insurance. See <a href="/banks">bank loans</a>.</p>`,
    faqs: [{ q: 'Can the bank take repayment from my other accounts?', a: 'Yes. Under the CBN Global Standing Instruction (GSI), a bank can recover overdue principal and interest (not penalties) from your accounts in other banks, linked by your BVN.' }],
    related: ['affordability', 'loan-app-cost', 'compare-loans'],
    legacy: ['/tools/salary'],
  },
  {
    slug: 'early-repayment', name: 'Early repayment savings', category: 'loans',
    title: 'Early Loan Repayment Calculator Nigeria: Interest Saved',
    description: 'See how much interest a lump-sum payment saves and how many months it cuts from a reducing-balance loan in Nigeria.',
    h1: 'Early repayment calculator',
    intro: 'Got a bonus or 13th-month pay? See how much interest you save by paying part of your loan early.',
    fields: [
      amountField(1_000_000, 'Original loan amount'),
      { id: 'rate', label: 'Interest rate (yearly, reducing)', kind: 'percent', default: 30, suffix: '%', step: 0.01 },
      { id: 'n', label: 'Original tenure', kind: 'number', default: 24, suffix: 'months', min: 2 },
      { id: 'paid', label: 'Payments already made', kind: 'number', default: 6, min: 0 },
      { id: 'lump', label: 'Lump sum you can pay now', kind: 'money', default: 200_000 },
    ],
    compute: (v) => {
      const total = Math.max(2, Math.round(n(v, 'n')));
      const e = earlyRepayment({ principal: n(v, 'amount'), annualRate: n(v, 'rate') / 100, months: total, paidSoFar: Math.min(total - 1, Math.max(0, Math.round(n(v, 'paid')))), lumpSum: n(v, 'lump') });
      return {
        headlineLabel: 'Interest you save', headline: naira(e.interestSaved), sub: `and finish ${e.monthsSaved} month${e.monthsSaved === 1 ? '' : 's'} earlier`,
        stats: [
          { label: 'Balance before lump sum', value: naira(e.balanceNow) },
          { label: 'Months left after', value: String(e.newRemainingMonths), hl: true },
        ],
        note: 'The CBN Consumer Protection Regulations 2019 bar early-liquidation fees on variable-rate consumer and SME loans. For fixed-rate loans, check your offer letter for any prepayment charge.',
      };
    },
    howItWorks: '<p>We rebuild your schedule, reduce the outstanding balance by the lump sum and keep the same monthly payment, so the loan finishes sooner. The saving is the interest you no longer pay.</p>',
    faqs: [],
    related: ['loan-repayment', 'debt-payoff'],
    legacy: ['/tools/early-repayment'],
  },
  {
    slug: 'debt-payoff', name: 'Debt payoff planner', category: 'loans',
    title: 'Debt Payoff Calculator Nigeria: When Will I Be Debt-Free?',
    description: 'Find out how many months it takes to clear a debt at a fixed monthly payment and how much interest you will pay.',
    h1: 'Debt payoff calculator',
    intro: 'See when you will be debt-free, and what paying a little more each month saves.',
    fields: [
      { id: 'balance', label: 'What you owe now', kind: 'money', default: 500_000, full: true },
      { id: 'rate', label: 'Interest rate (yearly)', kind: 'percent', default: 36, suffix: '%', step: 0.01 },
      { id: 'pay', label: 'Monthly payment', kind: 'money', default: 30_000 },
    ],
    compute: (v) => {
      const d = debtPayoff(n(v, 'balance'), n(v, 'rate') / 100, n(v, 'pay'));
      const more = debtPayoff(n(v, 'balance'), n(v, 'rate') / 100, n(v, 'pay') * 1.25);
      if (!Number.isFinite(d.months))
        return { headlineLabel: 'Debt-free in', headline: 'Never', sub: 'Your payment does not cover the monthly interest.', verdict: { level: 'pred', label: 'Debt growing', text: 'Increase the payment or talk to your lender about restructuring.' }, stats: [{ label: 'Monthly interest', value: naira((n(v, 'balance') * n(v, 'rate')) / 1200) }] };
      return {
        headlineLabel: 'Debt-free in', headline: `${d.months} months`, sub: `${(d.months / 12).toFixed(1)} years · ${naira(d.totalInterest)} interest`,
        stats: [
          { label: 'Total interest', value: naira(d.totalInterest), hl: true },
          { label: 'Pay 25% more → months', value: String(more.months) },
          { label: 'Pay 25% more → interest saved', value: naira(d.totalInterest - more.totalInterest) },
        ],
      };
    },
    howItWorks: '<p>Each month interest is added on the remaining balance and your payment is subtracted, until the balance reaches zero. If your payment is not larger than the monthly interest, the debt never clears.</p>',
    faqs: [{ q: 'I owe several loan apps. Which should I pay first?', a: 'Pay at least the minimum on all, then put extra money on the one with the highest true yearly cost (the "avalanche" method). It saves the most interest.' }],
    related: ['early-repayment', 'loan-app-cost'],
    legacy: ['/tools/debt-payoff'],
  },
  {
    slug: 'sme-loan', name: 'Business (SME) loan', category: 'loans',
    title: 'SME Loan Calculator Nigeria: With Moratorium Period',
    description: 'Calculate repayments on a Nigerian business loan with an interest-only grace period, fees and a full schedule, for bank, BOI or DBN partner loans.',
    h1: 'Business (SME) loan calculator',
    intro: 'Many SME and development-finance loans start with an interest-only grace period. See what you pay during and after it.',
    fields: [
      amountField(5_000_000),
      { id: 'rate', label: 'Interest rate (yearly)', kind: 'percent', default: 27, suffix: '%', step: 0.01 },
      { id: 'n', label: 'Total tenure', kind: 'number', default: 24, suffix: 'months', min: 2 },
      { id: 'grace', label: 'Grace period (interest only)', kind: 'number', default: 3, suffix: 'months', min: 0 },
      { id: 'fees', label: 'Upfront fees', kind: 'money', default: 100_000 },
      { id: 'per', label: 'Rate is…', kind: 'select', default: 'year', options: ratePerOptions },
      { id: 'method', label: 'Method', kind: 'seg', default: 'reducing', options: [['reducing', 'Reducing']] },
      { id: 'start', label: 'Loan start date', kind: 'date', default: '' },
    ],
    compute: (v) => loanOutput(v),
    howItWorks: `<p>During the grace period you pay interest only; the full principal is then repaid over the remaining months with equal instalments. Reference rates: Zenith MSME loan at 27% a year (June 2026); BOI loans through partner banks priced at the CBN policy rate plus 6%; DBN funds SMEs only through partner banks and MFBs.</p>`,
    faqs: [],
    related: ['loan-repayment', 'compare-loans'],
    legacy: ['/tools/sme'],
  },
  {
    slug: 'mortgage', name: 'Mortgage calculator', category: 'home', popular: true,
    title: 'Mortgage Calculator Nigeria: NHF 6%, MREIF & Bank Loans',
    description: 'Monthly mortgage payment in naira for NHF (6%), MREIF (9.75%) or commercial bank mortgages, with equity contribution, fees and a full schedule.',
    h1: 'Mortgage calculator',
    intro: 'Compare a National Housing Fund mortgage, an MREIF-backed loan and a commercial bank mortgage on the same home.',
    fields: [
      { id: 'price', label: 'Property price', kind: 'money', default: 30_000_000, full: true },
      { id: 'equity', label: 'Equity (down payment)', kind: 'percent', default: 10, suffix: '%', step: 0.5 },
      { id: 'rate', label: 'Interest rate (yearly)', kind: 'percent', default: 6, suffix: '%', step: 0.01 },
      { id: 'years', label: 'Tenure', kind: 'number', default: 30, suffix: 'years', min: 1, max: 30 },
      { id: 'fees', label: 'Fees paid upfront (legal, valuation, processing)', kind: 'money', default: 300_000 },
      { id: 'income', label: 'Your net monthly income (optional)', kind: 'money', default: 0, hint: 'NHF and many lenders cap repayment at about one third of income.' },
    ],
    presets: [
      { label: 'NHF · 6% · 30 yrs', values: { rate: 6, years: 30, equity: 10 } },
      { label: 'MREIF · 9.75% · 20 yrs', values: { rate: 9.75, years: 20, equity: 10 } },
      { label: 'Bank · 32% · 15 yrs', values: { rate: 32, years: 15, equity: 30 } },
    ],
    compute: (v) => {
      const loan = round2(n(v, 'price') * (1 - n(v, 'equity') / 100));
      const r = calculateLoan({ principal: loan, rate: n(v, 'rate') / 100, quotedPer: 'year', method: 'reducing', frequency: 'monthly', n: Math.max(1, Math.round(n(v, 'years') * 12)), upfrontFees: n(v, 'fees') });
      const inc = n(v, 'income');
      return {
        headlineLabel: 'Monthly mortgage payment', headline: naira(r.payment), sub: `on a loan of ${naira(loan, 0)} over ${int(n(v, 'years'))} years`,
        verdict: inc > 0 ? (r.payment <= inc / 3 ? { level: 'fair', label: 'Within ⅓ of income', text: 'Repayment is within one third of your income, the cap used by the NHF scheme and many lenders.' } : { level: 'exp', label: 'Above ⅓ of income', text: 'Repayment exceeds one third of your income. Lenders may approve a smaller loan or require more equity.' }) : undefined,
        stats: [
          { label: 'Equity you pay', value: naira(n(v, 'price') - loan), hl: true },
          { label: 'Loan amount', value: naira(loan) },
          { label: 'Total interest', value: naira(r.totalInterest) },
          { label: 'Total repaid', value: naira(r.totalRepayment) },
          { label: 'Loan-to-value', value: pct(loan / n(v, 'price'), 0) },
          { label: 'Income needed (⅓ rule)', value: naira(r.payment * 3, 0) },
        ],
        table: { ...scheduleTable(r.schedule.filter((x) => x.n % 12 === 0 || x.n === r.schedule.length))!, caption: 'Year-end balances' },
      };
    },
    howItWorks: `<p>Standard reducing-balance mortgage maths. Reference schemes (verify current terms with the lender):</p>
<ul><li><strong>NHF mortgage</strong> (Federal Mortgage Bank of Nigeria via Primary Mortgage Banks): 6% a year, up to ₦50 million (raised from ₦15m in Feb 2025), up to 30 years, after at least 6 months of NHF contributions; repayment capped at about one third of income.</li>
<li><strong>MREIF</strong> (Ministry of Finance Real Estate Investment Fund): 9.75% fixed (cut from 12% in July 2025), 10% equity, up to 20 years and ₦100 million, via participating lenders.</li>
<li><strong>Commercial bank mortgage</strong>: e.g. Sterling Bank published 32% a year with 30% down.</li></ul>`,
    faqs: [{ q: 'Who qualifies for an NHF loan?', a: 'Contributors to the National Housing Fund (2.5% of basic salary) for at least six months, applying through an FMBN-accredited Primary Mortgage Bank. It is a once-in-a-lifetime loan.' }],
    related: ['affordability', 'savings-goal'],
    legacy: ['/tools/mortgage'],
  },
  {
    slug: 'car-loan', name: 'Car loan', category: 'home',
    title: 'Car Loan Calculator Nigeria: Monthly Payment & Down Payment',
    description: 'Monthly car loan payment in Nigeria with down payment, interest, insurance and fees, for bank auto loans and and asset finance.',
    h1: 'Car loan calculator',
    intro: 'Bank auto loans usually need 20–30% down and comprehensive insurance. See the full monthly cost.',
    fields: [
      { id: 'price', label: 'Car price', kind: 'money', default: 15_000_000, full: true },
      { id: 'down', label: 'Down payment', kind: 'percent', default: 30, suffix: '%', step: 1 },
      { id: 'rate', label: 'Interest rate (yearly)', kind: 'percent', default: 39, suffix: '%', step: 0.01 },
      { id: 'n', label: 'Tenure', kind: 'number', default: 36, suffix: 'months', min: 1, max: 60 },
      { id: 'ins', label: 'Insurance (yearly, % of car value)', kind: 'percent', default: 5, suffix: '%', step: 0.1 },
      { id: 'fees', label: 'Upfront fees', kind: 'money', default: 150_000 },
    ],
    compute: (v) => {
      const loan = round2(n(v, 'price') * (1 - n(v, 'down') / 100));
      const r = calculateLoan({ principal: loan, rate: n(v, 'rate') / 100, quotedPer: 'year', method: 'reducing', frequency: 'monthly', n: Math.max(1, Math.round(n(v, 'n'))), upfrontFees: n(v, 'fees') });
      const insM = round2((n(v, 'price') * n(v, 'ins')) / 100 / 12);
      return {
        headlineLabel: 'Monthly cost (loan + insurance)', headline: naira(r.payment + insM), sub: `${naira(r.payment)} loan + ${naira(insM)} insurance`,
        verdict: rate(r.apr),
        stats: [
          { label: 'Down payment', value: naira(n(v, 'price') - loan), hl: true },
          { label: 'Total interest', value: naira(r.totalInterest) },
          { label: 'Total cost of car', value: naira(n(v, 'price') + r.totalInterest + n(v, 'fees') + insM * n(v, 'n')) },
          { label: 'True yearly cost of loan', value: pct(r.apr) },
        ],
      };
    },
    howItWorks: '<p>Reducing-balance loan on the price minus your down payment, plus monthly-equivalent comprehensive insurance (usually required by the lender). Example: Sterling Bank published car loans at 39% a year with 20–30% down (2026). Government CNG-conversion and CREDICORP vehicle schemes may offer lower rates through partner lenders.</p>',
    faqs: [],
    related: ['loan-repayment', 'affordability'],
    legacy: ['/tools/car-loan'],
  },
  {
    slug: 'student-loan', name: 'NELFUND student loan', category: 'home',
    title: 'NELFUND Student Loan Repayment Calculator Nigeria',
    description: 'Estimate how long it takes to repay an interest-free NELFUND student loan at 10% of your salary, starting two years after NYSC.',
    h1: 'NELFUND student loan repayment calculator',
    intro: 'NELFUND loans are interest-free and repaid at 10% of your income, starting two years after NYSC. See how long repayment takes.',
    fields: [
      { id: 'tuition', label: 'Total tuition paid by NELFUND', kind: 'money', default: 1_200_000, full: true },
      { id: 'upkeep', label: 'Total upkeep received', kind: 'money', default: 480_000, hint: 'Monthly upkeep × months received.' },
      { id: 'salary', label: 'Expected gross monthly salary after NYSC', kind: 'money', default: 250_000 },
      { id: 'growth', label: 'Yearly salary growth', kind: 'percent', default: 10, suffix: '%', step: 0.5 },
    ],
    compute: (v) => {
      const total = n(v, 'tuition') + n(v, 'upkeep');
      let bal = total, month = 0, sal = n(v, 'salary');
      while (bal > 0 && month < 600) { if (month && month % 12 === 0) sal *= 1 + n(v, 'growth') / 100; bal -= Math.min(bal, sal * 0.1); month++; }
      return {
        headlineLabel: 'Repaid in', headline: month >= 600 ? '50+ years' : `${(month / 12).toFixed(1)} years`, sub: `starting two years after NYSC · ${naira(n(v, 'salary') * 0.1)} a month at first`,
        verdict: { level: 'fair', label: 'Interest-free', text: 'Under the Students Loan (Access to Higher Education) Act 2024, NELFUND loans carry no interest. You repay only what you borrowed.' },
        stats: [
          { label: 'Total to repay', value: naira(total), hl: true },
          { label: 'First monthly deduction (10%)', value: naira(n(v, 'salary') * 0.1) },
        ],
      };
    },
    howItWorks: '<p>Repayment is 10% of your income, deducted by your employer (self-employed borrowers remit it themselves), beginning two years after NYSC. If you are unemployed at that point you cannot be compelled to pay. Apply only through the official portal at nelf.gov.ng. By late September 2026 NELFUND reported about ₦372.6 billion disbursed to about 1.66 million applicants.</p>',
    faqs: [{ q: 'Does anyone charge a fee to process NELFUND loans?', a: 'NELFUND applications are free on the official portal. Anyone asking you to pay to "fast-track" a student loan is likely a scammer.' }],
    related: ['take-home-pay', 'savings-goal'],
    legacy: ['/tools/student-loan'],
  },
  {
    slug: 'paye-tax', name: 'PAYE tax calculator 2026', category: 'pay', popular: true,
    title: 'PAYE Tax Calculator Nigeria 2026: Nigeria Tax Act Bands',
    description: 'Calculate your 2026 PAYE income tax under the Nigeria Tax Act 2025: ₦800,000 tax-free band, 15–25% rates, rent relief, pension and NHF.',
    h1: 'PAYE tax calculator 2026',
    intro: 'Updated for the Nigeria Tax Act 2025 (effective 1 January 2026): CRA abolished, first ₦800,000 tax-free, rent relief up to ₦500,000.',
    fields: [
      { id: 'gross', label: 'Gross annual income', kind: 'money', default: 6_000_000, full: true },
      { id: 'pensionable', label: 'Pensionable pay (basic + housing + transport), yearly', kind: 'money', default: 0, hint: 'Leave 0 to use gross income.' },
      { id: 'basic', label: 'Basic salary, yearly (for NHF)', kind: 'money', default: 0, hint: 'Leave 0 to use gross income.' },
      { id: 'pension', label: 'Pension contribution', kind: 'percent', default: 8, suffix: '%', step: 0.5 },
      { id: 'nhf', label: 'NHF contribution', kind: 'percent', default: 2.5, suffix: '%', step: 0.5 },
      { id: 'rent', label: 'Annual rent you pay', kind: 'money', default: 1_200_000 },
      { id: 'other', label: 'NHIS, life insurance, home-loan interest (yearly)', kind: 'money', default: 0 },
    ],
    compute: (v) => {
      const r = paye2026({ grossAnnual: n(v, 'gross'), pensionableAnnual: n(v, 'pensionable') || undefined, basicAnnual: n(v, 'basic') || undefined, pensionRate: n(v, 'pension') / 100, nhfRate: n(v, 'nhf') / 100, annualRent: n(v, 'rent'), nhisAnnual: n(v, 'other') });
      return {
        headlineLabel: 'Monthly PAYE tax', headline: naira(r.monthlyTax), sub: `${naira(r.annualTax)} a year · effective rate ${pct(r.effectiveRate)}`,
        verdict: r.exempt ? { level: 'fair', label: 'Exempt', text: 'Income at or below the ₦70,000 monthly minimum wage is exempt from PAYE.' } : undefined,
        stats: [
          { label: 'Chargeable income', value: naira(r.chargeable), hl: true },
          { label: 'Pension', value: naira(r.pension) },
          { label: 'NHF', value: naira(r.nhf) },
          { label: 'Rent relief', value: naira(r.rentRelief) },
          { label: 'Other reliefs', value: naira(r.otherReliefs) },
          { label: 'Take-home (monthly)', value: naira(r.netMonthly) },
        ],
        table: { caption: 'Tax band by band', head: ['Band', 'Rate', 'Income in band', 'Tax'], rows: r.bands.map((b) => [`${naira(b.from, 0)} – ${naira(b.to, 0)}`, pct(b.rate, 0), naira(b.amount, 0), naira(b.tax)]), numericFrom: 2 },
      };
    },
    howItWorks: `<p>Bands on annual chargeable income (gross minus reliefs), Nigeria Tax Act 2025:</p>
<table><thead><tr><th>Chargeable income</th><th>Rate</th></tr></thead><tbody>
<tr><td>First ₦800,000</td><td>0%</td></tr><tr><td>Next ₦2,200,000</td><td>15%</td></tr><tr><td>Next ₦9,000,000</td><td>18%</td></tr><tr><td>Next ₦13,000,000</td><td>21%</td></tr><tr><td>Next ₦25,000,000</td><td>23%</td></tr><tr><td>Above ₦50,000,000</td><td>25%</td></tr></tbody></table>
<p>Reliefs: pension, NHF, NHIS, life insurance/annuity premiums, interest on a loan for your own home, and rent relief (the lower of 20% of rent paid or ₦500,000). The old Consolidated Relief Allowance no longer applies. Check: ₦300,000 a month with ₦498,000 of reliefs gives chargeable income of ₦3,102,000 and tax of ₦348,360 a year, which matches BusinessDay’s published example.</p>`,
    faqs: [
      { q: 'Why is my 2026 tax different from 2025?', a: 'The Nigeria Tax Act 2025 replaced the old PITA bands (7%–24%) and the Consolidated Relief Allowance from 1 January 2026. Most low and middle earners pay less; some higher earners pay more.' },
      { q: 'Who collects PAYE now?', a: 'Your employer deducts it. FIRS became the Nigeria Revenue Service (NRS) on 1 January 2026; state internal revenue services still collect PAYE for their residents.' },
      { q: 'Is pension calculated on gross or basic?', a: 'Under the Pension Reform Act it is usually 8% of basic, housing and transport. Enter that figure as pensionable pay for a more exact result.' },
    ],
    related: ['take-home-pay', 'affordability'],
    legacy: ['/tools/income-tax'],
  },
  {
    slug: 'take-home-pay', name: 'Take-home pay', category: 'pay',
    title: 'Take-Home Pay Calculator Nigeria 2026: Net Salary After PAYE',
    description: 'Convert gross salary to monthly take-home pay in Nigeria after 2026 PAYE, pension, NHF and other deductions.',
    h1: 'Take-home pay calculator',
    intro: 'From gross salary to what lands in your account each month under the 2026 tax rules.',
    fields: [
      { id: 'gross', label: 'Gross monthly salary', kind: 'money', default: 500_000, full: true },
      { id: 'pension', label: 'Pension', kind: 'percent', default: 8, suffix: '%', step: 0.5 },
      { id: 'nhf', label: 'NHF', kind: 'percent', default: 2.5, suffix: '%', step: 0.5 },
      { id: 'rent', label: 'Annual rent you pay', kind: 'money', default: 1_200_000 },
      { id: 'loans', label: 'Loan / cooperative deductions (monthly)', kind: 'money', default: 0 },
    ],
    compute: (v) => {
      const r = paye2026({ grossAnnual: n(v, 'gross') * 12, pensionRate: n(v, 'pension') / 100, nhfRate: n(v, 'nhf') / 100, annualRent: n(v, 'rent') });
      const net = r.netMonthly - n(v, 'loans');
      return {
        headlineLabel: 'Monthly take-home', headline: naira(net), sub: `from ${naira(n(v, 'gross'))} gross`,
        stats: [
          { label: 'PAYE', value: naira(r.monthlyTax), hl: true },
          { label: 'Pension', value: naira(r.pension / 12) },
          { label: 'NHF', value: naira(r.nhf / 12) },
          { label: 'Other deductions', value: naira(n(v, 'loans')) },
          { label: 'Safe loan repayment (⅓)', value: naira(net / 3) },
        ],
      };
    },
    howItWorks: '<p>Uses the same 2026 PAYE engine as our <a href="/calculators/paye-tax">PAYE calculator</a>, then subtracts pension, NHF and other deductions you enter.</p>',
    faqs: [],
    related: ['paye-tax', 'affordability'],
    legacy: ['/tools/net-income'],
  },
  {
    slug: 'savings-goal', name: 'Savings goal', category: 'save',
    title: 'Savings Goal Calculator Nigeria: How Much to Save Each Month',
    description: 'How much you need to save monthly in naira to reach a goal such as rent, school fees or a car deposit, with interest.',
    h1: 'Savings goal calculator',
    intro: 'Saving for rent, school fees or an equity contribution? Borrowing less is the cheapest loan.',
    fields: [
      { id: 'goal', label: 'Goal amount', kind: 'money', default: 2_000_000, full: true },
      { id: 'current', label: 'Already saved', kind: 'money', default: 200_000 },
      { id: 'rate', label: 'Interest on savings (yearly)', kind: 'percent', default: 15, suffix: '%', step: 0.1, hint: `For reference, 364-day Treasury bills cleared at ${MARKET.tbill364.value}% on 11 Nov 2026.` },
      { id: 'months', label: 'Months to goal', kind: 'number', default: 12, min: 1 },
    ],
    compute: (v) => {
      const m = savingsNeeded(n(v, 'goal'), n(v, 'current'), n(v, 'rate') / 100, Math.max(1, n(v, 'months')));
      const deposits = m * n(v, 'months');
      return {
        headlineLabel: 'Save each month', headline: naira(m), sub: `for ${int(n(v, 'months'))} months`,
        stats: [
          { label: 'You deposit', value: naira(deposits + n(v, 'current')), hl: true },
          { label: 'Interest earned', value: naira(n(v, 'goal') - deposits - n(v, 'current')) },
        ],
      };
    },
    howItWorks: '<p>Monthly deposits at the end of each month, compounded monthly, plus growth on what you have already saved.</p>',
    faqs: [],
    related: ['investment-growth', 'loan-repayment'],
    legacy: ['/tools/savings'],
  },
  {
    slug: 'investment-growth', name: 'Investment growth', category: 'save',
    title: 'Investment Calculator Nigeria: Compound Growth in Naira',
    description: 'Compound growth of a lump sum plus monthly contributions in naira, for savings, T-bills or money-market funds.',
    h1: 'Investment growth calculator',
    intro: 'See how a lump sum and monthly top-ups grow with compound interest.',
    fields: [
      { id: 'lump', label: 'Starting amount', kind: 'money', default: 500_000, full: true },
      { id: 'monthly', label: 'Monthly contribution', kind: 'money', default: 50_000 },
      { id: 'rate', label: 'Expected yearly return', kind: 'percent', default: 15, suffix: '%', step: 0.1 },
      { id: 'years', label: 'Years', kind: 'number', default: 5, min: 1, max: 50 },
      { id: 'inflation', label: 'Inflation (for real value)', kind: 'percent', default: 15, suffix: '%', step: 0.1 },
    ],
    compute: (v) => {
      const m = Math.round(n(v, 'years') * 12);
      const f = futureValue(n(v, 'lump'), n(v, 'monthly'), n(v, 'rate') / 100, m);
      const real = f.total / Math.pow(1 + n(v, 'inflation') / 100, n(v, 'years'));
      return {
        headlineLabel: 'Value at the end', headline: naira(f.total, 0), sub: `after ${int(n(v, 'years'))} years`,
        stats: [
          { label: 'You put in', value: naira(f.invested, 0) },
          { label: 'Growth', value: naira(f.growth, 0), hl: true },
          { label: "In today's money", value: naira(real, 0) },
        ],
        note: 'Returns are not guaranteed. Only invest with SEC-registered fund managers or CBN-licensed banks.',
      };
    },
    howItWorks: '<p>Monthly compounding: FV = lump × (1 + r)<sup>n</sup> + contribution × ((1 + r)<sup>n</sup> − 1) ÷ r, with r = yearly rate ÷ 12. "Today’s money" divides by cumulative inflation.</p>',
    faqs: [],
    related: ['savings-goal'],
    legacy: ['/tools/investment'],
  },
  {
    slug: 'loan-interest', name: 'Simple interest', category: 'loans',
    title: 'Loan Interest Calculator Nigeria: Simple Interest in Naira',
    description: 'Quick simple-interest calculation on any amount, rate and period in naira, with daily, monthly or yearly rates.',
    h1: 'Loan interest calculator',
    intro: 'Quick interest on any amount. Useful for cooperative, family and informal loans.',
    fields: [
      amountField(250_000, 'Amount'),
      { id: 'rate', label: 'Interest rate', kind: 'percent', default: 5, suffix: '%', step: 0.01 },
      { id: 'per', label: 'Rate is…', kind: 'select', default: 'month', options: ratePerOptions },
      { id: 'time', label: 'For how long', kind: 'number', default: 6, min: 0 },
      { id: 'unit', label: 'Time unit', kind: 'select', default: 'month', options: [['day', 'days'], ['week', 'weeks'], ['month', 'months'], ['year', 'years']] },
    ],
    compute: (v) => {
      const perYear: Record<string, number> = { day: 365, week: 52, month: 12, year: 1 };
      const annual = (n(v, 'rate') / 100) * perYear[s(v, 'per')];
      const years = n(v, 'time') / perYear[s(v, 'unit')];
      const interest = round2(n(v, 'amount') * annual * years);
      return {
        headlineLabel: 'Interest', headline: naira(interest), sub: `total to repay ${naira(n(v, 'amount') + interest)}`,
        stats: [{ label: 'Yearly equivalent', value: pct(annual), hl: true }, { label: 'Per month', value: naira((n(v, 'amount') * annual) / 12) }],
      };
    },
    howItWorks: '<p>Simple interest: amount × rate × time, with the rate and time converted to the same unit (365-day year).</p>',
    faqs: [],
    related: ['loan-repayment', 'flat-vs-reducing'],
    legacy: ['/tools/interest'],
  },
];

function periodicIrrSafe(received: number, payments: number[]) {
  // local import alias to keep tool code readable
  return irr(received, payments);
}
import { periodicIrr as irr } from './finance';

export const getTool = (slug: string) => TOOLS.find((t) => t.slug === slug);
export const defaults = (t: Tool): Values => Object.fromEntries(t.fields.map((f) => [f.id, f.default]));
