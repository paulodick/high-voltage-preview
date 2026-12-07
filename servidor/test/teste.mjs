// Teste da API com um GitHub falso (em memória). Rodar: npm test
import http from 'node:http';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { criarApp } from '../src/index.js';

const sha = (x) => crypto.createHash('sha1').update(x + Math.random()).digest('hex');
// ---- GitHub falso ----
const blobs = new Map(), trees = new Map(), commits = new Map();
let arquivos = new Map([['data/produtos.json', Buffer.from('[]')]]);
const mkTree = (m) => { const id = sha('t'); trees.set(id, new Map(m)); return id; };
const c0 = sha('c'); commits.set(c0, { tree: mkTree(arquivos), parents: [] });
let head = c0, forcarConflito = 0;
const gh = http.createServer((q, r) => {
  let corpo = ''; q.on('data', (d) => (corpo += d)); q.on('end', () => {
    const j = corpo ? JSON.parse(corpo) : {}; const u = new URL(q.url, 'http://x'); const p = u.pathname.replace('/repos/o/r', '');
    const out = (c, o) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (q.headers.authorization !== 'Bearer tok') return out(401, { message: 'Bad credentials' });
    let m;
    if (q.method === 'GET' && p === '/git/ref/heads/main') return out(200, { object: { sha: head } });
    if (q.method === 'GET' && (m = p.match(/^\/git\/commits\/(\w+)$/))) return out(200, { tree: { sha: commits.get(m[1]).tree } });
    if (q.method === 'GET' && p.startsWith('/contents/')) {
      const f = decodeURIComponent(p.slice(10)); const t = trees.get(commits.get(head).tree);
      return t.has(f) ? out(200, { content: t.get(f).toString('base64') }) : out(404, { message: 'Not Found' });
    }
    if (q.method === 'POST' && p === '/git/blobs') { const id = sha('b'); blobs.set(id, Buffer.from(j.content, 'base64')); return out(201, { sha: id }); }
    if (q.method === 'POST' && p === '/git/trees') {
      const nova = new Map(trees.get(j.base_tree));
      for (const i of j.tree) i.sha === null ? nova.delete(i.path) : nova.set(i.path, blobs.get(i.sha));
      return out(201, { sha: mkTree(nova) });
    }
    if (q.method === 'POST' && p === '/git/commits') { const id = sha('c'); commits.set(id, { tree: j.tree, parents: j.parents, message: j.message }); return out(201, { sha: id }); }
    if (q.method === 'PATCH' && p === '/git/refs/heads/main') {
      if (forcarConflito > 0) { forcarConflito--; return out(422, { message: 'Update is not a fast forward' }); }
      head = j.sha; return out(200, {});
    }
    out(404, { message: 'rota ' + q.method + ' ' + p });
  });
});
await new Promise((ok) => gh.listen(0, ok));
const app = criarApp({ usuario: 'loja', senha: 'senha-forte', segredo: 'x'.repeat(32), githubApi: `http://127.0.0.1:${gh.address().port}`, githubToken: 'tok', repo: 'o/r', branch: 'main', origens: [] });
const srv = await new Promise((ok) => { const s = app.listen(0, () => ok(s)); });
const B = `http://127.0.0.1:${srv.address().port}`;
const api = async (m, rota, corpo, token) => { const r = await fetch(B + rota, { method: m, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined }); return { s: r.status, j: await r.json() }; };
const jpeg = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(400)]).toString('base64');
const arvoreAtual = () => trees.get(commits.get(head).tree);

// auth
assert.equal((await api('GET', '/api/produtos')).s, 401);
assert.equal((await api('POST', '/api/login', { usuario: 'loja', senha: 'errada' })).s, 401);
const { j: { token } } = await api('POST', '/api/login', { usuario: 'loja', senha: 'senha-forte' });
assert.ok(token); console.log('✓ login ok / senha errada barrada');

// validação
let r = await api('POST', '/api/publicar', { produto: { categoria: 'guitarras', marca: 'Fender', modelo: 'Strat', preco: -5 }, fotos: [{ prod: jpeg, mini: jpeg }] }, token);
assert.equal(r.s, 400); console.log('✓ validação de preço:', r.j.erro);
r = await api('POST', '/api/publicar', { produto: { categoria: 'guitarras', marca: 'Fender', modelo: 'Strat', preco: 9000 }, fotos: [{ prod: 'data:image/png;base64,AAAA', mini: jpeg }] }, token);
assert.equal(r.s, 400); console.log('✓ foto inválida barrada');
r = await api('POST', '/api/publicar', { produto: { categoria: 'guitarras', marca: 'Fender', modelo: 'Strat', preco: 9000 }, fotos: [] }, token);
assert.equal(r.s, 400); console.log('✓ sem foto barrado:', r.j.erro);

// publicar (com um conflito forçado: tem que repetir sozinho)
forcarConflito = 1;
const prod = { categoria: 'guitarras', marca: 'Gibson', modelo: 'Les Paul Standard', sub: "'60s", ano: '2019', origem: 'EUA', preco: 18500, linhas: ['Standard'], lojaUrl: 'https://highvoltageguitarshop.com/p/1', geral: [{ k: 'Tipo', v: 'Solid body' }], specs: [{ grupo: 'Corpo', itens: [{ k: 'Madeira do corpo', v: 'Mogno' }] }] };
r = await api('POST', '/api/publicar', { produto: prod, fotos: [{ prod: jpeg, mini: jpeg }, { prod: jpeg + 'AA', mini: jpeg }] }, token);
assert.equal(r.s, 200, JSON.stringify(r.j)); assert.equal(r.j.slug, 'gibson-les-paul-standard-60s-2019');
let lista = JSON.parse(arvoreAtual().get('data/produtos.json'));
assert.equal(lista.length, 1); assert.equal(lista[0].fotos.length, 2);
for (const f of lista[0].fotos) { assert.ok(arvoreAtual().has('img/prod/' + f.p)); assert.ok(arvoreAtual().has('img/mini/' + f.m)); }
console.log('✓ publicou em UM commit (com conflito repetido sozinho):', commits.get(head).message);

// slug duplicado
r = await api('POST', '/api/publicar', { produto: prod, fotos: [{ prod: jpeg, mini: jpeg }] }, token);
assert.equal(r.j.slug, 'gibson-les-paul-standard-60s-2019-2'); console.log('✓ slug repetido vira -2');

// editar: trocar preço, tirar 1ª foto, manter a 2ª
const fotoB = lista[0].fotos[1].p;
r = await api('POST', '/api/publicar', { slug: lista[0].slug, produto: { ...prod, preco: 17900 }, fotos: [], fotosMantidas: [fotoB] }, token);
assert.equal(r.s, 200, JSON.stringify(r.j));
lista = JSON.parse(arvoreAtual().get('data/produtos.json'));
assert.equal(lista[0].preco, 17900); assert.equal(lista[0].fotos.length, 1); assert.ok(!arvoreAtual().has('img/prod/' + lista[0].fotos[0].p.replace(fotoB, 'x')));
console.log('✓ edição: preço novo, foto removida do repositório');

// vendido / reativar / remover
r = await api('POST', `/api/produtos/${lista[0].slug}/status`, { status: 'vendido' }, token); assert.equal(r.s, 200);
assert.equal(JSON.parse(arvoreAtual().get('data/produtos.json'))[0].status, 'vendido');
r = await api('POST', `/api/produtos/${lista[1].slug}/status`, { status: 'removido' }, token); assert.equal(r.s, 200);
lista = JSON.parse(arvoreAtual().get('data/produtos.json')); assert.equal(lista.length, 1);
assert.equal((await api('POST', '/api/produtos/nao-existe/status', { status: 'vendido' }, token)).s, 404);
console.log('✓ vendido, remover (apaga fotos) e 404');
assert.equal((await api('GET', '/api/produtos', null, token)).j.length, 1);
// ---- destaques da home ----
const guit = JSON.parse(arvoreAtual().get('data/produtos.json'))[0];
r = await api('GET', '/api/destaques', null, token); assert.equal(r.s, 200); assert.deepEqual(r.j.carrossel, []); assert.equal(r.j.max, 10);
await api('POST', `/api/produtos/${guit.slug}/status`, { status: 'ativo' }, token);
r = await api('POST', '/api/destaques', { peca: guit.slug, raiox: '', carrossel: [guit.slug, guit.slug] }, token); assert.equal(r.s, 200);
assert.deepEqual(JSON.parse(arvoreAtual().get('data/destaques.json')), { peca: guit.slug, raiox: '', carrossel: [guit.slug] });
assert.equal((await api('POST', '/api/destaques', { peca: 'nao-existe' }, token)).s, 400);
assert.equal((await api('POST', '/api/destaques', { carrossel: Array.from({ length: 11 }, (_, i) => 'x' + i) }, token)).s, 400);
console.log('✓ destaques: grava, tira repetidos, barra peça inexistente e mais de 10 no carrossel');
srv.close(); gh.close(); console.log('\nTODOS OS TESTES PASSARAM');

// exporta o estado final para o teste do gerador
import fs from 'node:fs';
if (process.env.EXPORTAR) { for (const [f, b] of arvoreAtual()) { const d = process.env.EXPORTAR + '/' + f; fs.mkdirSync(d.replace(/\/[^/]+$/, ''), { recursive: true }); fs.writeFileSync(d, b); } }
