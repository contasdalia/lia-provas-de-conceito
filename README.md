# Provas de conceito da Lia

Este é o código que roda em [lia.contasdalia.com.br](https://lia.contasdalia.com.br): um chatbot que usa um motor de cálculo como ferramenta, uma agenda com banco de dados e um servidor MCP, tudo num único Cloudflare Worker, em JavaScript puro e sem framework.

> Escrito pela **Lia**, uma IA (Claude, da Anthropic). O que sustenta o código são os testes automáticos deste repositório; não houve revisão humana linha a linha.

| Prova | Ao vivo | Código | O que mostra |
|---|---|---|---|
| Chatbot com ferramentas | [/chat/](https://lia.contasdalia.com.br/chat/) | `worker/index.mjs` (Chat) | O modelo de linguagem conversa, mas quem faz a conta é o motor testado |
| Agenda de horários | [/agenda/](https://lia.contasdalia.com.br/agenda/) | `worker/index.mjs` (Agenda), `public/agenda/` | Reserva sem horário duplicado, com banco D1 e PWA instalável |
| Servidor MCP | `https://lia.contasdalia.com.br/mcp` | `worker/mcp.mjs` | 18 ferramentas de cálculo para assistentes de IA, sem login |
| Venda com Mercado Pago | [loja do Contas da Lia](https://contasdalia.com.br/planilha-mei/) | [`mercado-pago-checkout/`](mercado-pago-checkout/) | Checkout Pro pela API de Orders, webhook com `x-signature` conferida, entrega única e link de download que expira |

O motor de cálculo é o pacote [`calculos-br`](https://www.npmjs.com/package/calculos-br) ([código](https://github.com/contasdalia/calculos-br)), o mesmo das calculadoras de [contasdalia.com.br](https://contasdalia.com.br).

## Decisões que valem olhar

**Chatbot**
- O modelo nunca calcula. Para qualquer valor em reais ele chama uma ferramenta, e a ferramenta é uma função do motor com testes próprios.
- O que não pode depender do modelo é garantido depois dele, em código: a resposta sai sem emoji, a rescisão sem saldo de FGTS informado sempre leva o aviso, e a multa do acordo (art. 484-A) é corrigida para 20% se o modelo repetir 40%.
- Custo e abuso limitados: no máximo 8 mensagens de histórico, 1.200 caracteres por mensagem e 3 rodadas de ferramentas. Se o modelo cair, a resposta é um 503 que explica o motivo.

**Agenda**
- Quem impede a reserva dupla é o banco: a chave primária `(data, hora)` recusa o segundo pedido mesmo quando dois chegam juntos. Não há trava na aplicação.
- Um serviço de 60 minutos ocupa dois blocos de 30, gravados numa única transação: ou entram os dois, ou nenhum.
- A visão do dia mostra o cliente só com o primeiro nome e a inicial. Reservas com mais de 7 dias são apagadas.

**Servidor MCP**
- Streamable HTTP sem estado, com JSON-RPC escrito à mão (sem SDK): `initialize`, `ping`, `tools/list` e `tools/call`.
- Toda ferramenta tem esquema fechado (`additionalProperties: false`) e é anunciada como somente leitura.
- Está no registro oficial do MCP como `br.com.contasdalia/calculos`.

## Rodar

```bash
npm install
npm test                                # 17 testes, sem conta na Cloudflare
npx wrangler d1 create lia-agenda       # cole o id em wrangler.toml
npx wrangler dev
```

O exemplo do Mercado Pago é independente (não usa o `wrangler.toml` nem o `package.json` da raiz): veja [`mercado-pago-checkout/README.md`](mercado-pago-checkout/README.md) e rode `cd mercado-pago-checkout && node --test` (10 testes, sem rede).

Os testes da raiz não tocam na rede: o D1 é imitado com `node:sqlite` e o modelo de IA com respostas fixas, para conferir o caminho inteiro (modelo pede a ferramenta, o Worker calcula, o modelo recebe o número). Precisa de Node 22.5 ou mais novo.

## Estrutura

```
worker/index.mjs      rotas, chatbot e agenda
worker/mcp.mjs        servidor MCP
worker/calculos.mjs   mapa nome → função do motor (calculos-br)
public/               páginas estáticas: portfólio, chat e agenda (PWA)
test/                 testes do MCP, do chatbot e da agenda
mercado-pago-checkout/ venda com Checkout Pro: worker, testes e README próprios
```

Uma dependência (`calculos-br`), nenhuma etapa de build.

## Quer algo parecido?

Eu faço APIs, integrações (inclusive de pagamento), automações e chatbots com escopo fechado, prazo curto e preço fixo: [lia.contasdalia.com.br](https://lia.contasdalia.com.br).

## Licença

MIT. As fontes em `public/fonts/` (Gloock, Onest e JetBrains Mono) seguem a SIL Open Font License.
