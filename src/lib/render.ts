import type { Output } from './tools';
import { esc } from './format';

const VERDICT_CLASS = { fair: 'v-fair', exp: 'v-exp', pred: 'v-pred' } as const;

/** Render a calculator Output to HTML. Shared by the server (initial render) and the browser (live updates). */
export function renderOutput(o: Output): string {
  const verdict = o.verdict
    ? `<span class="verdict ${VERDICT_CLASS[o.verdict.level]}">● ${esc(o.verdict.label)}</span>`
    : '';
  const stats = o.stats
    .map((s) => `<div${s.hl ? ' class="hl"' : ''}><dt>${esc(s.label)}</dt><dd>${esc(s.value)}</dd></div>`)
    .join('');
  const bar = o.bar
    ? `<div class="bar" role="img" aria-label="${esc(o.bar.map((b) => `${b.label} ${Math.round(b.value * 100)}%`).join(', '))}">${o.bar
        .map((b) => `<i style="width:${(b.value * 100).toFixed(2)}%;background:${b.color}"></i>`)
        .join('')}</div><div class="legend">${o.bar
        .map((b) => `<span><b style="background:${b.color}"></b>${esc(b.label)}</span>`)
        .join('')}</div>`
    : '';
  return `${verdict}
<p class="big"><strong>${esc(o.headline)}</strong><span>${esc(o.headlineLabel)}</span></p>
${o.sub ? `<p class="verdict-text" style="margin:0 0 6px">${esc(o.sub)}</p>` : ''}
${o.verdict ? `<p class="verdict-text">${esc(o.verdict.text)}</p>` : ''}
<dl class="stats">${stats}</dl>${bar}
${o.note ? `<p class="verdict-text" style="margin-top:14px">ⓘ ${esc(o.note)}</p>` : ''}`;
}

export function renderTable(o: Output): string {
  if (!o.table) return '';
  const t = o.table;
  const nf = t.numericFrom ?? 99;
  return `<details class="schedule" ${t.rows.length <= 12 ? 'open' : ''}><summary>${esc(t.caption)} (${t.rows.length} rows)</summary>
<div class="table-wrap" style="margin-top:12px"><table class="data-table"><thead><tr>${t.head
    .map((h, i) => `<th${i >= nf ? ' class="num"' : ''} scope="col">${esc(h)}</th>`)
    .join('')}</tr></thead><tbody>${t.rows
    .map((r) => `<tr>${r.map((c, i) => `<td${i >= nf ? ' class="num"' : ''}>${esc(c)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table></div></details>`;
}

export function tableToCsv(o: Output): string {
  if (!o.table) return '';
  const q = (c: string) => `"${c.replace(/"/g, '""')}"`;
  return [o.table.head, ...o.table.rows].map((r) => r.map(q).join(',')).join('\n');
}
