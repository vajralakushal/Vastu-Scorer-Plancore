/**
 * Score report panel: two gauges (Canonical / Contemporary), tier legend,
 * coverage statement, per-rule table with reasons and citation-verification
 * flags (the honesty system is a UI feature), and counterfactual
 * suggestions. Clicking a rule highlights its geometry on the plan.
 */

import type { RuleResult, RulesCorpus, ScoreReport } from '@vastu/engine';

const FLAG_MEANINGS: Record<string, string> = {
  V: 'Verse-verified: the verse text/translation was checked against a cited edition.',
  C: 'Chapter-verified: the chapter demonstrably covers this topic; exact verse not yet pinned.',
  A: 'Attributed: consistently attributed to this text in secondary literature; primary locus not yet verified.',
  T: 'Traditional: no locatable primary source; rule exists in living tradition / modern practice only.',
};

export function renderReport(
  container: HTMLElement,
  report: ScoreReport,
  activeRuleId: string | null,
  onRuleClick: (rule: RuleResult) => void,
  corpus: RulesCorpus,
): void {
  const ruleTitles = new Map(corpus.rules.map((r) => [r.id, r.title] as const));
  container.replaceChildren();

  const gauges = div('gauges');
  gauges.append(
    gauge('Canonical', 'Tiers 1–2', report.canonical.score),
    gauge('Contemporary', 'Tiers 1–3', report.contemporary.score),
  );
  container.append(gauges);

  const legend = div('tier-legend');
  legend.textContent =
    'Tier 1 canonical (×1.0) · Tier 2 classical-traditional (×0.7) · Tier 3 modern-popular (×0.4). ' +
    'Two scores are shown so unverifiable modern rules never dilute the textual ones.';
  container.append(legend);

  const coverage = div('coverage-note');
  coverage.textContent = report.coverage.statement;
  container.append(coverage);

  if (report.suggestions.length > 0) {
    const h = document.createElement('h3');
    h.textContent = corpus.suggestionHeading;
    h.style.fontSize = '12px';
    container.append(h);
    const ul = document.createElement('ul');
    ul.className = 'suggestions';
    for (const s of report.suggestions) {
      const li = document.createElement('li');
      const deltas: string[] = [];
      if (s.canonicalDelta !== 0) deltas.push(`Canonical ${fmtDelta(s.canonicalDelta)}`);
      if (s.contemporaryDelta !== 0) deltas.push(`Contemporary ${fmtDelta(s.contemporaryDelta)}`);
      li.append(`${s.description}: `);
      const b = document.createElement('span');
      b.className = 'delta-pos';
      b.textContent = deltas.join(', ');
      li.append(b);
      ul.append(li);
    }
    container.append(ul);
  }

  const table = document.createElement('table');
  table.className = 'rule-table';
  table.innerHTML =
    '<thead><tr><th>Rule</th><th>Tier</th><th>Flag</th><th>w</th><th>s</th></tr></thead>';
  const tbody = document.createElement('tbody');
  for (const rule of report.rules) {
    const tr = document.createElement('tr');
    tr.className = 'rule-row' + (rule.applicable ? '' : ' rule-na') + (rule.id === activeRuleId ? ' active' : '');
    tr.tabIndex = 0;
    tr.setAttribute('role', 'button');
    tr.title = ruleTitles.get(rule.id) ?? rule.id;

    const name = document.createElement('td');
    name.textContent = `${rule.id} — ${ruleTitles.get(rule.id) ?? ''}`;
    const tier = document.createElement('td');
    tier.innerHTML = `<span class="tier-chip">T${rule.tier}</span>`;
    const flag = document.createElement('td');
    const chip = document.createElement('span');
    chip.className = `flag-chip flag-${rule.citationFlag}`;
    chip.textContent = `[${rule.citationFlag}]`;
    chip.title = FLAG_MEANINGS[rule.citationFlag] ?? '';
    flag.append(chip);
    const w = document.createElement('td');
    w.textContent = String(rule.effectiveWeight);
    const s = document.createElement('td');
    if (rule.applicable && rule.satisfaction !== undefined) {
      const bar = document.createElement('span');
      bar.className = 'sat-bar';
      const fill = document.createElement('i');
      fill.style.width = `${Math.round(rule.satisfaction * 100)}%`;
      if (rule.satisfaction < 0.5) fill.style.background = '#c0392b';
      else if (rule.satisfaction < 1) fill.style.background = '#e67e22';
      bar.append(fill);
      s.append(bar, ` ${rule.satisfaction}`);
    } else {
      s.textContent = 'n/a';
    }
    tr.append(name, tier, flag, w, s);

    const activate = (): void => onRuleClick(rule);
    tr.addEventListener('click', activate);
    tr.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); }
    });
    tbody.append(tr);

    const reasonRow = document.createElement('tr');
    const reasonCell = document.createElement('td');
    reasonCell.colSpan = 5;
    reasonCell.className = 'rule-reasons';
    reasonCell.textContent = rule.reasons.join(' ');
    reasonRow.append(reasonCell);
    if (rule.id === activeRuleId || (rule.applicable && rule.satisfaction !== undefined && rule.satisfaction < 1)) {
      tbody.append(reasonRow);
    }
  }
  table.append(tbody);
  container.append(table);
}

function gauge(title: string, subtitle: string, score: number | null): HTMLElement {
  const wrap = div('gauge');
  const size = 110;
  const r = 42;
  const c = size / 2;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size * 0.72));
  svg.setAttribute('viewBox', `0 0 ${size} ${size * 0.72}`);
  const bgArc = arcPath(c, c * 0.9 + 8, r, 1);
  bgArc.setAttribute('stroke', '#e5e5e5');
  svg.append(bgArc);
  if (score !== null) {
    const fgArc = arcPath(c, c * 0.9 + 8, r, score / 100);
    fgArc.setAttribute('stroke', score >= 80 ? '#2c6e49' : score >= 50 ? '#e67e22' : '#c0392b');
    svg.append(fgArc);
  }
  const num = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  num.setAttribute('x', String(c));
  num.setAttribute('y', String(c * 0.9 + 4));
  num.setAttribute('text-anchor', 'middle');
  num.setAttribute('class', 'score-num');
  num.setAttribute('font-size', '20');
  num.setAttribute('font-weight', '700');
  num.textContent = score === null ? '—' : String(score);
  svg.append(num);
  wrap.append(svg);
  const t = document.createElement('div');
  t.innerHTML = `<strong>${title}</strong><br />${subtitle}`;
  wrap.append(t);
  return wrap;
}

function arcPath(cx: number, cy: number, r: number, fraction: number): SVGPathElement {
  // Half-circle gauge from 180° (left) to 0° (right).
  const start = Math.PI;
  const end = Math.PI - Math.PI * Math.max(0.001, Math.min(1, fraction));
  const x0 = cx + r * Math.cos(start);
  const y0 = cy - r * Math.sin(start);
  const x1 = cx + r * Math.cos(end);
  const y1 = cy - r * Math.sin(end);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', `M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke-width', '9');
  path.setAttribute('stroke-linecap', 'round');
  return path;
}

function fmtDelta(d: number): string {
  return d > 0 ? `+${d}` : String(d);
}

function div(className: string): HTMLDivElement {
  const node = document.createElement('div');
  node.className = className;
  return node;
}
