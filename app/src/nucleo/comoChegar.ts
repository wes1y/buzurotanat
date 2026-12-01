/**
 * Motor do "Como chegar" — o mesmo do site (js/dados.js), em TypeScript puro, sem depender de tela.
 * Pode ser usado pelo app, por testes no Node e, no futuro, trocado por outra implementação
 * (ex.: um módulo nativo) sem mexer nas telas.
 *
 * Grafo:
 *  - nó de parada `P:<parada>` e nó "dentro do ônibus" `L:<linha>:<sentido>:<parada>`;
 *  - embarque custa a espera média da linha (metade do intervalo do edital, de 2 a 15 min);
 *  - descer para trocar de ônibus custa 10 min de incômodo (integração);
 *  - andar no ônibus custa distância ÷ velocidade da linha (extensão ÷ tempo de ciclo do edital);
 *  - no fim de um sentido o ônibus segue no outro (terminal / retorno);
 *  - paradas a até 85 m se ligam a pé.
 * Dijkstra em camadas de integrações (0..N), com rodadas proibindo a 1ª linha para achar alternativas.
 */

export type DiaRede = 'dias_uteis_sabados' | 'domingos_feriados' | 'todos';

export interface ParadaRede {
  id: string;
  nome: string;
  tipo?: string;
  lat: number;
  lng: number;
}

export interface VinculoRede {
  linha_id: string;
  dia_semana?: string;
  sentido: string;
  parada_id: string;
  ordem_sequencial: number;
  distancia_acumulada_metros?: number;
}

export interface LinhaRede {
  numero: string;
  nome?: string;
  cor?: string;
  lote?: string;
  tipo?: string;
  categoria_edital?: string;
  operacao?: {
    extensao_ida_volta_km?: number | null;
    tempo_ciclo_min?: number | null;
    intervalo_du?: number | null;
    intervalo_sab?: number | null;
    intervalo_dom?: number | null;
  } | null;
}

export interface Ponto {
  lat: number;
  lng: number;
}

export interface OpcoesViagem {
  maxBaldeacoes?: number;
  limiteCaminhadaMetros?: number;
  /** hora da viagem em Brasília (0–23); padrão: agora */
  hora?: number;
}

export interface TrechoOnibus {
  numero: string;
  sentido: string;
  sentidoDesembarque?: string;
  paradaEmbarqueId: string;
  paradaEmbarqueNome: string;
  paradaDesembarqueId: string;
  paradaDesembarqueNome: string;
  embarqueCoord: Ponto | null;
  desembarqueCoord: Ponto | null;
  distanciaMetros: number;
}

export interface PontoViagem {
  id: string;
  nome: string;
  tipo?: string;
  lat: number;
  lng: number;
  distanciaPeMetros?: number;
  tempoMinutos?: number;
  ordem?: number;
}

export interface SolucaoViagem {
  tipo: 'direta' | 'transferencia';
  numTransferencias: number;
  custoDijkstraMin: number;
  tempoEstimadoMin: number;
  esperaEstimadaMin: number;
  totalMetros: number;
  distanciaTrechoMetros: number;
  acessoEmbarqueMetros: number;
  acessoDesembarqueMetros: number;
  acessoMaximoMetros: number;
  embarque: PontoViagem;
  transferencia: PontoViagem | null;
  transferencias: PontoViagem[];
  desembarque: PontoViagem;
  trechos: TrechoOnibus[];
  linhas: { numero: string; sentido: string; nome: string; cor: string; lote: string; categoria_edital: string }[];
  selos?: string[];
  alternativa?: boolean;
}

// ---- Constantes (iguais às do site) ----
const LIMITE_CAMINHADA_PADRAO_METROS = 1200;
const VELOCIDADE_CAMINHADA_M_S = 1.2;
const VELOCIDADE_ONIBUS_M_MIN = 333.3;
const CAMINHADA_CONFORTAVEL_METROS = 400;
const FATOR_CAMINHADA_CURTA = 1.5;
const FATOR_CAMINHADA_LONGA = 3.0;
const PENALIDADE_INTEGRACAO_MIN = 10;
const TEMPO_REAL_INTEGRACAO_MIN = 3;
const ESPERA_PADRAO_MIN = 8;
const ESPERA_MAXIMA_MIN = 15;
const FATOR_CAMINHADA_URBANA = 1.3;
const RAIO_TERRA_METROS = 6371000;
const MAX_OPCOES_VIAGEM = 10;
const HORA_FIM_MADRUGADA = 4;

function distanciaGeodesica(lat1: number, lng1: number, lat2: number, lng2: number) {
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return RAIO_TERRA_METROS * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const distanciaPe = (a: Ponto, b: Ponto) => Math.round(distanciaGeodesica(a.lat, a.lng, b.lat, b.lng) * FATOR_CAMINHADA_URBANA);

function custoCaminhadaMinutos(m: number) {
  const mPorMin = VELOCIDADE_CAMINHADA_M_S * 60;
  const curta = Math.min(m, CAMINHADA_CONFORTAVEL_METROS);
  const longa = Math.max(0, m - CAMINHADA_CONFORTAVEL_METROS);
  return Number(((curta / mPorMin) * FATOR_CAMINHADA_CURTA + (longa / mPorMin) * FATOR_CAMINHADA_LONGA).toFixed(2));
}

const tempoRealCaminhadaMinutos = (m: number) => Math.max(1, Math.round(m / (VELOCIDADE_CAMINHADA_M_S * 60)));

/** Hora atual em Brasília, qualquer que seja o fuso do aparelho */
export function horaBrasilia(data = new Date()) {
  return new Date(data.getTime() - 3 * 3600 * 1000).getUTCHours();
}

interface Aresta {
  destino: string;
  custoMin: number;
  distanciaMetros: number;
  tipoAresta: 'embarque' | 'baldeacao_desembarque' | 'onibus' | 'caminhada_conexao';
  linhaId?: string;
  sentido?: string;
  paradaId: string;
  continuacao?: boolean;
}

interface Grafo {
  parAtivas: Map<string, ParadaRede>;
  adjacencia: Map<string, Aresta[]>;
}

interface Acesso {
  parada: ParadaRede;
  distanciaPeMetros: number;
  tempoRealMin: number;
  custoDijkstraMin: number;
}

export function criarMotorViagem(dados: { paradas: ParadaRede[]; vinculos: VinculoRede[]; linhas: LinhaRede[] }) {
  const linhasPorNumero = new Map(dados.linhas.map(l => [String(l.numero).toUpperCase(), l]));
  const grafos = new Map<string, Grafo>();
  const memoVelocidade = new Map<string, number>();

  const linhaDe = (n: string) => linhasPorNumero.get(String(n).toUpperCase());

  function esperaMediaLinhaMin(numero: string, dia: string) {
    const op = linhaDe(numero)?.operacao ?? {};
    const intervalo = Number(dia === 'domingos_feriados' ? op.intervalo_dom : op.intervalo_du || op.intervalo_sab);
    if (!Number.isFinite(intervalo) || intervalo <= 0) return ESPERA_PADRAO_MIN;
    return Math.min(ESPERA_MAXIMA_MIN, Math.max(2, intervalo / 2));
  }

  function velocidadeLinhaMPorMin(numero: string) {
    const chave = String(numero).toUpperCase();
    const memo = memoVelocidade.get(chave);
    if (memo !== undefined) return memo;
    const op = linhaDe(chave)?.operacao;
    const ext = Number(op?.extensao_ida_volta_km);
    const ciclo = Number(op?.tempo_ciclo_min);
    const v = ext > 0 && ciclo > 0 ? Math.min(600, Math.max(150, (ext * 1000) / ciclo)) : VELOCIDADE_ONIBUS_M_MIN;
    memoVelocidade.set(chave, v);
    return v;
  }

  function ehCorujao(numero: string) {
    const l = linhaDe(numero);
    if (l) return l.tipo === 'noturna';
    return /^C-?\d+$/i.test(String(numero));
  }

  function grafoDoDia(diaSemana: DiaRede): Grafo {
    const chaveDia = diaSemana === 'todos' ? 'dias_uteis_sabados' : diaSemana;
    const pronto = grafos.get(chaveDia);
    if (pronto) return pronto;

    const parAtivas = new Map(dados.paradas.map(p => [String(p.id), p]));
    const sequencias = new Map<string, VinculoRede[]>();
    for (const v of dados.vinculos) {
      if (!parAtivas.has(String(v.parada_id))) continue;
      if (v.dia_semana && v.dia_semana !== 'todos' && v.dia_semana !== chaveDia) continue;
      const ch = `${v.linha_id}|${v.sentido}`;
      if (!sequencias.has(ch)) sequencias.set(ch, []);
      sequencias.get(ch)!.push(v);
    }

    const adjacencia = new Map<string, Aresta[]>();
    const add = (no: string, a: Aresta) => {
      const l = adjacencia.get(no);
      if (l) l.push(a);
      else adjacencia.set(no, [a]);
    };

    for (const [ch, lista] of sequencias) {
      lista.sort((a, b) => a.ordem_sequencial - b.ordem_sequencial);
      const [linhaId, sentido] = ch.split('|');
      for (let i = 0; i < lista.length; i++) {
        const atual = lista[i];
        const noParada = `P:${atual.parada_id}`;
        const noEmbarcado = `L:${linhaId}:${sentido}:${atual.parada_id}`;
        add(noParada, { destino: noEmbarcado, custoMin: esperaMediaLinhaMin(linhaId, chaveDia), distanciaMetros: 0, tipoAresta: 'embarque', linhaId, sentido, paradaId: String(atual.parada_id) });
        add(noEmbarcado, { destino: noParada, custoMin: PENALIDADE_INTEGRACAO_MIN, distanciaMetros: 0, tipoAresta: 'baldeacao_desembarque', linhaId, sentido, paradaId: String(atual.parada_id) });
        if (i + 1 < lista.length) {
          const prox = lista[i + 1];
          const delta = Math.max(30, (prox.distancia_acumulada_metros || 0) - (atual.distancia_acumulada_metros || 0));
          add(noEmbarcado, {
            destino: `L:${linhaId}:${sentido}:${prox.parada_id}`,
            custoMin: Number((delta / velocidadeLinhaMPorMin(linhaId)).toFixed(2)),
            distanciaMetros: delta,
            tipoAresta: 'onibus',
            linhaId,
            sentido,
            paradaId: String(prox.parada_id)
          });
        }
      }
    }

    // o ônibus continua no outro sentido (terminal / retorno)
    for (const [ch, lista] of sequencias) {
      const [linhaId, sentido] = ch.split('|');
      const outro = sentido === 'IDA' ? 'VOLTA' : 'IDA';
      const seguinte = sequencias.get(`${linhaId}|${outro}`);
      if (!lista.length || !seguinte?.length) continue;
      const ultima = lista[lista.length - 1];
      const primeira = seguinte[0];
      const pU = parAtivas.get(String(ultima.parada_id));
      const pP = parAtivas.get(String(primeira.parada_id));
      if (!pU || !pP) continue;
      const metros = Math.max(30, distanciaGeodesica(pU.lat, pU.lng, pP.lat, pP.lng) * 1.3);
      if (metros > 3000) continue;
      add(`L:${linhaId}:${sentido}:${ultima.parada_id}`, {
        destino: `L:${linhaId}:${outro}:${primeira.parada_id}`,
        custoMin: Number((metros / velocidadeLinhaMPorMin(linhaId)).toFixed(2)),
        distanciaMetros: Math.round(metros),
        tipoAresta: 'onibus',
        continuacao: true,
        linhaId,
        sentido: outro,
        paradaId: String(primeira.parada_id)
      });
    }

    // paradas vizinhas (até 85 m) ligadas a pé
    const arr = [...parAtivas.values()];
    for (let i = 0; i < arr.length; i++) {
      const pA = arr[i];
      for (let j = i + 1; j < arr.length; j++) {
        const pB = arr[j];
        if (Math.abs(pA.lat - pB.lat) > 0.0008 || Math.abs(pA.lng - pB.lng) > 0.0008) continue;
        const d = distanciaGeodesica(pA.lat, pA.lng, pB.lat, pB.lng);
        if (d <= 85) {
          const m = Math.round(d * 1.3);
          const c = custoCaminhadaMinutos(m);
          add(`P:${pA.id}`, { destino: `P:${pB.id}`, custoMin: c, distanciaMetros: m, tipoAresta: 'caminhada_conexao', paradaId: pB.id });
          add(`P:${pB.id}`, { destino: `P:${pA.id}`, custoMin: c, distanciaMetros: m, tipoAresta: 'caminhada_conexao', paradaId: pA.id });
        }
      }
    }

    const grafo = { parAtivas, adjacencia };
    grafos.set(chaveDia, grafo);
    return grafo;
  }

  function registrarSolucao(
    chEstadoFinal: string,
    infoDest: Acesso,
    custoTotal: number,
    prev: Map<string, { anterior: string | null; aresta: Aresta | null; acessoOrigem?: Acesso; no: string }>,
    parAtivas: Map<string, ParadaRede>,
    dia: string,
    solucoes: Map<string, SolucaoViagem>
  ): boolean {
    const passos: Aresta[] = [];
    let cursor: string | null = chEstadoFinal;
    let acessoOrigem: Acesso | null = null;
    while (cursor) {
      const reg = prev.get(cursor);
      if (!reg) break;
      if (reg.acessoOrigem) acessoOrigem = reg.acessoOrigem;
      if (reg.aresta) passos.push(reg.aresta);
      cursor = reg.anterior;
    }
    if (!acessoOrigem || !passos.length) return false;
    passos.reverse();

    const trechos: TrechoOnibus[] = [];
    let trecho: TrechoOnibus | null = null;
    for (const a of passos) {
      if (a.tipoAresta === 'embarque') {
        const pE = parAtivas.get(a.paradaId);
        trecho = {
          numero: a.linhaId!,
          sentido: a.sentido!,
          paradaEmbarqueId: a.paradaId,
          paradaEmbarqueNome: pE ? pE.nome : 'Parada de embarque',
          paradaDesembarqueId: a.paradaId,
          paradaDesembarqueNome: pE ? pE.nome : 'Parada de desembarque',
          embarqueCoord: pE ? { lat: pE.lat, lng: pE.lng } : null,
          desembarqueCoord: pE ? { lat: pE.lat, lng: pE.lng } : null,
          distanciaMetros: 0
        };
        trechos.push(trecho);
      } else if (a.tipoAresta === 'onibus' && trecho) {
        trecho.distanciaMetros += a.distanciaMetros;
        if (a.continuacao) trecho.sentidoDesembarque = a.sentido;
        trecho.paradaDesembarqueId = a.paradaId;
        const pD = parAtivas.get(a.paradaId);
        if (pD) {
          trecho.paradaDesembarqueNome = pD.nome;
          trecho.desembarqueCoord = { lat: pD.lat, lng: pD.lng };
        }
      }
    }

    if (!trechos.length || trechos.some(t => t.distanciaMetros < 200)) return false;
    if (new Set(trechos.map(t => t.numero)).size !== trechos.length) return false;

    const assinatura = trechos.map(t => `${t.numero}(${t.sentido})`).join('>');
    const existente = solucoes.get(assinatura);
    if (existente && existente.custoDijkstraMin <= custoTotal) return false;

    const pEmb = parAtivas.get(trechos[0].paradaEmbarqueId) ?? acessoOrigem.parada;
    const pDes = parAtivas.get(trechos[trechos.length - 1].paradaDesembarqueId) ?? infoDest.parada;
    const transferencias: PontoViagem[] = [];
    for (let i = 0; i < trechos.length - 1; i++) {
      const p = parAtivas.get(trechos[i].paradaDesembarqueId);
      if (p) transferencias.push({ id: p.id, nome: p.nome, tipo: p.tipo, lat: p.lat, lng: p.lng, ordem: i + 1 });
    }
    const numTransferencias = Math.max(0, trechos.length - 1);
    const distanciaTrechoMetros = trechos.reduce((s, t) => s + t.distanciaMetros, 0);
    const espera = trechos.reduce((s, t) => s + esperaMediaLinhaMin(t.numero, dia), 0);
    const tempoEstimadoMin = Math.round(
      acessoOrigem.tempoRealMin +
        infoDest.tempoRealMin +
        espera +
        trechos.reduce((s, t) => s + t.distanciaMetros / velocidadeLinhaMPorMin(t.numero), 0) +
        numTransferencias * TEMPO_REAL_INTEGRACAO_MIN
    );

    solucoes.set(assinatura, {
      tipo: numTransferencias === 0 ? 'direta' : 'transferencia',
      numTransferencias,
      custoDijkstraMin: Number(custoTotal.toFixed(1)),
      tempoEstimadoMin,
      esperaEstimadaMin: Math.round(espera),
      totalMetros: Math.round(acessoOrigem.distanciaPeMetros + distanciaTrechoMetros + infoDest.distanciaPeMetros),
      distanciaTrechoMetros: Math.round(distanciaTrechoMetros),
      acessoEmbarqueMetros: acessoOrigem.distanciaPeMetros,
      acessoDesembarqueMetros: infoDest.distanciaPeMetros,
      acessoMaximoMetros: Math.max(acessoOrigem.distanciaPeMetros, infoDest.distanciaPeMetros),
      embarque: { id: pEmb.id, nome: `${pEmb.nome} (${trechos[0].sentido})`, tipo: pEmb.tipo, lat: pEmb.lat, lng: pEmb.lng, distanciaPeMetros: acessoOrigem.distanciaPeMetros, tempoMinutos: acessoOrigem.tempoRealMin },
      transferencia: transferencias[0] ?? null,
      transferencias,
      desembarque: { id: pDes.id, nome: pDes.nome, tipo: pDes.tipo, lat: pDes.lat, lng: pDes.lng, distanciaPeMetros: infoDest.distanciaPeMetros, tempoMinutos: infoDest.tempoRealMin },
      trechos,
      linhas: trechos.map(t => {
        const l = linhaDe(t.numero);
        return {
          numero: t.numero,
          sentido: t.sentido,
          nome: l?.nome ?? `Linha ${t.numero}`,
          cor: l?.cor ?? '#162652',
          lote: l?.lote ?? '1',
          categoria_edital: l?.categoria_edital ?? 'Convencional'
        };
      })
    });
    return true;
  }

  interface Acessos {
    origens: Acesso[];
    destinos: Map<string, Acesso>;
  }

  /** Paradas a pé da origem e do destino (calculadas uma vez por pedido, não a cada rodada) */
  function calcularAcessos(origem: Ponto, destino: Ponto, dia: DiaRede, limite: number): Acessos {
    const { parAtivas } = grafoDoDia(dia);
    const origens: Acesso[] = [];
    const destinos = new Map<string, Acesso>();
    for (const p of parAtivas.values()) {
      const dO = distanciaPe(origem, p);
      if (dO <= limite) origens.push({ parada: p, distanciaPeMetros: dO, tempoRealMin: tempoRealCaminhadaMinutos(dO), custoDijkstraMin: custoCaminhadaMinutos(dO) });
      const dD = distanciaPe(p, destino);
      if (dD <= limite) destinos.set(p.id, { parada: p, distanciaPeMetros: dD, tempoRealMin: tempoRealCaminhadaMinutos(dD), custoDijkstraMin: custoCaminhadaMinutos(dD) });
    }
    return { origens, destinos };
  }

  function dijkstra(acessos: Acessos, dia: DiaRede, maxBaldeacoes: number, permitida: (n: string) => boolean): SolucaoViagem[] {
    const { parAtivas, adjacencia } = grafoDoDia(dia);
    if (!parAtivas.size || !adjacencia.size) return [];
    const { origens, destinos } = acessos;
    if (!origens.length || !destinos.size) return [];

    const dist = new Map<string, number>();
    const prev = new Map<string, { anterior: string | null; aresta: Aresta | null; acessoOrigem?: Acesso; no: string }>();
    const heap: { chEstado: string; no: string; custo: number; baldeacoes: number }[] = [];
    const push = (item: (typeof heap)[number]) => {
      heap.push(item);
      let i = heap.length - 1;
      while (i > 0) {
        const pai = (i - 1) >> 1;
        if (heap[pai].custo <= heap[i].custo) break;
        [heap[pai], heap[i]] = [heap[i], heap[pai]];
        i = pai;
      }
    };
    const pop = () => {
      const topo = heap[0];
      const ult = heap.pop()!;
      if (heap.length) {
        heap[0] = ult;
        let i = 0;
        for (;;) {
          let m = i;
          const e = 2 * i + 1;
          const d = 2 * i + 2;
          if (e < heap.length && heap[e].custo < heap[m].custo) m = e;
          if (d < heap.length && heap[d].custo < heap[m].custo) m = d;
          if (m === i) break;
          [heap[i], heap[m]] = [heap[m], heap[i]];
          i = m;
        }
      }
      return topo;
    };

    for (const po of origens) {
      const no = `P:${po.parada.id}`;
      const ch = `${no}|B0`;
      dist.set(ch, po.custoDijkstraMin);
      prev.set(ch, { anterior: null, aresta: null, acessoOrigem: po, no });
      push({ chEstado: ch, no, custo: po.custoDijkstraMin, baldeacoes: 0 });
    }

    const solucoes = new Map<string, SolucaoViagem>();
    // Corte: opções com custo acima de (melhor × 2 + 20) nunca são mostradas (ver classificar).
    // A melhor pode ser descartada depois (integração inútil) e a seguinte custa no máximo +5 min:
    // com folga de 45 min o corte nunca tira uma opção que apareceria, e poupa muito tempo.
    let melhor = Infinity;
    while (heap.length) {
      const { chEstado, no, custo, baldeacoes } = pop();
      if (custo > melhor * 2 + 45) break;
      if (custo > (dist.get(chEstado) ?? Infinity) || baldeacoes > maxBaldeacoes) continue;
      if (no.startsWith('L:')) {
        const paradaId = no.split(':').slice(3).join(':');
        const infoDest = destinos.get(paradaId);
        if (infoDest) {
          const total = custo + infoDest.custoDijkstraMin;
          if (registrarSolucao(chEstado, infoDest, total, prev, parAtivas, dia, solucoes) && total < melhor) melhor = total;
        }
      }
      for (const a of adjacencia.get(no) ?? []) {
        if (a.tipoAresta === 'embarque' && !permitida(a.linhaId!)) continue;
        const nb = a.tipoAresta === 'baldeacao_desembarque' ? baldeacoes + 1 : baldeacoes;
        if (nb > maxBaldeacoes) continue;
        const proxCh = `${a.destino}|B${nb}`;
        const novo = custo + a.custoMin;
        if (novo < (dist.get(proxCh) ?? Infinity)) {
          dist.set(proxCh, novo);
          prev.set(proxCh, { anterior: chEstado, aresta: a, no: a.destino });
          push({ chEstado: proxCh, no: a.destino, custo: novo, baldeacoes: nb });
        }
      }
    }
    return [...solucoes.values()].sort((a, b) => a.custoDijkstraMin - b.custoDijkstraMin);
  }

  const caminhadaTotal = (s: SolucaoViagem) => (s.acessoEmbarqueMetros || 0) + (s.acessoDesembarqueMetros || 0);

  function classificar(opcoes: SolucaoViagem[]): SolucaoViagem[] {
    const ordenadas = [...opcoes].sort((a, b) => a.custoDijkstraMin - b.custoDijkstraMin);
    if (!ordenadas.length) return [];
    const limite = ordenadas[0].custoDijkstraMin * 2 + 20;
    const chave = (s: SolucaoViagem) => s.linhas.map(l => String(l.numero).toUpperCase()).join('>');
    const existentes = new Map(ordenadas.map(s => [chave(s), s]));
    const trocaInutil = (s: SolucaoViagem) => {
      const nums = s.linhas.map(l => String(l.numero).toUpperCase());
      for (let n = 1; n < nums.length; n++) {
        const menor = existentes.get(nums.slice(0, n).join('>'));
        if (menor && menor.custoDijkstraMin <= s.custoDijkstraMin + 5) return true;
      }
      return false;
    };
    const viaveis = ordenadas.filter(s => s.custoDijkstraMin <= limite && !trocaInutil(s));
    const lugares = new Set([viaveis[0]]);
    const porIntegracoes = new Map<number, number>();
    for (const s of viaveis) {
      const k = s.numTransferencias;
      if ((porIntegracoes.get(k) || 0) < 2 && lugares.size < MAX_OPCOES_VIAGEM) {
        lugares.add(s);
        porIntegracoes.set(k, (porIntegracoes.get(k) || 0) + 1);
      }
    }
    for (const s of viaveis) {
      if (lugares.size >= MAX_OPCOES_VIAGEM) break;
      lugares.add(s);
    }
    const [primeira, ...resto] = viaveis.filter(s => lugares.has(s));
    resto.sort((a, b) => a.numTransferencias - b.numTransferencias || a.tempoEstimadoMin - b.tempoEstimadoMin);
    const escolhidas = [primeira, ...resto].map((s, i) => ({ ...s, selos: [] as string[], alternativa: i > 0 }));
    const rec = escolhidas[0];
    rec.selos.push('recomendada');
    const marcar = (selo: string, valor: (s: SolucaoViagem) => number, melhor: (s: SolucaoViagem) => boolean) => {
      const alvo = escolhidas.slice(1).reduce<(typeof escolhidas)[number] | null>((m, s) => (!m || valor(s) < valor(m) ? s : m), null);
      if (alvo && melhor(alvo)) alvo.selos.push(selo);
    };
    marcar('menos_caminhada', caminhadaTotal, s => caminhadaTotal(s) < caminhadaTotal(rec) - 100);
    marcar('menos_integracoes', s => s.numTransferencias, s => s.numTransferencias < rec.numTransferencias);
    marcar('mais_rapida', s => s.tempoEstimadoMin, s => s.tempoEstimadoMin < rec.tempoEstimadoMin - 3);
    return escolhidas;
  }

  function alternativas(origem: Ponto, destino: Ponto, dia: DiaRede, limite: number, maxBaldeacoes: number, permitida: (n: string) => boolean) {
    const todas = new Map<string, SolucaoViagem>();
    const proibidas = new Set<string>();
    const acessos = calcularAcessos(origem, destino, dia, limite);
    for (let rodada = 0; rodada < 8; rodada++) {
      const sols = dijkstra(acessos, dia, maxBaldeacoes, n => permitida(n) && !proibidas.has(n));
      if (!sols.length) break;
      for (const s of sols) {
        const ch = s.trechos.map(t => `${t.numero}(${t.sentido})`).join('>');
        const atual = todas.get(ch);
        if (!atual || atual.custoDijkstraMin > s.custoDijkstraMin) todas.set(ch, s);
      }
      proibidas.add(sols[0].trechos[0].numero);
    }
    const ordenadas = [...todas.values()].sort((a, b) => a.custoDijkstraMin - b.custoDijkstraMin);
    const custoDireto = new Map<string, number>();
    for (const s of ordenadas) if (s.trechos.length === 1 && !custoDireto.has(s.trechos[0].numero)) custoDireto.set(s.trechos[0].numero, s.custoDijkstraMin);
    const uteis = ordenadas.filter(s => {
      if (s.trechos.length === 1) return true;
      const p = s.trechos[0].numero;
      return !(custoDireto.has(p) && custoDireto.get(p)! <= s.custoDijkstraMin + 5);
    });
    const porPrimeira = new Map<string, number>();
    const variadas = uteis.filter(s => {
      const p = s.trechos[0].numero;
      const q = porPrimeira.get(p) || 0;
      if (q >= 2) return false;
      porPrimeira.set(p, q + 1);
      return true;
    });
    return classificar(variadas);
  }

  /** Opções de viagem de `origem` a `destino` no dia (madrugada: só Corujão; de dia: sem Corujão) */
  function calcular(origem: Ponto, destino: Ponto, dia: DiaRede = 'dias_uteis_sabados', opcoes: OpcoesViagem = {}): SolucaoViagem[] {
    const limite = opcoes.limiteCaminhadaMetros || LIMITE_CAMINHADA_PADRAO_METROS;
    const maxBaldeacoes = opcoes.maxBaldeacoes ?? 2;
    const hora = Number.isInteger(opcoes.hora) ? (opcoes.hora as number) : horaBrasilia();
    const madrugada = hora >= 0 && hora < HORA_FIM_MADRUGADA;
    return alternativas(origem, destino, dia, limite, maxBaldeacoes, n => ehCorujao(n) === madrugada);
  }

  return { calcular, esperaMediaLinhaMin, velocidadeLinhaMPorMin };
}
