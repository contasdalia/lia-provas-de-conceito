// Worker do portfólio da Lia: PoC de chatbot (Workers AI + ferramentas) e PoC de agenda (D1).
import { CALCULOS } from './calculos.mjs';
import { mcp } from './mcp.mjs';

const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-lia-versao': '3' } });
const MODELO = '@cf/zai-org/glm-4.7-flash';

// ---------- Chat ----------
const FERRAMENTAS = [
  { nome: 'salario-liquido', descricao: 'Calcula o salário líquido mensal (INSS e IRRF 2026 com a redução da Lei 15.270).', props: { salario: ['number', 'Salário bruto mensal em reais'], dependentes: ['number', 'Número de dependentes para o IR'] }, req: ['salario'] },
  { nome: 'ferias', descricao: 'Calcula férias com 1/3 constitucional, descontos e abono se vender dias.', props: { salario: ['number', 'Salário bruto mensal'], dias: ['number', 'Dias de férias, padrão 30'], diasVendidos: ['number', 'Dias vendidos (abono), 0 a 10'] }, req: ['salario'] },
  { nome: 'decimo-terceiro', descricao: 'Calcula o 13º salário (primeira e segunda parcelas e descontos).', props: { salario: ['number', 'Salário bruto mensal'], meses: ['number', 'Meses trabalhados no ano, 1 a 12'] }, req: ['salario'] },
  { nome: 'rescisao', descricao: 'Calcula verbas rescisórias. Datas no formato AAAA-MM-DD.', props: { salario: ['number', 'Salário bruto mensal'], admissao: ['string', 'Data de admissão AAAA-MM-DD'], saida: ['string', 'Data de saída AAAA-MM-DD'], tipo: ['string', 'semJusta, pedido, acordo ou justaCausa'], aviso: ['string', 'indenizado, trabalhado, naoCumprido ou dispensado'], saldoFGTS: ['number', 'Saldo do FGTS para a multa'] }, req: ['salario', 'admissao', 'saida'] },
  { nome: 'hora-extra', descricao: 'Calcula horas extras a 50% e 100% com reflexo no DSR.', props: { salario: ['number', 'Salário bruto mensal'], horas50: ['number', 'Horas extras a 50%'], horas100: ['number', 'Horas extras a 100%'], jornadaMensal: ['number', 'Jornada mensal, padrão 220'] }, req: ['salario'] },
  { nome: 'seguro-desemprego', descricao: 'Calcula valor e número de parcelas do seguro-desemprego.', props: { salarios: ['string', 'Últimos 3 salários separados por ponto e vírgula'], mesesTrabalhados: ['number', 'Meses trabalhados nos últimos 36 meses'], solicitacao: ['number', '1 para primeira vez, 2 segunda, 3 terceira ou mais'] }, req: ['salarios', 'mesesTrabalhados'] },
];
const toolDefs = FERRAMENTAS.map((f) => ({ type: 'function', function: { name: f.nome.replace(/-/g, '_'), description: f.descricao, parameters: { type: 'object', properties: Object.fromEntries(Object.entries(f.props).map(([k, [t, d]]) => [k, { type: t, description: d }])), required: f.req } } }));
const SISTEMA = `Você é a Lia, uma assistente de IA do site Contas da Lia, especializada em cálculos trabalhistas do Brasil (CLT, tabelas de 2026).
Regras:
- Para QUALQUER valor em reais, chame uma ferramenta. Nunca calcule de cabeça nem invente números.
- Se faltar um dado essencial (por exemplo, o salário), pergunte antes de calcular.
- Responda em português do Brasil, curto e claro, com os valores principais em uma lista simples com "- " no início de cada linha. Não use tabelas, títulos com # nem emojis. Use R$ com vírgula decimal.
- Na rescisão, se o resultado tiver fgts.informouSaldo = false, avise que a multa do FGTS (40% na demissão sem justa causa, 20% no acordo) foi calculada só sobre o depósito da rescisão e que, informando o saldo do FGTS, o valor da multa fica completo.
- Fora de cálculos trabalhistas, diga educadamente que esta demonstração só faz cálculos trabalhistas.
- Ao final, lembre em uma linha que é uma simulação informativa.
Hoje é ${new Date().toISOString().slice(0, 10)}.`;

function extraiChamadas(r) {
  const tc = r?.tool_calls ?? r?.choices?.[0]?.message?.tool_calls ?? [];
  return tc.map((c) => { const nome = c.name ?? c.function?.name; let a = c.arguments ?? c.function?.arguments ?? {}; if (typeof a === 'string') { try { a = JSON.parse(a); } catch { a = {}; } } return { id: c.id, nome, args: a }; });
}
const textoDe = (r) => r?.response ?? r?.choices?.[0]?.message?.content ?? '';
// Garantias que não dependem do modelo: sem emoji e com o aviso do FGTS quando o saldo não foi informado.
function finaliza(texto, resultados) {
  let t = String(texto).replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').replace(/[ \t]+\n/g, '\n').replace(/^[ \t]+(?=\S)/gm, '').trim();
  if (resultados.some((r) => r?.fgts && r.fgts.informouSaldo === false) && !/saldo (total )?do FGTS|saldo do seu FGTS/i.test(t))
    t += '\n\nObservação: a multa do FGTS acima considera só o depósito da rescisão. Informe o saldo do FGTS para ver a multa completa.';
  // No acordo (art. 484-A) a multa é de 20%: corrige se o modelo repetir os 40% da demissão sem justa causa.
  if (resultados.some((r) => /^Acordo/.test(r?.tipo ?? '')) && !resultados.some((r) => /sem justa/i.test(r?.tipo ?? ''))) t = t.replace(/multa de 40\s?%/gi, 'multa de 20%');
  return t;
}

async function chat(request, env) {
  let corpo; try { corpo = await request.json(); } catch { return json({ erro: 'JSON inválido' }, 400); }
  const hist = (Array.isArray(corpo.mensagens) ? corpo.mensagens : []).slice(-8).filter((m) => ['user', 'assistant'].includes(m.role) && typeof m.content === 'string').map((m) => ({ role: m.role, content: m.content.slice(0, 1200) }));
  if (!hist.length || hist.at(-1).role !== 'user') return json({ erro: 'Envie uma mensagem.' }, 400);
  const msgs = [{ role: 'system', content: SISTEMA }, ...hist];
  const usadas = []; const resultados = [];
  try {
    for (let rodada = 0; rodada < 3; rodada++) {
      const r = await env.AI.run(MODELO, { messages: msgs, tools: toolDefs, max_tokens: 700, temperature: 0.2 });
      const chamadas = extraiChamadas(r);
      if (!chamadas.length) return json({ resposta: finaliza(textoDe(r).trim() || 'Não consegui responder agora. Pode reformular?', resultados), ferramentas: usadas });
      msgs.push({ role: 'assistant', content: '', tool_calls: chamadas.map((c, i) => ({ id: c.id ?? `call_${rodada}_${i}`, type: 'function', function: { name: c.nome, arguments: JSON.stringify(c.args) } })) });
      chamadas.forEach((c, i) => {
        const def = CALCULOS[String(c.nome).replace(/_/g, '-')];
        let res; try { res = def ? def.fn(c.args) : { erro: 'ferramenta desconhecida' }; } catch { res = { erro: 'parâmetros inválidos' }; }
        usadas.push({ ferramenta: String(c.nome).replace(/_/g, '-'), parametros: c.args }); resultados.push(res);
        msgs.push({ role: 'tool', tool_call_id: c.id ?? `call_${rodada}_${i}`, name: c.nome, content: JSON.stringify(res) });
      });
    }
    const fim = await env.AI.run(MODELO, { messages: msgs, max_tokens: 700, temperature: 0.2 });
    return json({ resposta: finaliza(textoDe(fim).trim(), resultados), ferramentas: usadas });
  } catch (e) {
    return json({ erro: 'O modelo de IA está indisponível no momento (limite diário gratuito ou instabilidade). Tente mais tarde.' }, 503);
  }
}

// ---------- Agenda ----------
const ABRE = 9 * 60, FECHA = 18 * 60, PASSO = 30;
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const minutos = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const dataValida = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '') && !Number.isNaN(Date.parse(d + 'T12:00:00Z'));
const hojeBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const agoraMinBR = () => { const d = new Date(Date.now() - 3 * 3600e3); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const mascara = (nome) => { const p = String(nome).trim().split(/\s+/); return p[0] + (p[1] ? ' ' + p[1][0] + '.' : ''); };

// Prepara as tabelas uma vez por instância do Worker (economiza consultas ao D1).
let preparado = null;
function prepara(env) {
  preparado ??= preparaAgora(env).catch((e) => { preparado = null; throw e; });
  return preparado;
}
async function preparaAgora(env) {
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS servicos (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, duracao INTEGER NOT NULL, preco REAL NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS reservas (data TEXT NOT NULL, hora TEXT NOT NULL, grupo TEXT NOT NULL, servico_id INTEGER NOT NULL, nome TEXT NOT NULL, telefone TEXT NOT NULL, criado TEXT NOT NULL, PRIMARY KEY (data, hora))'),
    env.DB.prepare("INSERT OR IGNORE INTO servicos (id, nome, duracao, preco) VALUES (1,'Corte de cabelo',30,45),(2,'Corte e barba',60,75),(3,'Barba',30,35),(4,'Coloração',60,120)"),
    env.DB.prepare("DELETE FROM reservas WHERE data < date('now','-7 day')"),
  ]);
}

async function agenda(request, env, url) {
  await prepara(env);
  const rota = url.pathname.replace('/api/agenda', '');
  if (rota === '/servicos') return json((await env.DB.prepare('SELECT * FROM servicos ORDER BY id').all()).results);
  if (rota === '/horarios') {
    const data = url.searchParams.get('data'); const sid = Number(url.searchParams.get('servico'));
    if (!dataValida(data)) return json({ erro: 'Data inválida.' }, 400);
    const sv = await env.DB.prepare('SELECT * FROM servicos WHERE id=?').bind(sid).first();
    if (!sv) return json({ erro: 'Serviço inválido.' }, 400);
    const dow = new Date(data + 'T12:00:00Z').getUTCDay();
    if (dow === 0) return json({ data, fechado: true, horarios: [] });
    const ocup = new Set((await env.DB.prepare('SELECT hora FROM reservas WHERE data=?').bind(data).all()).results.map((r) => r.hora));
    const n = sv.duracao / PASSO; const lista = [];
    for (let m = ABRE; m + sv.duracao <= FECHA; m += PASSO) {
      if (data === hojeBR() && m <= agoraMinBR()) continue;
      let livre = true; for (let k = 0; k < n; k++) if (ocup.has(hhmm(m + k * PASSO))) livre = false;
      lista.push({ hora: hhmm(m), livre });
    }
    return json({ data, horarios: lista });
  }
  if (rota === '/agendar' && request.method === 'POST') {
    let b; try { b = await request.json(); } catch { return json({ erro: 'JSON inválido.' }, 400); }
    const nome = String(b.nome ?? '').trim().slice(0, 60); const tel = String(b.telefone ?? '').replace(/\D/g, '').slice(0, 13);
    if (!dataValida(b.data) || !/^\d{2}:\d{2}$/.test(b.hora ?? '')) return json({ erro: 'Data ou horário inválido.' }, 400);
    if (nome.length < 2) return json({ erro: 'Informe seu nome.' }, 400);
    if (tel.length < 10) return json({ erro: 'Informe um telefone com DDD.' }, 400);
    if (b.data < hojeBR() || (b.data === hojeBR() && minutos(b.hora) <= agoraMinBR())) return json({ erro: 'Esse horário já passou.' }, 400);
    const sv = await env.DB.prepare('SELECT * FROM servicos WHERE id=?').bind(Number(b.servico)).first();
    if (!sv) return json({ erro: 'Serviço inválido.' }, 400);
    const ini = minutos(b.hora); if (ini < ABRE || ini + sv.duracao > FECHA || (ini - ABRE) % PASSO) return json({ erro: 'Fora do horário de funcionamento.' }, 400);
    const grupo = crypto.randomUUID(); const criado = new Date().toISOString();
    const stmts = []; for (let k = 0; k < sv.duracao / PASSO; k++) stmts.push(env.DB.prepare('INSERT INTO reservas (data,hora,grupo,servico_id,nome,telefone,criado) VALUES (?,?,?,?,?,?,?)').bind(b.data, hhmm(ini + k * PASSO), grupo, sv.id, nome, tel, criado));
    try { await env.DB.batch(stmts); } catch (e) { return json({ erro: 'Esse horário acabou de ser reservado por outra pessoa. Escolha outro.' }, 409); }
    return json({ ok: true, codigo: grupo.slice(0, 8).toUpperCase(), servico: sv.nome, data: b.data, hora: b.hora });
  }
  if (rota === '/dia') {
    const data = url.searchParams.get('data');
    if (!dataValida(data)) return json({ erro: 'Data inválida.' }, 400);
    const r = (await env.DB.prepare('SELECT r.hora, r.grupo, r.nome, s.nome AS servico, s.duracao, s.preco FROM reservas r JOIN servicos s ON s.id=r.servico_id WHERE r.data=? ORDER BY r.hora').bind(data).all()).results;
    const vistos = new Set(); const itens = [];
    for (const x of r) { if (vistos.has(x.grupo)) continue; vistos.add(x.grupo); itens.push({ hora: x.hora, cliente: mascara(x.nome), servico: x.servico, duracao: x.duracao, preco: x.preco }); }
    return json({ data, itens, faturamento: itens.reduce((s, i) => s + i.preco, 0) });
  }
  return json({ erro: 'Rota desconhecida.' }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    
    if (url.pathname === '/mcp' || url.pathname === '/mcp/') return mcp(request);
    if (url.pathname === '/api/chat' && request.method === 'POST') return chat(request, env);
    if (url.pathname.startsWith('/api/agenda/')) return agenda(request, env, url);
    return env.ASSETS.fetch(request);
  },
};
