/**
 * Código de estoque de cada peça, por tipo, cada um com a sua contagem:
 *   HVG-0001 guitarra · HVB-0001 baixo · HVA-0001 amplificador · HVP-0001 pedal · HVX-0001 acessório
 * Fica no campo `codigo`, vai no QR Code da etiqueta, nunca muda depois de dado e não é reaproveitado.
 * Peças sem código (pedais, amplificadores, acessórios e guitarras já vendidas) recebem o próximo
 * número do seu tipo, na ordem em que foram cadastradas. Os códigos que já existem não são tocados.
 */
export const PREFIXOS = { guitarras: 'HVG', amplificadores: 'HVA', pedais: 'HVP', acessorios: 'HVX' };
export const CODIGO_RE = /^HV[GBAPX]-\d{4,}$/;

export const prefixoDe = (p) => (p.baixo && p.categoria === 'guitarras' ? 'HVB' : PREFIXOS[p.categoria] || 'HVX');
const numeroDe = (c) => (CODIGO_RE.test(c || '') ? Number(c.slice(4)) : 0);
export const formatarCodigo = (prefixo, n) => `${prefixo}-${String(n).padStart(4, '0')}`;
const maior = (lista, prefixo) => Math.max(0, ...lista.filter((p) => (p.codigo || '').startsWith(prefixo + '-')).map((p) => numeroDe(p.codigo)));

/** Dá código às peças que ainda não têm. Altera a lista no lugar e devolve quantas receberam. */
export function atribuirCodigos(lista) {
  const sem = lista
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => !CODIGO_RE.test(p.codigo || ''))
    .sort((a, b) => String(a.p.criadoEm || '').localeCompare(String(b.p.criadoEm || '')) || a.i - b.i);
  for (const { p } of sem) p.codigo = formatarCodigo(prefixoDe(p), maior(lista, prefixoDe(p)) + 1);
  return sem.length;
}
