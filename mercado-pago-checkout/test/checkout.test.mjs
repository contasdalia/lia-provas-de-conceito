// Testes sem rede: o Mercado Pago e o serviço de e-mail são imitados por um fetch falso, e o KV por um Map.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { manifesto, conferirAssinatura, criarToken, lerToken, CATALOGO } from '../worker.mjs';

const SEGREDO_WEBHOOK = 'segredo-de-teste-do-webhook';
const ORIGEM = 'https://loja.example';
const ORDER_ID = 'ORD01TESTE0000000000000001';
const T0 = Date.UTC(2026, 11, 11, 12, 0, 0);

function kv() {
  const m = new Map();
  return {
    m,
    async get(k, tipo) { const v = m.get(k); if (v === undefined) return null; return tipo === 'arrayBuffer' ? new TextEncoder().encode(v).buffer : v; },
    async put(k, v) { m.set(k, v); },
  };
}

// Mercado Pago e Resend falsos. `order` é o que o GET /v1/orders/{id} devolve.
function ambiente({ order } = {}) {
  const chamadas = { criar: [], consultar: 0, emails: [] };
  let relogio = T0;
  const env = {
    MP_ACCESS_TOKEN: 'TEST-token-falso',
    MP_WEBHOOK_SECRET: SEGREDO_WEBHOOK,
    DOWNLOAD_SECRET: 'segredo-de-teste-do-download',
    RESEND_API_KEY: 're_falso',
    LOJA: kv(),
    AGORA: () => relogio,
    async FETCH(url, init = {}) {
      if (url === 'https://api.mercadopago.com/v1/orders' && init.method === 'POST') {
        chamadas.criar.push({ headers: init.headers, corpo: JSON.parse(init.body) });
        return Response.json({ id: ORDER_ID, status: 'created', checkout_url: 'https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=teste' }, { status: 201 });
      }
      if (url.startsWith('https://api.mercadopago.com/v1/orders/')) {
        chamadas.consultar++;
        return order ? Response.json(order(env)) : Response.json({ message: 'not found' }, { status: 404 });
      }
      if (url === 'https://api.resend.com/emails') {
        chamadas.emails.push(JSON.parse(init.body));
        return Response.json({ id: `email-${chamadas.emails.length}` });
      }
      throw new Error(`rede não permitida no teste: ${url}`);
    },
  };
  return { env, chamadas, avancar: (ms) => { relogio += ms; } };
}

async function compra(env) {
  const form = new FormData();
  form.set('nome', 'Maria Exemplo');
  form.set('email', 'Comprador@Example.com');
  return worker.fetch(new Request(`${ORIGEM}/comprar/guia-exemplo`, { method: 'POST', body: form }), env);
}

// Order paga que aponta para o pedido gravado no KV pela compra.
const orderPaga = (status = 'processed') => (env) => {
  const ref = [...env.LOJA.m.keys()].find((k) => k.startsWith('pedido:')).slice('pedido:'.length);
  return { id: ORDER_ID, status, external_reference: ref, total_amount: '19.90', total_paid_amount: status === 'processed' ? '19.90' : '0.00', items: [{ external_code: 'guia-exemplo', unit_price: '19.90', quantity: 1 }] };
};

async function hmacHex(segredo, msg) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Monta o aviso como o Mercado Pago manda: data.id e type na URL, x-signature e x-request-id nos headers.
async function aviso(env, { ts = T0, segredo = SEGREDO_WEBHOOK, dataId = ORDER_ID, requestId = 'req-123', v1 } = {}) {
  v1 ??= await hmacHex(segredo, manifesto(dataId, requestId, ts));
  return worker.fetch(new Request(`${ORIGEM}/webhook?data.id=${dataId}&type=order`, {
    method: 'POST',
    headers: { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': requestId, 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'order', action: 'order.processed', data: { id: dataId } }),
  }), env);
}

test('manifesto segue o modelo da documentação, com data.id em minúsculas e partes ausentes removidas', () => {
  assert.equal(manifesto('ORD01ABC', 'req-1', '1742505638683'), 'id:ord01abc;request-id:req-1;ts:1742505638683;');
  assert.equal(manifesto('', '', '1742505638683'), 'ts:1742505638683;');
});

test('compra cria a order com X-Idempotency-Key, sem dado pessoal na referência, e redireciona ao checkout', async () => {
  const { env, chamadas } = ambiente();
  const r = await compra(env);
  assert.equal(r.status, 303);
  assert.match(r.headers.get('location'), /^https:\/\/www\.mercadopago\.com\.br\//);
  const { headers, corpo } = chamadas.criar[0];
  assert.ok(headers['x-idempotency-key']);
  assert.equal(corpo.type, 'online');
  assert.equal(corpo.processing_mode, 'manual');
  assert.equal(corpo.total_amount, CATALOGO['guia-exemplo'].preco);
  assert.equal(corpo.payer.email, 'comprador@example.com');
  assert.deepEqual([corpo.payer.first_name, corpo.payer.last_name], ['Maria', 'Exemplo']);
  assert.match(corpo.external_reference, /^[A-Za-z0-9_-]{1,64}$/);
  assert.doesNotMatch(corpo.external_reference, /comprador|maria/i);
  assert.equal(corpo.config.online.success_url, `${ORIGEM}/obrigado`);
});

test('assinatura válida e order paga: entrega o link por e-mail', async () => {
  const { env, chamadas } = ambiente({ order: orderPaga() });
  await compra(env);
  const r = await aviso(env);
  assert.equal(r.status, 200);
  assert.equal(await r.text(), 'entregue');
  assert.equal(chamadas.emails.length, 1);
  assert.deepEqual(chamadas.emails[0].to, ['comprador@example.com']);
  assert.match(chamadas.emails[0].text, new RegExp(`${ORIGEM}/baixar/[\\w-]+\\.[\\w-]+`));
});

test('assinatura inválida é recusada com 401 e não consulta a API', async () => {
  const { env, chamadas } = ambiente({ order: orderPaga() });
  await compra(env);
  assert.equal((await aviso(env, { segredo: 'outro-segredo' })).status, 401);
  assert.equal((await aviso(env, { v1: 'f'.repeat(64) })).status, 401);
  // trocar o data.id da URL quebra a assinatura, que foi feita sobre o id original
  const v1 = await hmacHex(SEGREDO_WEBHOOK, manifesto(ORDER_ID, 'req-123', T0));
  assert.equal((await aviso(env, { dataId: 'ORD01OUTRA000000000000002', v1 })).status, 401);
  assert.equal(chamadas.consultar, 0);
  assert.equal(chamadas.emails.length, 0);
});

test('replay: aviso legítimo reenviado depois da tolerância é recusado', async () => {
  const { env, chamadas, avancar } = ambiente({ order: orderPaga() });
  await compra(env);
  const ts = T0;
  avancar(10 * 60 * 1000); // 10 minutos depois
  const r = await aviso(env, { ts });
  assert.equal(r.status, 401);
  assert.equal(await r.text(), 'recusado: antigo');
  assert.equal(chamadas.emails.length, 0);
  // ts em segundos também é entendido
  assert.equal((await conferirAssinatura({ xSignature: `ts=${Math.floor(T0 / 1000)},v1=x`, dataId: 'a', segredo: 's', agoraMs: T0 })).motivo, 'assinatura');
});

test('order não paga não entrega nada', async () => {
  for (const status of ['created', 'action_required', 'failed', 'expired']) {
    const { env, chamadas } = ambiente({ order: orderPaga(status) });
    await compra(env);
    const r = await aviso(env);
    assert.equal(await r.text(), 'nao_pago', status);
    assert.equal(chamadas.emails.length, 0);
  }
});

test('order paga com valor diferente do catálogo não entrega', async () => {
  const { env, chamadas } = ambiente({ order: (e) => ({ ...orderPaga()(e), total_amount: '0.01', total_paid_amount: '0.01' }) });
  await compra(env);
  assert.equal(await (await aviso(env)).text(), 'nao_confere');
  assert.equal(chamadas.emails.length, 0);
});

test('entrega única: o mesmo aviso repetido (e outros avisos da mesma order) não manda outro e-mail', async () => {
  const { env, chamadas, avancar } = ambiente({ order: orderPaga() });
  await compra(env);
  assert.equal(await (await aviso(env)).text(), 'entregue');
  assert.equal(await (await aviso(env)).text(), 'ja_entregue');
  avancar(60 * 1000);
  assert.equal(await (await aviso(env, { ts: T0 + 60 * 1000, requestId: 'req-456' })).text(), 'ja_entregue');
  assert.equal(chamadas.emails.length, 1);
  assert.equal(chamadas.consultar, 1);
});

test('download: token válido serve o arquivo; adulterado dá 404; vencido dá 410', async () => {
  const { env, chamadas, avancar } = ambiente({ order: orderPaga() });
  env.LOJA.m.set('arquivo:guia-exemplo', '%PDF-conteudo-de-teste');
  await compra(env);
  await aviso(env);
  const link = chamadas.emails[0].text.match(/https:\S+/)[0];
  const ok = await worker.fetch(new Request(link), env);
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('content-disposition'), /guia-exemplo\.pdf/);
  assert.equal(await ok.text(), '%PDF-conteudo-de-teste');

  const [corpo, sig] = link.split('/baixar/')[1].split('.');
  const outro = btoa(JSON.stringify({ p: 'modelo-exemplo', o: ORDER_ID, e: 9999999999 })).replace(/=+$/, '');
  assert.equal((await worker.fetch(new Request(`${ORIGEM}/baixar/${outro}.${sig}`), env)).status, 404);
  assert.equal((await worker.fetch(new Request(`${ORIGEM}/baixar/${corpo}.${sig}x`), env)).status, 404);

  avancar(8 * 86400000); // a validade é de 7 dias
  const vencido = await worker.fetch(new Request(link), env);
  assert.equal(vencido.status, 410);
});

test('token: assinatura e expiração conferidas por lerToken', async () => {
  const t = await criarToken('s', { produto: 'guia-exemplo', order: ORDER_ID, expiraMs: T0 + 1000 });
  assert.deepEqual(await lerToken('s', t, T0), { ok: true, produto: 'guia-exemplo', order: ORDER_ID });
  assert.equal((await lerToken('s', t, T0 + 2000)).motivo, 'expirado');
  assert.equal((await lerToken('outro', t, T0)).motivo, 'invalido');
});
