const $ = (id) => document.getElementById(id);
const brl = (x) => x.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v) => Number(String(v).replace(/\./g, '').replace(',', '.')) || 0;
const CATS = { ganho: ['Corridas', 'Entregas', 'Gorjeta', 'Bônus'], gasto: ['Combustível', 'Alimentação', 'Lavagem', 'Estacionamento', 'Outro'] };
const hojeIso = new Date().toISOString().slice(0, 10);
const salvo = JSON.parse(localStorage.getItem('rodando') || 'null');
const st = salvo && salvo.dia === hojeIso ? salvo : { dia: hojeIso, horas: 8, itens: [
  { tipo: 'ganho', cat: 'Corridas', valor: 142.6, h: '09:40' }, { tipo: 'ganho', cat: 'Entregas', valor: 58.3, h: '12:15' },
  { tipo: 'gasto', cat: 'Combustível', valor: 70, h: '08:05' }, { tipo: 'gasto', cat: 'Alimentação', valor: 22.9, h: '12:50' }, { tipo: 'ganho', cat: 'Corridas', valor: 96.4, h: '15:30' } ], carro: null };
const salvar = () => localStorage.setItem('rodando', JSON.stringify(st));
$('data').textContent = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' });

const carro = () => Object.fromEntries([...new FormData($('f-carro'))].map(([k, v]) => [k, num(v)]));
if (st.carro) for (const [k, v] of Object.entries(st.carro)) { const i = $('f-carro').elements[k]; if (i) i.value = String(v).replace('.', ','); }

function hoje() {
  const g = st.itens.filter((i) => i.tipo === 'ganho').reduce((s, i) => s + i.valor, 0); const x = st.itens.filter((i) => i.tipo === 'gasto').reduce((s, i) => s + i.valor, 0);
  const sobra = g - x; const c = carro();
  $('sobrou').textContent = brl(sobra); $('sobrou').classList.toggle('neg', sobra < 0);
  $('r-ganhos').textContent = brl(g); $('r-gastos').textContent = brl(x); $('r-hora').textContent = st.horas > 0 ? brl(sobra / st.horas) : '–';
  const p = Math.max(0, Math.min(1, sobra / (c.metaDia || 1)));
  $('meta-i').style.width = `${p * 100}%`;
  $('meta-t').textContent = sobra >= c.metaDia ? `Meta de ${brl(c.metaDia)} batida!` : `Faltam ${brl(c.metaDia - sobra)} para a meta de ${brl(c.metaDia)}`;
  $('lista').innerHTML = [...st.itens].map((it, i) => ({ it, i })).sort((a, b) => b.it.h.localeCompare(a.it.h)).map(({ it, i }) =>
    `<li><span>${it.cat}<small>${it.h}</small></span><span><span class="v ${it.tipo === 'ganho' ? 'g' : 'x'}">${it.tipo === 'ganho' ? '+' : '−'} ${brl(it.valor)}</span><button type="button" data-i="${i}" aria-label="Apagar ${it.cat} de ${brl(it.valor)}">×</button></span></li>`).join('');
  $('horas').value = st.horas;
}
function cats() { const t = $('f-lanc').elements.tipo.value; $('cat').innerHTML = CATS[t].map((c) => `<option>${c}</option>`).join(''); }
$('f-lanc').addEventListener('change', (e) => { if (e.target.name === 'tipo') cats(); });
$('f-lanc').addEventListener('submit', (e) => { e.preventDefault(); const f = e.target.elements; const v = num(f.valor.value); if (!(v > 0)) { f.valor.focus(); return; }
  st.itens.push({ tipo: f.tipo.value, cat: f.cat.value, valor: v, h: new Date().toTimeString().slice(0, 5) }); f.valor.value = ''; salvar(); hoje(); });
$('lista').addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (!b) return; st.itens.splice(+b.dataset.i, 1); salvar(); hoje(); });
$('horas').addEventListener('input', (e) => { st.horas = num(e.target.value); salvar(); hoje(); });

function corrida() {
  const f = Object.fromEntries([...new FormData($('f-corrida'))].map(([k, v]) => [k, num(v)])); const c = carro();
  const km = f.ate + f.km; const custo = (km / (c.consumo || 1)) * c.preco + km * c.desgaste; const lucro = f.valor - custo;
  const porHora = f.min > 0 ? lucro / (f.min / 60) : 0; const porKm = km > 0 ? f.valor / km : 0;
  const v = porHora >= c.metaHora ? ['sim', 'Compensa'] : porHora >= c.metaHora * 0.75 ? ['talvez', 'Quase: abaixo da sua meta'] : ['nao', 'Não compensa'];
  $('veredito').innerHTML = `<strong class="${v[0]}">${v[1]}</strong><dl><div><dt>Lucro da corrida</dt><dd>${brl(lucro)}</dd></div><div><dt>Lucro por hora</dt><dd>${brl(porHora)}</dd></div><div><dt>Custo (combustível e desgaste)</dt><dd>${brl(custo)}</dd></div><div><dt>Valor por km rodado</dt><dd>${brl(porKm)}</dd></div></dl>`;
  $('nota-carro').textContent = `Conta com ${String(c.consumo).replace('.', ',')} km/l, combustível a ${brl(c.preco)} e meta de ${brl(c.metaHora)} por hora. Ajuste na Garagem.`;
}
$('f-corrida').addEventListener('input', corrida);
function garagem() {
  const c = carro(); st.carro = c; salvar(); const falta = c.oleo - c.km; const a = $('alerta-oleo');
  a.className = falta > 1000 ? 'alerta ok' : 'alerta';
  a.textContent = falta <= 0 ? `Troca de óleo vencida há ${Math.abs(falta).toLocaleString('pt-BR')} km.` : falta <= 1000 ? `Faltam ${falta.toLocaleString('pt-BR')} km para a troca de óleo. Agende esta semana.` : `Próxima troca de óleo em ${falta.toLocaleString('pt-BR')} km.`;
  hoje(); corrida();
}
$('f-carro').addEventListener('input', garagem);
document.querySelectorAll('.abas button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.abas button').forEach((x) => (x === b ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current')));
  document.querySelectorAll('.tela').forEach((t) => (t.hidden = t.id !== b.dataset.t)); window.scrollTo(0, 0);
}));
cats(); garagem();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
