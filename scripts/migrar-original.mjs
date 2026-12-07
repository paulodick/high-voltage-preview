#!/usr/bin/env node
/**
 * Migração única: lê as peças que hoje são HTML estático (produto/*.html + cards do catalogo.html)
 * e grava data/produtos.json, para que o painel passe a gerenciar o acervo inteiro.
 * Guarda também detalhes do card/SEO originais, para o site regenerado ficar idêntico.
 * Uso: node scripts/migrar-original.mjs [raiz]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const R = (...p) => path.join(raiz, ...p);
const un = (s) => String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const strip = (s) => un(s.replace(/<[^>]+>/g, ''));
const cat = fs.readFileSync(R('catalogo.html'), 'utf8');
const lis = [...cat.matchAll(/<li><a class="card" href="produto\/([^"]+)\.html"([^>]*)>([\s\S]*?)<\/a><\/li>/g)];
const cards = {};
for (const m of lis) {
  const d = {}; for (const a of m[2].matchAll(/data-([\w-]+)="([^"]*)"/g)) d[a[1]] = un(a[2]);
  const h = m[3];
  const raioX = [...(h.match(/<span class="card__specs">([\s\S]*?<\/span>)<\/span>(?=<span class="card__ano"|<\/span>)/) || ['', ''])[1].matchAll(/<span style="--i:\d+"><b>(.*?)<\/b>(.*?)<\/span>/g)].map((x) => [un(x[1]), un(x[2])]);
  const tag = h.match(/<span class="card__tag">(.*?)<\/span>/);
  cards[m[1]] = {
    d,
    card: { raioX, tag: tag ? un(tag[1]) : '', sub: strip((h.match(/<span class="card__sub">(.*?)<\/span>/) || [])[1] || ''), busca: d.busca, semAno: !/card__ano/.test(h), pos: Number(d.pos) },
  };
}

const arquivos = fs.readdirSync(R('produto')).filter((f) => f.endsWith('.html')).map((f) => f.replace(/\.html$/, ''));
const lista = [];
for (const slug of arquivos) {
  if (!cards[slug]) { console.warn(`aviso: ${slug} não está no catálogo; ignorada`); continue; }
  const s = fs.readFileSync(R('produto', `${slug}.html`), 'utf8');
  const g = (re) => { const m = s.match(re); return m ? m[1] : ''; };
  const chips = [...g(/<ul class="chips">(.*?)<\/ul>/s).matchAll(/<li[^>]*>(.*?)<\/li>/g)].map((m) => un(m[1]));
  const ano = chips.find((c) => /^\d{4}$/.test(c)) || '';
  const origem = (chips.find((c) => c.startsWith('Origem: ')) || '').slice(8);
  const linhas = chips.filter((c) => c !== ano && !c.startsWith('Origem: '));
  const tabs = [...s.matchAll(/<table class="ficha"><caption>(.*?)<\/caption><tbody>(.*?)<\/tbody><\/table>/g)].map((m) => ({ grupo: un(m[1]), itens: [...m[2].matchAll(/<th scope="row">(.*?)<\/th><td([^>]*)>(.*?)<\/td>/g)].map((r) => ({ k: un(r[1]), v: un(r[3]), ...(/class="fab"/.test(r[2]) ? { fab: true } : {}) })) }));
  const geralTab = tabs.find((t) => t.grupo === 'Geral');
  const modeloFicha = geralTab.itens.find((i) => i.k === 'Modelo').v;
  const geral = geralTab.itens.filter((i) => !['Marca', 'Modelo'].includes(i.k));
  const ld = JSON.parse(un(g(/<script type="application\/ld\+json">(.*?)<\/script>/s)).replace(/\\u003c/g, '<'));
  const fotosProd = ld.image.map((i) => i.split('/').pop());
  const minis = [...s.matchAll(/<img src="\.\.\/img\/mini\/([^"]+)" alt=""/g)].map((m) => m[1]);
  const hist = g(/<div class="texto">(.*?)<\/div>/s);
  const dias = Number(g(/Disponível em (\d+)/)) || 0;
  const d = cards[slug].d;
  lista.push({
    slug, status: 'ativo',
    categoria: d.cat, marca: un(g(/<span class="card__marca">(.*?)<\/span>/)), modelo: strip(g(/<h1>(.*?)<\/h1>/)),
    sub: strip(g(/<p class="info__sub">(.*?)<\/p>/)), nomeCompleto: strip(g(/<p class="info__nome-completo">(.*?)<\/p>/)),
    ano, origem, linhas, preco: Number(d.preco), prazoDias: dias,
    lojaUrl: un(g(/<a class="btn btn--fio" href="([^"]+)"/)),
    geral, geralCompleto: true, specs: tabs.filter((t) => t.grupo !== 'Geral'),
    historia: [...hist.matchAll(/<p>(.*?)<\/p>/g)].map((m) => strip(m[1])).join('\n\n'),
    nota: strip((s.match(/<p class="nota">(.*?)<\/p>/) || [])[1] || ''),
    anoVerm: /<li class="verm">\d{4}<\/li>/.test(s),
    ...(modeloFicha !== strip(g(/<h1>(.*?)<\/h1>/)) ? { modeloFicha } : {}),
    notaAntes: /Ficha técnica<\/h2>\s*<div>\s*<p class="nota">/.test(s),
    seo: { meta: un(g(/<meta name="description" content="([^"]*)"/)), jsonld: ld.description },
    fotos: fotosProd.map((p, i) => ({ p, m: minis[i] })),
    card: cards[slug].card,
    // maior data-pos = mais antiga; o gerador ordena do mais novo para o mais antigo
    criadoEm: String(100000 - Number(d.pos)).padStart(6, '0'),
    origemMigracao: true,
  });
}
lista.sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
fs.mkdirSync(R('data'), { recursive: true });
fs.writeFileSync(R('data', 'produtos.json'), JSON.stringify(lista, null, 1) + '\n');
console.log(`Migradas ${lista.length} peças para data/produtos.json`);
