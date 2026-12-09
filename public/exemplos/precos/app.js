// Demonstração: dados fictícios gerados aqui mesmo (semente fixa), modelo log-log com sazonalidade,
// teste nas 8 últimas semanas e preço de maior lucro bruto dentro das regras.
const gerador = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rnd = gerador(20261209);
const normal = () => { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
const entre = (a, b) => a + (b - a) * rnd();
const r2 = (x) => Math.round(x * 100) / 100;
const x9 = (x) => r2(Math.round(x * 10) / 10 - 0.01); // preço de prateleira terminado em 9
const brl = (x) => x.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (x, d = 0) => `${(x * 100).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })}%`;
const num = (x, d = 2) => x.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });

const CATS = { 'Mercearia': [0.22, -0.5, -1.3], 'Bebidas': [0.26, -1.6, -2.8], 'Limpeza': [0.3, -1.1, -2.0], 'Higiene': [0.34, -1.2, -2.2], 'Frios e laticínios': [0.27, -0.9, -1.8], 'Açougue': [0.2, -0.7, -1.5], 'Hortifrúti': [0.35, -0.8, -1.6], 'Padaria': [0.32, -0.9, -1.7] };
// [nome, categoria, preço, unidades por semana, amplitude sazonal, semana de pico (0 = dezembro)]
const PRODUTOS = [
  ['Arroz tipo 1 5 kg', 'Mercearia', 27.9, 420, 0.04, 10], ['Feijão carioca 1 kg', 'Mercearia', 8.49, 520, 0.05, 20], ['Açúcar refinado 1 kg', 'Mercearia', 4.99, 380, 0.04, 30], ['Óleo de soja 900 ml', 'Mercearia', 7.49, 450, 0.03, 0],
  ['Café torrado 500 g', 'Mercearia', 19.9, 340, 0.08, 26], ['Macarrão espaguete 500 g', 'Mercearia', 4.29, 410, 0.1, 27], ['Farinha de trigo 1 kg', 'Mercearia', 5.49, 210, 0.08, 25], ['Molho de tomate 340 g', 'Mercearia', 2.79, 360, 0.06, 27],
  ['Sardinha em lata 125 g', 'Mercearia', 6.49, 180, 0.12, 15], ['Achocolatado 400 g', 'Mercearia', 8.99, 150, 0.15, 26],
  ['Refrigerante cola 2 L', 'Bebidas', 9.99, 380, 0.2, 2], ['Cerveja lata 350 ml', 'Bebidas', 3.89, 1400, 0.3, 4], ['Água mineral 1,5 L', 'Bebidas', 2.99, 520, 0.25, 6], ['Suco de uva 1 L', 'Bebidas', 11.9, 120, 0.15, 1], ['Energético 473 ml', 'Bebidas', 9.49, 140, 0.1, 8],
  ['Sabão em pó 1,6 kg', 'Limpeza', 21.9, 160, 0.03, 20], ['Detergente 500 ml', 'Limpeza', 2.69, 520, 0.03, 0], ['Amaciante 2 L', 'Limpeza', 15.9, 140, 0.04, 30], ['Água sanitária 2 L', 'Limpeza', 6.99, 210, 0.05, 40], ['Papel higiênico 12 rolos', 'Limpeza', 19.9, 260, 0.03, 10],
  ['Creme dental 90 g', 'Higiene', 4.99, 300, 0.03, 0], ['Sabonete 85 g', 'Higiene', 2.49, 640, 0.05, 4], ['Shampoo 350 ml', 'Higiene', 16.9, 110, 0.04, 2], ['Desodorante aerossol', 'Higiene', 12.9, 180, 0.12, 3],
  ['Leite UHT integral 1 L', 'Frios e laticínios', 5.29, 1300, 0.05, 28], ['Queijo muçarela kg', 'Frios e laticínios', 44.9, 90, 0.08, 26], ['Presunto cozido kg', 'Frios e laticínios', 32.9, 85, 0.08, 26], ['Iogurte natural 170 g', 'Frios e laticínios', 3.49, 260, 0.1, 6],
  ['Margarina 500 g', 'Frios e laticínios', 8.79, 230, 0.04, 26], ['Manteiga 200 g', 'Frios e laticínios', 13.9, 120, 0.06, 0],
  ['Frango inteiro kg', 'Açougue', 12.9, 400, 0.06, 0], ['Carne moída kg', 'Açougue', 36.9, 210, 0.05, 20], ['Linguiça toscana kg', 'Açougue', 24.9, 180, 0.2, 4], ['Picanha kg', 'Açougue', 79.9, 60, 0.3, 1],
  ['Banana prata kg', 'Hortifrúti', 6.99, 380, 0.06, 40], ['Tomate kg', 'Hortifrúti', 8.99, 330, 0.08, 10], ['Batata kg', 'Hortifrúti', 6.49, 360, 0.05, 30], ['Cebola kg', 'Hortifrúti', 5.99, 300, 0.05, 30], ['Ovos brancos 12 un.', 'Hortifrúti', 10.9, 420, 0.1, 14],
  ['Pão de forma 500 g', 'Padaria', 9.49, 240, 0.05, 30], ['Pão francês kg', 'Padaria', 16.9, 260, 0.06, 28], ['Bolo pronto 300 g', 'Padaria', 12.9, 70, 0.12, 26],
];
const SEM = 52, TREINO = 44, MESES = ['dez', 'jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov'];
const K = 3; // premissa da demonstração: cada 1% acima do concorrente tira mais 3% das vendas
const penal = (p, conc) => Math.exp(-K * Math.max(0, p / conc - 1));
const saz = (t) => [Math.cos((2 * Math.PI * t) / 52), Math.sin((2 * Math.PI * t) / 52)];

// Mínimos quadrados pelas equações normais (poucas colunas).
function mmq(X, y) {
  const k = X[0].length; const A = Array.from({ length: k }, () => Array(k + 1).fill(0));
  X.forEach((x, i) => { for (let a = 0; a < k; a++) { for (let b = 0; b < k; b++) A[a][b] += x[a] * x[b]; A[a][k] += x[a] * y[i]; } });
  for (let c = 0; c < k; c++) { let m = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r; [A[c], A[m]] = [A[m], A[c]];
    for (let r = 0; r < k; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let j = c; j <= k; j++) A[r][j] -= f * A[c][j]; } }
  return A.map((l, i) => l[k] / l[i]);
}

let cod = 1000;
const itens = PRODUTOS.map(([nome, cat, p0, q0, amp, pico]) => {
  const [m, eMin, eMax] = CATS[cat];
  const custo = r2(p0 * (1 - m * entre(0.85, 1.15)));
  const eReal = entre(eMax, eMin);
  const estavel = rnd() < 0.18; const promo = entre(0.07, 0.17);
  let regular = p0; const preco = [], qtd = [];
  const conc = r2(p0 * (1 + entre(-0.06, 0.12)));
  const mudancas = estavel ? [Math.floor(entre(5, 40))] : [Math.floor(entre(5, 20)), Math.floor(entre(25, 45))];
  for (let t = 0; t < SEM; t++) {
    if (mudancas.includes(t)) regular = x9(regular * (1 + (estavel ? 0.015 : entre(-0.04, 0.07))));
    const p = !estavel && rnd() < promo ? x9(regular * (1 - entre(0.08, 0.2))) : regular;
    const [cs] = saz(t - pico);
    preco.push(p); qtd.push(Math.max(1, Math.round(q0 * (p / p0) ** eReal * penal(p, conc) * (1 + amp * cs) * Math.exp(0.07 * normal()))));
  }
  return { cod: ++cod, nome, cat, custo, eReal, preco, qtd, atual: regular, conc };
});

// Ajuste por produto: ln q = a + e ln p + sazonalidade. Pouca variação de preço → elasticidade da categoria.
for (const it of itens) {
  const lp = it.preco.map(Math.log), lq = it.qtd.map((q, t) => Math.log(q) - Math.log(penal(it.preco[t], it.conc)));
  const tr = [...Array(TREINO).keys()];
  const media = tr.reduce((s, t) => s + lp[t], 0) / TREINO;
  it.variacao = Math.sqrt(tr.reduce((s, t) => s + (lp[t] - media) ** 2, 0) / TREINO);
  const [a, e, c, d] = mmq(tr.map((t) => [1, lp[t], ...saz(t)]), tr.map((t) => lq[t]));
  it.ajuste = { a, e, c, d }; it.propria = it.variacao >= 0.03 && e < -0.1 && e > -5;
}
const porCat = {};
for (const it of itens.filter((x) => x.propria)) (porCat[it.cat] ??= []).push(it.ajuste.e);
for (const it of itens) {
  const lp = it.preco.map(Math.log), lq = it.qtd.map((q, t) => Math.log(q) - Math.log(penal(it.preco[t], it.conc))); const tr = [...Array(TREINO).keys()];
  if (!it.propria) { const l = (porCat[it.cat] ?? [-1.2]).sort((x, y) => x - y); const e = l[Math.floor(l.length / 2)];
    const [a, c, d] = mmq(tr.map((t) => [1, ...saz(t)]), tr.map((t) => lq[t] - e * lp[t])); it.ajuste = { a, e, c, d }; }
  const { a, e, c, d } = it.ajuste;
  const res = tr.map((t) => lq[t] - (a + e * lp[t] + c * saz(t)[0] + d * saz(t)[1]));
  it.smear = res.reduce((s, r) => s + Math.exp(r), 0) / res.length;
  it.prev = (p, t) => Math.exp(a + e * Math.log(p) + c * saz(t)[0] + d * saz(t)[1]) * it.smear * penal(p, it.conc);
  it.teste = []; for (let t = TREINO; t < SEM; t++) it.teste.push(it.prev(it.preco[t], t));
}
const somaErro = itens.reduce((s, it) => s + it.teste.reduce((x, q, i) => x + Math.abs(q - it.qtd[TREINO + i]), 0), 0);
const somaQtd = itens.reduce((s, it) => s + it.qtd.slice(TREINO).reduce((x, q) => x + q, 0), 0);
document.getElementById('k-erro').textContent = pct(somaErro / somaQtd, 1);

const $ = (id) => document.getElementById(id);
const regras = () => ({ margem: +$('r-margem').value / 100, lim: +$('r-lim').value / 100, teto: +$('r-teto').value / 100, term: $('r-term').value });
// Preços candidatos com a terminação escolhida, perto do ótimo e dentro da faixa; ganha o de maior lucro.
function candidatos(p, term, lo, hi) {
  const l = [];
  if (term === '0') l.push(Math.floor(p * 100) / 100, Math.ceil(p * 100) / 100);
  else if (term === '99') for (let b = Math.floor(p) - 2; b <= Math.floor(p) + 2; b++) l.push(r2(b + 0.99));
  else for (let b = Math.floor(p * 10) - 3; b <= Math.floor(p * 10) + 3; b++) l.push(r2(b / 10 + 0.09));
  return l.filter((x) => x > 0 && x >= lo - 1e-9 && x <= hi + 1e-9);
}
function recomenda(it, R) {
  const t = SEM; const e = it.ajuste.e; const lucro = (p) => (p - it.custo) * it.prev(p, t);
  const piso = it.custo / (1 - R.margem); const teto = it.conc * (1 + R.teto);
  let lo = Math.max(piso, it.atual * (1 - R.lim)); let hi = Math.min(teto, it.atual * (1 + R.lim));
  const motivos = []; let conflito = false;
  if (lo > hi) { conflito = true; lo = hi = Math.max(piso, it.atual * (1 - R.lim)); }
  const melhor = (a, b) => { let bp = a, bl = -Infinity; for (let i = 0; i <= 300; i++) { const q = a + ((b - a) * i) / 300; const l = lucro(q); if (l > bl) { bl = l; bp = q; } } return bp; };
  const otimo = melhor(it.custo * 1.01, it.atual * 1.6);
  const alvo = melhor(lo, hi);
  const cands = candidatos(alvo, R.term, lo, hi);
  const atualOk = it.atual >= lo - 1e-9 && it.atual <= hi + 1e-9;
  if (atualOk) cands.push(it.atual);
  // Sem candidato na faixa (regras em conflito): o primeiro preço com a terminação acima do piso.
  const acima = () => candidatos(alvo, R.term, lo, Infinity).concat(candidatos(alvo + 1, R.term, lo, Infinity)).sort((x, y) => x - y)[0] ?? r2(alvo);
  let p = cands.length ? cands.reduce((m, q) => (lucro(q) > lucro(m) + 0.01 ? q : m), atualOk ? it.atual : cands[0]) : acima();
  if (atualOk && Math.abs(p / it.atual - 1) < 0.01) p = it.atual;
  const tipo = p > it.atual ? 'sobe' : p < it.atual ? 'desce' : 'mantem';
  const margemAtual = 1 - it.custo / it.atual; const difConc = it.atual / it.conc - 1;
  if (conflito) motivos.push(`A margem mínima de ${pct(R.margem)} pede preço acima do teto do concorrente: vale revisar o custo com o fornecedor.`);
  else if (margemAtual < R.margem) motivos.push(`Margem atual de ${pct(margemAtual)}, abaixo do mínimo de ${pct(R.margem)}.`);
  if (!conflito && tipo === 'desce' && difConc > R.teto) motivos.push(`Concorrente ${pct(difConc, 1)} mais barato, acima do teto de ${pct(R.teto)}.${lucro(p) < lucro(it.atual) ? ' Seguir esta regra reduz o lucro da semana: você decide se aprova.' : ''}`);
  else if (!conflito && tipo === 'desce') motivos.push(`Venda sensível a preço (elasticidade ${num(e, 1)}): baixar vende mais e dá mais lucro.`);
  if (tipo === 'sobe' && e > -1) motivos.push(`Venda pouco sensível a preço (elasticidade ${num(e, 1)}): subir aumenta o lucro.`);
  if (tipo === 'sobe' && e <= -1) motivos.push(`O preço de maior lucro estimado é ${brl(otimo)}.`);
  if (tipo !== 'mantem' && !conflito && (Math.abs(p - it.atual * (1 + R.lim)) < 0.06 || Math.abs(p - it.atual * (1 - R.lim)) < 0.06)) motivos.push(`Limitado a ${pct(R.lim)} por semana.`);
  if (tipo === 'sobe' && Math.abs(p - teto) < 0.06) motivos.push(`Parou no teto de ${pct(R.teto)} acima do concorrente.`);
  if (tipo === 'mantem') motivos.push(Math.abs(difConc) <= R.teto && margemAtual >= R.margem ? 'Preço já perto do melhor dentro das regras.' : 'Sem espaço para mudar dentro das regras.');
  return { p, tipo, lo, hi, otimo, ganho: lucro(p) - lucro(it.atual), lucroAtual: lucro(it.atual), motivo: motivos.join(' '), lucro };
}

const aprovados = new Set(); let filtroTipo = ''; let recs = new Map();
const cats = [...new Set(itens.map((i) => i.cat))]; $('f-cat').insertAdjacentHTML('beforeend', cats.map((c) => `<option>${c}</option>`).join(''));
function desenha() {
  const R = regras(); recs = new Map(itens.map((it) => [it.cod, recomenda(it, R)]));
  $('o-margem').textContent = pct(R.margem); $('o-lim').textContent = pct(R.lim); $('o-teto').textContent = pct(R.teto);
  const todos = [...recs.values()]; const ganho = todos.reduce((s, r) => s + r.ganho, 0); const base = todos.reduce((s, r) => s + r.lucroAtual, 0);
  $('k-ganho').textContent = brl(ganho); $('k-ganho-pct').textContent = `${ganho >= 0 ? '+' : ''}${pct(ganho / base, 1)} sobre ${brl(base)} hoje`;
  const n = (t) => todos.filter((r) => r.tipo === t).length;
  $('k-recs').textContent = `${n('sobe') + n('desce')} de ${itens.length}`; $('k-recs-det').textContent = `${n('sobe')} para subir, ${n('desce')} para baixar`;
  const busca = $('f-busca').value.trim().toLowerCase(); const cat = $('f-cat').value;
  const vis = itens.filter((it) => (!cat || it.cat === cat) && (!busca || it.nome.toLowerCase().includes(busca)) && (!filtroTipo || recs.get(it.cod).tipo === filtroTipo))
    .sort((a, b) => Math.abs(recs.get(b.cod).ganho) - Math.abs(recs.get(a.cod).ganho));
  $('linhas').innerHTML = vis.map((it) => { const r = recs.get(it.cod); const v = r.p / it.atual - 1;
    return `<tr tabindex="0" data-cod="${it.cod}"><td class="prod c-prod"><b>${it.nome}</b><small>${it.cat} · ${it.cod}</small></td>
<td class="n c-custo">${brl(it.custo)}</td><td class="n c-atual">${brl(it.atual)}</td><td class="n c-conc">${brl(it.conc)}</td>
<td class="n c-sug"><span class="sug">${brl(r.p)}</span><span class="var ${r.tipo}">${r.tipo === 'mantem' ? '=' : (v > 0 ? '▲ ' : '▼ ') + pct(Math.abs(v), 1)}</span></td>
<td class="n el c-el">${num(it.ajuste.e, 2)}<small class="${it.propria ? '' : 'cat'}">${it.propria ? 'do produto' : 'da categoria'}</small></td>
<td class="motivo c-motivo">${r.motivo}</td><td class="n ganho c-ganho ${r.ganho > 0.5 ? 'pos' : r.ganho < -0.5 ? 'neg' : ''}">${r.ganho > 0.005 ? '+' : ''}${brl(r.ganho)}</td>
<td class="c-ok"><input class="ok" type="checkbox" aria-label="Aprovar ${it.nome}" ${aprovados.has(it.cod) ? 'checked' : ''} ${r.tipo === 'mantem' ? 'disabled' : ''}></td></tr>`; }).join('');
  $('k-aprov').textContent = aprovados.size;
}
['r-margem', 'r-lim', 'r-teto', 'r-term', 'f-busca', 'f-cat'].forEach((id) => $(id).addEventListener('input', desenha));
document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => { filtroTipo = b.dataset.t; document.querySelectorAll('.seg button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); desenha(); }));
$('linhas').addEventListener('click', (ev) => { const tr = ev.target.closest('tr'); if (!tr) return; const cod = +tr.dataset.cod;
  if (ev.target.classList.contains('ok')) { ev.target.checked ? aprovados.add(cod) : aprovados.delete(cod); $('k-aprov').textContent = aprovados.size; return; }
  abre(cod); });
$('linhas').addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.matches('tr')) abre(+ev.target.dataset.cod); });
$('exportar').addEventListener('click', () => {
  if (!aprovados.size) { alert('Marque na última coluna as recomendações que você aprova.'); return; }
  const linhas = ['codigo;produto;preco_atual;preco_novo', ...itens.filter((i) => aprovados.has(i.cod)).map((i) => `${i.cod};${i.nome};${num(i.atual)};${num(recs.get(i.cod).p)}`)];
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + linhas.join('\n')], { type: 'text/csv' })); a.download = 'precos-aprovados.csv'; a.click();
});

const svg = (w, h, corpo) => `<svg viewBox="0 0 ${w} ${h}" role="img">${corpo}</svg>`;
function graficoHist(it) {
  const W = 560, H = 220, E = 44, D = 66, T = 12, B = 28; const w = W - E - D, h = H - T - B;
  const qmax = Math.max(...it.qtd, ...it.teste) * 1.1; const pmin = Math.min(...it.preco) * 0.95, pmax = Math.max(...it.preco) * 1.03;
  const x = (t) => E + (t + 0.5) * (w / SEM); const yq = (q) => T + h - (q / qmax) * h; const yp = (p) => T + h - ((p - pmin) / (pmax - pmin)) * h;
  let s = `<rect x="${x(TREINO) - w / SEM / 2}" y="${T}" width="${(w / SEM) * (SEM - TREINO)}" height="${h}" fill="#fbf3dc"/>`;
  s += `<text x="${x(TREINO) - w / SEM / 2 + 4}" y="${T + 12}" font-size="12" fill="#8a6d1c">teste</text>`;
  s += it.qtd.map((q, t) => `<rect x="${x(t) - w / SEM / 2 + 1}" y="${yq(q)}" width="${w / SEM - 2}" height="${T + h - yq(q)}" fill="#cfdad5"/>`).join('');
  s += `<polyline fill="none" stroke="#f2c14e" stroke-width="2.5" points="${it.teste.map((q, i) => `${x(TREINO + i)},${yq(q)}`).join(' ')}"/>`;
  s += `<polyline fill="none" stroke="#1d3b36" stroke-width="2" points="${it.preco.map((p, t) => `${x(t) - w / SEM / 2},${yp(p)} ${x(t) + w / SEM / 2},${yp(p)}`).join(' ')}"/>`;
  s += `<text x="${E - 6}" y="${T + 8}" font-size="12" fill="#5d6b66" text-anchor="end">${Math.round(qmax)}</text><text x="${E - 6}" y="${T + h}" font-size="12" fill="#5d6b66" text-anchor="end">0 un.</text>`;
  s += `<text x="${W - D + 6}" y="${yp(pmax) + 8}" font-size="12" fill="#1d3b36">${brl(pmax)}</text><text x="${W - D + 6}" y="${yp(pmin)}" font-size="12" fill="#1d3b36">${brl(pmin)}</text>`;
  for (let k = 0; k < 12; k += 3) s += `<text x="${x(k * 4.33)}" y="${H - 8}" font-size="12" fill="#5d6b66">${MESES[k]}</text>`;
  return svg(W, H, s);
}
function graficoCurva(it, r) {
  const W = 560, H = 210, E = 78, D = 14, T = 12, B = 30; const w = W - E - D, h = H - T - B;
  const p0 = it.custo * 1.02, p1 = Math.max(it.atual, it.conc, r.p) * 1.25; const pts = []; for (let i = 0; i <= 80; i++) { const p = p0 + ((p1 - p0) * i) / 80; pts.push([p, r.lucro(p)]); }
  const lmax = Math.max(...pts.map((q) => q[1])) * 1.1; const x = (p) => E + ((p - p0) / (p1 - p0)) * w; const y = (l) => T + h - (Math.max(0, l) / lmax) * h;
  let s = `<rect x="${x(r.lo)}" y="${T}" width="${Math.max(2, x(r.hi) - x(r.lo))}" height="${h}" fill="#e3efe9"/>`;
  s += `<polyline fill="none" stroke="#1d3b36" stroke-width="2.2" points="${pts.map(([p, l]) => `${x(p)},${y(l)}`).join(' ')}"/>`;
  s += `<line x1="${x(it.atual)}" x2="${x(it.atual)}" y1="${T}" y2="${T + h}" stroke="#7a8580" stroke-width="2" stroke-dasharray="4 3"/>`;
  s += `<line x1="${x(r.p)}" x2="${x(r.p)}" y1="${T}" y2="${T + h}" stroke="#b5512b" stroke-width="2.5"/>`;
  s += `<text x="${E - 6}" y="${T + 8}" font-size="12" fill="#5d6b66" text-anchor="end">${brl(lmax)}</text><text x="${E - 6}" y="${T + h}" font-size="12" fill="#5d6b66" text-anchor="end">R$ 0</text>`;
  [p0, (p0 + p1) / 2, p1].forEach((p, i) => { s += `<text x="${x(p)}" y="${H - 8}" font-size="12" fill="#5d6b66" text-anchor="${['start', 'middle', 'end'][i]}">${brl(p)}</text>`; });
  return svg(W, H, s);
}
let ultimoFoco = null;
function abre(cod) {
  const it = itens.find((i) => i.cod === cod); const r = recs.get(cod); ultimoFoco = document.activeElement;
  $('p-cat').textContent = `${it.cat} · código ${it.cod}`; $('p-nome').textContent = it.nome; $('p-motivo').textContent = r.motivo;
  $('g-hist').innerHTML = graficoHist(it); $('g-curva').innerHTML = graficoCurva(it, r);
  const erroProd = it.teste.reduce((x, q, i) => x + Math.abs(q - it.qtd[TREINO + i]), 0) / it.qtd.slice(TREINO).reduce((x, q) => x + q, 0);
  const d = [['Preço atual', brl(it.atual)], ['Preço sugerido', brl(r.p)], ['Custo', brl(it.custo)], ['Concorrente', brl(it.conc)], ['Margem atual → nova', `${pct(1 - it.custo / it.atual, 1)} → ${pct(1 - it.custo / r.p, 1)}`],
    ['Lucro bruto por semana', `${brl(r.lucroAtual)} → ${brl(r.lucroAtual + r.ganho)}`], ['Elasticidade estimada', `${num(it.ajuste.e, 2)} (${it.propria ? 'do produto' : 'da categoria: pouca variação de preço'})`], ['Erro da previsão no teste', pct(erroProd, 1)]];
  $('p-dados').innerHTML = d.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('painel').setAttribute('aria-hidden', 'false'); $('fechar').focus();
}
const fecha = () => { $('painel').setAttribute('aria-hidden', 'true'); ultimoFoco?.focus(); };
$('fechar').addEventListener('click', fecha);
$('painel').addEventListener('click', (ev) => { if (ev.target.id === 'painel') fecha(); });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && $('painel').getAttribute('aria-hidden') === 'false') fecha(); });
desenha();
