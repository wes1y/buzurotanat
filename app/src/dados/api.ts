/**
 * Dados do BuzuRota vindos do servidor (os mesmos arquivos que o site usa).
 * O que é editado e publicado no painel aparece aqui sem atualizar o app.
 * Etapa 1: carrega da internet e guarda em memória. O modo sem internet vem na etapa 2.
 */
import { SERVIDOR } from '../tema';
import type { DiaSemana, RegrasServidor } from '../nucleo/regras';

export interface Operacao {
  veiculo?: string;
  extensao_ida_volta_km?: number | null;
  tempo_ciclo_min?: number | null;
  intervalo_du?: number | null;
  intervalo_sab?: number | null;
  intervalo_dom?: number | null;
  frota_du?: number | null;
  frota_sab?: number | null;
  frota_dom?: number | null;
  viagens_dia?: { du?: number; sab?: number; dom?: number };
}

export interface Linha {
  numero: string;
  nome: string;
  lote: string;
  cor?: string;
  tipo?: string;
  categoria_edital?: string;
  dias_disponiveis?: string[];
  tarifa_zero?: string | null;
  situacao_rota?: string;
  operacao?: Operacao | null;
}

export interface Parada {
  id: string;
  nome: string;
  bairro?: string;
  tipo?: string;
  coord: [number, number];
  linhas: string[];
  dias: string[];
}

export interface IndiceLinhas {
  linhas: Linha[];
  regras?: RegrasServidor;
}

export interface Aviso {
  id: string;
  titulo?: string;
  mensagem?: string;
  tipo?: string;
  link?: string;
  linkTexto?: string;
  linhas?: string[];
  paginaInicial?: boolean;
}

async function buscarJson<T>(caminho: string): Promise<T> {
  const r = await fetch(`${SERVIDOR}${caminho}`, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error(`Não foi possível carregar ${caminho} (HTTP ${r.status})`);
  return (await r.json()) as T;
}

let cacheIndice: Promise<IndiceLinhas> | null = null;
let cacheParadas: Promise<Parada[]> | null = null;
const cacheLotes = new Map<string, Promise<GeoJSON.FeatureCollection>>();

export function carregarIndice() {
  cacheIndice ??= buscarJson<IndiceLinhas>('/dados/linhas.json').catch(err => {
    cacheIndice = null;
    throw err;
  });
  return cacheIndice;
}

export function carregarParadas() {
  cacheParadas ??= buscarJson<GeoJSON.FeatureCollection<GeoJSON.Point>>('/dados/paradas.json')
    .then(fc =>
      fc.features
        .filter(f => f.properties?.ativo !== false && f.properties?.origem !== 'virtual')
        .map(f => {
          const p = f.properties ?? {};
          return {
            id: String(p.id),
            nome: String(p.nome ?? 'Parada'),
            bairro: p.bairro ? String(p.bairro) : undefined,
            tipo: p.tipo ? String(p.tipo) : undefined,
            coord: f.geometry.coordinates as [number, number],
            linhas: Array.isArray(p.rotas) ? p.rotas.map(String) : [],
            dias: Array.isArray(p.dias_semana) ? p.dias_semana.map(String) : []
          };
        })
    )
    .catch(err => {
      cacheParadas = null;
      throw err;
    });
  return cacheParadas;
}

/** Traçados de um lote ("1" = Norte, "2" = Sul/Leste/Oeste) */
export function carregarLote(lote: '1' | '2') {
  let p = cacheLotes.get(lote);
  if (!p) {
    p = buscarJson<GeoJSON.FeatureCollection>(`/dados/lote-${lote}.geojson`).catch(err => {
      cacheLotes.delete(lote);
      throw err;
    });
    cacheLotes.set(lote, p);
  }
  return p;
}

/** Traçados de todas as linhas no dia, juntos (para desenhar a rede no mapa) */
export async function tracadosDoDia(dia: DiaSemana) {
  const [l1, l2] = await Promise.all([carregarLote('1'), carregarLote('2')]);
  const features = [...l1.features, ...l2.features].filter(f => {
    const d = f.properties?.dia_semana;
    return f.geometry?.type === 'LineString' && (!d || d === 'todos' || d === dia);
  });
  return { type: 'FeatureCollection', features } as GeoJSON.FeatureCollection;
}

export async function carregarAvisos(): Promise<Aviso[]> {
  try {
    const r = await buscarJson<{ avisos?: Aviso[] }>('/api/avisos');
    return r.avisos ?? [];
  } catch {
    return [];
  }
}
