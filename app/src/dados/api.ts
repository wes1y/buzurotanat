/**
 * Dados do BuzuRota vindos do servidor (os mesmos arquivos que o site usa), guardados no aparelho.
 *
 * - Abre na hora com a cópia salva no celular (funciona sem internet).
 * - Em segundo plano pergunta ao servidor se há versão nova (ETag / Last-Modified): se não
 *   mudou, nada é baixado; se mudou, salva e avisa as telas (assinarAtualizacoes).
 * - O que é publicado no painel chega ao app assim, sem atualizar o app na loja.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { SERVIDOR } from '../tema';
import type { DiaSemana, RegrasServidor } from '../nucleo/regras';
import type { ParadaRede, VinculoRede } from '../nucleo/comoChegar';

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
  virtual: boolean;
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

// ---------------------------------------------------------------- cópia no aparelho
interface Meta {
  etag?: string;
  modificado?: string;
  salvoEm: number;
}

function pasta() {
  const d = new Directory(Paths.document, 'dados');
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

const arquivo = (nome: string) => new File(pasta(), nome);
const arquivoMeta = (nome: string) => new File(pasta(), `${nome}.meta.json`);

async function lerCopia(nome: string): Promise<{ texto: string; meta: Meta } | null> {
  try {
    const f = arquivo(nome);
    if (!f.exists) return null;
    const m = arquivoMeta(nome);
    const meta: Meta = m.exists ? JSON.parse(await m.text()) : { salvoEm: 0 };
    return { texto: await f.text(), meta };
  } catch {
    return null;
  }
}

async function salvarCopia(nome: string, texto: string, meta: Meta) {
  try {
    await arquivo(nome).write(texto);
    await arquivoMeta(nome).write(JSON.stringify(meta));
  } catch {
    /* sem espaço ou sem permissão: segue só com a memória */
  }
}

const ouvintes = new Set<(nome: string) => void>();
/** As telas se inscrevem para recarregar quando chega versão nova de algum arquivo */
export function assinarAtualizacoes(fn: (nome: string) => void) {
  ouvintes.add(fn);
  return () => {
    ouvintes.delete(fn);
  };
}

let semConexao = false;
export const estaSemConexao = () => semConexao;

/** Baixa do servidor só se mudou; devolve o texto novo, ou null se não mudou */
async function baixar(caminho: string, nome: string, meta?: Meta): Promise<string | null> {
  const cabecalhos: Record<string, string> = { Accept: 'application/json' };
  if (meta?.etag) cabecalhos['If-None-Match'] = meta.etag;
  if (meta?.modificado) cabecalhos['If-Modified-Since'] = meta.modificado;
  const r = await fetch(`${SERVIDOR}${caminho}`, { headers: cabecalhos });
  semConexao = false;
  if (r.status === 304) return null;
  if (!r.ok) throw new Error(`Não foi possível carregar ${caminho} (HTTP ${r.status})`);
  const texto = await r.text();
  JSON.parse(texto); // só salva o que é JSON válido
  await salvarCopia(nome, texto, {
    etag: r.headers.get('etag') ?? undefined,
    modificado: r.headers.get('last-modified') ?? undefined,
    salvoEm: Date.now()
  });
  return texto;
}

const verificando = new Map<string, Promise<void>>();

/**
 * Texto do arquivo: a cópia do aparelho, se houver (e confere o servidor em segundo plano);
 * senão, baixa agora.
 */
async function obterTexto(caminho: string, nome: string): Promise<string> {
  const copia = await lerCopia(nome);
  if (copia) {
    if (!verificando.has(nome)) {
      const p = baixar(caminho, nome, copia.meta)
        .then(novo => {
          if (novo !== null) ouvintes.forEach(fn => fn(nome));
        })
        .catch(() => {
          semConexao = true;
        })
        .finally(() => verificando.delete(nome));
      verificando.set(nome, p);
    }
    return copia.texto;
  }
  try {
    const texto = await baixar(caminho, nome);
    return texto ?? '';
  } catch (e) {
    semConexao = true;
    throw e;
  }
}

// ---------------------------------------------------------------- arquivos do BuzuRota
const memoria = new Map<string, Promise<unknown>>();

function carregarJson<T>(caminho: string, nome: string, converter: (bruto: any) => T = b => b as T): Promise<T> {
  let p = memoria.get(nome) as Promise<T> | undefined;
  if (!p) {
    p = obterTexto(caminho, nome)
      .then(t => converter(JSON.parse(t)))
      .catch(err => {
        memoria.delete(nome);
        throw err;
      });
    memoria.set(nome, p);
  }
  return p;
}

// chegou versão nova: esquece a da memória para a próxima leitura pegar a nova
assinarAtualizacoes(nome => {
  for (const k of [...memoria.keys()]) if (k === nome || k.startsWith(`${nome}:`)) memoria.delete(k);
});

export const carregarIndice = () => carregarJson<IndiceLinhas>('/dados/linhas.json', 'linhas.json');

/** Todas as paradas ativas (inclusive os pontos virtuais sobre o traçado, usados no Como chegar) */
export const carregarTodasParadas = () =>
  carregarJson<Parada[]>('/dados/paradas.json', 'paradas.json', (fc: GeoJSON.FeatureCollection<GeoJSON.Point>) =>
    fc.features
      .filter(f => f.properties?.ativo !== false)
      .map(f => {
        const p = f.properties ?? {};
        return {
          id: String(p.id),
          nome: String(p.nome ?? 'Parada'),
          bairro: p.bairro ? String(p.bairro) : undefined,
          tipo: p.tipo ? String(p.tipo) : undefined,
          virtual: p.origem === 'virtual',
          coord: f.geometry.coordinates as [number, number],
          linhas: Array.isArray(p.rotas) ? p.rotas.map(String) : [],
          dias: Array.isArray(p.dias_semana) ? p.dias_semana.map(String) : []
        };
      })
  );

/** Paradas de verdade (sem os pontos virtuais), para mostrar ao passageiro */
export const carregarParadas = async () => (await carregarTodasParadas()).filter(p => !p.virtual);

export const carregarVinculos = () => carregarJson<VinculoRede[]>('/dados/linha_paradas.json', 'linha_paradas.json');

/** Traçados de um lote ("1" = Norte, "2" = Sul/Leste/Oeste) */
export const carregarLote = (lote: '1' | '2') => carregarJson<GeoJSON.FeatureCollection>(`/dados/lote-${lote}.geojson`, `lote-${lote}.geojson`);

/** Traçados de todas as linhas no dia, juntos (para desenhar a rede no mapa) */
export async function tracadosDoDia(dia: DiaSemana) {
  const [l1, l2] = await Promise.all([carregarLote('1'), carregarLote('2')]);
  const features = [...l1.features, ...l2.features].filter(f => {
    const d = f.properties?.dia_semana;
    return f.geometry?.type === 'LineString' && (!d || d === 'todos' || d === dia);
  });
  return { type: 'FeatureCollection', features } as GeoJSON.FeatureCollection;
}

/** Traçado da linha no dia, separado em ida e volta ([lng, lat]) */
export async function tracadoDaLinha(numero: string, dia: DiaSemana) {
  const [l1, l2] = await Promise.all([carregarLote('1'), carregarLote('2')]);
  const n = numero.toUpperCase();
  const f = [...l1.features, ...l2.features].find(x => {
    const p = x.properties ?? {};
    const d = p.dia_semana;
    return String(p.numero ?? p.linha_id ?? '').toUpperCase() === n && (!d || d === 'todos' || d === dia);
  });
  if (!f || f.geometry?.type !== 'LineString') return null;
  const coords = f.geometry.coordinates as [number, number][];
  const p = f.properties ?? {};
  if (Array.isArray(p.coordenadas_ida) && Array.isArray(p.coordenadas_volta)) return { ida: p.coordenadas_ida as [number, number][], volta: p.coordenadas_volta as [number, number][] };
  const r = Number(p.indice_retorno);
  return Number.isInteger(r) && r > 0 && r < coords.length - 1 ? { ida: coords.slice(0, r + 1), volta: coords.slice(r + 1) } : { ida: coords, volta: [] };
}

/** Paradas da linha no dia, na ordem, por sentido */
export async function paradasDaLinha(numero: string, dia: DiaSemana) {
  const [vinculos, paradas] = await Promise.all([carregarVinculos(), carregarTodasParadas()]);
  const porId = new Map(paradas.map(p => [p.id, p]));
  const n = numero.toUpperCase();
  const lista = (sentido: string) =>
    vinculos
      .filter(v => String(v.linha_id).toUpperCase() === n && v.sentido === sentido && (!v.dia_semana || v.dia_semana === 'todos' || v.dia_semana === dia))
      .sort((a, b) => a.ordem_sequencial - b.ordem_sequencial)
      .map(v => porId.get(String(v.parada_id)))
      .filter((p): p is Parada => Boolean(p));
  return { ida: lista('IDA'), volta: lista('VOLTA') };
}

export async function carregarAvisos(): Promise<Aviso[]> {
  try {
    return await carregarJson<Aviso[]>('/api/avisos', 'avisos.json', (b: { avisos?: Aviso[] }) => b.avisos ?? []);
  } catch {
    return [];
  }
}

export interface LocalConhecido {
  nome: string;
  bairro?: string;
  cep?: string;
  lat: number;
  lng: number;
  tipo?: string;
  apelidos?: string[];
  destaque?: boolean;
}

/** Lugares conhecidos de Natal (com a entrada certa), bairros e CEPs — a mesma base do site */
export const carregarLocais = () => carregarJson<LocalConhecido[]>('/dados/locais-natal.json', 'locais-natal.json');

/** Paradas no formato do motor do Como chegar */
export async function paradasDaRede(): Promise<ParadaRede[]> {
  return (await carregarTodasParadas()).map(p => ({ id: p.id, nome: p.nome, tipo: p.tipo, lat: p.coord[1], lng: p.coord[0] }));
}
