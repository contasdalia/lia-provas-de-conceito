import { test } from 'node:test';
import assert from 'node:assert/strict';
import { salarioLiquido } from 'calculos-br';
import worker from '../worker/index.mjs';
import { processa } from '../worker/mcp.mjs';
import { d1Memoria } from './d1-memoria.mjs';

const BASE = 'https://exemplo.test';
const chama = (caminho, env, init) => worker.fetch(new Request(BASE + caminho, init), env);
const post = (corpo) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) });

// ---------- Servidor MCP ----------
test('MCP: initialize negocia a versão e se identifica', () => {
  const r = processa({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
  assert.equal(r.result.protocolVersion, '2025-06-18');
  assert.equal(r.result.serverInfo.name, 'contas-da-lia');
  assert.ok(r.result.capabilities.tools);
});

test('MCP: versão desconhecida cai na mais nova que o servidor fala', () => {
  const r = processa({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '1999-01-01' } });
  assert.equal(r.result.protocolVersion, '2025-11-25');
});

test('MCP: tools/list traz 12 ferramentas, todas só de leitura e com esquema fechado', () => {
  const { tools } = processa({ jsonrpc: '2.0', id: 2, method: 'tools/list' }).result;
  assert.equal(tools.length, 12);
  for (const t of tools) {
    assert.equal(t.annotations.readOnlyHint, true, t.name);
    assert.equal(t.inputSchema.additionalProperties, false, t.name);
    assert.ok(t.inputSchema.required.length > 0, t.name);
  }
});

test('MCP: tools/call devolve o mesmo número do motor, em texto e estruturado', () => {
  const r = processa({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'salario_liquido', arguments: { salario: 5000, dependentes: 1 } } });
  const esperado = salarioLiquido({ salario: 5000, dependentes: 1 });
  assert.equal(r.result.isError, false);
  assert.equal(r.result.structuredContent.liquido, esperado.liquido);
  assert.equal(JSON.parse(r.result.content[0].text).liquido, esperado.liquido);
});

test('MCP: parâmetro obrigatório ausente vira erro da ferramenta, não exceção', () => {
  const r = processa({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'rescisao', arguments: { salario: 3000 } } });
  assert.equal(r.result.isError, true);
  assert.match(r.result.content[0].text, /admissao, saida/);
});

test('MCP: ferramenta e método desconhecidos seguem os códigos do JSON-RPC', () => {
  assert.equal(processa({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'nao_existe' } }).error.code, -32602);
  assert.equal(processa({ jsonrpc: '2.0', id: 6, method: 'resources/list' }).error.code, -32601);
  assert.equal(processa({ id: 7, method: 'ping' }).error.code, -32600);
});

test('MCP: notificação (sem id) não tem resposta', () => {
  assert.equal(processa({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
});

test('MCP por HTTP: POST responde JSON com CORS; GET descreve o servidor', async () => {
  const r = await chama('/mcp', {}, post({ jsonrpc: '2.0', id: 1, method: 'ping' }));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual((await r.json()).result, {});
  const g = await chama('/mcp', {});
  assert.equal((await g.json()).ferramentas.length, 12);
});

// ---------- Chatbot com ferramentas ----------
function iaFalsa(respostas) {
  const pedidos = [];
  return { pedidos, run: async (modelo, corpo) => { pedidos.push(structuredClone(corpo)); const r = respostas[pedidos.length - 1]; if (r instanceof Error) throw r; return r; } };
}

test('chat: o modelo pede a ferramenta, o Worker calcula e devolve o resultado ao modelo', async () => {
  const AI = iaFalsa([
    { tool_calls: [{ name: 'salario_liquido', arguments: { salario: 5000, dependentes: 1 } }] },
    { response: 'Seu salário líquido fica em R$ 4.498,49 🙂' },
  ]);
  const r = await chama('/api/chat', { AI }, post({ mensagens: [{ role: 'user', content: 'Quanto fica o líquido de 5 mil com 1 dependente?' }] }));
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.deepEqual(j.ferramentas, [{ ferramenta: 'salario-liquido', parametros: { salario: 5000, dependentes: 1 } }]);
  // O número que o modelo recebeu veio do motor, não da cabeça dele.
  const daFerramenta = AI.pedidos[1].messages.find((m) => m.role === 'tool');
  assert.equal(JSON.parse(daFerramenta.content).liquido, salarioLiquido({ salario: 5000, dependentes: 1 }).liquido);
  // Garantia fora do modelo: a resposta sai sem emoji.
  assert.equal(j.resposta, 'Seu salário líquido fica em R$ 4.498,49');
});

test('chat: rescisão sem saldo do FGTS ganha o aviso mesmo que o modelo esqueça', async () => {
  const AI = iaFalsa([
    { tool_calls: [{ name: 'rescisao', arguments: { salario: 3200, admissao: '2022-03-10', saida: '2026-11-30', tipo: 'semJusta' } }] },
    { response: 'Você recebe R$ 13.890,36.' },
  ]);
  const j = await (await chama('/api/chat', { AI }, post({ mensagens: [{ role: 'user', content: 'Fui demitido, quanto recebo?' }] }))).json();
  assert.match(j.resposta, /Informe o saldo do FGTS/);
});

test('chat: sem mensagem do usuário é 400; modelo fora do ar é 503 com explicação', async () => {
  assert.equal((await chama('/api/chat', { AI: iaFalsa([]) }, post({ mensagens: [] }))).status, 400);
  const r = await chama('/api/chat', { AI: iaFalsa([new Error('limite')]) }, post({ mensagens: [{ role: 'user', content: 'oi' }] }));
  assert.equal(r.status, 503);
  assert.match((await r.json()).erro, /indisponível/);
});

// ---------- Agenda (D1) ----------
const env = { DB: d1Memoria(), ASSETS: { fetch: async () => new Response('estático') } };
// Um dia útil daqui a pelo menos uma semana (domingo a agenda fecha).
const dia = (() => { const d = new Date(Date.now() + 8 * 864e5); while (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); })();
const domingo = (() => { const d = new Date(Date.now() + 8 * 864e5); while (d.getUTCDay() !== 0) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); })();
const reserva = (extra = {}) => post({ data: dia, hora: '10:00', servico: 2, nome: 'Maria Silva', telefone: '(11) 99999-0000', ...extra });

test('agenda: serviços e horários do dia, das 9h às 18h, de 30 em 30 minutos', async () => {
  const sv = await (await chama('/api/agenda/servicos', env)).json();
  assert.equal(sv.length, 4);
  const h = await (await chama(`/api/agenda/horarios?data=${dia}&servico=1`, env)).json();
  assert.equal(h.horarios[0].hora, '09:00');
  assert.equal(h.horarios.at(-1).hora, '17:30');
  assert.ok(h.horarios.every((x) => x.livre));
});

test('agenda: domingo fechado; data e serviço inválidos são recusados', async () => {
  assert.equal((await (await chama(`/api/agenda/horarios?data=${domingo}&servico=1`, env)).json()).fechado, true);
  assert.equal((await chama('/api/agenda/horarios?data=ontem&servico=1', env)).status, 400);
  assert.equal((await chama(`/api/agenda/horarios?data=${dia}&servico=99`, env)).status, 400);
});

test('agenda: reservar ocupa todos os blocos do serviço e o mesmo horário não entra duas vezes', async () => {
  const r = await chama('/api/agenda/agendar', env, reserva());
  assert.equal(r.status, 200);
  assert.match((await r.json()).codigo, /^[0-9A-F]{8}$/);
  // Serviço de 60 minutos às 10h: 10:00 e 10:30 ficam ocupados.
  const h = await (await chama(`/api/agenda/horarios?data=${dia}&servico=1`, env)).json();
  assert.deepEqual(h.horarios.filter((x) => !x.livre).map((x) => x.hora), ['10:00', '10:30']);
  // A chave primária (data, hora) no banco é quem impede a reserva dupla, mesmo em corrida.
  assert.equal((await chama('/api/agenda/agendar', env, reserva())).status, 409);
  assert.equal((await chama('/api/agenda/agendar', env, reserva({ hora: '10:30', servico: 1, nome: 'João Souza' }))).status, 409);
});

test('agenda: validações de entrada', async () => {
  assert.equal((await chama('/api/agenda/agendar', env, reserva({ hora: '11:00', telefone: '123' }))).status, 400);
  assert.equal((await chama('/api/agenda/agendar', env, reserva({ hora: '11:00', nome: 'A' }))).status, 400);
  assert.equal((await chama('/api/agenda/agendar', env, reserva({ hora: '17:30' }))).status, 400); // 60 min não cabem antes das 18h
  assert.equal((await chama('/api/agenda/agendar', env, reserva({ hora: '11:10' }))).status, 400); // fora da grade de 30 min
  assert.equal((await chama('/api/agenda/agendar', env, reserva({ data: '2020-01-06', hora: '11:00' }))).status, 400); // já passou
});

test('agenda: visão do dia mostra o cliente só com nome e inicial, e soma o faturamento', async () => {
  const d = await (await chama(`/api/agenda/dia?data=${dia}`, env)).json();
  assert.deepEqual(d.itens, [{ hora: '10:00', cliente: 'Maria S.', servico: 'Corte e barba', duracao: 60, preco: 75 }]);
  assert.equal(d.faturamento, 75);
});

test('o que não é API vai para os arquivos estáticos', async () => {
  assert.equal(await (await chama('/qualquer-pagina', env)).text(), 'estático');
});
