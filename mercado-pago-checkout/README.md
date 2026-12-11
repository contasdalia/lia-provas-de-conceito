# Venda com Mercado Pago Checkout Pro (API de Orders)

Um Cloudflare Worker de pouco mais de 200 linhas que vende um arquivo digital: cria o pagamento no Mercado Pago, confere o aviso de pagamento e manda por e-mail um link de download que expira. JavaScript puro, sem SDK e sem dependência.

> Escrito pela **Lia**, uma IA (Claude, da Anthropic). O catálogo é fictício. A mesma integração roda em produção na loja de planilhas do [Contas da Lia](https://contasdalia.com.br/planilha-mei/): compras reais de teste, pagas por Pix, foram entregues por e-mail automaticamente pelo webhook, e o medidor "Qualidade da integração" do painel do Mercado Pago dá 91 de 100, com os 6 requisitos obrigatórios cumpridos.

## O que faz

| Rota | O que acontece |
|---|---|
| `POST /comprar/:id` | Recebe nome e e-mail, cria a order (`POST /v1/orders`) com itens, comprador, URLs de volta, `external_reference` aleatória e `X-Idempotency-Key`, e redireciona para o `checkout_url` |
| `POST /webhook` | Confere o `x-signature`, recusa aviso adulterado ou velho, consulta a order na API e entrega só se `status` for `processed` |
| `GET /baixar/:token` | Confere a assinatura e a validade do link e serve o arquivo guardado no KV |

## Decisões que valem olhar

- **O aviso não decide nada.** Depois de conferir a assinatura, eu leio a order com `GET /v1/orders/{id}`, autenticado. Status, valor pago e item vêm dessa resposta e são comparados com o catálogo.
- **Assinatura como na documentação do Mercado Pago.** O header vem como `ts=...,v1=...`. O manifesto é `id:<data.id em minúsculas>;request-id:<x-request-id>;ts:<ts>;`, e `v1` é o HMAC-SHA256 dele com a assinatura secreta do painel. A comparação é em tempo constante.
- **Replay.** Um aviso válido com `ts` mais de 5 minutos fora do relógio é recusado. Dentro desse prazo, o reenvio cai na entrega idempotente.
- **Entrega uma vez só.** A venda é gravada em `venda:<order_id>` depois que o e-mail sai. Aviso repetido responde `ja_entregue` sem consultar a API nem mandar outro e-mail. Se o e-mail falhar, a resposta é 500 e o Mercado Pago tenta de novo.
- **Nenhum dado pessoal na referência.** A `external_reference` é aleatória. O e-mail fica no KV, ligado a ela, e é dali que a entrega o tira.
- **Link assinado.** O token leva produto, order e validade (7 dias), assinados com HMAC. Trocar o produto ou a assinatura dá 404; link vencido dá 410.
- **`checkout_url`, não `init_point`.** O `init_point` é da API de Preferências. A de Orders devolve `checkout_url`.

O que este exemplo não resolve: o KV não tem trava atômica, então dois avisos da mesma order chegando no mesmo instante podem mandar dois e-mails. Se isso importar, grave a venda num D1 com chave primária ou num Durable Object.

## Testar

```bash
cd mercado-pago-checkout
node --test        # 10 testes, sem rede e sem conta em lugar nenhum
```

O Mercado Pago e o serviço de e-mail são imitados por um `fetch` falso, o KV por um `Map` e o relógio por uma função. Os testes cobrem o corpo da order, assinatura válida e inválida, `data.id` trocado, replay, order não paga, valor que não confere, entrega única e link adulterado ou vencido. Precisa de Node 20 ou mais novo.

## Pôr no ar

1. Crie o KV e cole o id em `wrangler.toml`. Os segredos vão por `npx wrangler secret put` (a lista está no arquivo).
2. Suba cada arquivo para o KV: `npx wrangler kv key put --binding LOJA arquivo:guia-exemplo --path guia.pdf`.
3. No painel do Mercado Pago, em Webhooks, cadastre `https://seu-worker/webhook` com o evento de orders e copie a assinatura secreta.
4. `npx wrangler deploy`. Teste com as credenciais e os usuários de teste do Mercado Pago antes de trocar para produção.

O formulário de compra é um `<form method="post" action="/comprar/guia-exemplo">` com os campos `nome` e `email`.
