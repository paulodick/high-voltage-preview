// Cliente mínimo da API Git Data do GitHub: vários arquivos em UM commit.
export function criarGithub({ api, token, repo, branch }) {
  const h = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'high-voltage-admin',
    'Content-Type': 'application/json',
  };
  async function chamar(metodo, caminho, corpo) {
    const r = await fetch(`${api}/repos/${repo}${caminho}`, { method: metodo, headers: h, body: corpo ? JSON.stringify(corpo) : undefined });
    const txt = await r.text();
    let dados; try { dados = txt ? JSON.parse(txt) : {}; } catch { dados = { message: txt }; }
    if (!r.ok) { const e = new Error(`GitHub ${r.status}: ${dados.message || txt}`); e.status = r.status; throw e; }
    return dados;
  }
  async function lerTexto(arquivo) {
    try {
      const d = await chamar('GET', `/contents/${arquivo}?ref=${encodeURIComponent(branch)}`);
      return Buffer.from(d.content, 'base64').toString('utf8');
    } catch (e) { if (e.status === 404) return null; throw e; }
  }
  /** arquivos: [{ caminho, conteudo: string | Buffer | null }]  (null = apagar) */
  async function commitar(mensagem, montar) {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const ref = await chamar('GET', `/git/ref/heads/${encodeURIComponent(branch)}`);
      const baseSha = ref.object.sha;
      const commitBase = await chamar('GET', `/git/commits/${baseSha}`);
      const arquivos = await montar(); // roda de novo a cada tentativa, com o estado mais recente
      const itens = [];
      // apagar um caminho que não existe faz o GitHub recusar o commit inteiro: só apaga o que existe
      let existentes = null;
      if (arquivos.some((a) => a.conteudo === null)) {
        const t = await chamar('GET', `/git/trees/${commitBase.tree.sha}?recursive=1`);
        if (!t.truncated) existentes = new Set(t.tree.map((x) => x.path));
      }
      for (const a of arquivos) {
        if (a.conteudo === null && existentes && !existentes.has(a.caminho)) continue;
        if (a.conteudo === null) { itens.push({ path: a.caminho, mode: '100644', type: 'blob', sha: null }); continue; }
        const buf = Buffer.isBuffer(a.conteudo) ? a.conteudo : Buffer.from(a.conteudo, 'utf8');
        const b = await chamar('POST', '/git/blobs', { content: buf.toString('base64'), encoding: 'base64' });
        itens.push({ path: a.caminho, mode: '100644', type: 'blob', sha: b.sha });
      }
      const arvore = await chamar('POST', '/git/trees', { base_tree: commitBase.tree.sha, tree: itens });
      const novo = await chamar('POST', '/git/commits', { message: mensagem, tree: arvore.sha, parents: [baseSha] });
      try {
        await chamar('PATCH', `/git/refs/heads/${encodeURIComponent(branch)}`, { sha: novo.sha, force: false });
        return novo.sha;
      } catch (e) { if (e.status !== 422 || tentativa === 2) throw e; }
    }
  }
  return { lerTexto, commitar };
}
