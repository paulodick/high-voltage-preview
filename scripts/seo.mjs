/**
 * Acabamento de todas as páginas públicas (roda no fim do build e pode rodar várias vezes):
 * indexação, URL canônica, fotos WebP, fontes locais, links, sitemap e página 404.
 */
import fs from 'node:fs';
import path from 'node:path';

const SITE = 'https://highvoltageguitarshop.com';
const WHATSAPP = '5511994735899';
const CSP = "default-src 'self'; script-src 'self' https://www.googletagmanager.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.google-analytics.com https://*.googletagmanager.com; font-src 'self'; connect-src 'self' https://*.google-analytics.com https://*.googletagmanager.com; object-src 'none'; base-uri 'self'";
const zap = (t) => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(t)}`;
const atr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export function acabamento(raiz) {
  const R = (...p) => path.join(raiz, ...p);
  const ler = (f) => fs.readFileSync(f, 'utf8');
  const mudou = [];
  const gravar = (f, t) => { if (fs.existsSync(f) && ler(f) === t) return; fs.writeFileSync(f, t); mudou.push(path.relative(raiz, f)); };
  if (!fs.existsSync(R('catalogo.html'))) return mudou;
  const dims = fs.existsSync(R('data', 'imagens.json')) ? JSON.parse(ler(R('data', 'imagens.json'))) : {};
  const produtos = fs.existsSync(R('data', 'produtos.json')) ? JSON.parse(ler(R('data', 'produtos.json'))) : [];
  const fichas = fs.existsSync(R('produto')) ? fs.readdirSync(R('produto')).filter((f) => f.endsWith('.html')).sort() : [];
  const paginas = ['index.html', 'catalogo.html', 'vender.html', ...fichas.map((f) => `produto/${f}`)].filter((f) => fs.existsSync(R(f)));

  // foto da seção "A loja": sempre uma guitarra que ainda está no acervo (nunca um arquivo apagado)
  const fotoLoja = produtos.find((p) => (p.status || 'ativo') === 'ativo' && p.categoria === 'guitarras' && p.fotos?.[0] && fs.existsSync(R('img', 'prod', p.fotos[0].p)));
  const totalPecas = (ler(R('catalogo.html')).match(/<li><a class="card"/g) || []).length;

  const imagens = [];
  for (const pag of paginas) {
    const interna = pag.startsWith('produto/');
    const base = interna ? '../' : '';
    const url = `${SITE}/${pag === 'index.html' ? '' : pag}`;
    let h = ler(R(pag));

    // indexação, canônica, segurança
    h = h.replace(/<meta name="robots" content="noindex[^"]*">\n?/g, '');
    h = h.replace(/<link rel="canonical"[^>]*>\n?|<meta name="referrer"[^>]*>\n?|<meta http-equiv="Content-Security-Policy"[^>]*>\n?/g, '');
    h = h.replace('<meta charset="utf-8">\n', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${CSP}">\n<meta name="referrer" content="strict-origin-when-cross-origin">\n<link rel="canonical" href="${url}">\n`);
    h = h.replace(/(<meta property="og:image" content=")(?:\.\.\/)?(img\/[^"]+)"/, `$1${SITE}/$2"`);
    h = h.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/g, (_, a, j, b) => a + j.replace(/"(?:\.\.\/)?(img\/[^"]+)"/g, `"${SITE}/$1"`) + b);

    // fontes no próprio site
    h = h.replace(/<link rel="preconnect"[^\n]*\n/g, '').replace(/<link href="https:\/\/fonts\.googleapis\.com[^\n]*\n/g, `<link rel="stylesheet" href="${base}css/fontes.css">\n`);
    if (!h.includes('css/ajustes.css')) h = h.replace('</head>', `<link rel="stylesheet" href="${base}css/ajustes.css">\n</head>`);

    // endereço único da home
    h = h.replace(/href="\.\.\/index\.html(#[^"]*)?"/g, (_, a) => `href="../${a || ''}"`).replace(/href="index\.html(#[^"]*)?"/g, (_, a) => `href="./${a || ''}"`);

    // "Venda o seu" no menu
    if (!h.includes('vender.html"')) h = h.replace(/(<a href="[^"]*#loja">A loja<\/a>)/, `<a href="${base}vender.html">Venda o seu</a>\n    $1`);

    // a loja antiga (Tray) saiu do ar com a troca do domínio
    h = h.replace(/\s*<a class="btn btn--fio" href="https:\/\/(?:www\.)?highvoltageguitarshop\.com[^"]*"[^>]*>Comprar na loja virtual<\/a>/g, '');
    h = h.replace(/\s*<li><a href="https:\/\/www\.highvoltageguitarshop\.com\/"[^>]*>Loja virtual \(checkout\)<\/a><\/li>/g, '');
    h = h.replace(/%20https%3A%2F%2Fwww\.highvoltageguitarshop\.com[^"]*/g, '');
    h = h.replace(/,"url":"https:\/\/(?:www\.)?highvoltageguitarshop\.com\/(?!produto\/)[^"]*"/g, '');

    if (pag === 'index.html') {
      h = h.replace(/data-fx-fim="\d+">\d+(<\/span><\/b><span>peças no acervo)/, `data-fx-fim="${totalPecas}">${totalPecas}$1`);
      h = h.replace(/(data-fx="contar" data-fx-fim="(\d+)">)\d+</g, '$1$2<');
      if (fotoLoja) h = h.replace(/(<figure class="loja__foto"[^>]*>)<img [^>]*>/, `$1<img src="img/prod/${fotoLoja.fotos[0].p}" alt="${atr(fotoLoja.nomeCompleto)}" loading="lazy">`);
    }

    // "Me avise quando chegar algo parecido"
    if (interna && !h.includes('class="avise"')) {
      const nome = (h.match(/<p class="info__nome-completo">([^<]*)<\/p>/) || h.match(/<h1>([^<]*)<\/h1>/) || [, ''])[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
      const msg = `Olá, High Voltage! Me avisem quando chegar algo parecido com: ${nome}. Posso pagar até R$ ____. Autorizo guardar meu contato para esse aviso.`;
      h = h.replace('<ul class="garantias">', `<p class="avise"><a href="${zap(msg)}" target="_blank" rel="noopener">Me avise quando chegar algo parecido</a></p>\n      <ul class="garantias">`);
    }

    // fotos: WebP em dois tamanhos, com medidas declaradas
    h = h.replace(/<img\b[^>]*>/g, (tag) => {
      const m = tag.match(/\ssrc="((?:\.\.\/)?)(img\/(?:prod|mini)\/[^"]+?)\.(?:jpe?g|png|webp)"/i);
      const d = m && dims[m[2]];
      if (!d) return tag;
      const [, pre, arq] = m;
      const menor = arq.startsWith('img/mini') ? 400 : 800;
      const principal = tag.includes('fetchpriority') || /class="raiox__/.test(tag);
      const sizes = arq.startsWith('img/mini') ? '(max-width: 900px) 50vw, 330px' : (principal ? '100vw' : '(max-width: 900px) 100vw, 60vw');
      let t = tag.replace(/\s(?:srcset|sizes|width|height)="[^"]*"/g, '').replace(m[0], ` src="${pre}${arq}.webp"`);
      const extra = (d[0] > d[2] ? ` srcset="${pre}${arq}-${menor}.webp ${d[2]}w, ${pre}${arq}.webp ${d[0]}w" sizes="${sizes}"` : '') + ` width="${d[0]}" height="${d[1]}"`;
      return t.replace(/>$/, `${extra}>`);
    });
    h = h.replace(/data-src="((?:\.\.\/)?)(img\/prod\/[^"]+?)\.(?:jpe?g|png)"/g, (t, pre, arq) => (dims[arq] ? `data-src="${pre}${arq}.webp"` : t));
    gravar(R(pag), h);

    const og = h.match(/<meta property="og:image" content="([^"]+)"/);
    imagens.push([url, interna && og ? og[1] : null]);
  }

  gravar(R('sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${imagens.map(([u, i]) => `<url><loc>${u}</loc>${i ? `<image:image><image:loc>${i}</image:loc></image:image>` : ''}</url>`).join('\n')}\n</urlset>\n`);
  gravar(R('robots.txt'), `User-agent: *\nDisallow: /admin/\n\nSitemap: ${SITE}/sitemap.xml\n`);

  // endereços da loja antiga (Tray) → ficha nova
  const mapa = {};
  for (const p of produtos) {
    if (!p.lojaUrl) continue;
    try { mapa[new URL(p.lojaUrl).pathname.replace(/\/$/, '')] = fichas.includes(`${p.slug}.html`) ? `/produto/${p.slug}.html` : `/catalogo.html?cat=${p.categoria}`; } catch { /* endereço inválido */ }
  }
  gravar(R('js', 'redirecionar.js'), `/* gerado pelo build: leva endereços antigos para as páginas novas */
(function () {
  var mapa = ${JSON.stringify(mapa)};
  var fichas = ${JSON.stringify(fichas.map((f) => f.slice(0, -5)))};
  var c = location.pathname.replace(/\\/$/, '').toLowerCase();
  var fim = c.split('/').pop().replace(/\\.html?$/, '');
  var destino = mapa[c] || (fichas.indexOf(fim) > -1 ? '/produto/' + fim + '.html' : '');
  if (!destino) {
    var cat = [['guitarra', 'guitarras'], ['amplificador', 'amplificadores'], ['pedais', 'pedais'], ['pedal', 'pedais'], ['acessorio', 'acessorios']];
    for (var i = 0; i < cat.length; i++) if (c.split('/')[1] && c.split('/')[1].indexOf(cat[i][0]) === 0) { destino = '/catalogo.html?cat=' + cat[i][1]; break; }
  }
  if (destino && destino !== location.pathname) location.replace(destino);
})();
`);
  return mudou;
}
