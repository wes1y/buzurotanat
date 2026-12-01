/**
 * Regras de tarifa e feriados — as mesmas do site (js/utils.js), em TypeScript.
 * Ficam fora das telas para serem reaproveitadas (e, um dia, trocadas por outra implementação).
 *
 * - domingo: horários de domingo e Tarifa Zero (mesmo se também for feriado);
 * - feriado em outro dia: frota e horários de domingo, tarifa normal;
 * - linha com tarifa_zero "sempre" (UFRN): grátis todos os dias.
 * O valor da passagem e os feriados podem ser ajustados no painel (linhas.json → "regras").
 */

export type DiaSemana = 'dias_uteis_sabados' | 'domingos_feriados';

export interface RegrasServidor {
  tarifa?: { valor_padrao?: number; gratis_domingo?: boolean };
  feriados?: { extras?: { data: string; nome: string; esfera?: string }[]; desativados?: string[] };
}

export interface Feriado {
  chave: string;
  data: string;
  nome: string;
  esfera: string;
}

const TARIFA_PADRAO = 5.2;

const FERIADOS_PADRAO: Omit<Feriado, 'data'>[] = [
  { chave: '01-01', nome: 'Confraternização Universal', esfera: 'nacional' },
  { chave: '01-06', nome: 'Santos Reis, padroeiros de Natal', esfera: 'municipal' },
  { chave: 'pascoa-2', nome: 'Sexta-feira da Paixão', esfera: 'nacional' },
  { chave: '04-21', nome: 'Tiradentes', esfera: 'nacional' },
  { chave: '05-01', nome: 'Dia do Trabalho', esfera: 'nacional' },
  { chave: 'pascoa+60', nome: 'Corpus Christi', esfera: 'municipal' },
  { chave: '09-07', nome: 'Independência do Brasil', esfera: 'nacional' },
  { chave: '10-03', nome: 'Mártires de Cunhaú e Uruaçu', esfera: 'estadual' },
  { chave: '10-12', nome: 'Nossa Senhora Aparecida', esfera: 'nacional' },
  { chave: '11-02', nome: 'Finados', esfera: 'nacional' },
  { chave: '11-15', nome: 'Proclamação da República', esfera: 'nacional' },
  { chave: '11-20', nome: 'Dia Nacional de Zumbi e da Consciência Negra', esfera: 'nacional' },
  { chave: '11-21', nome: 'Nossa Senhora da Apresentação, padroeira de Natal', esfera: 'municipal' },
  { chave: '12-25', nome: 'Natal', esfera: 'nacional' }
];

/** Data no horário de Natal (UTC−3), qualquer que seja o fuso do aparelho */
export function dataEmNatal(data = new Date()) {
  const local = new Date(data.getTime() - 3 * 3600 * 1000);
  const ano = local.getUTCFullYear();
  const mes = local.getUTCMonth() + 1;
  const dia = local.getUTCDate();
  const p = (n: number) => String(n).padStart(2, '0');
  return { ano, mes, dia, iso: `${ano}-${p(mes)}-${p(dia)}`, diaDaSemana: local.getUTCDay() };
}

function domingoDePascoa(ano: number) {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(ano, mes - 1, dia));
}

export function feriadosDoAno(ano: number, regras: RegrasServidor = {}): Feriado[] {
  const desativados = new Set(regras.feriados?.desativados ?? []);
  const pascoa = domingoDePascoa(ano);
  const dataDaChave = (chave: string) => {
    const m = /^pascoa([+-]\d+)$/.exec(chave);
    return m ? new Date(pascoa.getTime() + Number(m[1]) * 86400000).toISOString().slice(0, 10) : `${ano}-${chave}`;
  };
  const lista: Feriado[] = FERIADOS_PADRAO.filter(f => !desativados.has(f.chave)).map(f => ({ ...f, data: dataDaChave(f.chave) }));
  for (const ex of regras.feriados?.extras ?? []) {
    const d = String(ex.data || '');
    let data: string | null = null;
    if (/^\d{2}-\d{2}$/.test(d)) data = `${ano}-${d}`;
    else if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d.startsWith(`${ano}-`)) data = d;
    if (data && !desativados.has(d)) lista.push({ chave: d, data, nome: ex.nome, esfera: ex.esfera ?? 'municipal' });
  }
  return lista.sort((a, b) => a.data.localeCompare(b.data));
}

export function situacaoDoDia(regras: RegrasServidor = {}, data = new Date()) {
  const hoje = dataEmNatal(data);
  const domingo = hoje.diaDaSemana === 0;
  const feriado = feriadosDoAno(hoje.ano, regras).find(f => f.data === hoje.iso) ?? null;
  const gratisDomingo = regras.tarifa?.gratis_domingo !== false;
  return {
    domingo,
    feriado,
    diaSemana: (domingo || feriado ? 'domingos_feriados' : 'dias_uteis_sabados') as DiaSemana,
    tarifaZero: domingo && gratisDomingo
  };
}

export function tarifaPadrao(regras: RegrasServidor = {}) {
  const v = Number(regras.tarifa?.valor_padrao);
  return Number.isFinite(v) && v >= 0 ? v : TARIFA_PADRAO;
}

export function tarifaDaLinha(
  linha: { tarifa_zero?: string | null; dias_disponiveis?: string[] },
  regras: RegrasServidor = {},
  data = new Date()
) {
  if (linha.tarifa_zero === 'sempre') return { valor: 0, gratis: true, motivo: 'sempre' as const };
  const dia = situacaoDoDia(regras, data);
  if (dia.tarifaZero && (linha.dias_disponiveis ?? []).includes('domingos_feriados')) return { valor: 0, gratis: true, motivo: 'domingo' as const };
  return { valor: tarifaPadrao(regras), gratis: false, motivo: 'padrao' as const };
}

export const formatarReais = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`;

/** "49 min", "1h43" */
export function formatarDuracao(min: number) {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
}

/** Distância em metros entre dois pontos [lng, lat] */
export function distanciaM(a: [number, number], b: [number, number]) {
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(s)));
}
