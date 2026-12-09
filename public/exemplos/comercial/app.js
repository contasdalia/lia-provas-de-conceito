// Demonstração: dados fictícios gerados aqui (semente fixa); as datas acompanham o dia de hoje.
const gerador = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rnd = gerador(804049);
const poisson = (m) => { let k = 0, p = 1; const L = Math.exp(-m); do { k++; p *= rnd(); } while (p > L); return k - 1; };
const $ = (id) => document.getElementById(id);
const fmt = (n, d = 0) => n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (x, d = 0) => `${fmt(x * 100, d)}%`;
const dm = (d) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const iso = (d) => d.toISOString().slice(0, 10);

const hoje = new Date(); hoje.setHours(6, 7, 0, 0);
const dias = Array.from({ length: 30 }, (_, i) => { const d = new Date(hoje); d.setDate(d.getDate() - 30 + i); return d; });
const FUNIS = [
  { nome: 'Site', cor: '#3d5afe', base: 22, etapas: [0.72, 0.36, 0.31] },
  { nome: 'Instagram', cor: '#00a37a', base: 29, etapas: [0.6, 0.21, 0.24] },
  { nome: 'Indicação', cor: '#f08c2e', base: 8, etapas: [0.86, 0.55, 0.46] },
];
const SEMANA = [0.45, 1.15, 1.1, 1.05, 1, 0.95, 0.6];
for (const f of FUNIS) f.leads = dias.map((d, i) => {
  let m = f.base * SEMANA[d.getDay()];
  if (f.nome === 'Instagram' && i >= 23) m *= 1.35; // campanha nova na última semana
  if (f.nome === 'Site' && i >= 27) m *= 0.55; // queda nos 3 últimos dias
  return poisson(m);
});
const soma = (a) => a.reduce((s, x) => s + x, 0);
const ontem = 29;
const leadsDia = dias.map((_, i) => soma(FUNIS.map((f) => f.leads[i])));
const mediaAnt = soma(leadsDia.slice(ontem - 7, ontem)) / 7;
const ult3 = (f) => soma(f.leads.slice(27, 30)), ant3 = (f) => soma(f.leads.slice(20, 27)) / 7 * 3;
const sem = (f) => soma(f.leads.slice(23, 30)), semAnt = (f) => soma(f.leads.slice(16, 23));

// Funis dos últimos 7 dias
const funil = FUNIS.map((f) => { const novo = sem(f); const at = Math.round(novo * f.etapas[0]); const prop = Math.round(at * f.etapas[1]); const fech = Math.round(prop * f.etapas[2]); return { f, novo, at, prop, fech, conv: fech / Math.max(1, novo) }; });
const novos7 = soma(funil.map((x) => x.novo)), fech7 = soma(funil.map((x) => x.fech));

// Atendimento de ontem
const ATEND = [['Ana', 22, 0.9], ['Bruno', 19, 1.1], ['Carla', 24, 0.8], ['Diego', 18, 6.2], ['Elisa', 15, 1.3]];
const atend = ATEND.map(([nome, conv, lento]) => { const conversas = poisson(conv); const tempo = Math.round(14 * lento * (0.8 + 0.4 * rnd())); const semResp = lento > 3 ? 4 + poisson(3) : poisson(0.6); const vendas = Math.max(0, poisson(conversas * (lento > 3 ? 0.05 : 0.12))); return { nome, conversas, tempo, semResp, vendas }; });
const tempoMedio = soma(atend.map((a) => a.tempo * a.conversas)) / soma(atend.map((a) => a.conversas));
const semRespTotal = soma(atend.map((a) => a.semResp));
const lento = atend.reduce((m, a) => (a.tempo > m.tempo ? a : m));
const rapidos = atend.filter((a) => a !== lento);
const tempoSemLento = soma(rapidos.map((a) => a.tempo * a.conversas)) / soma(rapidos.map((a) => a.conversas));

$('hoje').textContent = hoje.toLocaleDateString('pt-BR');
const nCrm = 1180 + Math.round(rnd() * 200), nZap = 3600 + Math.round(rnd() * 600);
$('passos').innerHTML = [
  ['Coleta do CRM', '06:00:12', `${fmt(nCrm)} registros, 3 funis`],
  ['Coleta do WhatsApp', '06:02:41', `${fmt(nZap)} mensagens, ${soma(atend.map((a) => a.conversas))} conversas`],
  ['Base única', '06:04:03', 'leads, etapas e conversas juntos'],
  ['Análise com IA', '06:05:30', '3 prompts, formato conferido'],
  ['Drive e e-mail', '06:06:58', '4 arquivos, 6 destinatários'],
].map(([t, h, d]) => `<li><b>${t}</b><span>${h}</span> · ${d}</li>`).join('');

const delta = (x, bomSeSobe, d = 0, suf = '') => { const cl = Math.abs(x) < 0.03 ? 'neutro' : (x > 0) === bomSeSobe ? 'bom' : 'ruim'; return `<small class="${cl}">${x > 0 ? '▲' : '▼'} ${pct(Math.abs(x), d)}${suf}</small>`; };
$('kpis').innerHTML = [
  ['Leads novos ontem', fmt(leadsDia[ontem]), delta(leadsDia[ontem] / mediaAnt - 1, true, 0, ' contra a média da semana')],
  ['Conversão em 7 dias', pct(fech7 / novos7, 1), `<small class="neutro">${fech7} fechados de ${novos7} leads</small>`],
  ['1ª resposta no WhatsApp', `${fmt(tempoMedio)} min`, `<small class="ruim">${lento.nome}: ${lento.tempo} min</small>`],
  ['Sem resposta há mais de 2 h', fmt(semRespTotal), `<small class="ruim">${lento.semResp} com ${lento.nome}</small>`],
].map(([t, v, s]) => `<div class="kpi"><span>${t}</span><b>${v}</b>${s}</div>`).join('');

// Gráfico de barras empilhadas
$('leg').innerHTML = FUNIS.map((f) => `<span><i style="background:${f.cor}"></i>${f.nome}</span>`).join('');
(() => {
  const W = 1100, H = 240, E = 34, T = 10, B = 26; const w = W - E - 8, h = H - T - B; const max = Math.ceil(Math.max(...leadsDia) / 10) * 10; const bw = w / 30;
  let s = ''; for (let g = 0; g <= max; g += max / 2) { const y = T + h - (g / max) * h; s += `<line x1="${E}" x2="${W - 8}" y1="${y}" y2="${y}" stroke="#e0e3ee"/><text x="${E - 6}" y="${y + 4}" font-size="12" fill="#5f6683" text-anchor="end">${g}</text>`; }
  dias.forEach((d, i) => { let y = T + h; for (const f of FUNIS) { const v = f.leads[i]; const bh = (v / max) * h; s += `<rect x="${E + i * bw + 2}" y="${y - bh}" width="${bw - 4}" height="${bh}" fill="${f.cor}" opacity="${i === ontem ? 1 : 0.82}"><title>${dm(d)} · ${f.nome}: ${v}</title></rect>`; y -= bh; }
    if (i % 7 === 1 || i === ontem) s += `<text x="${E + i * bw + bw / 2}" y="${H - 6}" font-size="12" fill="#5f6683" text-anchor="middle">${i === ontem ? 'ontem' : dm(d)}</text>`; });
  $('g-leads').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Leads por dia nos últimos 30 dias, por funil">${s}</svg>`;
})();

// Tabelas
$('funis').innerHTML = `<thead><tr><th>Funil</th><th class="n">Novos</th><th class="n">Em atendimento</th><th class="n">Proposta</th><th class="n">Fechados</th><th class="n">Conversão</th><th class="n">Contra a semana anterior</th></tr></thead><tbody>${funil.map((x) => {
  const v = x.novo / Math.max(1, semAnt(x.f)) - 1; return `<tr><td><span class="ponto" style="background:${x.f.cor}"></span>${x.f.nome}</td><td class="n">${x.novo}</td><td class="n">${x.at}</td><td class="n">${x.prop}</td><td class="n">${x.fech}</td><td class="n">${pct(x.conv, 1)}</td><td class="n ${v < -0.1 ? 'alerta' : ''}">${v > 0 ? '+' : ''}${pct(v)} leads</td></tr>`; }).join('')}</tbody>`;
$('atend').innerHTML = `<thead><tr><th>Atendente</th><th class="n">Conversas</th><th class="n">1ª resposta</th><th class="n">Sem resposta &gt; 2 h</th><th class="n">Vendas</th></tr></thead><tbody>${atend.map((a) =>
  `<tr><td>${a.nome}</td><td class="n">${a.conversas}</td><td class="n ${a === lento ? 'alerta' : ''}">${a.tempo} min</td><td class="n ${a.semResp > 3 ? 'alerta' : ''}">${a.semResp}</td><td class="n">${a.vendas}</td></tr>`).join('')}</tbody>`;

// "Análise da IA": o mesmo formato fixo que o prompt devolveria, montado com os números acima.
const site = FUNIS[0], insta = FUNIS[1], indic = funil[2];
const quedaSite = 1 - ult3(site) / ant3(site); const altaInsta = sem(insta) / semAnt(insta) - 1;
const analise = {
  data: iso(hoje),
  resumo: `${leadsDia[ontem]} leads ontem; conversão de ${pct(fech7 / novos7, 1)} em 7 dias. Dois pontos pedem ação hoje: a queda dos leads do site e o tempo de resposta de ${lento.nome}.`,
  mudancas: [
    `Leads do site caíram ${pct(quedaSite)} nos últimos 3 dias (${ult3(site)} contra ${fmt(ant3(site))} esperados).`,
    `Instagram trouxe ${pct(altaInsta)} mais leads que na semana anterior, mas converte ${pct(funil[1].conv, 1)}, a menor taxa entre os funis.`,
    `Indicação continua sendo o funil que mais fecha: ${pct(indic.conv, 1)} de conversão com ${indic.novo} leads.`,
  ],
  perdas: [
    `${lento.nome} levou ${lento.tempo} min, em média, para a primeira resposta (os demais, ${fmt(tempoSemLento)} min) e tem ${lento.semResp} conversas sem resposta há mais de 2 h.`,
    `Só ${pct(funil[1].prop / Math.max(1, funil[1].at))} dos leads do Instagram em atendimento chegam à proposta.`,
  ],
  acoes: [
    { acao: 'Testar o formulário do site e conferir se os leads estão chegando ao CRM', responsavel: 'marketing', prazo: 'hoje' },
    { acao: `Redistribuir as ${lento.semResp} conversas paradas de ${lento.nome}`, responsavel: 'coordenação', prazo: 'até 10h' },
    { acao: 'Criar uma mensagem de qualificação para os leads do Instagram antes do atendente', responsavel: 'comercial', prazo: 'esta semana' },
  ],
  alertas: quedaSite > 0.3 ? ['queda_leads_site'] : [],
};
$('ia-texto').innerHTML = [['O que mudou', analise.mudancas], ['Onde estamos perdendo', analise.perdas], ['O que fazer hoje', analise.acoes.map((a) => `${a.acao} (${a.responsavel}, ${a.prazo})`)]]
  .map(([t, l]) => `<section><h3>${t}</h3><ul>${l.map((x) => `<li>${x}</li>`).join('')}</ul></section>`).join('');
$('ia-json').textContent = JSON.stringify(analise, null, 2);
document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.seg button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  $('ia-texto').hidden = b.dataset.f !== 'texto'; $('ia-json').hidden = b.dataset.f !== 'json';
}));

const pasta = `Comercial/Relatórios/${iso(hoje)}/`;
$('arquivos').innerHTML = [
  [`${pasta}crm-leads.csv`, `${fmt(nCrm)} linhas`], [`${pasta}whatsapp-conversas.csv`, `${soma(atend.map((a) => a.conversas))} conversas`],
  [`${pasta}base-unica.xlsx`, '3 abas: leads, etapas, atendimento'], [`${pasta}analise-ia.md`, 'o texto acima'],
  ['E-mail "Relatório comercial de hoje"', 'enviado a 6 pessoas às 06:07'],
].map(([a, b]) => `<li><code>${a}</code><span>${b}</span></li>`).join('');
