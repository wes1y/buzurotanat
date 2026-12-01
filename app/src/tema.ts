/** Cores, fontes e medidas do BuzuRota (as mesmas do site e da prévia aprovada) */
export const cores = {
  fundo: '#EEF4FB',
  cartao: '#FFFFFF',
  suave: '#E9F1FB',
  linha: '#D3E0F0',
  tinta: '#12355B',
  sub: '#4D6687',
  mapa: '#E3ECF7',
  marca: '#12355B',
  sol: '#FFC94A',
  link: '#1E5FAF',
  okFundo: '#E3F6EA',
  okTinta: '#14633A',
  alertaFundo: '#FFF4D6',
  alertaTinta: '#6B4500',
  alertaBorda: '#F0C65A'
} as const;

export const fontes = {
  normal: 'Nunito_700Bold',
  forte: 'Nunito_800ExtraBold',
  titulo: 'Nunito_900Black'
} as const;

export const raio = { pequeno: 12, medio: 18, grande: 28 } as const;

/** Endereço do servidor do BuzuRota: dados (linhas, paradas, traçados) e API */
export const SERVIDOR = 'https://rotasnatal.com.br';

/** Mapa base (o mesmo do site) */
export const ESTILO_MAPA = 'https://tiles.openfreemap.org/styles/positron';
