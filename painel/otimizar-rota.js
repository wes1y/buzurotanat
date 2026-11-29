/**
 * painel/otimizar-rota.js — "Otimizar rota" do editor do mapa.
 *
 * Acha no traçado os trechos em que o ônibus faz um caminho sem sentido:
 *  - laços: dá a volta num quarteirão e volta ao mesmo ponto;
 *  - espinhos: entra numa rua e volta pelo mesmo caminho;
 *  - desvios: sai da avenida, roda por ruas paralelas e volta logo adiante.
 * Para cada um, procura um caminho mais curto pelas ruas (OSRM, respeitando o sentido de
 * circulação nas duas pontas). Nada é aplicado sozinho: o editor mostra a lista para revisar.
 *
 * Funciona no navegador (window.BuzuOtimizarRota) e no Node (para testes).
 * Coordenadas sempre em [lng, lat].
 */
(function (raiz) {
  'use strict';

  const R_TERRA = 6371008.8;
  const rad = g => (g * Math.PI) / 180;

  function dist(a, b) {
    const dLat = rad(b[1] - a[1]);
    const dLng = rad(b[0] - a[0]);
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
    return 2 * R_TERRA * Math.asin(Math.min(1, Math.sqrt(s)));
  }

  /** Rumo de a para b, em graus (0 = norte, sentido horário) */
  function rumo(a, b) {
    const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
    const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  }

  const difAngulo = (a, b) => {
    const d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  };

  function comprimento(c, i = 0, j = c.length - 1) {
    let t = 0;
    for (let k = i + 1; k <= j; k++) t += dist(c[k - 1], c[k]);
    return t;
  }

  /** Distância de p ao segmento a-b (aproximação plana, ótima para poucos km) */
  function distSegmento(p, a, b) {
    const kx = Math.cos(rad(p[1])) * 111320;
    const ky = 110540;
    const ax = (a[0] - p[0]) * kx, ay = (a[1] - p[1]) * ky;
    const bx = (b[0] - p[0]) * kx, by = (b[1] - p[1]) * ky;
    const dx = bx - ax, dy = by - ay;
    const L2 = dx * dx + dy * dy;
    const t = L2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0;
    return Math.hypot(ax + t * dx, ay + t * dy);
  }

  function distAoTracado(p, c) {
    let m = Infinity;
    for (let k = 1; k < c.length; k++) m = Math.min(m, distSegmento(p, c[k - 1], c[k]));
    return c.length === 1 ? dist(p, c[0]) : m;
  }

  /** Rumo do traçado chegando em i (usa ~40 m antes) e saindo de j (~40 m depois) */
  function rumoChegada(c, i) {
    let k = i - 1;
    while (k > 0 && dist(c[k], c[i]) < 40) k--;
    return k >= 0 && k < i ? rumo(c[k], c[i]) : null;
  }
  function rumoSaida(c, j) {
    let k = j + 1;
    while (k < c.length - 1 && dist(c[j], c[k]) < 40) k++;
    return k < c.length && k > j ? rumo(c[j], c[k]) : null;
  }

  /** Remove pontos repetidos (menos de 0,5 m do anterior) */
  function semRepetidos(c) {
    const out = [];
    for (const p of c) if (!out.length || dist(out[out.length - 1], p) > 0.5) out.push(p);
    return out;
  }

  const PADRAO = {
    maxTrecho: 2500, // m: tamanho máximo de um desvio a ser considerado
    maxAtalho: 220, // m: distância máxima entre as duas pontas do desvio
    minExcesso: 70, // m: só vale a pena se o caminho tiver pelo menos isto a mais
    protegerParadas: 35 // m: parada servida pela linha a esta distância do desvio o protege
  };

  /**
   * Procura desvios em um sentido do traçado.
   * paradas: [[lng,lat], ...] das paradas que a linha atende neste sentido (protegem o trecho).
   * Retorna [{ i, j, tipo, trecho, atalho, excesso, paradas }] sem sobreposição.
   */
  function detectarDesvios(coords, opcoes = {}) {
    const o = { ...PADRAO, ...opcoes };
    const c = coords;
    const n = c.length;
    if (n < 4) return [];
    const acum = new Float64Array(n);
    for (let k = 1; k < n; k++) acum[k] = acum[k - 1] + dist(c[k - 1], c[k]);
    const paradas = (o.paradas || []).filter(p => Array.isArray(p));

    // Só conta como desvio sem sentido quando o ônibus "volta para a mesma rua e segue em frente":
    // o rumo de chegada no ponto i e o de saída no ponto j são praticamente iguais. Assim as
    // conversões de verdade do itinerário (que mudam de rua) nunca são tocadas.
    // As pontas do traçado (terminal e retorno) ficam de fora.
    const rumosChegada = c.map((_, k) => (k > 0 ? rumoChegada(c, k) : null));
    const rumosSaida = c.map((_, k) => (k < n - 1 ? rumoSaida(c, k) : null));
    const candidatos = [];
    for (let i = 1; i < n - 3; i++) {
      const rA = rumosChegada[i];
      if (rA === null) continue;
      let melhor = null;
      for (let j = i + 2; j < n - 1 && acum[j] - acum[i] <= o.maxTrecho; j++) {
        const d = dist(c[i], c[j]);
        if (d > o.maxAtalho) continue;
        const trecho = acum[j] - acum[i];
        const excesso = trecho - d;
        if (excesso < o.minExcesso) continue;
        const laco = d <= 30;
        if (!laco && !(trecho >= 3 * d && excesso >= 200)) continue;
        const rB = rumosSaida[j];
        const reto = rB !== null && difAngulo(rA, rB) <= 40;
        // laço ou espinho (volta ao mesmo ponto) entra sempre; desvio só se segue reto pela mesma rua
        if (!laco && (!reto || difAngulo(rA, rumo(c[i], c[j])) > 40)) continue;
        if (!melhor || excesso > melhor.excesso) melhor = { i, j, d, trecho, excesso, laco, reto };
      }
      if (melhor) candidatos.push(melhor);
    }
    // escolhe os maiores primeiro, sem sobreposição
    candidatos.sort((a, b) => b.excesso - a.excesso);
    const usados = [];
    const escolhidos = [];
    for (const k of candidatos) {
      if (usados.some(u => !(k.j <= u.i || k.i >= u.j))) continue;
      usados.push(k);
      escolhidos.push(k);
    }
    escolhidos.sort((a, b) => a.i - b.i);

    return escolhidos.map(k => {
      const miolo = c.slice(k.i, k.j + 1);
      const atalho = [c[k.i], c[k.j]];
      // paradas que ficam no desvio e longe do atalho (seriam perdidas)
      const perdidas = paradas.filter(p => distAoTracado(p, miolo) <= o.protegerParadas && distAoTracado(p, atalho) > o.protegerParadas + 15).length;
      // espinho: ida e volta pelo mesmo caminho (o ponto mais distante fica no meio do trecho)
      let tipo = 'desvio';
      if (k.laco) {
        let maisLonge = 0;
        for (let m = k.i; m <= k.j; m++) maisLonge = Math.max(maisLonge, dist(c[k.i], c[m]));
        tipo = maisLonge * 2 >= k.trecho * 0.85 ? 'espinho' : 'laco';
      }
      return {
        i: k.i,
        j: k.j,
        tipo,
        trecho: Math.round(k.trecho),
        atalho: Math.round(k.d),
        excesso: Math.round(k.excesso),
        paradas: perdidas,
        segueReto: k.reto,
        rumoA: rumoChegada(c, k.i),
        rumoB: rumoSaida(c, k.j)
      };
    });
  }

  /**
   * Roteador OSRM (servidor público) de a até b, respeitando o rumo nas duas pontas.
   * Devolve { coords, distancia } ou null.
   */
  async function rotearOsrm(pontos, rumos, opcoes = {}) {
    const base = opcoes.servidor || 'https://router.project-osrm.org';
    const cs = pontos.map(p => `${p[0].toFixed(6)},${p[1].toFixed(6)}`).join(';');
    const brs = rumos.map(r => (Number.isFinite(r) ? `${Math.round(r) % 360},50` : '')).join(';');
    const rads = pontos.map(() => opcoes.raio || 25).join(';');
    const url = `${base}/route/v1/driving/${cs}?overview=full&geometries=geojson&continue_straight=true&bearings=${brs}&radiuses=${rads}`;
    const f = opcoes.fetch || (typeof fetch === 'function' ? fetch : null);
    if (!f) return null;
    const r = await f(url);
    const j = await r.json();
    if (j.code !== 'Ok' || !j.routes?.length) {
      // sem rumo (ponto longe de uma rua no sentido certo) tenta de novo sem exigir o rumo
      if (!opcoes.semRumo && rumos.some(Number.isFinite)) return rotearOsrm(pontos, rumos.map(() => null), { ...opcoes, semRumo: true });
      return null;
    }
    return { coords: j.routes[0].geometry.coordinates, distancia: j.routes[0].distance };
  }

  /**
   * Para cada desvio, calcula a substituição sugerida.
   * Retorna os desvios com { substituto: [[lng,lat]...], novo: metros, ganho: metros, marcar: bool }.
   */
  async function sugerirCorrecoes(coords, desvios, opcoes = {}) {
    const rotear = opcoes.rotear || ((p, r) => rotearOsrm(p, r, opcoes));
    const resultado = [];
    for (const dv of desvios) {
      const a = coords[dv.i];
      const b = coords[dv.j];
      let substituto = null;
      let novo = Infinity;
      try {
        const r = await rotear([a, b], [dv.rumoA, dv.rumoB]);
        if (r && r.coords.length >= 2) {
          // encaixa: começa e termina exatamente nas pontas do desvio
          const meio = r.coords.slice(1, -1).map(p => [Number(p[0].toFixed(6)), Number(p[1].toFixed(6))]);
          const cand = semRepetidos([a, ...meio, b]);
          const len = comprimento(cand);
          if (len < dv.trecho * 0.85) {
            substituto = cand;
            novo = len;
          }
        }
      } catch (_e) {
        /* sem internet ou servidor fora: cai para a ligação direta */
      }
      if (!substituto && dv.atalho <= 30) {
        substituto = [a, b];
        novo = dv.atalho;
      }
      const ganho = substituto ? Math.round(dv.trecho - novo) : 0;
      resultado.push({
        ...dv,
        substituto,
        novo: substituto ? Math.round(novo) : null,
        ganho,
        // marcado para aplicar só quando é seguro: tem alternativa e não perde parada da linha
        marcar: Boolean(substituto) && dv.paradas === 0 && ganho >= 60 && (dv.tipo !== 'laco' || dv.segueReto)
      });
    }
    return resultado;
  }

  /** Aplica as correções escolhidas (de trás para frente para não bagunçar os índices) */
  function aplicarCorrecoes(coords, correcoes) {
    let c = coords.slice();
    const lista = correcoes.filter(k => k.substituto).sort((a, b) => b.i - a.i);
    for (const k of lista) c = [...c.slice(0, k.i), ...k.substituto, ...c.slice(k.j + 1)];
    return semRepetidos(c);
  }

  const api = { detectarDesvios, sugerirCorrecoes, aplicarCorrecoes, rotearOsrm, rumoChegada, rumoSaida, rumo, dist, comprimento, distAoTracado, semRepetidos };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.BuzuOtimizarRota = api;
})(typeof window !== 'undefined' ? window : globalThis);
