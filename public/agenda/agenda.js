const $ = (s) => document.querySelector(s);
const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const estado = { servico: null, data: null, hora: null };
const hojeBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const proximosDias = (n) => { const out = []; const base = new Date(hojeBR() + 'T12:00:00Z'); for (let i = 0; out.length < n; i++) { const d = new Date(base.getTime() + i * 864e5); if (d.getUTCDay() !== 0) out.push(d.toISOString().slice(0, 10)); } return out; };
const rotulo = (iso) => { const d = new Date(iso + 'T12:00:00Z'); return { dia: d.toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'UTC' }).replace('.', ''), num: d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }) }; };
function botoes(alvo, itens, sel, aoClicar) {
  alvo.innerHTML = '';
  for (const it of itens) { const b = document.createElement('button'); b.type = 'button'; b.className = 'opcao'; b.innerHTML = it.html; b.setAttribute('aria-pressed', String(it.valor === sel)); if (it.desab) b.disabled = true; b.addEventListener('click', () => aoClicar(it.valor)); alvo.appendChild(b); }
}
async function carregaServicos() {
  const s = await (await fetch('/api/agenda/servicos')).json();
  const render = () => botoes($('#servicos'), s.map((x) => ({ valor: x.id, html: `${x.nome}<small>${x.duracao} min · ${brl(x.preco)}</small>` })), estado.servico, (v) => { estado.servico = v; estado.hora = null; render(); carregaHorarios(); });
  render();
}
function renderDias() { botoes($('#dias'), proximosDias(12).map((d) => { const r = rotulo(d); return { valor: d, html: `${r.dia}<small>${r.num}</small>` }; }), estado.data, (v) => { estado.data = v; estado.hora = null; renderDias(); carregaHorarios(); }); }
async function carregaHorarios() {
  if (!estado.servico || !estado.data) return;
  $('#horarios').innerHTML = '<p class="vazio">Carregando horários…</p>';
  const j = await (await fetch(`/api/agenda/horarios?data=${estado.data}&servico=${estado.servico}`)).json();
  if (j.erro) { $('#horarios').innerHTML = `<p class="vazio">${j.erro}</p>`; return; }
  if (!j.horarios.length) { $('#horarios').innerHTML = '<p class="vazio">Sem horários neste dia. Escolha outro.</p>'; return; }
  botoes($('#horarios'), j.horarios.map((h) => ({ valor: h.hora, html: h.hora, desab: !h.livre })), estado.hora, (v) => { estado.hora = v; carregaHorarios(); });
}
$('#form-ag').addEventListener('submit', async (e) => {
  e.preventDefault(); const ret = $('#retorno'); ret.className = 'retorno';
  if (!estado.servico || !estado.data || !estado.hora) { ret.textContent = 'Escolha serviço, dia e horário antes de confirmar.'; ret.classList.add('erro'); return; }
  const f = new FormData(e.target); const btn = e.target.querySelector('button'); btn.disabled = true;
  try {
    const r = await fetch('/api/agenda/agendar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...estado, nome: f.get('nome'), telefone: f.get('telefone') }) });
    const j = await r.json();
    if (!r.ok) { ret.textContent = j.erro; ret.classList.add('erro'); if (r.status === 409) { estado.hora = null; carregaHorarios(); } return; }
    const rr = rotulo(j.data); ret.textContent = `Agendado: ${j.servico}, ${rr.dia} ${rr.num} às ${j.hora}. Código ${j.codigo}.`; ret.classList.add('ok');
    estado.hora = null; e.target.reset(); carregaHorarios();
  } catch { ret.textContent = 'Falha de conexão. Tente de novo.'; ret.classList.add('erro'); }
  finally { btn.disabled = false; }
});
let dataNegocio = hojeBR();
async function carregaDia() {
  botoes($('#dias-negocio'), proximosDias(7).map((d) => { const r = rotulo(d); return { valor: d, html: `${r.dia}<small>${r.num}</small>` }; }), dataNegocio, (v) => { dataNegocio = v; carregaDia(); });
  const j = await (await fetch(`/api/agenda/dia?data=${dataNegocio}`)).json();
  $('#lista-dia').innerHTML = j.itens.length ? j.itens.map((i) => `<li><span class="h">${i.hora}</span><span>${i.cliente} · ${i.servico} (${i.duracao} min)</span><span>${brl(i.preco)}</span></li>`).join('') : '<li><span></span><span class="vazio">Nenhum agendamento neste dia.</span><span></span></li>';
  $('#resumo-dia').textContent = j.itens.length ? `${j.itens.length} atendimento(s) · previsão ${brl(j.faturamento)}` : '';
}
for (const [aba, painel] of [['#aba-cliente', '#painel-cliente'], ['#aba-negocio', '#painel-negocio']]) {
  $(aba).addEventListener('click', () => { document.querySelectorAll('[role=tab]').forEach((t) => t.setAttribute('aria-selected', 'false')); $(aba).setAttribute('aria-selected', 'true'); document.querySelectorAll('[role=tabpanel]').forEach((p) => (p.hidden = true)); $(painel).hidden = false; if (aba === '#aba-negocio') carregaDia(); });
}
carregaServicos(); renderDias();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/agenda/sw.js', { scope: '/agenda/' });
