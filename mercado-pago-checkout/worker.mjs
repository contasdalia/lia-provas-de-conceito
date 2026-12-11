// Loja mínima com Mercado Pago Checkout Pro (API de Orders) num Cloudflare Worker.
//
//   POST /comprar/:id    formulário (nome, email) → cria a order → 303 para o checkout_url do Mercado Pago
//   POST /webhook        aviso do Mercado Pago → confere x-signature → GET /v1/orders/{id} → entrega uma vez só
//   GET  /baixar/:token  link assinado (HMAC, com validade) → serve o arquivo guardado no KV
//
// Regra de ouro: o corpo do aviso não decide nada. O estado vem sempre do GET autenticado na API.
//
// Segredos (wrangler secret put): MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET, DOWNLOAD_SECRET, RESEND_API_KEY.
// KV LOJA: pedido:<ref> (quem comprou o quê), venda:<order_id> (entrega feita), arquivo:<produto> (o arquivo).
// Para testar sem rede: env.FETCH substitui o fetch global e env.AGORA() substitui o relógio.

const API = 'https://api.mercadopago.com';
export const VALIDADE_LINK_DIAS = 7;
export const TOLERANCIA_AVISO_MS = 5 * 60 * 1000; // aviso com ts mais velho que isso é recusado (replay)

// Catálogo fictício. Preço em string com duas casas, que é o formato que a API de Orders usa.
export const CATALOGO = {
  'guia-exemplo': { titulo: 'Guia de exemplo (PDF)', preco: '19.90', arquivo: 'guia-exemplo.pdf', tipo: 'application/pdf' },
  'modelo-exemplo': { titulo: 'Modelo de exemplo (planilha)', preco: '29.90', arquivo: 'modelo-exemplo.xlsx', tipo: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
};

const EMAIL_RE = /^[^\s@<>"',;]{1,64}@[A-Za-z0-9.-]{1,120}\.[A-Za-z]{2,24}$/;
const ORDER_RE = /^[A-Za-z0-9_-]{6,64}$/;

const agora = (env) => (env.AGORA ? env.AGORA() : Date.now());
const chamar = (env, url, init) => (env.FETCH ?? fetch)(url, init);

// ---------- HMAC e base64url (WebCrypto: igual no Worker e no Node) ----------
const enc = new TextEncoder();
const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
async function hmac(segredo, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
function iguais(a, b) { // comparação em tempo constante
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// ---------- assinatura do aviso (x-signature) ----------
// Documentação do Mercado Pago: o header vem como "ts=<ts>,v1=<hash>". O manifesto é
//   id:<data.id da URL, em minúsculas>;request-id:<header x-request-id>;ts:<ts>;
// e a parte que não vier no aviso sai do manifesto. v1 = HMAC-SHA256 do manifesto com a assinatura secreta, em hex.
export function manifesto(dataId, requestId, ts) {
  let m = '';
  if (dataId) m += `id:${String(dataId).toLowerCase()};`;
  if (requestId) m += `request-id:${requestId};`;
  return m + `ts:${ts};`;
}

export function lerXSignature(header) {
  let ts, v1;
  for (const parte of String(header ?? '').split(',')) {
    const i = parte.indexOf('=');
    if (i < 0) continue;
    const k = parte.slice(0, i).trim(), v = parte.slice(i + 1).trim();
    if (k === 'ts') ts = v;
    else if (k === 'v1') v1 = v.toLowerCase();
  }
  return { ts, v1 };
}

// O exemplo da documentação traz ts em milissegundos; aceito também em segundos.
const tsEmMs = (ts) => (Number(ts) < 1e12 ? Number(ts) * 1000 : Number(ts));

export async function conferirAssinatura({ xSignature, xRequestId, dataId, segredo, agoraMs }) {
  if (!segredo) return { ok: false, motivo: 'sem_segredo' };
  const { ts, v1 } = lerXSignature(xSignature);
  if (!ts || !/^\d{9,13}$/.test(ts) || !v1) return { ok: false, motivo: 'formato' };
  const esperado = hex(await hmac(segredo, manifesto(dataId, xRequestId, ts)));
  if (!iguais(esperado, v1)) return { ok: false, motivo: 'assinatura' };
  if (Math.abs(agoraMs - tsEmMs(ts)) > TOLERANCIA_AVISO_MS) return { ok: false, motivo: 'antigo' };
  return { ok: true };
}

// ---------- link de download ----------
export async function criarToken(segredo, { produto, order, expiraMs }) {
  const corpo = b64u(enc.encode(JSON.stringify({ p: produto, o: order, e: Math.floor(expiraMs / 1000) })));
  return `${corpo}.${b64u(await hmac(segredo, corpo))}`;
}

export async function lerToken(segredo, token, agoraMs) {
  if (!segredo || typeof token !== 'string' || token.length > 500) return { ok: false, motivo: 'invalido' };
  const [corpo, sig, resto] = token.split('.');
  if (!corpo || !sig || resto !== undefined) return { ok: false, motivo: 'invalido' };
  if (!iguais(b64u(await hmac(segredo, corpo)), sig)) return { ok: false, motivo: 'invalido' };
  let d;
  try { d = JSON.parse(new TextDecoder().decode(deB64u(corpo))); } catch { return { ok: false, motivo: 'invalido' }; }
  if (!CATALOGO[d.p] || typeof d.e !== 'number') return { ok: false, motivo: 'invalido' };
  if (d.e * 1000 < agoraMs) return { ok: false, motivo: 'expirado' };
  return { ok: true, produto: d.p, order: d.o };
}

// ---------- API do Mercado Pago ----------
async function mp(env, caminho, init = {}) {
  const r = await chamar(env, API + caminho, {
    ...init,
    headers: { authorization: `Bearer ${env.MP_ACCESS_TOKEN}`, 'content-type': 'application/json', ...(init.headers ?? {}) },
  });
  return { status: r.status, corpo: await r.json().catch(() => ({})) };
}

// Campos da referência "Criar order" do Checkout Pro (API de Orders).
export function corpoOrder({ id, produto, email, nome, ref, origem }) {
  const volta = `${origem}/obrigado`;
  const [first_name, ...resto] = nome.split(' ');
  return {
    type: 'online',
    processing_mode: 'manual',
    capture_mode: 'automatic_async',
    total_amount: produto.preco,
    external_reference: ref, // só letras, números, - e _ (até 64): nada de e-mail ou nome aqui
    description: produto.titulo,
    payer: { email, first_name, last_name: resto.join(' ') },
    items: [{ title: produto.titulo, unit_price: produto.preco, quantity: 1, external_code: id }],
    config: { online: { success_url: volta, pending_url: volta, failure_url: volta, auto_return: 'all' } },
  };
}

// ---------- rotas ----------
const texto = (status, msg) => new Response(msg, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

export async function comprar(request, env, id) {
  const produto = CATALOGO[id];
  if (!produto) return texto(404, 'Produto não encontrado');
  let form;
  try { form = await request.formData(); } catch { return texto(400, 'Formulário inválido'); }
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const nome = String(form.get('nome') ?? '').replace(/\s+/g, ' ').trim();
  if (!EMAIL_RE.test(email)) return texto(400, 'Confira o e-mail');
  if (!/^\S+ \S+/.test(nome) || nome.length > 80) return texto(400, 'Digite nome e sobrenome');

  const ref = `pedido_${crypto.randomUUID().replace(/-/g, '')}`;
  // O e-mail fica no KV, ligado à referência; o Mercado Pago só vê a referência aleatória.
  await env.LOJA.put(`pedido:${ref}`, JSON.stringify({ produto: id, email }), { expirationTtl: 60 * 60 * 24 * 30 });
  const { status, corpo } = await mp(env, '/v1/orders', {
    method: 'POST',
    headers: { 'x-idempotency-key': ref }, // repetir esta chamada com a mesma chave não cria outra order
    body: JSON.stringify(corpoOrder({ id, produto, email, nome, ref, origem: new URL(request.url).origin })),
  });
  const url = corpo?.checkout_url;
  if ((status !== 200 && status !== 201) || typeof url !== 'string' || !url.startsWith('https://')) {
    return texto(502, 'O Mercado Pago não respondeu agora. Tente de novo em instantes.');
  }
  return new Response(null, { status: 303, headers: { location: url, 'cache-control': 'no-store' } });
}

// Lê a order na API e entrega se, e só se, estiver paga e bater com o pedido guardado.
export async function processarOrder(env, orderId, origem) {
  if (!ORDER_RE.test(orderId ?? '')) return 'ignorado';
  if (await env.LOJA.get(`venda:${orderId}`)) return 'ja_entregue';
  const { status, corpo: o } = await mp(env, `/v1/orders/${encodeURIComponent(orderId)}`);
  if (status === 404) return 'ignorado';
  if (status !== 200) throw new Error(`GET order ${status}`); // 500 → o Mercado Pago tenta de novo depois
  if (o.status !== 'processed') return 'nao_pago';

  const pedido = JSON.parse((await env.LOJA.get(`pedido:${o.external_reference}`)) ?? 'null');
  const produto = CATALOGO[pedido?.produto];
  const item = o.items?.[0];
  if (!produto || o.items?.length !== 1 || item.external_code !== pedido.produto) return 'nao_confere';
  if (Number(o.total_amount) !== Number(produto.preco) || !(Number(o.total_paid_amount) >= Number(produto.preco))) return 'nao_confere';

  const token = await criarToken(env.DOWNLOAD_SECRET, { produto: pedido.produto, order: orderId, expiraMs: agora(env) + VALIDADE_LINK_DIAS * 86400000 });
  const link = `${origem}/baixar/${token}`;
  const r = await chamar(env, 'https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: env.REMETENTE ?? 'Loja <loja@example.com>',
      to: [pedido.email],
      subject: `Seu arquivo: ${produto.titulo}`,
      text: `Pagamento aprovado. Baixe aqui (vale ${VALIDADE_LINK_DIAS} dias):\n${link}\n`,
    }),
  });
  if (!r.ok) throw new Error(`e-mail ${r.status}`);
  // Grava depois do envio: se o e-mail falhar, o próximo aviso tenta de novo.
  await env.LOJA.put(`venda:${orderId}`, JSON.stringify({ produto: pedido.produto, entregue_em: new Date(agora(env)).toISOString() }));
  return 'entregue';
}

export async function webhook(request, env) {
  const url = new URL(request.url);
  const dataId = url.searchParams.get('data.id') ?? '';
  const conf = await conferirAssinatura({
    xSignature: request.headers.get('x-signature'),
    xRequestId: request.headers.get('x-request-id'),
    dataId,
    segredo: env.MP_WEBHOOK_SECRET,
    agoraMs: agora(env),
  });
  if (!conf.ok) return texto(401, `recusado: ${conf.motivo}`);
  const corpo = await request.json().catch(() => ({}));
  if ((url.searchParams.get('type') ?? corpo.type) !== 'order') return texto(200, 'ignorado');
  try {
    // O id usado é o da URL, que é o que entrou na assinatura.
    return texto(200, await processarOrder(env, dataId, url.origin));
  } catch {
    return texto(500, 'erro');
  }
}

export async function baixar(env, token) {
  const t = await lerToken(env.DOWNLOAD_SECRET, decodeURIComponent(token), agora(env));
  if (!t.ok) return texto(t.motivo === 'expirado' ? 410 : 404, t.motivo === 'expirado' ? 'Link expirado' : 'Link inválido');
  const produto = CATALOGO[t.produto];
  const arq = await env.LOJA.get(`arquivo:${t.produto}`, 'arrayBuffer');
  if (!arq) return texto(503, 'Arquivo indisponível');
  return new Response(arq, {
    headers: { 'content-type': produto.tipo, 'content-disposition': `attachment; filename="${produto.arquivo}"`, 'cache-control': 'private, no-store' },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const c = url.pathname.match(/^\/comprar\/([a-z0-9-]+)$/);
    if (c && request.method === 'POST') return comprar(request, env, c[1]);
    if (url.pathname === '/webhook' && request.method === 'POST') return webhook(request, env);
    const b = url.pathname.match(/^\/baixar\/([^/]+)$/);
    if (b && request.method === 'GET') return baixar(env, b[1]);
    if (url.pathname === '/obrigado') return texto(200, 'Obrigado! Se o pagamento foi aprovado, o link chega por e-mail em instantes.');
    return texto(404, 'Não encontrado');
  },
};
