/**
 * Trajeto de uma viagem escolhida no Como chegar: as paradas por onde cada ônibus passa entre o
 * embarque e o desembarque (na ordem do vínculo linha × parada), para desenhar no mapa e para
 * a viagem guiada saber quando avisar a descida.
 */
import type { SolucaoViagem, TrechoOnibus } from '../nucleo/comoChegar';
import type { DiaSemana } from '../nucleo/regras';
import { carregarTodasParadas, carregarVinculos, type Parada } from './api';

export interface PontoTrajeto {
  id: string;
  nome: string;
  coord: [number, number];
}

export interface TrechoDesenhado {
  numero: string;
  cor: string;
  paradas: PontoTrajeto[];
}

export async function paradasDoTrecho(trecho: TrechoOnibus, dia: DiaSemana): Promise<PontoTrajeto[]> {
  const [vinculos, paradas] = await Promise.all([carregarVinculos(), carregarTodasParadas()]);
  const porId = new Map<string, Parada>(paradas.map(p => [p.id, p]));
  const sequencia = (sentido: string) =>
    vinculos
      .filter(v => String(v.linha_id).toUpperCase() === trecho.numero.toUpperCase() && v.sentido === sentido && (!v.dia_semana || v.dia_semana === 'todos' || v.dia_semana === dia))
      .sort((a, b) => a.ordem_sequencial - b.ordem_sequencial)
      .map(v => String(v.parada_id));

  const ida = sequencia(trecho.sentido);
  const ini = ida.indexOf(trecho.paradaEmbarqueId);
  let ids: string[];
  if (trecho.sentidoDesembarque && trecho.sentidoDesembarque !== trecho.sentido) {
    // passa pelo terminal/retorno sem descer e segue no outro sentido
    const volta = sequencia(trecho.sentidoDesembarque);
    ids = [...ida.slice(Math.max(0, ini)), ...volta.slice(0, volta.indexOf(trecho.paradaDesembarqueId) + 1)];
  } else {
    const fim = ida.indexOf(trecho.paradaDesembarqueId, Math.max(0, ini));
    ids = ini >= 0 && fim >= ini ? ida.slice(ini, fim + 1) : [trecho.paradaEmbarqueId, trecho.paradaDesembarqueId];
  }
  return ids
    .map(id => porId.get(id))
    .filter((p): p is Parada => Boolean(p))
    .map(p => ({ id: p.id, nome: p.nome, coord: p.coord }));
}

export async function desenharViagem(s: SolucaoViagem, dia: DiaSemana): Promise<TrechoDesenhado[]> {
  return Promise.all(
    s.trechos.map(async (t, i) => ({ numero: t.numero, cor: s.linhas[i]?.cor ?? '#12355B', paradas: await paradasDoTrecho(t, dia) }))
  );
}

// ---- viagem escolhida (passada da tela Como chegar para a de viagem guiada) ----
export interface ViagemEscolhida {
  solucao: SolucaoViagem;
  origem: { nome: string; lat: number; lng: number };
  destino: { nome: string; lat: number; lng: number };
  dia: DiaSemana;
}

let escolhida: ViagemEscolhida | null = null;
export const escolherViagem = (v: ViagemEscolhida) => {
  escolhida = v;
};
export const viagemEscolhida = () => escolhida;
