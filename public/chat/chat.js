const conversa = document.getElementById('conversa');
const form = document.getElementById('form-chat');
const campo = document.getElementById('pergunta');
const hist = [];
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const formata = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>').replace(/^#+\s*/gm, '').split(/\n{2,}/).map((b) => (/^\s*[-•*] /m.test(b) ? '<ul>' + b.split('\n').filter((l) => l.trim()).map((l) => '<li>' + l.replace(/^\s*[-•*]\s*/, '') + '</li>').join('') + '</ul>' : '<p>' + b.replace(/\n/g, '<br>') + '</p>')).join('');
function adiciona(papel, html, extra = '') { const d = document.createElement('div'); d.className = `msg ${papel}`; d.innerHTML = html + extra; conversa.appendChild(d); d.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return d; }
async function envia(texto) {
  texto = texto.trim(); if (!texto) return;
  document.getElementById('sugestoes')?.remove();
  adiciona('voce', '<p>' + esc(texto) + '</p>'); hist.push({ role: 'user', content: texto });
  const pensando = adiciona('lia pensando', '<p>Calculando…</p>');
  const btn = form.querySelector('button'); btn.disabled = true; campo.value = '';
  try {
    const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mensagens: hist }) });
    const j = await r.json(); pensando.remove();
    if (!r.ok) { adiciona('lia erro', '<p>' + esc(j.erro || 'Não consegui responder agora.') + '</p>'); hist.pop(); return; }
    const ferr = j.ferramentas?.length ? `<p class="ferr">Ferramenta usada: ${j.ferramentas.map((f) => '<code>' + esc(f.ferramenta) + '</code>').join(', ')}</p>` : '';
    adiciona('lia', formata(j.resposta), ferr); hist.push({ role: 'assistant', content: j.resposta });
  } catch { pensando.remove(); adiciona('lia erro', '<p>Falha de conexão. Tente de novo.</p>'); hist.pop(); }
  finally { btn.disabled = false; campo.focus(); }
}
form.addEventListener('submit', (e) => { e.preventDefault(); envia(campo.value); });
campo.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); envia(campo.value); } });
document.querySelectorAll('#sugestoes button').forEach((b) => b.addEventListener('click', () => envia(b.textContent)));
