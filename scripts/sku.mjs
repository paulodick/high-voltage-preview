/**
 * Código (SKU) de cada peça, por tipo, cada um com a sua contagem:
 *   HVG-0001  guitarra / baixo     HVA-0001  amplificador
 *   HVP-0001  pedal                HVX-0001  acessório
 * O código é gravado na criação e nunca muda (é ele que vai no QR Code da etiqueta), mesmo que a
 * peça troque de tipo depois. Não é reaproveitado. Peças sem código recebem o próximo número do
 * seu tipo, na ordem em que foram cadastradas.
 */
export const PREFIXOS = { guitarras: 'HVG', amplificadores: 'HVA', pedais: 'HVP', acessorios: 'HVX' };
export const SKU_RE = /^HV[GAPX]-\d{4,}$/;

const prefixoDe = (p) => PREFIXOS[p.categoria] || 'HVX';
const numeroDe = (sku) => (SKU_RE.test(sku || '') ? Number(sku.slice(4)) : 0);
export const formatarSku = (prefixo, n) => `${prefixo}-${String(n).padStart(4, '0')}`;

const maior = (lista, prefixo) => Math.max(0, ...lista.filter((p) => (p.sku || '').startsWith(prefixo + '-')).map((p) => numeroDe(p.sku)));

/** Próximo código livre para uma peça nova da categoria (não altera a lista). */
export function proximoSku(lista, categoria) {
  const prefixo = PREFIXOS[categoria] || 'HVX';
  return formatarSku(prefixo, maior(lista, prefixo) + 1);
}

/** Dá código às peças que ainda não têm. Altera a lista no lugar e devolve quantas receberam. */
export function atribuirSkus(lista) {
  const semSku = lista
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => !SKU_RE.test(p.sku || ''))
    .sort((a, b) => String(a.p.criadoEm || '').localeCompare(String(b.p.criadoEm || '')) || a.i - b.i);
  for (const { p } of semSku) p.sku = proximoSku(lista, p.categoria);
  return semSku.length;
}
