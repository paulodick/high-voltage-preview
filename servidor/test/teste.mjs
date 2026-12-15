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
    if (q.method === 'GET' && (m = p.match(/^\/git\/trees\/(\w+)$/)) && u.searchParams.get('recursive')) return out(200, { truncated: false, tree: [...trees.get(m[1]).keys()].map((path) => ({ path, type: 'blob' })) });
    if (q.method === 'POST' && p === '/git/blobs') { const id = sha('b'); blobs.set(id, Buffer.from(j.content, 'base64')); return out(201, { sha: id }); }
    if (q.method === 'POST' && p === '/git/trees') {
      const nova = new Map(trees.get(j.base_tree));
      for (const i of j.tree) { if (i.sha === null) { if (!nova.has(i.path)) return out(422, { message: 'GitRPC::BadObjectState' }); nova.delete(i.path); } else nova.set(i.path, blobs.get(i.sha)); }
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
// ---- Brevo falso ----
const enviados = [];
const brevo = http.createServer((q, r) => { let c = ''; q.on('data', (d) => (c += d)); q.on('end', () => {
  const j = JSON.parse(c); const out = (s, o) => { r.writeHead(s, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
  if (q.headers['api-key'] !== 'chave-brevo') return out(401, { message: 'Key not found' });
  if (j.to[0].email === 'recusa@x.com') return out(400, { message: 'invalid recipient' });
  enviados.push({ ...j, rota: q.url }); out(201, { messageId: '<1@x>' });
}); });
await new Promise((ok) => brevo.listen(0, ok));
const cfgBase = { usuario: 'loja', senha: 'senha-forte', segredo: 'x'.repeat(32), githubApi: `http://127.0.0.1:${gh.address().port}`, githubToken: 'tok', repo: 'o/r', branch: 'main', origens: [] };
const appSemEmail = criarApp(cfgBase);
const app = criarApp({ ...cfgBase, brevoKey: 'chave-brevo', brevoApi: `http://127.0.0.1:${brevo.address().port}`, remetenteEmail: 'orcamentos@loja.com', remetenteNome: 'High Voltage', responderPara: 'contato@loja.com' });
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
const prod = { categoria: 'guitarras', marca: 'Gibson', modelo: 'Les Paul Standard', sub: "'60s", ano: '2019', origem: 'EUA', preco: 18500, linhas: ['Standard'], lojaUrl: 'https://highvoltageguitarshop.com/p/1', geral: [{ k: 'Tipo', v: 'Solid body' }], specs: [{ grupo: 'Corpo', itens: [{ k: 'Madeira do corpo', v: 'Mogno' }] }], historia: 'A Les Paul nasceu na Gibson em 1952, desenvolvida com o guitarrista Les Paul, e virou referência do rock.' };
r = await api('POST', '/api/publicar', { produto: { ...prod, historia: '' }, fotos: [{ prod: jpeg, mini: jpeg }] }, token);
assert.equal(r.s, 400); assert.match(r.j.erro, /história/); console.log('✓ guitarra sem história barrada:', r.j.erro);
r = await api('POST', '/api/publicar', { produto: { categoria: 'pedais', marca: 'Boss', modelo: 'DS-1', preco: 400 }, fotos: [{ prod: jpeg, mini: jpeg }] }, token);
assert.equal(r.s, 200); console.log('✓ pedal não exige história e ganha código HVP-0001'); assert.equal(JSON.parse(arvoreAtual().get('data/produtos.json')).find((x) => x.slug === r.j.slug).codigo, 'HVP-0001'); const slugPedal = r.j.slug;
r = await api('POST', '/api/publicar', { produto: prod, fotos: [{ prod: jpeg, mini: jpeg }, { prod: jpeg + 'AA', mini: jpeg }] }, token);
assert.equal(r.s, 200, JSON.stringify(r.j)); assert.equal(r.j.slug, 'gibson-les-paul-standard-60s-2019');
let lista = JSON.parse(arvoreAtual().get('data/produtos.json'));
lista = lista.filter((x) => x.slug !== slugPedal); assert.equal(lista.length, 1); assert.equal(lista[0].fotos.length, 2); assert.equal(lista[0].codigo, 'HVG-0001'); assert.equal(JSON.parse(arvoreAtual().get('data/produtos.json')).find((x) => x.slug === slugPedal).codigo, 'HVP-0001'); await api('POST', `/api/produtos/${slugPedal}/status`, { status: 'removido' }, token);
for (const f of lista[0].fotos) { assert.ok(arvoreAtual().has('img/prod/' + f.p)); assert.ok(arvoreAtual().has('img/mini/' + f.m)); }
console.log('✓ publicou em UM commit (com conflito repetido sozinho):', commits.get(head).message);

// slug duplicado
r = await api('POST', '/api/publicar', { produto: prod, fotos: [{ prod: jpeg, mini: jpeg }] }, token);
assert.equal(r.j.slug, 'gibson-les-paul-standard-60s-2019-2'); console.log('✓ slug repetido vira -2');
let todas = JSON.parse(arvoreAtual().get('data/produtos.json'));
assert.equal(todas.find((x) => x.slug === r.j.slug).codigo, 'HVG-0002');
r = await api('POST', '/api/publicar', { produto: { ...prod, modelo: 'Thunderbird', baixo: true }, fotos: [{ prod: jpeg, mini: jpeg }] }, token);
assert.equal(r.s, 200); todas = JSON.parse(arvoreAtual().get('data/produtos.json'));
assert.equal(todas.find((x) => x.slug === r.j.slug).codigo, 'HVB-0001'); const slugBaixo = r.j.slug;
r = await api('POST', '/api/publicar', { slug: slugBaixo, produto: { ...prod, modelo: 'Thunderbird', baixo: true, preco: 1 }, fotos: [], fotosMantidas: [todas.find((x) => x.slug === slugBaixo).fotos[0].p] }, token);
assert.equal(r.s, 200); assert.equal(JSON.parse(arvoreAtual().get('data/produtos.json')).find((x) => x.slug === slugBaixo).codigo, 'HVB-0001');
await api('POST', `/api/produtos/${slugBaixo}/status`, { status: 'removido' }, token);
console.log('✓ códigos: HVG-0001, HVG-0002, HVB-0001 (baixo), código não muda ao editar');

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
// peça antiga: as fotos dela já não existem no repositório (o GitHub recusaria apagar) — remover tem que funcionar mesmo assim
for (const f of lista[1].fotos) { arvoreAtual().delete('img/prod/' + f.p); arvoreAtual().delete('img/mini/' + f.m); }
r = await api('POST', `/api/produtos/${lista[1].slug}/status`, { status: 'removido' }, token); assert.equal(r.s, 200);
lista = JSON.parse(arvoreAtual().get('data/produtos.json')); assert.equal(lista.length, 1);
assert.equal((await api('POST', '/api/produtos/nao-existe/status', { status: 'vendido' }, token)).s, 404);
console.log('✓ vendido, remover (apaga fotos, mesmo as que já não existem) e 404');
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
// ---- envio de orçamento por e-mail (Brevo) ----
assert.equal((await api('POST', '/api/orcamentos/email', {})).s, 401);
assert.equal((await api('GET', '/api/email/status', null, token)).j.configurado, true);
const pdf = { nome: 'Orcamento 0001 João.pdf', base64: Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(300)]).toString('base64') };
const base = { assunto: 'Orçamento 0001 — High Voltage', pdf, envios: [{ nome: 'João', email: 'Joao@Cliente.com', texto: 'Olá, João! *Total: R$ 100*\nobrigado <b>' }, { nome: 'Maria', email: 'maria@cliente.com', texto: 'Olá, Maria!' }] };
r = await api('POST', '/api/orcamentos/email', base, token);
assert.equal(r.s, 200, JSON.stringify(r.j)); assert.equal(r.j.ok, true); assert.equal(r.j.resultados.length, 2);
assert.equal(enviados.length, 2); assert.equal(enviados[0].to[0].email, 'joao@cliente.com'); assert.equal(enviados[0].sender.email, 'orcamentos@loja.com');
assert.equal(enviados[0].replyTo.email, 'contato@loja.com'); assert.equal(enviados[0].attachment[0].name, 'Orcamento 0001 João.pdf'.replace(/[^\w.\- ]+/g, '_'));
assert.ok(enviados[0].htmlContent.includes('<b>Total: R$ 100</b>') && enviados[0].htmlContent.includes('&lt;b&gt;'), 'html escapado e negrito');
assert.ok(enviados[0].textContent.includes('Total: R$ 100') && !enviados[0].textContent.includes('*'));
assert.equal(enviados[1].to[0].name, 'Maria'); assert.ok(enviados[1].textContent.startsWith('Olá, Maria'));
console.log('✓ e-mail: um envio por destinatário, remetente, responder-para, PDF anexado, HTML escapado');
r = await api('POST', '/api/orcamentos/email', { ...base, pdf: null, envios: [base.envios[0]] }, token); assert.equal(r.s, 200); assert.equal(enviados.at(-1).attachment, undefined);
r = await api('POST', '/api/orcamentos/email', { ...base, envios: [base.envios[0], { nome: 'X', email: 'recusa@x.com', texto: 'oi' }] }, token);
assert.equal(r.s, 200); assert.equal(r.j.ok, false); assert.equal(r.j.resultados[0].ok, true); assert.equal(r.j.resultados[1].ok, false); assert.match(r.j.resultados[1].erro, /invalid recipient/);
console.log('✓ e-mail: sem PDF funciona; falha de um destinatário não derruba os outros');
for (const [corpo, esperado] of [[{ ...base, envios: [{ nome: 'A', email: 'sem-arroba', texto: 'oi' }] }, /E-mail inválido/], [{ ...base, envios: [] }, /pelo menos um/], [{ ...base, assunto: '' }, /assunto/], [{ ...base, envios: [{ nome: 'A', email: 'a@b.com', texto: '' }] }, /vazia/], [{ ...base, pdf: { nome: 'x.pdf', base64: Buffer.from('nao e pdf, ' + 'x'.repeat(200)).toString('base64') } }, /PDF/], [{ ...base, envios: Array.from({ length: 11 }, (_, i) => ({ nome: 'n', email: `a${i}@b.com`, texto: 'oi' })) }, /No máximo 10/]]) {
  r = await api('POST', '/api/orcamentos/email', corpo, token); assert.equal(r.s, 400, JSON.stringify(corpo).slice(0, 80)); assert.match(r.j.erro, esperado);
}
const antes = enviados.length;
const srv2 = await new Promise((ok) => { const s = appSemEmail.listen(0, () => ok(s)); });
const r2 = await fetch(`http://127.0.0.1:${srv2.address().port}/api/orcamentos/email`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify(base) });
assert.equal(r2.status, 503); assert.equal(enviados.length, antes); srv2.close();
console.log('✓ e-mail: validações (e-mail, assunto, mensagem, PDF falso, 11 destinatários) e 503 quando o Brevo não está configurado');
srv.close(); brevo.close(); gh.close(); console.log('\nTODOS OS TESTES PASSARAM');

// exporta o estado final para o teste do gerador
import fs from 'node:fs';
if (process.env.EXPORTAR) { for (const [f, b] of arvoreAtual()) { const d = process.env.EXPORTAR + '/' + f; fs.mkdirSync(d.replace(/\/[^/]+$/, ''), { recursive: true }); fs.writeFileSync(d, b); } }
