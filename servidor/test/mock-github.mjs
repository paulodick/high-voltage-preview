import http from 'node:http';
import crypto from 'node:crypto';
const sha = (x) => crypto.createHash('sha1').update(x + Math.random()).digest('hex');
const blobs = new Map(), trees = new Map(), commits = new Map();
let arquivos = new Map([['data/produtos.json', Buffer.from('[]')]]);
const mkTree = (m) => { const id = sha('t'); trees.set(id, new Map(m)); return id; };
const c0 = sha('c'); commits.set(c0, { tree: mkTree(arquivos), parents: [] });
let head = c0; export let forcarConflito = 0; export const setConflito = (n) => (forcarConflito = n);
export const gh = http.createServer((q, r) => {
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
    if (q.method === 'GET' && (m = p.match(/^\/git\/trees\/(\w+)$/)) && u.searchParams.get("recursive")) return out(200, { truncated: false, tree: [...trees.get(m[1]).keys()].map((path) => ({ path, type: 'blob' })) });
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
export const iniciar = () => new Promise((ok) => gh.listen(0, () => ok(gh.address().port)));
export const arvoreAtual = () => trees.get(commits.get(head).tree);
export const mensagemAtual = () => commits.get(head).message;
export const semear = (m) => { for (const [k, v] of m) arquivos.set(k, v); };
