#!/usr/bin/env node
/**
 * Gerador do site High Voltage Custom Shop.
 *
 * Lê data/produtos.json (peças cadastradas pela interface /admin) e atualiza:
 *   - produto/<slug>.html        ficha de cada peça ativa
 *   - catalogo.html              cards, filtros com contagens, contador e meta descrições
 *   - index.html                 contadores da home (peças, guitarras, cases)
 *   - data/gerados.json          lista do que foi gerado (para limpar peças removidas)
 *
 * As 32 peças originais continuam sendo HTML estático e não são tocadas:
 * só entram nas contagens. Rodar de novo sem mudanças não altera nenhum arquivo.
 * Sem dependências: Node 18 ou mais novo.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const WHATSAPP = '5511994735899';
const PIX = 0.12;
const PARCELAS = 10;
const PARCELA_MINIMA = 50;
const nParcelas = (preco) => Math.max(1, Math.min(PARCELAS, Math.floor(preco / PARCELA_MINIMA)));
const CATEGORIAS = [
  ['guitarras', 'Guitarras'],
  ['amplificadores', 'Amplificadores'],
  ['pedais', 'Pedais'],
  ['acessorios', 'Acessórios'],
];
const FAIXAS = [
  ['ate5', 'Até R$ 5 mil'],
  ['5a20', 'R$ 5 mil a 20 mil'],
  ['20a50', 'R$ 20 mil a 50 mil'],
  ['50mais', 'Acima de R$ 50 mil'],
];
const ICONE_ZAP =
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.8 2.3.9 2.5c.1.2 1.6 2.5 4 3.5 1.5.6 2 .7 2.8.6.4-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.1Z"/></svg>';

/* ---------- utilitários ---------- */
export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const desesc = (s) => String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
export const slugify = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export function reais(n) {
  const v = Math.round(n * 100) / 100;
  return 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
}
const temPreco = (p) => Number(p?.preco) > 0;
const faixaDe = (p) => (!(p > 0) ? '' : p < 5000 ? 'ate5' : p < 20000 ? '5a20' : p < 50000 ? '20a50' : '50mais');
const decadaDe = (ano) => (ano ? String(Math.floor(Number(ano) / 10) * 10) : '');
const rotuloDecada = (d) => (Number(d) >= 2000 ? `Anos ${String(d).slice(2)} (${d})` : `Anos ${String(d).slice(2)}`);
const ler = (f) => fs.readFileSync(f, 'utf8');
const gravar = (f, txt) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  if (fs.existsSync(f) && ler(f) === txt) return false;
  fs.writeFileSync(f, txt);
  return true;
};
const recorta = (s, n) => (s.length > n ? s.slice(0, n).trimEnd() + '…' : s);

/* ---------- card do catálogo ---------- */
function itensRaioX(p) {
  if (p.card?.raioX) return p.card.raioX;
  const specs = {};
  for (const g of p.specs || []) for (const it of g.itens || []) if (it.v) specs[`${g.grupo}|${it.k}`] = it.v;
  const out = [];
  if (p.categoria === 'guitarras') {
    const m = [
      ['corpo', specs['Corpo|Madeira do corpo']],
      ['braço', specs['Braço|Madeira do braço']],
      ['Escala', specs['Braço|Escala']],
      ['Captadores', specs['Eletrônica|Captadores']],
    ];
    for (const [k, v] of m) if (v) out.push([k, v]);
  }
  if (!out.length) {
    for (const it of p.geral || []) if (it.v) out.push([it.k, it.v]);
    for (const g of p.specs || []) for (const it of g.itens || []) if (it.v) out.push([it.k, it.v]);
  }
  return out.slice(0, 4);
}

function subCard(p) {
  if (p.card?.sub != null) return p.card.sub;
  const fim = [p.ano, p.origem].filter(Boolean).join(' · ');
  return [p.sub, fim].filter(Boolean).join(' — ');
}

function cardLi(p, pos) {
  const preco = Number(p.preco);
  const raio = itensRaioX(p).map(([k, v], i) => `<span style="--i:${i}"><b>${esc(k)}</b>${esc(p.card?.raioX ? v : recorta(v, 32))}</span>`).join('');
  const tag = p.card && 'tag' in p.card ? p.card.tag : (p.linhas || [])[0];
  const busca = p.card?.busca ?? `${p.nomeCompleto} ${p.sub || ''} ${p.marca} ${p.ano || ''}`.toLowerCase().replace(/\s+$/, '') + ' ';
  const foto = p.fotos[0];
  return (
    `<li><a class="card" href="produto/${p.slug}.html" data-cat="${p.categoria}" data-marca="${esc(p.marca)}" data-faixa="${faixaDe(preco)}" data-decada="${decadaDe(p.ano)}" data-origem="${esc(p.origem || '')}" data-linhas="${esc((p.linhas || []).join('|'))}" data-preco="${preco}" data-ano="${p.ano || ''}" data-pos="${p.card?.pos ?? pos}" data-busca="${esc(busca)}">\n` +
    `  <div class="card__foto"><img src="img/mini/${foto.m}" alt="${esc(p.nomeCompleto)}" loading="lazy" decoding="async">\n` +
    `    <span class="card__raiox" aria-hidden="true"><span class="card__grade"></span><span class="card__scan"></span><span class="card__specs">${raio}</span>${p.ano && p.card?.semAno !== true ? `<span class="card__ano">${esc(p.ano)}</span>` : ''}</span>\n` +
    (tag ? `    <span class="card__tag">${esc(tag)}</span>` : '    ') + `<span class="card__on" aria-hidden="true">ON</span>\n` +
    `    <span class="card__ver" aria-hidden="true">Ver ficha técnica →</span></div>\n` +
    `  <div class="card__corpo">\n` +
    `    <span class="card__marca">${esc(p.marca)}</span>\n` +
    `    <span class="card__nome">${esc(p.modelo)}</span>\n` +
    `    <span class="card__sub">${esc(subCard(p))}</span>\n` +
    (preco > 0
      ? `    <span class="card__preco"><strong>${reais(preco)}</strong><span>${reais(preco * (1 - PIX))} no Pix</span></span>\n`
      : `    <span class="card__preco"><strong>Preço sob consulta</strong><span>Fale com a loja</span></span>\n`) +
    `  </div>\n</a></li>`
  );
}

function dadosDoLi(li) {
  const a = li.match(/<a class="card" href="([^"]+)"([^>]*)>/);
  const d = {};
  for (const m of a[2].matchAll(/data-([\w-]+)="([^"]*)"/g)) d[m[1]] = desesc(m[2]);
  d.href = a[1];
  return d;
}

/* ---------- filtros ---------- */
function contar(lista) {
  const c = new Map();
  for (const v of lista) if (v) c.set(v, (c.get(v) || 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
}
function fieldset(legenda, nome, itens) {
  const labels = itens.map(([valor, rotulo, n]) => `<label><input type="checkbox" name="${nome}" value="${esc(valor)}"> ${esc(rotulo)} <small>${n}</small></label>`).join('');
  return `<fieldset><legend>${legenda}</legend>${labels}</fieldset>`;
}
function montaFiltros(dados) {
  const n = (k, v) => dados.filter((d) => d[k] === v).length;
  const cat = CATEGORIAS.map(([v, r]) => [v, r, n('cat', v)]);
  const marca = contar(dados.map((d) => d.marca)).map(([v, c]) => [v, v, c]);
  const linha = contar(dados.flatMap((d) => (d.linhas ? d.linhas.split('|') : []))).map(([v, c]) => [v, v, c]);
  const faixa = FAIXAS.map(([v, r]) => [v, r, n('faixa', v)]);
  const decada = [...new Set(dados.map((d) => d.decada).filter(Boolean))].sort().map((v) => [v, rotuloDecada(v), n('decada', v)]);
  const origem = contar(dados.map((d) => d.origem)).map(([v, c]) => [v, v, c]);
  return {
    Categoria: fieldset('Categoria', 'cat', cat),
    Marca: fieldset('Marca', 'marca', marca),
    Linha: fieldset('Linha', 'linha', linha),
    Preço: fieldset('Preço', 'faixa', faixa),
    Década: fieldset('Década', 'decada', decada),
    Origem: fieldset('Origem', 'origem', origem),
  };
}

/* ---------- ficha do produto ---------- */
const NAV = [['guitarras', 'Guitarras'], ['amplificadores', 'Amplificadores'], ['pedais', 'Pedais'], ['acessorios', 'Acessórios']];

function linhaFicha(k, v, fab) {
  return `<tr><th scope="row">${esc(k)}</th><td${fab ? ' class="fab"' : ''}>${esc(v)}</td></tr>`;
}
function tabela(nome, linhas) {
  return `<table class="ficha"><caption>${esc(nome)}</caption><tbody>${linhas.join('')}</tbody></table>`;
}
function fichaTabelas(p) {
  const geral = [linhaFicha('Marca', p.marca), linhaFicha('Modelo', p.modeloFicha ?? p.modelo)];
  if (p.geralCompleto) {
    for (const it of p.geral || []) if (it.v) geral.push(linhaFicha(it.k, it.v, it.fab));
  } else {
  if (p.ano) geral.push(linhaFicha('Ano', p.ano));
  if (p.origem) geral.push(linhaFicha('Origem', p.origem));
  if (p.acabamento) geral.push(linhaFicha(p.acabamentoRotulo || 'Acabamento', p.acabamento));
  for (const it of p.geral || []) if (it.v) geral.push(linhaFicha(it.k, it.v, it.fab));
  }
  const out = [tabela('Geral', geral)];
  let extras = 0;
  for (const g of p.specs || []) {
    const ls = (g.itens || []).filter((i) => i.v && i.k).map((i) => linhaFicha(i.k, i.v, i.fab));
    if (ls.length) { out.push(tabela(g.grupo, ls)); extras += ls.length; }
  }
  return { html: out.join('\n      '), extras };
}
function paragrafos(txt) {
  return String(txt).split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean).map((s) => `<p>${esc(s).replace(/\n/g, '<br>')}</p>`).join('');
}
function relacionados(p, todos) {
  // as peças da mesma categoria mais próximas em preço (empate: ordem do catálogo)
  const outros = todos
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => c.d.cat === p.categoria && c.d.href !== `produto/${p.slug}.html`)
    .sort((a, b) => Math.abs(a.c.d.preco - p.preco) - Math.abs(b.c.d.preco - p.preco) || a.i - b.i)
    .slice(0, 4)
    .map(({ c }) => c);
  if (!outros.length) return '';
  const lis = outros.map((c) => {
    let h = c.li.replace(/^<li>/, '').replace(/<\/li>$/, '');
    h = h.replace(/<a class="card" href="([^"]+)"[^>]*>/, (_, href) => `<a class="card" href="../${href}" >`).replace(/src="img\//g, 'src="../img/');
    return `<li>${h}</li>`;
  });
  return `<section class="relacionados" aria-labelledby="t-rel"><h2 id="t-rel">Também na parede</h2><ul class="grade">${lis.join('')}</ul></section>`;
}

export function paginaProduto(p, todos, partes) {
  const preco = Number(p.preco);
  const pix = preco * (1 - PIX);
  const catRot = Object.fromEntries(NAV)[p.categoria];
  const marcaUrl = encodeURIComponent(p.marca);
  const imgs = p.fotos.map((f) => `../img/prod/${f.p}`);
  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.nomeCompleto,
    brand: { '@type': 'Brand', name: p.marca },
    image: imgs,
    description: p.seo?.jsonld ?? p.nomeCompleto,
    offers: {
      '@type': 'Offer', priceCurrency: 'BRL', ...(preco > 0 ? { price: preco } : {}), availability: 'https://schema.org/InStock',
      ...(p.lojaUrl ? { url: p.lojaUrl } : {}),
      seller: { '@type': 'Organization', name: 'High Voltage Custom Shop' },
    },
  };
  const meta = p.seo?.meta ?? (preco > 0 ? `${p.nomeCompleto}. ${reais(preco)} ou ${reais(pix)} no Pix. Ficha técnica completa, fotos reais e procedência.` : `${p.nomeCompleto}. Preço sob consulta. Ficha técnica completa, fotos reais e procedência.`);
  const titulo = `${p.nomeCompleto} — High Voltage Custom Shop`;
  const zapTxt = `Olá, High Voltage! Tenho interesse em: ${p.nomeCompleto}${preco > 0 ? ` (${reais(preco)})` : ''}.` + (p.lojaUrl ? ` ${p.lojaUrl}` : '');
  const zap = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(zapTxt)}`;
  const chips = [];
  if (p.ano) chips.push(`<li${(p.anoVerm ?? (p.linhas || []).includes('Vintage')) ? ' class="verm"' : ''}>${esc(p.ano)}</li>`);
  if (p.origem) chips.push(`<li>Origem: ${esc(p.origem)}</li>`);
  for (const l of p.linhas || []) chips.push(`<li>${esc(l)}</li>`);
  const miniaturas = p.fotos.map((f, i) => `<button type="button" data-src="../img/prod/${f.p}" data-alt="${esc(p.nomeCompleto)} — foto ${i + 1}" aria-label="Ver foto ${i + 1}"${i === 0 ? ' aria-current="true"' : ''}><img src="../img/mini/${f.m}" alt="" loading="lazy"></button>`).join('');
  const dias = Number(p.prazoDias) || 0;
  const disponivel = dias ? `Disponível em ${dias} ${dias > 1 ? 'dias úteis' : 'dia útil'} · pronta entrega` : 'Disponível · pronta entrega';
  const ficha = fichaTabelas(p);
  const notaPadrao = 'A loja está completando a ficha desta peça. Peça os detalhes no WhatsApp.';
  const nota = typeof p.nota === 'string' ? (p.nota ? `<p class="nota">${esc(p.nota)}</p>` : '') : !ficha.extras ? `<p class="nota">${notaPadrao}</p>` : '';
  const nav = NAV.map(([v, r]) => `<a href="../catalogo.html?cat=${v}"${v === p.categoria ? ' aria-current="page"' : ''}>${r}</a>`).join('\n    ');
  const hist = p.historia && p.historia.trim() ? `<section class="secao-prod" aria-labelledby="t-hist"><h2 id="t-hist">A história</h2><div class="texto">${paragrafos(p.historia)}</div></section>` : '';
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex, nofollow">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(meta)}">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(meta)}">
<meta property="og:image" content="${esc(imgs[0])}">
${partes.cabecaFixa}
<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>
</head>
<body class="tem-barra">
<a class="pular" href="#conteudo">Pular para o conteúdo</a>
<header class="topo">
  <a class="topo__logo" href="../index.html" aria-label="High Voltage Custom Shop — início"><img src="../img/logo.png" alt="High Voltage Custom Shop" width="320" height="180"></a>
  <nav class="topo__nav" id="menu" aria-label="Principal">
    ${nav}
    <a href="../catalogo.html">Acervo completo</a>
    <a href="../index.html#loja">A loja</a>
  </nav>
  <a class="btn topo__zap" href="https://wa.me/${WHATSAPP}?text=Ol%C3%A1%2C%20High%20Voltage!%20Vim%20pelo%20site." target="_blank" rel="noopener">${ICONE_ZAP}<span>WhatsApp</span></a>
  <button class="topo__menu" aria-label="Abrir menu" aria-controls="menu" aria-expanded="false"><span></span><span></span><span></span></button>
</header>
<main id="conteudo" class="pagina">
  <ol class="migalha"><li><a href="../index.html">Início</a></li><li><a href="../catalogo.html">Acervo</a></li><li><a href="../catalogo.html?cat=${p.categoria}">${catRot}</a></li><li><a href="../catalogo.html?marca=${marcaUrl}">${esc(p.marca)}</a></li></ol>
  <div class="produto">
    <div class="galeria">
      <div class="galeria__principal"><img src="${esc(imgs[0])}" alt="${esc(p.nomeCompleto)} — foto 1"></div>
      <div class="galeria__miniaturas">${miniaturas}</div>
    </div>
    <div class="info">
      <span class="card__marca">${esc(p.marca)}</span>
      <h1>${esc(p.modelo)}</h1>
      ${p.sub ? `<p class="info__sub">${esc(p.sub)}</p>` : ''}
      <p class="info__nome-completo">${esc(p.nomeCompleto)}</p>
      <ul class="chips">${chips.join('')}</ul>
      ${preco > 0 ? `<div class="preco">
  <span class="preco__valor">${reais(preco)}</span>
  <span class="preco__pix"><b>${reais(pix)}</b> à vista no Pix (12% de desconto)</span>
  <span class="preco__parc">ou ${nParcelas(preco)}x de ${reais(preco / nParcelas(preco))} sem juros no cartão</span>
</div>` : `<div class="preco">
  <span class="preco__valor">Preço sob consulta</span>
  <span class="preco__pix">Fale com um especialista no WhatsApp</span>
</div>`}
      <div class="info__acoes">
        <a class="btn" href="${zap}" target="_blank" rel="noopener">${ICONE_ZAP}Falar com especialista</a>
        ${p.lojaUrl ? `<a class="btn btn--fio" href="${esc(p.lojaUrl)}" target="_blank" rel="noopener">Comprar na loja virtual</a>` : ''}
      </div>
      <ul class="garantias">
        <li>${disponivel}</li>
        <li>Fotos reais desta peça, não de catálogo</li>
        <li>Conheça a peça na loja: Rua Cristiano Viana, 524, Pinheiros (seg a sex 10h–18h, sáb 10h–17h)</li>
      </ul>
    </div>
  </div>

  <section class="secao-prod" aria-labelledby="t-ficha">
    <h2 id="t-ficha">Ficha técnica</h2>
    <div>
      ${p.notaAntes ? nota : ''}
      ${ficha.html}
      ${p.notaAntes ? '' : nota}
    </div>
  </section>

  ${hist}

  ${relacionados(p, todos)}
</main>
<div class="barra-compra"><div>${preco > 0 ? `<strong>${reais(preco)}</strong><small>${reais(pix)} no Pix</small>` : '<strong>Sob consulta</strong><small>Fale com a loja</small>'}</div><a class="btn" href="${zap}" target="_blank" rel="noopener">${ICONE_ZAP}Especialista</a></div>
${partes.rodape}`;
}

/* ---------- build principal ---------- */
export function construir(raiz) {
  const R = (...p) => path.join(raiz, ...p);
  const arqProdutos = R('data', 'produtos.json');
  const produtos = fs.existsSync(arqProdutos) ? JSON.parse(ler(arqProdutos)) : [];
  const ativos = produtos.filter((p) => (p.status || 'ativo') === 'ativo');
  const antigos = fs.existsSync(R('data', 'gerados.json')) ? JSON.parse(ler(R('data', 'gerados.json'))) : { arquivos: [] };
  const mudou = [];

  // partes fixas copiadas de uma ficha original (cabeçalho de fontes/estilos e rodapé)
  const modelo = ler(R('produto', 'suhr-dual-boost-pedal.html'));
  const cabecaFixa = modelo.slice(modelo.indexOf('<meta name="theme-color"'), modelo.indexOf('<script type="application/ld+json">')).trimEnd();
  const rodape = modelo.slice(modelo.indexOf('<footer class="rodape">'));
  const partes = { cabecaFixa, rodape };

  // catálogo: cards originais (tudo que não é gerenciado) + cards gerados
  let cat = ler(R('catalogo.html'));
  const m = cat.match(/(<ul class="grade" id="catalogo">)([\s\S]*?)(<\/ul>)/);
  const todosLi = [...m[2].matchAll(/<li><a class="card"[\s\S]*?<\/a><\/li>/g)].map((x) => x[0]);
  const slugsGerenciados = new Set(produtos.map((p) => p.slug));
  // peças geradas antes e removidas agora (ex.: união de duas fichas): o card antigo não pode ficar como "original"
  const slugsAntigos = new Set((antigos.arquivos || []).filter((x) => /^produto\/.+\.html$/.test(x)).map((x) => x.replace(/^produto\//, '').replace(/\.html$/, '')));
  const originais = todosLi.filter((li) => { const sl = dadosDoLi(li).href.replace(/^produto\//, '').replace(/\.html$/, ''); return !slugsGerenciados.has(sl) && !slugsAntigos.has(sl); });

  const ordenados = [...ativos].sort((a, b) => String(b.criadoEm || '').localeCompare(String(a.criadoEm || '')));
  const gerados = ordenados.map((p, i) => ({ p, li: cardLi(p, -(ordenados.length - i)) }));
  const finais = [...gerados.map((g) => g.li), ...originais].map((li) => ({ li, d: dadosDoLi(li) }));

  const grade = m[2].match(/^\s*/)[0] + finais.map((f) => f.li).join('\n        ');
  cat = cat.replace(m[0], `${m[1]}${grade}${m[2].match(/\s*$/)[0]}${m[3]}`);

  const total = finais.length;
  const filtros = montaFiltros(finais.map((f) => f.d));
  for (const [leg, html] of Object.entries(filtros)) {
    cat = cat.replace(new RegExp(`<fieldset><legend>${leg}</legend>[\\s\\S]*?</fieldset>`), () => html);
  }
  cat = cat.replace(/(<span data-contador aria-live="polite">)\d+( peças<\/span>)/, `$1${total}$2`);
  cat = cat.replace(/(content=")\d+( peças à venda:)/g, `$1${total}$2`);
  if (gravar(R('catalogo.html'), cat)) mudou.push('catalogo.html');

  // home: contadores
  if (fs.existsSync(R('index.html'))) {
    let idx = ler(R('index.html'));
    const nCat = (c) => finais.filter((f) => f.d.cat === c).length;
    const gt = nCat('guitarras');
    idx = idx.replace(/(<h2 class="titulo" id="t-parede">)\d+( guitarras à venda<\/h2>)/, `$1${gt}$2`);
    const vitrine = (idx.match(/<section[^>]*id="parede"[\s\S]*?<\/section>/) || [''])[0].match(/<li/g)?.length;
    idx = idx.replace(/(<span class="stencil">\+)\d+(<\/span><span class="link-seta">Ver as )\d+( guitarras<\/span>)/, (_, a, b, c) => {
      const mostradas = 10;
      return `${a}${Math.max(0, gt - mostradas)}${b}${gt}${c}`;
    });
    idx = idx.replace(/\d+( peças no acervo hoje)/, `${total}$1`);
    for (const [c] of CATEGORIAS) {
      idx = idx.replace(new RegExp(`(cat=${c}"><span class="n">[^<]*</span><span class="nome">[^<]*</span><span class="qtd">)\\d+( peças)`), `$1${nCat(c)}$2`);
    }
    if (gravar(R('index.html'), idx)) mudou.push('index.html');
  }

  // fichas
  const esperados = new Set();
  for (const p of ativos) {
    if (!p.slug || !p.fotos?.length) throw new Error(`Peça sem slug ou sem fotos: ${p.slug || p.nomeCompleto}`);
    const arq = `produto/${p.slug}.html`;
    esperados.add(arq);
    for (const f of p.fotos) { esperados.add(`img/prod/${f.p}`); esperados.add(`img/mini/${f.m}`); }
    for (const f of p.fotos) for (const d of [`img/prod/${f.p}`, `img/mini/${f.m}`]) if (!fs.existsSync(R(d))) console.warn(`aviso: imagem ausente ${d}`);
    if (gravar(R(arq), paginaProduto(p, finais, partes))) mudou.push(arq);
  }

  // limpeza: o que foi gerado antes e não é mais esperado
  for (const arq of antigos.arquivos || []) {
    if (!esperados.has(arq) && fs.existsSync(R(arq))) { fs.unlinkSync(R(arq)); mudou.push(`- ${arq}`); }
  }
  const registro = JSON.stringify({ arquivos: [...esperados].sort() }, null, 1) + '\n';
  if (esperados.size || fs.existsSync(R('data', 'gerados.json'))) gravar(R('data', 'gerados.json'), registro);

  return { total, ativos: ativos.length, mudou };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const raiz = path.resolve(process.argv[2] || path.join(AQUI, '..'));
  const r = construir(raiz);
  console.log(`Site gerado: ${r.total} peças no acervo (${r.ativos} gerenciadas pela interface).`);
  console.log(r.mudou.length ? r.mudou.map((x) => ' - ' + x).join('\n') : ' - nada mudou');
}
