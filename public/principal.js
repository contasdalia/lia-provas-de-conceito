const API = 'https://contasdalia.com.br/api/v1/salario-liquido';
const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const form = document.getElementById('form-api');
const campo = document.getElementById('salario');
const dep = document.getElementById('dependente');
const reqUrl = document.getElementById('req-url');
const saida = document.getElementById('resposta');
const valor = () => Number(String(campo.value).replace(/\./g, '').replace(',', '.'));
const atualizaUrl = () => { reqUrl.textContent = `GET /api/v1/salario-liquido?salario=${valor() || ''}${dep.checked ? '&dependentes=1' : ''}`; };
campo.addEventListener('input', atualizaUrl); dep.addEventListener('change', atualizaUrl);
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const s = valor();
  if (!(s > 0)) { saida.innerHTML = '<p class="resposta-erro">Digite um salário maior que zero, por exemplo 6500.</p>'; return; }
  const btn = form.querySelector('button'); btn.disabled = true; btn.textContent = 'Calculando…';
  const t0 = performance.now();
  try {
    const r = await fetch(`${API}?salario=${s}${dep.checked ? '&dependentes=1' : ''}`);
    const j = await r.json();
    if (!r.ok) throw new Error(j.erro || 'Erro na API');
    const x = j.resultado; const ms = Math.round(performance.now() - t0);
    saida.innerHTML = `<dl class="linhas revela">
      <div><dt>Salário bruto</dt><dd>${brl(x.bruto)}</dd></div>
      <div><dt>INSS</dt><dd>− ${brl(x.inss)}</dd></div>
      <div><dt>Imposto de renda${x.ir.reducao ? ` <small>(já com a redução de ${brl(x.ir.reducao)} da Lei 15.270)</small>` : ''}</dt><dd>− ${brl(x.ir.imposto)}</dd></div>
      <div class="total"><dt>Salário líquido</dt><dd>${brl(x.liquido)}</dd></div>
    </dl><p class="resposta-vazia">Resposta JSON da API em ${ms} ms.</p>`;
  } catch (err) {
    saida.innerHTML = '<p class="resposta-erro">Não consegui falar com a API agora. Tente de novo em alguns segundos.</p>';
  } finally { btn.disabled = false; btn.textContent = 'Calcular'; }
});
