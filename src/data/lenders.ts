/**
 * Loan app / digital lender fact sheets.
 * EDITORIAL RULE: facts only, each with a source and the date it was reported. No rankings.
 * `verifiedOn` stays null until a team member checks the live FCCPC register and the app-store
 * listing by hand. Pages show "Reported: not yet verified by us" until then.
 */
export interface Source { label: string; url: string; date: string }
export interface Lender {
  slug: string;
  name: string;
  legalEntity: string;
  licence: string;
  fccpc: string; // status as reported
  rates: string; // as reported, with period
  amounts?: string;
  tenure?: string;
  fees?: string;
  notes?: string[];
  sources: Source[];
  verifiedOn: string | null;
}

const LEGIT_JUL26: Source = { label: 'Legit.ng: FCCPC updates list of approved loan apps', url: 'https://www.legit.ng/business-economy/industry/1720684-fccpc-updates-list-approved-loan-apps-nigeria-digital-lending-regulation-resumes/', date: '2026-07-22' };
const LEGIT_APR26: Source = { label: 'Legit.ng: FCCPC data: top loan apps’ interest rates', url: 'https://www.legit.ng/business-economy/industry/1707263-new-fccpc-data-shows-top-10-loan-apps-nigeria-interest-rates/', date: '2026-04-26' };
const NAIRAMETRICS_Q1: Source = { label: 'Nairametrics: Loan apps with the lowest interest rates, Q1 2026', url: 'https://nairametrics.com/2026/04/25/top-10-loan-apps-in-nigeria-with-the-lowest-interest-rates-q1-2026/', date: '2026-04-25' };

export const LENDERS: Lender[] = [
  {
    slug: 'renmoney', name: 'Renmoney', legalEntity: 'Renmoney Microfinance Bank Ltd', licence: 'CBN-licensed microfinance bank',
    fccpc: 'Listed as FCCPC-approved (reported July 2026)',
    rates: '2.12%–2.65% a month (APR 25.44%–31.8%) per its Google Play disclosure', amounts: '₦5,000–₦1,000,000 (up to ₦6m for returning customers)', tenure: '3–12 months', fees: '1% management fee',
    sources: [NAIRAMETRICS_Q1, LEGIT_JUL26], verifiedOn: null,
  },
  {
    slug: 'fairmoney', name: 'FairMoney', legalEntity: 'FairMoney Microfinance Bank Ltd', licence: 'CBN-licensed microfinance bank',
    fccpc: 'Listed as FCCPC-approved (reported July 2026)', rates: '2.5%–30% a month (reported)', amounts: 'Up to ₦3,000,000',
    notes: ['Secondary sources quote APRs from 30% to 260%, so check the in-app offer and Play Store disclosure before borrowing.'],
    sources: [LEGIT_APR26, LEGIT_JUL26], verifiedOn: null,
  },
  {
    slug: 'carbon', name: 'Carbon', legalEntity: 'Carbon Microfinance Bank Ltd', licence: 'CBN-licensed microfinance bank',
    fccpc: 'Listed as FCCPC-approved (reported July 2026)', rates: '4.5%–30% a month (reported)', sources: [LEGIT_APR26, LEGIT_JUL26], verifiedOn: null,
  },
  {
    slug: 'branch', name: 'Branch', legalEntity: 'Branch (operator entity to be confirmed on the FCCPC register)', licence: 'Digital lender',
    fccpc: 'Listed as FCCPC-approved (reported July 2026)', rates: '3%–19% a month (reported)', sources: [LEGIT_APR26, LEGIT_JUL26], verifiedOn: null,
  },
  {
    slug: 'palmcredit', name: 'Palmcredit', legalEntity: 'Newedge Finance Ltd', licence: 'Digital lender (finance company)',
    fccpc: 'Listed as FCCPC-approved (reported July 2026)', rates: 'Conflicting reports (from ~4% APR to 24–36% APR). Verify in the app', sources: [LEGIT_JUL26], verifiedOn: null,
  },
  {
    slug: 'okash', name: 'OKash', legalEntity: 'Blue Ridge Microfinance Bank Ltd', licence: 'CBN-licensed microfinance bank',
    fccpc: 'Listed as FCCPC-approved (reported July 2026)', rates: '3%–15% a month (reported)',
    notes: ['OKash was among apps raided by a federal joint task force under a court order in March 2022. It is now reported as operating under Blue Ridge MFB with FCCPC approval.'],
    sources: [LEGIT_APR26, LEGIT_JUL26, { label: 'TechCabal: FG shuts down illegal digital loan companies', url: 'https://techcabal.com/2022/03/12/nigerian-government-shuts-down-6-illegal-digital-loan-companies/', date: '2022-03-12' }], verifiedOn: null,
  },
  {
    slug: 'easemoni', name: 'EaseMoni', legalEntity: 'Blue Ridge Microfinance Bank Ltd', licence: 'CBN-licensed microfinance bank',
    fccpc: 'Listed as FCCPC-approved (reported July 2026)', rates: '5%–10% a month (reported)', amounts: 'Up to ₦2,000,000', sources: [LEGIT_APR26, LEGIT_JUL26], verifiedOn: null,
  },
  {
    slug: 'quickcheck', name: 'QuickCheck', legalEntity: 'QuickCheck (operator entity to be confirmed)', licence: 'Digital lender',
    fccpc: 'Listed as FCCPC-approved (reported July 2026)', rates: 'Often 2%–5% a month (reported); other sources say up to 30%', sources: [LEGIT_APR26, LEGIT_JUL26], verifiedOn: null,
  },
  {
    slug: 'aella', name: 'Aella', legalEntity: 'Aella Credit (operator entity to be confirmed)', licence: 'Digital lender',
    fccpc: 'Listed as FCCPC-approved (reported July 2026)', rates: 'Not confirmed. Check the in-app offer', sources: [LEGIT_JUL26], verifiedOn: null,
  },
  {
    slug: 'kuda-overdraft', name: 'Kuda overdraft', legalEntity: 'Kuda Microfinance Bank Ltd', licence: 'CBN-licensed microfinance bank',
    fccpc: 'Bank-licensed; FCCPC register status not confirmed', rates: '0.18%–0.9% a day; no interest if repaid by midnight the same day',
    notes: ['An overdraft, not a term loan. Interest accrues daily while the balance is negative.'],
    sources: [{ label: 'Kuda Help Centre: Take an overdraft', url: 'https://help.kuda.com/en/articles/8954723-take-an-overdraft', date: '2026-11-25' }], verifiedOn: null,
  },
  {
    slug: 'specta', name: 'Specta', legalEntity: 'Sterling Bank Ltd', licence: 'CBN-licensed commercial bank',
    fccpc: 'Bank-licensed', rates: '40%–44% a year (Specta Xtreme for self-employed)', amounts: 'Varies by product', sources: [{ label: 'Sterling Bank: Loans', url: 'https://sterling.ng/loan/', date: '2026-11-25' }], verifiedOn: null,
  },
  {
    slug: 'palmpay-flexi', name: 'PalmPay cash loan', legalEntity: 'Flexi Microfinance Bank (lender) via PalmPay app', licence: 'Loan issued by a CBN-licensed MFB',
    fccpc: 'Not confirmed', rates: 'Not confirmed. Check the in-app offer',
    notes: ['The app you see (PalmPay) is not the lender. Your loan contract is with Flexi MFB.'],
    sources: [{ label: 'Nairametrics: Flexi loans on PalmPay', url: 'https://nairametrics.com/2024/11/19/flexi-loans-on-palmpay-everything-you-need-to-know-about-accessing-loans-through-palmpay/', date: '2024-11-19' }], verifiedOn: null,
  },
];

export const LENDERS_REVIEW = {
  registerUrl: 'https://fccpc.gov.ng/digital-lenders',
  registerNote: 'After the Federal High Court upheld the DEON Regulations on 20 July 2026, the FCCPC register was reported to list over 170 fully or conditionally approved companies.',
};
