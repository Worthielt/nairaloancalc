// Generates favicon, app icons and the default social-share image from SVG. Run: node scripts/make-icons.mjs
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';

const icon = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
<rect width="64" height="64" rx="14" fill="#15130F"/><text x="32" y="45" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="38" fill="#FDBA74">₦</text></svg>`;

writeFileSync('public/favicon.svg', icon(64));
for (const s of [192, 512]) await sharp(Buffer.from(icon(s))).resize(s, s).png().toFile(`public/icon-${s}.png`);
await sharp(Buffer.from(icon(180))).resize(180, 180).png().toFile('public/apple-touch-icon.png');

const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
<rect width="1200" height="630" fill="#FAF8F4"/><rect x="0" y="0" width="1200" height="14" fill="#B93D0B"/>
<rect x="80" y="90" width="84" height="84" rx="18" fill="#15130F"/><text x="122" y="150" text-anchor="middle" font-family="Arial" font-weight="700" font-size="50" fill="#FDBA74">₦</text>
<text x="190" y="148" font-family="Georgia, serif" font-weight="700" font-size="52" fill="#15130F">NairaLoanCalc<tspan fill="#B93D0B">.ng</tspan></text>
<text x="80" y="300" font-family="Georgia, serif" font-weight="700" font-size="70" fill="#15130F">Know the real cost of a loan</text>
<text x="80" y="385" font-family="Georgia, serif" font-weight="700" font-size="70" fill="#15130F">before you sign.</text>
<text x="80" y="480" font-family="Arial" font-size="32" fill="#3D3833">Free, independent calculators for Nigerians · Not a lender</text>
</svg>`;
await sharp(Buffer.from(og)).png().toFile('public/og-default.png');
console.log('icons written');
