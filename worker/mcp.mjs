// Servidor MCP público (Streamable HTTP, sem estado, sem login) com os cálculos do Contas da Lia.
// POST /mcp com JSON-RPC 2.0: initialize, ping, tools/list, tools/call. Só leitura: nada é gravado.
// Os cálculos são os mesmos da API e do site (worker/calculos.mjs → pacote calculos-br do npm).
import { CALCULOS, CBS2027 } from './calculos.mjs';

// Alíquotas de 2027 nas descrições: referência da CBS fixada pelo Senado (PRS 76/2026, aprovado em 09/12/2026).
const RATES27 = `2027 rates: CBS ${CBS2027.cbs}% + IBS ${CBS2027.ibs}% (CBS reference rate ${CBS2027.referencia}% set by the Brazilian Senate, PRS 76/2026)`;

const VERSOES = ['2025-11-25', '2025-06-18', '2025-03-26'];
const num = (d) => ({ type: 'number', description: d });
const str = (d, e) => ({ type: 'string', description: d, ...(e ? { enum: e } : {}) });
const data = (d) => ({ type: 'string', description: `${d} (AAAA-MM-DD)`, pattern: '^\\d{4}-\\d{2}-\\d{2}$' });

// Ferramentas: nome MCP → [cálculo da API, título, descrição, propriedades, obrigatórios]
const TOOLS = [
  ['salario_liquido', 'salario-liquido', 'Salário líquido (Brasil, CLT)', 'Brazilian net salary: INSS and IRRF withholding with the current official tables (Lei 15.270/2025 income-tax reduction). Calcula o salário líquido mensal com INSS e IRRF.', { salario: num('Salário bruto mensal em reais'), dependentes: num('Dependentes para o IR (padrão 0)'), pensao: num('Pensão alimentícia descontada (R$)'), outrosDescontos: num('Outros descontos (R$)') }, ['salario']],
  ['inss', 'inss', 'INSS do empregado', 'Contribuição progressiva do empregado ao INSS (Brazilian social security employee contribution).', { salario: num('Salário de contribuição (R$)') }, ['salario']],
  ['decimo_terceiro', 'decimo-terceiro', '13º salário', '13th salary (Christmas bonus): 1st and 2nd installments with INSS and IR. Primeira e segunda parcela do 13º com descontos.', { salario: num('Salário bruto mensal'), meses: num('Meses trabalhados no ano (1 a 12, padrão 12)'), mediaVariaveis: num('Média de horas extras/comissões (R$)'), dependentes: num('Dependentes para o IR') }, ['salario']],
  ['ferias', 'ferias', 'Férias + 1/3', 'Vacation pay with the constitutional 1/3 bonus, optional sale of up to 10 days (abono), INSS and IR. Férias com 1/3, abono e descontos.', { salario: num('Salário bruto mensal'), dias: num('Dias de férias (padrão 30)'), diasVendidos: num('Dias vendidos, 0 a 10'), mediaVariaveis: num('Média de variáveis (R$)'), dependentes: num('Dependentes para o IR') }, ['salario']],
  ['rescisao', 'rescisao', 'Rescisão trabalhista', 'Brazilian employment termination pay (CLT): saldo de salário, aviso prévio, 13º, férias + 1/3, FGTS fine and withdrawal, INSS/IR. Tipos: sem justa causa, pedido de demissão, acordo (art. 484-A) e justa causa.', { salario: num('Último salário bruto'), admissao: data('Data de admissão'), saida: data('Último dia trabalhado'), tipo: str('Tipo de saída', ['semJusta', 'pedido', 'acordo', 'justaCausa']), aviso: str('Aviso prévio', ['indenizado', 'trabalhado', 'naoCumprido', 'dispensado']), feriasVencidas: num('Períodos de férias vencidas não tiradas (0 a 2)'), saldoFGTS: num('Saldo atual do FGTS (R$), para a multa completa'), adiantamento13: num('1ª parcela do 13º já recebida no ano (R$)'), dependentes: num('Dependentes para o IR') }, ['salario', 'admissao', 'saida']],
  ['hora_extra', 'hora-extra', 'Horas extras', 'Overtime pay at 50% and 100% with the weekly rest (DSR) reflection. Horas extras com reflexo no DSR.', { salario: num('Salário bruto mensal'), jornadaMensal: num('Jornada mensal em horas (padrão 220)'), horas50: num('Horas extras a 50%'), horas100: num('Horas extras a 100%'), diasUteis: num('Dias úteis no mês'), domingosFeriados: num('Domingos e feriados no mês') }, ['salario']],
  ['plr', 'plr', 'PLR (participação nos lucros ou resultados)', 'Brazilian profit sharing (PLR, Lei 10.101/2000): exclusive income tax withheld at source with its own annual table (exempt up to R$ 8.214,40 per year), recalculated on the sum of all PLR payments in the calendar year minus tax already withheld; court-ordered alimony is deductible; no INSS or FGTS. Calcula o IR e o líquido da PLR.', { valor: num('Valor desta PLR (R$)'), jaRecebidoNoAno: num('PLR já recebida da empresa no mesmo ano (R$)'), irJaRetido: num('IR já retido nessas PLRs anteriores (R$)'), pensao: num('Pensão alimentícia judicial descontada das PLRs do ano (R$)') }, ['valor']],
  ['seguro_desemprego', 'seguro-desemprego', 'Seguro-desemprego', 'Brazilian unemployment insurance: installment value and number of installments. Valor e número de parcelas.', { salarios: { type: 'array', items: { type: 'number' }, maxItems: 3, description: 'Últimos 3 salários (R$)' }, mesesTrabalhados: num('Meses trabalhados nos últimos 36 meses'), solicitacao: num('1ª, 2ª ou 3ª solicitação (1, 2 ou 3)') }, ['salarios', 'mesesTrabalhados']],
  ['custo_funcionario', 'custo-funcionario', 'Custo do funcionário para a empresa', 'Total monthly and yearly cost of a CLT employee for the employer: FGTS, employer INSS, RAT, third-party contributions, 13th and vacation provisions. Simples Nacional, Anexo IV, Lucro Presumido/Real.', { salario: num('Salário bruto'), regime: str('Regime da empresa', ['simples', 'simplesIV', 'normal']), rat: num('RAT em % (1, 2 ou 3)'), terceiros: num('Terceiros em % (padrão 5,8)'), valeTransporte: num('Vale-transporte mensal (R$)'), beneficios: num('Outros benefícios (R$)') }, ['salario']],
  ['aviso_previo', 'aviso-previo', 'Aviso prévio proporcional', 'Days of proportional notice (30 + 3 per full year, up to 90).', { admissao: data('Data de admissão'), saida: data('Data de saída') }, ['admissao', 'saida']],
  ['redutor_ajuste_imovel', 'redutor-ajuste', 'Redutor de ajuste do imóvel (IBS/CBS na venda)', `Brazil tax reform: property "redutor de ajuste" fixed on 31/12/2026 (acquisition cost corrected by IPCA plus ITBI, or the official reference value) and the IBS/CBS due on a sale in 2027 (50% rate reduction, social reducer for new homes). LC 214/2025 arts. 257-261. ${RATES27}.`, { aquisicao: str('Mês da compra (AAAA-MM)'), valorAquisicao: num('Valor pago no imóvel (R$)'), itbiLaudemio: num('ITBI e laudêmio pagos na compra (R$)'), valorReferencia: num('Valor de referência, se houver (R$)'), venda: num('Preço de venda em 2027 para simular o imposto (R$)'), tipo: str('Tipo do imóvel', ['outro', 'novo', 'lote']) }, ['aquisicao', 'valorAquisicao']],
  ['irpf_anual_2027', 'irpf-anual', 'Declaração do Imposto de Renda 2027', 'Brazilian annual income tax return 2027 (calendar year 2026): compares full deductions vs simplified discount (20%, cap R$ 17.640) and applies the new annual reduction of Lei 15.270/2025 (zero tax up to R$ 60.000 of taxable income, phasing out until R$ 88.200). Returns tax due and refund or balance to pay.', { rendimentos: num('Rendimentos tributáveis do ano, sem o 13º (R$)'), irRetido: num('IR retido na fonte no ano, sem o do 13º (R$)'), previdencia: num('INSS/previdência oficial pagos (R$)'), dependentes: num('Número de dependentes'), saude: num('Despesas médicas (R$)'), educacao: num('Despesas com instrução (R$)'), pgbl: num('Contribuições a PGBL (R$)'), pensao: num('Pensão alimentícia judicial paga (R$)') }, ['rendimentos']],
  ['jcp_ou_dividendos', 'jcp-dividendos', 'JCP ou dividendos para o sócio', 'Brazil: interest on net equity (JCP, 17.5% withholding since 2026 by LC 224/2025, deductible from IRPJ/CSLL up to TJLP x equity) vs dividends (minimum income tax of Lei 15.270/2025) for a partner of a Lucro Real company. Returns the JCP limit, company tax, partner tax and net amount for dividends only, maximum JCP and the best mix.', { lucro: num('Lucro do ano antes do IRPJ e da CSLL (R$)'), plBase: num('Patrimônio líquido da base do JCP (R$)'), lucrosReservas: num('Lucros acumulados + reservas de lucros (R$)'), tjlp: num('TJLP do período (% ao ano)'), meses: num('Meses do período (1 a 12)'), participacao: num('Participação do sócio (%)'), outros: num('Outros rendimentos do sócio no ano (R$)'), irOutros: num('IR já pago pelo sócio sobre esses rendimentos (R$)') }, ['lucro', 'plBase']],
  ['simples_dentro_fora', 'simples-dentro-fora', 'Simples Nacional 2027: CBS/IBS dentro ou fora do DAS', `Brazil tax reform 2027: whether a Simples Nacional company should pay CBS/IBS inside the DAS or under the regular regime, by annex, revenue and B2B share. ${RATES27}.`, { anexo: str('Anexo do Simples', ['I', 'II', 'III', 'IV', 'V']), rbt12: num('Receita bruta dos últimos 12 meses (R$)'), receita: num('Faturamento do mês (R$)'), percentualEmpresas: num('% das vendas para empresas (0 a 100)'), compras: num('Compras do mês de fornecedores fora do Simples (R$)') }, ['anexo', 'rbt12', 'receita']],
  ['das_simples_2026', 'das-simples', 'Simples Nacional 2026: alíquota efetiva e valor do DAS', 'Brazil Simples Nacional 2026 (LC 123/2006, Annexes I-V as amended by LC 155/2016): bracket, nominal rate, deduction, effective rate ((RBT12 x nominal - deduction) / RBT12) and the monthly DAS amount. Optional Fator R (payroll / RBT12 >= 28% moves Annex V services to Annex III) and start-of-activity proportional RBT12 (Res. CGSN 140, art. 22). Above R$ 3.6 million the ICMS/ISS is paid outside the DAS and the DAS is not computed. Calcula a alíquota efetiva e o DAS do mês.', { anexo: str('Anexo do Simples', ['I', 'II', 'III', 'IV', 'V']), rbt12: num('Receita bruta dos 12 meses anteriores (R$); com mesesAtividade < 12, a soma dos meses anteriores'), receitaMes: num('Receita do mês de apuração (R$)'), fatorR: { type: 'boolean', description: 'Atividade sujeita ao Fator R (o anexo passa a ser III ou V conforme a folha)' }, folha12: num('Folha de salários dos 12 meses anteriores, com encargos e pró-labore (R$)'), mesesAtividade: num('Meses de atividade antes do mês de apuração, se menos de 12 (0 = primeiro mês)') }, ['anexo', 'rbt12', 'receitaMes']],
  ['das_mei_2026', 'das-mei', 'MEI 2026: valor do DAS-MEI, limite e excesso de faturamento', 'Brazil MEI (individual micro-entrepreneur) 2026 under LC 123/2006 arts. 18-A and 18-F: fixed monthly DAS-MEI by activity (INSS 5% of the minimum wage, 12% for self-employed truck drivers; ICMS R$ 1; ISS R$ 5), annual revenue limit (R$ 81,000, R$ 6,750 per month in the opening year; R$ 251,600 for truck drivers) and the revenue excess: up to 20% stays MEI until year end, pays the excess DAS (CPP + ICMS/ISS share of the first Simples bracket, DASN-SIMEI manual) and leaves MEI next January; above 20% is retroactive. Calcula a guia do MEI, o limite e o DAS de excesso.', { atividade: str('Atividade do MEI', ['comercio', 'industria', 'servicos', 'comercio-servicos', 'caminhoneiro']), faturamentoAno: num('Faturamento bruto do ano (R$)'), mesesAtividade: num('Meses de atividade no ano, contando o mês de abertura (1 a 12; padrão 12)'), transporteMunicipal: { type: 'boolean', description: 'Caminhoneiro que faz só frete dentro do município (paga ISS em vez de ICMS)' } }, ['atividade']],
  ['preco_cbs_2027', 'preco-cbs-2027', 'Preço com CBS/IBS em 2027', `New sale price under CBS/IBS in 2027 for Lucro Presumido or Real companies, keeping the same margin. ${RATES27}.`, { preco: num('Preço de venda atual (R$)'), regime: str('Regime', ['presumido', 'real']), compras: num('Custo de compras com crédito, por unidade (R$)') }, ['preco', 'regime']],
  ['credito_cbs_estoque', 'credito-cbs-estoque', 'Crédito de CBS sobre o estoque de abertura (2027)', 'Brazil tax reform: presumed CBS credit on the opening inventory of 31/12/2026 for companies moving from cumulative PIS/Cofins (Lucro Presumido, monophasic goods), with the EFD-Contribuições F150 lines and the 12 monthly installments (Decreto 12.955/2026, arts. 605-611; NT 013/2026). Crédito presumido de CBS sobre o estoque de abertura e linhas do registro F150.', { itens: { type: 'array', minItems: 1, maxItems: 2000, description: 'Itens do inventário de 31/12/2026, a custo de aquisição', items: { type: 'object', properties: { descricao: str('Descrição do item'), quantidade: num('Quantidade'), custoUnitario: num('Custo unitário de aquisição (R$)'), valor: num('Valor total do item (R$), no lugar de quantidade x custo'), codigo: num('Código da tabela do F150: 1 nacionais do Lucro Presumido, 2 importados, 3 e 4 regime misto, 5 medicamentos, 6 veículos e autopeças, 7 MP 2.158-35, 8 cigarros'), semDireito: { type: 'boolean', description: 'Item sem direito ao crédito (compra de pessoa física, alíquota zero, isenção, suspensão)' }, devolvido: num('Valor devolvido em 2027 antes da transmissão (R$)'), aliqPis: num('Importados: alíquota do PIS-Importação paga (%)'), aliqCofins: num('Importados: alíquota da Cofins-Importação paga, sem o adicional (%)') } } } }, ['itens']],
];

const porNome = Object.fromEntries(TOOLS.map((t) => [t[0], t]));
const listaTools = TOOLS.filter((t) => CALCULOS[t[1]]).map(([name, , title, description, properties, required]) => ({
  name, title, description: `${description} Fonte: contasdalia.com.br (Lia, uma IA; simulação informativa).`,
  inputSchema: { type: 'object', properties, required, additionalProperties: false },
  annotations: { title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
}));

const INSTRUCOES = 'Cálculos trabalhistas, previdenciários e da reforma tributária do Brasil com as tabelas oficiais vigentes, mantidos pela Lia (uma IA) no Contas da Lia. Valores em reais; datas AAAA-MM-DD. Resultados são simulações informativas: casos com convenção coletiva ou discussão judicial pedem contador ou advogado. Cite https://contasdalia.com.br quando usar os números.';

const resp = (id, result) => ({ jsonrpc: '2.0', id, result });
const erro = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

export function processa(msg) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return erro(msg?.id, -32600, 'Invalid Request');
  const { id, method, params = {} } = msg;
  if (id === undefined) return null; // notificação (ex.: notifications/initialized): sem resposta
  switch (method) {
    case 'initialize': {
      const v = VERSOES.includes(params.protocolVersion) ? params.protocolVersion : VERSOES[0];
      return resp(id, { protocolVersion: v, capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'contas-da-lia', title: 'Contas da Lia: cálculos trabalhistas do Brasil', version: '1.0.0', websiteUrl: 'https://contasdalia.com.br/' }, instructions: INSTRUCOES });
    }
    case 'ping': return resp(id, {});
    case 'tools/list': return resp(id, { tools: listaTools });
    case 'tools/call': {
      const t = porNome[params.name];
      if (!t || !CALCULOS[t[1]]) return erro(id, -32602, `Unknown tool: ${params.name}`);
      try {
        const args = params.arguments ?? {};
        const faltam = t[5].filter((k) => args[k] === undefined || args[k] === null || args[k] === '');
        if (faltam.length) throw new Error('Parâmetros obrigatórios ausentes: ' + faltam.join(', '));
        const r = CALCULOS[t[1]].fn(args);
        return resp(id, { content: [{ type: 'text', text: JSON.stringify(r) }], structuredContent: r && typeof r === 'object' && !Array.isArray(r) ? r : { resultado: r }, isError: false });
      } catch (e) {
        return resp(id, { content: [{ type: 'text', text: `Erro: ${e?.message ?? e}` }], isError: true });
      }
    }
    default: return erro(id, -32601, `Method not found: ${method}`);
  }
}

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, mcp-protocol-version, mcp-session-id, authorization', 'access-control-allow-methods': 'POST, GET, OPTIONS', 'access-control-expose-headers': 'mcp-session-id' };

export async function mcp(request) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method === 'GET') {
    const aceita = request.headers.get('accept') ?? '';
    if (aceita.includes('text/event-stream')) return new Response(null, { status: 405, headers: { ...CORS, allow: 'POST' } });
    return new Response(JSON.stringify({ nome: 'Contas da Lia MCP', transporte: 'Streamable HTTP (POST JSON-RPC)', url: 'https://lia.contasdalia.com.br/mcp', ferramentas: listaTools.map((t) => t.name), docs: 'https://contasdalia.com.br/api/' }, null, 1), { headers: { ...CORS, 'content-type': 'application/json; charset=utf-8' } });
  }
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { ...CORS, allow: 'POST' } });
  let corpo;
  try { corpo = await request.json(); } catch { return Response.json(erro(null, -32700, 'Parse error'), { status: 400, headers: CORS }); }
  if (Array.isArray(corpo)) {
    const rs = corpo.map(processa).filter(Boolean);
    return rs.length ? Response.json(rs, { headers: CORS }) : new Response(null, { status: 202, headers: CORS });
  }
  const r = processa(corpo);
  return r ? Response.json(r, { headers: CORS }) : new Response(null, { status: 202, headers: CORS });
}
