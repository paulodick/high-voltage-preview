import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { criarGithub } from './github.js';

const ARQ_PRODUTOS = 'data/produtos.json';
const CATEGORIAS = ['guitarras', 'amplificadores', 'pedais', 'acessorios'];

export const slugify = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const igual = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const txt = (v, n = 400) => String(v ?? '').trim().slice(0, n);

function validarProduto(b) {
  const p = {
    categoria: txt(b.categoria, 20), marca: txt(b.marca, 80), modelo: txt(b.modelo, 120), sub: txt(b.sub, 160),
    ano: txt(b.ano, 4), origem: txt(b.origem, 60), preco: b.preco === '' || b.preco == null ? 0 : Number(b.preco),
    linhas: (Array.isArray(b.linhas) ? b.linhas : []).map((x) => txt(x, 40)).filter(Boolean).slice(0, 6),
    acabamento: txt(b.acabamento, 120), acabamentoRotulo: txt(b.acabamentoRotulo, 30),
    prazoDias: Math.max(0, Math.min(30, Number(b.prazoDias) || 0)),
    lojaUrl: txt(b.lojaUrl, 500), historia: txt(b.historia, 6000), ...(b.baixo === true && b.categoria === 'guitarras' ? { baixo: true } : {}),
    geral: (Array.isArray(b.geral) ? b.geral : []).map((i) => ({ k: txt(i.k, 60), v: txt(i.v, 200) })).filter((i) => i.k && i.v).slice(0, 12),
    specs: (Array.isArray(b.specs) ? b.specs : []).map((g) => ({ grupo: txt(g.grupo, 60), itens: (Array.isArray(g.itens) ? g.itens : []).map((i) => ({ k: txt(i.k, 60), v: txt(i.v, 300) })).filter((i) => i.k && i.v).slice(0, 25) })).filter((g) => g.grupo && g.itens.length).slice(0, 8),
  };
  const erros = [];
  if (!CATEGORIAS.includes(p.categoria)) erros.push('Escolha a categoria.');
  if (!p.marca) erros.push('Informe a marca.');
  if (!p.modelo) erros.push('Informe o modelo.');
  if (p.categoria === 'guitarras' && p.historia.length < 40) erros.push('Preencha a história da guitarra (campo obrigatório, mínimo de 40 letras).');
  if (!(p.preco >= 0) || p.preco > 5000000) erros.push('Informe um preço válido ou deixe em branco (sob consulta).');
  if (p.ano && !/^\d{4}$/.test(p.ano)) erros.push('O ano deve ter 4 dígitos.');
  if (p.lojaUrl && !/^https:\/\/[^\s]+$/.test(p.lojaUrl)) erros.push('O link da loja virtual deve começar com https://');
  p.preco = Math.round(p.preco * 100) / 100;
  if (p.lojaUrl === '') delete p.lojaUrl;
  p.nomeCompleto = [p.marca, p.modelo, p.sub, p.ano].filter(Boolean).join(' ').replace(/\s+/g, ' ');
  return { p, erros };
}

// código de estoque por tipo: HVG (guitarra), HVB (baixo), HVA (amplificador), HVP (pedal), HVX (acessório); vai no QR da etiqueta e nunca muda depois de dado
export function proximoCodigo(lista, prefixo) {
  const n = lista.map((x) => String(x.codigo || '').match(new RegExp(`^${prefixo}-(\\d+)$`))).filter(Boolean).map((m) => Number(m[1]));
  const usados = new Set(n);
  let livre = 1;
  while (usados.has(livre)) livre++; // menor número livre: um código liberado de peça removida é o próximo a ser usado
  return `${prefixo}-${String(livre).padStart(4, '0')}`;
}
const PREFIXOS = { guitarras: 'HVG', amplificadores: 'HVA', pedais: 'HVP', acessorios: 'HVX' };
const prefixoDe = (p) => (p.baixo && p.categoria === 'guitarras' ? 'HVB' : PREFIXOS[p.categoria] || 'HVX');

function dataUrlParaBuffer(s) {
  const m = String(s || '').match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  const b = Buffer.from(m[1], 'base64');
  return b.length > 200 && b[0] === 0xff && b[1] === 0xd8 ? b : null; // confere o cabeçalho JPEG
}

export function criarApp(cfg) {
  const gh = cfg.github || criarGithub({ api: cfg.githubApi, token: cfg.githubToken, repo: cfg.repo, branch: cfg.branch });
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // no Render, faz o limite de tentativas valer por visitante
  app.use((_q, r, next) => { r.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Strict-Transport-Security': 'max-age=31536000' }); next(); });
  app.use(cors({ origin: cfg.origens.length ? cfg.origens : true }));
  app.use(express.json({ limit: '60mb' }));

  const falhas = new Map();
  const limite = (ip) => { const f = falhas.get(ip); return f && f.n >= 8 && Date.now() - f.t < 15 * 60 * 1000; };

  app.get('/api/saude', (_q, r) => r.json({ ok: true }));

  app.post('/api/login', (q, r) => {
    if (limite(q.ip)) return r.status(429).json({ erro: 'Muitas tentativas. Aguarde 15 minutos.' });
    const { usuario, senha } = q.body || {};
    if (igual(usuario ?? '', cfg.usuario) && igual(senha ?? '', cfg.senha)) {
      falhas.delete(q.ip);
      console.log(`[acesso] login ok · ip ${q.ip} · ${new Date().toISOString()}`);
      return r.json({ token: jwt.sign({ u: cfg.usuario }, cfg.segredo, { expiresIn: '12h' }) });
    }
    const f = falhas.get(q.ip) || { n: 0, t: 0 }; f.n += 1; f.t = Date.now(); falhas.set(q.ip, f);
    console.log(`[acesso] login recusado (${f.n}) · ip ${q.ip} · ${new Date().toISOString()}`);
    r.status(401).json({ erro: 'Usuário ou senha incorretos.' });
  });

  const auth = (q, r, next) => {
    try { jwt.verify((q.headers.authorization || '').replace(/^Bearer /, ''), cfg.segredo); next(); }
    catch { r.status(401).json({ erro: 'Sessão expirada. Entre de novo.' }); }
  };
  const lerLista = async () => JSON.parse((await gh.lerTexto(ARQ_PRODUTOS)) || '[]');
  const gravaLista = (lista) => JSON.stringify(lista, null, 1) + '\n';

  app.get('/api/produtos', auth, async (_q, r) => {
    try { r.json(await lerLista()); } catch (e) { r.status(502).json({ erro: e.message }); }
  });

  app.post('/api/publicar', auth, async (q, r) => {
    try {
      const { p, erros } = validarProduto(q.body.produto || {});
      const edicao = txt(q.body.slug, 120);
      const novasFotos = Array.isArray(q.body.fotos) ? q.body.fotos : [];
      if (erros.length) return r.status(400).json({ erro: erros.join(' ') });
      const arquivosFoto = [];
      for (const f of novasFotos) {
        const prod = dataUrlParaBuffer(f.prod), mini = dataUrlParaBuffer(f.mini);
        if (!prod || !mini) return r.status(400).json({ erro: 'Foto inválida. Use imagens JPG/PNG/WebP.' });
        arquivosFoto.push({ prod, mini });
      }
      let sha;
      let slugFinal = edicao;
      sha = await gh.commitar(`Admin: ${edicao ? 'atualiza' : 'publica'} ${p.nomeCompleto}`, async () => {
        const lista = await lerLista();
        const antigo = edicao ? lista.find((x) => x.slug === edicao) : null;
        if (edicao && !antigo) { const e = new Error('Peça não encontrada.'); e.status = 404; throw e; }
        let slug = edicao;
        if (!slug) {
          slug = slugify(p.nomeCompleto); const base = slug; let n = 2;
          while (lista.some((x) => x.slug === slug)) slug = `${base}-${n++}`;
        }
        slugFinal = slug;
        const arquivos = [];
        const fotosFinais = [...(antigo?.fotos || [])];
        const ordem = Array.isArray(q.body.fotosMantidas) ? q.body.fotosMantidas : null; // nomes na ordem desejada
        let mantidas = ordem ? ordem.map((n) => fotosFinais.find((f) => f.p === n)).filter(Boolean) : fotosFinais;
        for (const f of fotosFinais) if (!mantidas.includes(f)) { arquivos.push({ caminho: `img/prod/${f.p}`, conteudo: null }, { caminho: `img/mini/${f.m}`, conteudo: null }); }
        for (const a of arquivosFoto) {
          const h = crypto.createHash('sha1').update(a.prod).digest('hex').slice(0, 12);
          const nome = `${slug.replace(/-/g, '_')}_${mantidas.length + 1}_${h}.jpg`;
          arquivos.push({ caminho: `img/prod/${nome}`, conteudo: a.prod }, { caminho: `img/mini/${nome}`, conteudo: a.mini });
          mantidas = [...mantidas, { p: nome, m: nome }];
        }
        if (!mantidas.length) { const e = new Error('Envie pelo menos uma foto.'); e.status = 400; throw e; }
        const status = antigo?.status || 'ativo';
        const codigo = antigo?.codigo || proximoCodigo(lista, prefixoDe(p));
        const registro = { ...p, ...(codigo ? { codigo } : {}), slug, status, fotos: mantidas, criadoEm: antigo?.criadoEm || new Date().toISOString(), atualizadoEm: new Date().toISOString() };
        const nova = antigo ? lista.map((x) => (x.slug === slug ? registro : x)) : [...lista, registro];
        arquivos.push({ caminho: ARQ_PRODUTOS, conteudo: gravaLista(nova) });
        return arquivos;
      });
      r.json({ ok: true, slug: slugFinal, commit: sha });
    } catch (e) { r.status(e.status && e.status < 500 && e.status !== 422 ? e.status : 502).json({ erro: e.message }); }
  });

  // marcar como vendida/oculta, reativar ou remover de vez
  app.post('/api/produtos/:slug/status', auth, async (q, r) => {
    try {
      const status = q.body.status;
      if (!['ativo', 'vendido', 'removido'].includes(status)) return r.status(400).json({ erro: 'Status inválido.' });
      const sha = await gh.commitar(`Admin: ${q.params.slug} → ${status}`, async () => {
        const lista = await lerLista();
        const p = lista.find((x) => x.slug === q.params.slug);
        if (!p) { const e = new Error('Peça não encontrada.'); e.status = 404; throw e; }
        const arquivos = [];
        let nova;
        if (status === 'removido') {
          nova = lista.filter((x) => x !== p);
          for (const f of p.fotos) arquivos.push({ caminho: `img/prod/${f.p}`, conteudo: null }, { caminho: `img/mini/${f.m}`, conteudo: null });
        } else nova = lista.map((x) => (x === p ? { ...x, status, ...(!x.codigo ? { codigo: proximoCodigo(lista, prefixoDe(x)) } : {}), atualizadoEm: new Date().toISOString() } : x));
        arquivos.push({ caminho: ARQ_PRODUTOS, conteudo: gravaLista(nova) });
        return arquivos;
      });
      r.json({ ok: true, commit: sha });
    } catch (e) { r.status(e.status && e.status < 500 && e.status !== 422 ? e.status : 502).json({ erro: e.message }); }
  });

  // destaques da home: peça da vez, Raio-X e carrossel (vazio = rodízio automático)
  const ARQ_DEST = 'data/destaques.json';
  const MAX_CARROSSEL = 10;
  app.get('/api/destaques', auth, async (_q, r) => {
    try {
      const d = JSON.parse((await gh.lerTexto(ARQ_DEST)) || '{}');
      r.json({ peca: d.peca || '', raiox: d.raiox || '', carrossel: Array.isArray(d.carrossel) ? d.carrossel : [], max: MAX_CARROSSEL });
    } catch (e) { r.status(502).json({ erro: e.message }); }
  });
  app.post('/api/destaques', auth, async (q, r) => {
    try {
      const b = q.body || {};
      const peca = txt(b.peca, 160), raiox = txt(b.raiox, 160);
      const carrossel = Array.isArray(b.carrossel) ? [...new Set(b.carrossel.map((x) => txt(x, 160)).filter(Boolean))] : [];
      if (carrossel.length > MAX_CARROSSEL) return r.status(400).json({ erro: `O carrossel aceita no máximo ${MAX_CARROSSEL} guitarras.` });
      const sha = await gh.commitar('Admin: atualiza os destaques da home', async () => {
        const lista = await lerLista();
        const ativa = (s) => lista.find((x) => x.slug === s && (x.status || 'ativo') === 'ativo');
        for (const [rot, s] of [['Peça da vez', peca], ['Raio-X', raiox]]) if (s && !ativa(s)) { const e = new Error(`${rot}: a peça escolhida não está ativa no site.`); e.status = 400; throw e; }
        for (const s of carrossel) { const p = ativa(s); if (!p || p.categoria !== 'guitarras') { const e = new Error('O carrossel só aceita guitarras ativas no site.'); e.status = 400; throw e; } }
        return [{ caminho: ARQ_DEST, conteudo: JSON.stringify({ peca, raiox, carrossel }, null, 1) + '\n' }];
      });
      r.json({ ok: true, commit: sha });
    } catch (e) { r.status(e.status && e.status < 500 && e.status !== 422 ? e.status : 502).json({ erro: e.message }); }
  });
  // envio do orçamento por e-mail (Brevo). A chave fica só no servidor, nunca no navegador.
  const EMAIL_OK = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
  const emailConfigurado = () => Boolean(cfg.brevoKey && cfg.remetenteEmail);
  const htmlDoTexto = (t) => `<div style="font:15px/1.5 Arial,Helvetica,sans-serif;color:#222;white-space:normal">${String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/\n/g, '<br>')}</div>`;
  app.get('/api/email/status', auth, (_q, r) => r.json({ configurado: emailConfigurado(), remetente: emailConfigurado() ? cfg.remetenteEmail : '' }));
  app.post('/api/orcamentos/email', auth, async (q, r) => {
    try {
      if (!emailConfigurado()) return r.status(503).json({ erro: 'O envio de e-mail ainda não está configurado no servidor (faltam BREVO_API_KEY e BREVO_REMETENTE_EMAIL).' });
      const b = q.body || {};
      const assunto = txt(b.assunto, 200);
      const envios = (Array.isArray(b.envios) ? b.envios : []).slice(0, 11).map((e) => ({ nome: txt(e.nome, 120), email: txt(e.email, 200).toLowerCase(), texto: txt(e.texto, 20000) }));
      if (!assunto) return r.status(400).json({ erro: 'Informe o assunto.' });
      if (!envios.length) return r.status(400).json({ erro: 'Informe pelo menos um destinatário.' });
      if (envios.length > 10) return r.status(400).json({ erro: 'No máximo 10 destinatários por envio.' });
      const ruim = envios.find((e) => !EMAIL_OK.test(e.email));
      if (ruim) return r.status(400).json({ erro: `E-mail inválido: ${ruim.email || '(vazio)'}.` });
      if (envios.some((e) => !e.texto)) return r.status(400).json({ erro: 'A mensagem está vazia.' });
      let anexo = null;
      if (b.pdf && b.pdf.base64) {
        const bin = Buffer.from(String(b.pdf.base64), 'base64');
        if (bin.length < 100 || bin.slice(0, 4).toString() !== '%PDF') return r.status(400).json({ erro: 'O PDF do orçamento veio inválido.' });
        if (bin.length > 4 * 1024 * 1024) return r.status(400).json({ erro: 'O PDF passa de 4 MB, limite do Brevo. Envie sem o PDF ou reduza o orçamento.' });
        anexo = { content: bin.toString('base64'), name: txt(b.pdf.nome, 120).replace(/[^\w.\- ]+/g, '_') || 'orcamento.pdf' };
      }
      const resultados = [];
      for (const e of envios) {
        try {
          const resp = await fetch(`${cfg.brevoApi}/v3/smtp/email`, {
            method: 'POST',
            headers: { 'api-key': cfg.brevoKey, 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({
              sender: { name: cfg.remetenteNome, email: cfg.remetenteEmail },
              replyTo: { name: cfg.remetenteNome, email: cfg.responderPara || cfg.remetenteEmail },
              to: [e.nome ? { email: e.email, name: e.nome } : { email: e.email }],
              subject: assunto, htmlContent: htmlDoTexto(e.texto), textContent: e.texto.replace(/\*/g, ''),
              ...(anexo ? { attachment: [anexo] } : {}),
            }),
          });
          const j = await resp.json().catch(() => ({}));
          resultados.push(resp.ok ? { email: e.email, ok: true } : { email: e.email, ok: false, erro: j.message || `Brevo respondeu ${resp.status}` });
        } catch { resultados.push({ email: e.email, ok: false, erro: 'Não consegui falar com o Brevo.' }); }
      }
      r.json({ ok: resultados.every((x) => x.ok), resultados });
    } catch (e) { r.status(500).json({ erro: e.message }); }
  });
  return app;
}

export function configDoAmbiente(env = process.env) {
  const falta = ['ADMIN_USUARIO', 'ADMIN_SENHA', 'JWT_SEGREDO', 'GITHUB_TOKEN'].filter((k) => !env[k]);
  if (falta.length) throw new Error(`Faltam variáveis de ambiente: ${falta.join(', ')}`);
  if (env.JWT_SEGREDO.length < 24) throw new Error('JWT_SEGREDO precisa ter pelo menos 24 caracteres.');
  return {
    usuario: env.ADMIN_USUARIO, senha: env.ADMIN_SENHA, segredo: env.JWT_SEGREDO,
    githubToken: env.GITHUB_TOKEN, githubApi: env.GITHUB_API || 'https://api.github.com',
    repo: env.GITHUB_REPO || 'paulodick/high-voltage-preview', branch: env.GITHUB_BRANCH || 'main',
    brevoKey: env.BREVO_API_KEY || '', brevoApi: (env.BREVO_API || 'https://api.brevo.com').replace(/\/$/, ''),
    remetenteEmail: env.BREVO_REMETENTE_EMAIL || '', remetenteNome: env.BREVO_REMETENTE_NOME || 'High Voltage Custom Shop', responderPara: env.BREVO_RESPONDER_PARA || '',
    origens: (env.ORIGENS_PERMITIDAS || '').split(',').map((s) => s.trim()).filter(Boolean),
  };
}

import { fileURLToPath } from 'node:url';
import path from 'node:path';
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const porta = process.env.PORT || 3000;
  criarApp(configDoAmbiente()).listen(porta, () => console.log(`API do admin High Voltage na porta ${porta}`));
}
