/* ==========================================================================
   Língua do painel (20/12/2026): a mesma página existe em português (/) e em
   inglês (/en/). Os módulos leem a língua do <html lang> e escolhem textos,
   meses e formato dos números por aqui. Nada de texto fixo nos módulos.
   ========================================================================== */

export const PT = (document.documentElement.lang || '').toLowerCase().startsWith('pt');

/** Escolhe o texto da língua da página: tx('Month', 'Mês'). */
export const tx = (en, pt) => (PT ? pt : en);

export const LOCALE = PT ? 'pt-BR' : 'en-US';

/** Meses curtos para datas ("17 dez 2026") e para os eixos (em caixa alta). */
export const MESES = PT
  ? ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
  : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MESES_EIXO = MESES.map(m => m.toUpperCase());

/** Número com casas fixas no formato da língua (1.234,56 ou 1,234.56). */
export const num = (v, casas = 0) => Number(v).toLocaleString(LOCALE, { minimumFractionDigits: casas, maximumFractionDigits: casas });

/** Número curto de eixo (sem zeros sobrando): 12.5 → "12,5" em português. */
export const curto = v => (PT ? String(v).replace('.', ',') : String(v));
