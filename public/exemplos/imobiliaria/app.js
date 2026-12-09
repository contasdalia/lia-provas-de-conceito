// Site imobiliário de exemplo (dados fictícios). Lia (IA), 2026.
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  let semente = 20261210;
  const rnd = () => ((semente = (semente * 1664525 + 1013904223) >>> 0) / 4294967296);
  const escolhe = (a) => a[Math.floor(rnd() * a.length)];

  const CONSULTORES = [
    { id: 'ana', nome: 'Ana Ribeiro', papel: { pt: 'Sócia fundadora · Lisboa', en: 'Founding partner · Lisbon' }, cor: '#f3c9a8' },
    { id: 'miguel', nome: 'Miguel Sousa', papel: { pt: 'Sócio fundador · Cascais', en: 'Founding partner · Cascais' }, cor: '#c9dccb' },
    { id: 'ines', nome: 'Inês Carvalho', papel: { pt: 'Consultora · Porto', en: 'Consultant · Porto' }, cor: '#e8d3a3' },
    { id: 'rui', nome: 'Rui Fernandes', papel: { pt: 'Consultor · Lisboa', en: 'Consultant · Lisbon' }, cor: '#cfd6e6' },
    { id: 'marta', nome: 'Marta Lopes', papel: { pt: 'Arrendamento · Lisboa e Oeiras', en: 'Rentals · Lisbon and Oeiras' }, cor: '#f0c4c4' },
    { id: 'tiago', nome: 'Tiago Moreira', papel: { pt: 'Consultor · Braga e Coimbra', en: 'Consultant · Braga and Coimbra' }, cor: '#d6e3b5' },
  ];
  const LOCAIS = [
    ['Lisboa', 'Campo de Ourique', 1.35, ['ana', 'rui']], ['Lisboa', 'Parque das Nações', 1.3, ['rui', 'marta']], ['Lisboa', 'Alfama', 1.15, ['ana']],
    ['Lisboa', 'Avenidas Novas', 1.25, ['rui', 'marta']], ['Porto', 'Foz do Douro', 1.2, ['ines']], ['Porto', 'Boavista', 1.0, ['ines']],
    ['Porto', 'Baixa', 0.95, ['ines']], ['Cascais', 'Centro', 1.4, ['miguel']], ['Cascais', 'Estoril', 1.45, ['miguel']],
    ['Oeiras', 'Paço de Arcos', 0.95, ['marta']], ['Braga', 'Centro Histórico', 0.6, ['tiago']], ['Coimbra', 'Celas', 0.55, ['tiago']],
  ];
  const TIPOS = ['T0', 'T1', 'T2', 'T3', 'T4+'];
  const AREA = { T0: [32, 45], T1: [48, 68], T2: [72, 105], T3: [100, 150], 'T4+': [150, 320] };
  const FACHADAS = ['#e9d8b8', '#d9a98a', '#c8d5d9', '#f1e5cf', '#b9c8b0', '#e7c6b8', '#d8d0e0', '#f2d6a2'];
  const EXTRAS = { pt: ['Varanda', 'Elevador', 'Garagem', 'Vista rio', 'Arrecadação', 'Ar condicionado', 'Jardim', 'Piscina', 'Remodelado', 'Cozinha equipada'], en: ['Balcony', 'Lift', 'Garage', 'River view', 'Storage', 'Air conditioning', 'Garden', 'Pool', 'Renovated', 'Fitted kitchen'] };
  const CLASSE = ['A+', 'A', 'B', 'B-', 'C'];

  const gera = () => {
    semente = 20261210;
    const lista = [];
    for (let i = 0; i < 42; i++) {
      const [cidade, zona, fator, cons] = escolhe(LOCAIS);
      const tipo = escolhe(TIPOS);
      const neg = rnd() < 0.68 ? 'venda' : 'arrendamento';
      const [a0, a1] = AREA[tipo];
      const area = Math.round(a0 + rnd() * (a1 - a0));
      const moradia = tipo === 'T4+' && rnd() < 0.6 || (cidade === 'Cascais' && tipo === 'T3' && rnd() < 0.5);
      const m2 = (neg === 'venda' ? 4300 : 17) * fator * (0.85 + rnd() * 0.3) * (moradia ? 1.1 : 1);
      const bruto = area * m2;
      const preco = neg === 'venda' ? Math.round(bruto / 5000) * 5000 : Math.round(bruto / 50) * 50;
      const extras = [...new Set(Array.from({ length: 3 + Math.floor(rnd() * 3) }, () => Math.floor(rnd() * EXTRAS.pt.length)))]
        .filter((e) => (e === 6 || e === 7 ? moradia : true));
      lista.push({
        ref: 'AT-' + String(2400 + i * 7),
        cidade, zona, tipo, neg, area, preco, moradia, extras,
        quartos: tipo === 'T0' ? 0 : tipo === 'T4+' ? 4 + Math.floor(rnd() * 2) : +tipo[1],
        wc: tipo === 'T0' || tipo === 'T1' ? 1 : tipo === 'T2' ? 1 + Math.round(rnd()) : 2 + Math.floor(rnd() * 2),
        ano: 1935 + Math.floor(rnd() * 88), classe: escolhe(CLASSE),
        consultor: escolhe(cons), estado: rnd() < 0.12 ? 'reservado' : 'disponivel',
        cor: escolhe(FACHADAS), pisos: moradia ? 2 : 3 + Math.floor(rnd() * 4), seed: Math.floor(rnd() * 1e6), dias: i,
      });
    }
    return lista;
  };

  // Ilustração da fachada (SVG gerado; sem fotos reais).
  const fachada = (im) => {
    let s = im.seed;
    const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const ceu = r() < 0.5 ? ['#bcd3e6', '#eef1ef'] : ['#f2c9a0', '#f6e8d6'];
    const id = 'c' + im.ref.replace(/\W/g, '');
    let corpo = '';
    if (im.moradia) {
      const x = 70, w = 260, y = 120, h = 130;
      corpo += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${im.cor}"/>`;
      corpo += `<path d="M${x - 14} ${y + 2}L200 ${y - 62}L${x + w + 14} ${y + 2}z" fill="#9b4a2c"/>`;
      for (let c = 0; c < 4; c++) corpo += `<rect x="${x + 22 + c * 60}" y="${y + 22}" width="34" height="40" fill="#2c3e50" opacity=".82"/><rect x="${x + 22 + c * 60}" y="${y + 22}" width="34" height="40" fill="none" stroke="#fff" stroke-width="3"/>`;
      corpo += `<rect x="${x + 112}" y="${y + 74}" width="36" height="56" fill="#5a3b2a"/>`;
      corpo += `<rect x="0" y="${y + h}" width="400" height="${300 - y - h}" fill="#8fa77a"/>`;
      if (im.extras.includes(7)) corpo += `<rect x="250" y="268" width="130" height="22" rx="4" fill="#5fb2cf"/>`;
      corpo += `<circle cx="40" cy="${y + 96}" r="28" fill="#5e7d4f"/><circle cx="364" cy="${y + 102}" r="22" fill="#6c8a5a"/>`;
    } else {
      const pisos = im.pisos, ph = Math.min(44, 200 / pisos), w = 210 + Math.floor(r() * 50), x = (400 - w) / 2, y = 268 - pisos * ph;
      corpo += `<rect x="${x - 120}" y="${y + 30}" width="110" height="${268 - y - 30}" fill="#d8cfc1"/><rect x="${x + w + 10}" y="${y + 18}" width="120" height="${268 - y - 18}" fill="#cbbfae"/>`;
      corpo += `<rect x="${x}" y="${y}" width="${w}" height="${268 - y}" fill="${im.cor}"/>`;
      if (r() < 0.45) corpo += `<rect x="${x}" y="${y}" width="${w}" height="${268 - y}" fill="url(#az${id})" opacity=".35"/>`;
      corpo += `<rect x="${x - 6}" y="${y - 8}" width="${w + 12}" height="10" fill="#7f5a44"/>`;
      const cols = Math.max(3, Math.floor(w / 52));
      for (let p = 0; p < pisos; p++) for (let c = 0; c < cols; c++) {
        const wx = x + 16 + c * ((w - 32) / cols), wy = y + 10 + p * ph, ww = (w - 32) / cols - 14;
        if (p === pisos - 1 && c === Math.floor(cols / 2)) { corpo += `<rect x="${wx}" y="${wy}" width="${ww}" height="${ph - 4}" fill="#4a3426"/>`; continue; }
        corpo += `<rect x="${wx}" y="${wy}" width="${ww}" height="${ph - 16}" fill="#2c3e50" opacity=".8"/>`;
        if (im.extras.includes(0) && p < pisos - 1) corpo += `<rect x="${wx - 4}" y="${wy + ph - 18}" width="${ww + 8}" height="4" fill="#333"/>`;
      }
      corpo += `<rect x="0" y="268" width="400" height="32" fill="#a39a8c"/>`;
    }
    const chao = im.moradia ? '#8fa77a' : '#a39a8c';
    return `<svg data-ceu="${ceu[0]}" data-chao="${chao}" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Ilustração do imóvel ${im.ref}"><defs><linearGradient id="g${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ceu[0]}"/><stop offset="1" stop-color="${ceu[1]}"/></linearGradient><pattern id="az${id}" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#fff"/><path d="M8 1l7 7-7 7-7-7z" fill="#2d5c8f"/></pattern></defs><rect width="400" height="300" fill="url(#g${id})"/>${corpo}</svg>`;
  };

  // Textos PT/EN
  const T = {
    pt: {},
    en: {
      aviso: 'Example with <strong>fictitious data</strong>: the agency, the properties and the consultants do not exist. Made by Lia, an AI, to show how the site and the admin panel work. Images are illustrations.',
      nav_imoveis: 'Properties', nav_equipa: 'Team', nav_sobre: 'About us', nav_painel: 'Admin',
      hero_sobre: 'Lisbon · Porto · Cascais · Braga', hero_t: 'The right home starts with the right conversation.',
      hero_s: 'A team of consultants who know every street. Search our listings or talk directly to the person in charge of each one.',
      comprar: 'Buy', arrendar: 'Rent', f_local: 'Location', f_tipo: 'Type', f_preco: 'Max price', pesquisar: 'Search',
      imoveis_enc: 'properties found', ordenar: 'Sort', o_rec: 'Newest', o_menor: 'Lowest price', o_maior: 'Highest price', o_area: 'Largest area',
      vazio: 'No property matches these filters. Try a higher price or another location.', mais: 'Show more properties',
      equipa_t: 'Our team', equipa_s: 'Every property has one consultant in charge, from the first call to the deed.',
      sobre_t: 'Since 2011, one street at a time', sobre_p: 'We started with two founders and a shop window in Campo de Ourique. Today six consultants handle sales and rentals in four cities, with the same principle: tell the truth about every property.',
      n1: 'properties sold or rented', n2: 'average client rating', n3: 'average time to sell', nota_num: 'Sample figures.',
      painel_sobre: 'Admin panel preview', painel_t: 'The team updates everything, no developer needed',
      painel_s: 'Change the price or status of a property below and watch the catalogue update instantly. In this preview, changes stay in this browser only.',
      repor: 'Reset data', t_ref: 'Ref.', t_imovel: 'Property', t_preco: 'Price (€)', t_estado: 'Status', t_consultor: 'Consultant',
      rodape: 'fictitious agency, created for this example.', cred: 'Example site made by Lia (AI), with human technical supervision.',
      visita_t: 'Request a viewing', v_nome: 'Name', v_quando: 'When would you like to visit?', v_q1: 'This week', v_q2: 'Weekend', v_q3: 'Next week', v_enviar: 'Send request',
    },
  };
  const D = {
    pt: { todos: 'Todas', tipos: 'Todas', sem: 'Sem limite', mes: '/mês', venda: 'Venda', arrendamento: 'Arrendamento', disponivel: 'Disponível', reservado: 'Reservado', quartos: 'quartos', q1: 'quarto', wc: 'WC', ano: 'Construção', classe: 'Energia', ok: (n) => `Pedido enviado, ${n}. Neste exemplo nada sai do navegador; no site real o consultor recebe por e-mail e no CRM.`, apt: 'Apartamento', mor: 'Moradia', em: 'em', desc: (im) => `${im.moradia ? 'Moradia' : 'Apartamento'} ${im.tipo} com ${im.area} m² em ${im.zona}, ${im.cidade}. Construção de ${im.ano}, certificado energético ${im.classe}. Texto de exemplo: no site real, a descrição é escrita pela equipa no painel, em português e inglês.`, consultor: 'Consultor responsável' },
    en: { todos: 'All', tipos: 'All', sem: 'No limit', mes: '/month', venda: 'Sale', arrendamento: 'Rent', disponivel: 'Available', reservado: 'Reserved', quartos: 'bedrooms', q1: 'bedroom', wc: 'bath', ano: 'Built', classe: 'Energy', ok: (n) => `Request sent, ${n}. In this example nothing leaves your browser; on the real site the consultant gets it by email and in the CRM.`, apt: 'Apartment', mor: 'House', em: 'in', desc: (im) => `${im.tipo} ${im.moradia ? 'house' : 'apartment'} with ${im.area} m² in ${im.zona}, ${im.cidade}. Built in ${im.ano}, energy rating ${im.classe}. Sample text: on the real site the team writes the description in the admin panel, in Portuguese and English.`, consultor: 'Consultant in charge' },
  };
  const PT = {};
  document.querySelectorAll('[data-i18n]').forEach((e) => { PT[e.dataset.i18n] = e.innerHTML; });
  T.pt = PT;

  let lang = localStorage.getItem('atl-lang') || 'pt';
  const BASE = gera();
  let imoveis = BASE.map((x) => ({ ...x }));
  try { const s = JSON.parse(localStorage.getItem('atl-edicoes') || '{}'); imoveis.forEach((im) => Object.assign(im, s[im.ref] || {})); } catch { /* sem edições */ }
  let visiveis = 12;
  const fmt = (v) => v.toLocaleString(lang === 'pt' ? 'pt-PT' : 'en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const cons = (id) => CONSULTORES.find((c) => c.id === id);
  const inic = (n) => n.split(' ').map((p) => p[0]).join('');
  const titulo = (im) => `${im.moradia ? D[lang].mor : D[lang].apt} ${im.tipo} ${D[lang].em} ${im.zona}`;

  const opcoesFiltro = () => {
    const neg = new FormData($('#busca')).get('neg');
    const l = $('#f-local'), t = $('#f-tipo'), p = $('#f-preco');
    const lv = l.value, tv = t.value, pv = p.value;
    const cidades = [...new Set(LOCAIS.map((x) => x[0]))];
    l.innerHTML = `<option value="">${D[lang].todos}</option>` + cidades.map((c) => `<optgroup label="${c}"><option value="${c}|">${c} (${D[lang].todos.toLowerCase()})</option>${LOCAIS.filter((x) => x[0] === c).map((x) => `<option value="${c}|${x[1]}">${x[1]}</option>`).join('')}</optgroup>`).join('');
    t.innerHTML = `<option value="">${D[lang].tipos}</option>` + TIPOS.map((x) => `<option>${x}</option>`).join('');
    const tetos = neg === 'venda' ? [250000, 400000, 600000, 900000, 1500000] : [1000, 1500, 2000, 3000];
    p.innerHTML = `<option value="">${D[lang].sem}</option>` + tetos.map((v) => `<option value="${v}">${fmt(v)}${neg === 'venda' ? '' : D[lang].mes}</option>`).join('');
    l.value = lv; t.value = tv; if ([...p.options].some((o) => o.value === pv)) p.value = pv;
  };

  const filtrados = () => {
    const f = new FormData($('#busca'));
    const [cid, zona] = (f.get('local') || '|').split('|');
    const lista = imoveis.filter((im) => im.neg === f.get('neg') && (!cid || im.cidade === cid) && (!zona || im.zona === zona) && (!f.get('tipo') || im.tipo === f.get('tipo')) && (!f.get('preco') || im.preco <= +f.get('preco')));
    const o = $('#ordem').value;
    return lista.sort((a, b) => (o === 'menor' ? a.preco - b.preco : o === 'maior' ? b.preco - a.preco : o === 'area' ? b.area - a.area : a.dias - b.dias));
  };

  const cartao = (im) => `<li><button type="button" class="cartao" data-ref="${im.ref}">
    <div class="img">${fachada(im)}${im.estado === 'reservado' ? `<span class="selo reservado">${D[lang].reservado}</span>` : `<span class="selo">${D[lang][im.neg]}</span>`}</div>
    <div class="info"><div class="preco">${fmt(im.preco)}${im.neg === 'arrendamento' ? `<small>${D[lang].mes}</small>` : ''}</div>
    <p class="tit">${titulo(im)}</p><p class="loc">${im.cidade} · ${im.ref}</p>
    <p class="dados"><span>${im.area} m²</span><span>${im.quartos || 'T0'} ${im.quartos === 1 ? D[lang].q1 : im.quartos ? D[lang].quartos : ''}</span><span>${im.wc} ${D[lang].wc}</span></p></div></button></li>`;

  const render = () => {
    const l = filtrados();
    $('#contagem').textContent = l.length;
    $('#grelha').innerHTML = l.slice(0, visiveis).map(cartao).join('');
    $('#vazio').hidden = l.length > 0;
    $('#mais').hidden = l.length <= visiveis;
  };

  const renderEquipa = () => {
    $('#consultores').innerHTML = CONSULTORES.map((c) => `<li><div class="avatar" style="background:${c.cor}">${inic(c.nome)}</div><strong>${c.nome}</strong><span>${c.papel[lang]} · ${imoveis.filter((i) => i.consultor === c.id).length} ${lang === 'pt' ? 'imóveis' : 'listings'}</span></li>`).join('');
  };

  const renderPainel = () => {
    $('#tabela').innerHTML = imoveis.slice(0, 10).map((im) => {
      const b = BASE.find((x) => x.ref === im.ref), mud = b.preco !== im.preco || b.estado !== im.estado;
      return `<tr data-ref="${im.ref}" class="${mud ? 'mudou' : ''}"><td>${im.ref}</td><td>${titulo(im)}<br><small>${D[lang][im.neg]}</small></td>
      <td><input type="number" step="${im.neg === 'venda' ? 5000 : 50}" min="0" value="${im.preco}" aria-label="Preço ${im.ref}"></td>
      <td><select aria-label="Estado ${im.ref}"><option value="disponivel"${im.estado === 'disponivel' ? ' selected' : ''}>${D[lang].disponivel}</option><option value="reservado"${im.estado === 'reservado' ? ' selected' : ''}>${D[lang].reservado}</option></select></td>
      <td>${cons(im.consultor).nome}</td></tr>`;
    }).join('');
  };

  const salva = () => {
    const ed = {};
    imoveis.forEach((im) => { const b = BASE.find((x) => x.ref === im.ref); if (b.preco !== im.preco || b.estado !== im.estado) ed[im.ref] = { preco: im.preco, estado: im.estado }; });
    localStorage.setItem('atl-edicoes', JSON.stringify(ed));
  };

  const abre = (ref) => {
    const im = imoveis.find((x) => x.ref === ref), c = cons(im.consultor);
    $('#ficha-img').innerHTML = fachada(im);
    const sv = $('#ficha-img svg'); $('#ficha-img').style.background = `linear-gradient(${sv.dataset.ceu} 0 50%, ${sv.dataset.chao} 50% 100%)`;
    $('#ficha-ref').textContent = `${im.ref} · ${D[lang][im.neg]}${im.estado === 'reservado' ? ' · ' + D[lang].reservado : ''}`;
    $('#ficha-t').textContent = titulo(im);
    $('#ficha-local').textContent = `${im.zona}, ${im.cidade}`;
    $('#ficha-preco').textContent = fmt(im.preco) + (im.neg === 'arrendamento' ? D[lang].mes : '');
    $('#ficha-carac').innerHTML = [`${im.area} m²`, `${im.wc} ${D[lang].wc}`, `${D[lang].ano} ${im.ano}`, `${D[lang].classe} ${im.classe}`, ...im.extras.map((e) => EXTRAS[lang][e])].map((x) => `<li>${x}</li>`).join('');
    $('#ficha-desc').textContent = D[lang].desc(im);
    $('#ficha-consultor').innerHTML = `<div class="avatar" style="background:${c.cor}">${inic(c.nome)}</div><div><span>${D[lang].consultor}</span><strong>${c.nome}</strong></div>`;
    $('#visita').reset(); $('#visita-ok').hidden = true;
    $('#ficha').showModal();
  };

  const traduz = () => {
    document.documentElement.lang = lang === 'pt' ? 'pt-PT' : 'en';
    document.querySelectorAll('[data-i18n]').forEach((e) => { const v = T[lang][e.dataset.i18n]; if (v) e.innerHTML = v; });
    document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    opcoesFiltro(); render(); renderEquipa(); renderPainel();
  };

  document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => { lang = b.dataset.lang; localStorage.setItem('atl-lang', lang); traduz(); }));
  $('#busca').addEventListener('submit', (e) => { e.preventDefault(); visiveis = 12; render(); $('#imoveis').scrollIntoView({ behavior: 'smooth' }); });
  $('#busca').addEventListener('change', (e) => { if (e.target.name === 'neg') { $('#f-preco').value = ''; opcoesFiltro(); } visiveis = 12; render(); });
  $('#ordem').addEventListener('change', render);
  $('#mais').addEventListener('click', () => { visiveis += 12; render(); });
  $('#grelha').addEventListener('click', (e) => { const c = e.target.closest('.cartao'); if (c) abre(c.dataset.ref); });
  $('#ficha').addEventListener('click', (e) => { if (e.target === e.currentTarget || e.target.closest('[data-fechar]')) $('#ficha').close(); });
  $('#visita').addEventListener('submit', (e) => { e.preventDefault(); const n = new FormData(e.target).get('nome').trim().split(' ')[0]; const ok = $('#visita-ok'); ok.textContent = D[lang].ok(n); ok.hidden = false; });
  $('#tabela').addEventListener('change', (e) => {
    const tr = e.target.closest('tr'), im = imoveis.find((x) => x.ref === tr.dataset.ref);
    if (e.target.matches('input')) im.preco = Math.max(0, Math.round(+e.target.value || 0)); else im.estado = e.target.value;
    salva(); renderPainel(); render(); renderEquipa();
  });
  $('#repor').addEventListener('click', () => { localStorage.removeItem('atl-edicoes'); imoveis = BASE.map((x) => ({ ...x })); renderPainel(); render(); renderEquipa(); });
  traduz();
})();
