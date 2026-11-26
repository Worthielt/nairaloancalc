/**
 * Single source of truth for business identity and review dates.
 * TODO(owner): replace every value marked PLACEHOLDER before launch.
 */
export const SITE = {
  name: 'NairaLoanCalc',
  domain: 'nairaloancalc.ng',
  url: 'https://nairaloancalc.ng',
  tagline: 'Know the real cost of a loan before you sign.',
  description:
    'Free, independent loan calculators and guides for Nigerians. See your repayment, the cash you actually receive and the true yearly cost of any loan offer.',
  company: 'Acorngate Nigeria',
  cacNumber: 'PLACEHOLDER RC 0000000',
  address: 'PLACEHOLDER Office address, Lagos, Nigeria',
  email: 'hello@nairaloancalc.ng',
  whatsapp: 'PLACEHOLDER +234 000 000 0000',
  social: [] as string[],
  /** WordPress used as a headless CMS for the blog */
  cmsUrl: 'https://cms.nairaloancalc.ng',
  lastReviewed: '2026-11-25',
};

/** Market reference figures shown across the site: update when they change. */
export const MARKET = {
  mpr: { value: 23, date: '2026-11-24', source: 'CBN Monetary Policy Committee (308th MPC, 23–24 Nov 2026, held at 23%)' },
  primeLending: { value: 19.04, month: 'September 2026', source: 'CBN Money Market Indicators' },
  maxLending: { value: 32.62, month: 'September 2026', source: 'CBN Money Market Indicators' },
  tbill364: { value: 15.89, date: '2026-11-11', source: 'CBN NTB auction' },
};

export const isPlaceholder = (v: string) => v.startsWith('PLACEHOLDER');
export const clean = (v: string) => v.replace(/^PLACEHOLDER\s*/, '');

export const formatDate = (iso: string) =>
  new Date(iso + (iso.length === 10 ? 'T00:00:00Z' : '')).toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
