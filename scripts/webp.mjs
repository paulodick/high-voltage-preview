// Cria versões WebP das fotos (inteira e reduzida) e anota as medidas em data/imagens.json.
// Precisa do pacote sharp (o GitHub Actions instala na hora).
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const dims = {};
for (const [dir, menor] of [['img/prod', 800], ['img/mini', 400]]) {
  const originais = fs.readdirSync(dir).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort();
  const esperados = new Set();
  for (const f of originais) {
    const base = f.replace(/\.[^.]+$/, '');
    const saidas = [`${base}.webp`, `${base}-${menor}.webp`];
    for (const [i, nome] of saidas.entries()) {
      const alvo = path.join(dir, nome);
      esperados.add(nome);
      if (!fs.existsSync(alvo)) {
        let img = sharp(path.join(dir, f)).rotate();
        if (i) img = img.resize({ width: menor, withoutEnlargement: true });
        await img.webp({ quality: 78 }).toFile(alvo);
      }
    }
    const [a, b] = await Promise.all(saidas.map((n) => sharp(path.join(dir, n)).metadata()));
    dims[`${dir}/${base}`] = [a.width, a.height, b.width];
  }
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.webp') && !esperados.has(f)) fs.unlinkSync(path.join(dir, f));
}
fs.writeFileSync('data/imagens.json', JSON.stringify(dims) + '\n');
console.log(`${Object.keys(dims).length} fotos em WebP`);
