/**
 * js/utils.js
 * Funções utilitárias de geometria, cálculo geodésico, simplificação (Douglas-Peucker)
 * e deslocamento paralelo cartográfico (técnica Stamen / MetroMatch para evitar sobreposição).
 */

window.BuzuUtils = (function () {
  'use strict';

  const RAIO_TERRA_METROS = 6371000;
  const FATOR_CAMINHADA_URBANA = 1.3; // Distância geodésica × 1,3 conforme edital
  const VELOCIDADE_CAMINHADA_M_POR_MIN = 75; // 4,5 km/h = 75 m/min
  const TOLERANCIA_PADRAO_GRAUS = 0.00005; // ~5,5 metros em Natal-RN

  const LIMITES_NATAL = {
    minLat: -6.15,
    maxLat: -5.55,
    minLng: -35.48,
    maxLng: -35.10
  };

  function grausParaRadianos(graus) {
    return (graus * Math.PI) / 180;
  }

  function calcularDistanciaGeodesica(lat1, lng1, lat2, lng2) {
    const dLat = grausParaRadianos(lat2 - lat1);
    const dLng = grausParaRadianos(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(grausParaRadianos(lat1)) *
        Math.cos(grausParaRadianos(lat2)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return RAIO_TERRA_METROS * c;
  }

  function calcularCaminhada(latOrigem, lngOrigem, latDestino, lngDestino) {
    const distanciaGeodesica = calcularDistanciaGeodesica(latOrigem, lngOrigem, latDestino, lngDestino);
    const distanciaPeMetros = Math.round(distanciaGeodesica * FATOR_CAMINHADA_URBANA);
    const tempoMinutos = Math.max(1, Math.round(distanciaPeMetros / VELOCIDADE_CAMINHADA_M_POR_MIN));

    return {
      distanciaGeodesica: Math.round(distanciaGeodesica),
      distanciaPeMetros,
      tempoMinutos
    };
  }

  function formatarDistancia(metros) {
    if (metros < 1000) {
      return `${Math.round(metros)} m`;
    }
    return `${(metros / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} km`;
  }

  function estaNaAreaDeNatal(lat, lng) {
    return (
      lat >= LIMITES_NATAL.minLat &&
      lat <= LIMITES_NATAL.maxLat &&
      lng >= LIMITES_NATAL.minLng &&
      lng <= LIMITES_NATAL.maxLng
    );
  }

  function distanciaPontoSegmento(p, a, b) {
    let x = a[0];
    let y = a[1];
    let dx = b[0] - x;
    let dy = b[1] - y;

    if (dx !== 0 || dy !== 0) {
      const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
      if (t > 1) {
        x = b[0];
        y = b[1];
      } else if (t > 0) {
        x += dx * t;
        y += dy * t;
      }
    }
    dx = p[0] - x;
    dy = p[1] - y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Simplificação Ramer-Douglas-Peucker (tolerância ~0.00005)
   */
  function simplificarLineString(coords, tolerancia = TOLERANCIA_PADRAO_GRAUS) {
    if (!Array.isArray(coords) || coords.length <= 2) {
      return coords;
    }

    let dmax = 0;
    let indiceMax = 0;
    const ultimo = coords.length - 1;

    for (let i = 1; i < ultimo; i++) {
      const d = distanciaPontoSegmento(coords[i], coords[0], coords[ultimo]);
      if (d > dmax) {
        indiceMax = i;
        dmax = d;
      }
    }

    if (dmax > tolerancia) {
      const parte1 = simplificarLineString(coords.slice(0, indiceMax + 1), tolerancia);
      const parte2 = simplificarLineString(coords.slice(indiceMax), tolerancia);
      return parte1.slice(0, parte1.length - 1).concat(parte2);
    }

    return [coords[0], coords[ultimo]];
  }

  /**
   * Aplica deslocamento perpendicular em metros a uma polilinha [lng, lat].
   * Usado em dois cenários cartográficos:
   * 1. Técnica Stamen/MetroMatch: separar linhas diferentes que compartilham o mesmo corredor viário
   *    para que as 85 linhas nunca virem um borrão sobreposto.
   * 2. Preparação para o futuro: se uma linha tiver duas geometrias separadas ("ida" e "volta"),
   *    desloca ~10m para cada lado. Quando sentido === "ambos" e há apenas 1 traçado ativo, mantém 0m.
   */
  function deslocarPolilinhaMetros(coords, metrosOffset = 0) {
    if (!metrosOffset || !Array.isArray(coords) || coords.length < 2) {
      return coords;
    }

    const grausPorMetro = 1 / 111320;
    const deltaGraus = metrosOffset * grausPorMetro;

    return coords.map((ponto, idx) => {
      const ant = coords[Math.max(0, idx - 1)];
      const prox = coords[Math.min(coords.length - 1, idx + 1)];
      const dx = prox[0] - ant[0];
      const dy = prox[1] - ant[1];
      const comp = Math.sqrt(dx * dx + dy * dy);
      if (comp === 0) return ponto;

      const nx = -dy / comp;
      const ny = dx / comp;
      return [
        Number((ponto[0] + nx * deltaGraus).toFixed(6)),
        Number((ponto[1] + ny * deltaGraus).toFixed(6))
      ];
    });
  }

  /**
   * Projeta um ponto (lat, lng) sobre a polilinha [lng, lat] mais próxima.
   * Retorna a distância em metros, o ponto projetado e o trecho/posição onde ocorreu.
   */
  function projetarPontoNaPolilinha(lat, lng, coords) {
    if (!Array.isArray(coords) || coords.length < 2) return null;

    const metrosPorGrauLat = 111132;
    const metrosPorGrauLng = 111320 * Math.cos(grausParaRadianos(lat));
    const px = lng * metrosPorGrauLng;
    const py = lat * metrosPorGrauLat;

    let melhor = {
      distanciaMetros: Infinity,
      lat,
      lng,
      indiceSegmento: 0,
      fracao: 0
    };

    for (let i = 0; i < coords.length - 1; i++) {
      const a = coords[i];
      const b = coords[i + 1];
      const ax = a[0] * metrosPorGrauLng;
      const ay = a[1] * metrosPorGrauLat;
      const bx = b[0] * metrosPorGrauLng;
      const by = b[1] * metrosPorGrauLat;
      const dx = bx - ax;
      const dy = by - ay;
      const comp2 = dx * dx + dy * dy;

      let t = comp2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / comp2 : 0;
      t = Math.max(0, Math.min(1, t));

      const cx = ax + t * dx;
      const cy = ay + t * dy;
      const d = Math.sqrt((px - cx) * (px - cx) + (py - cy) * (py - cy));

      if (d < melhor.distanciaMetros) {
        melhor = {
          distanciaMetros: d,
          lat: cy / metrosPorGrauLat,
          lng: cx / metrosPorGrauLng,
          indiceSegmento: i,
          fracao: t
        };
      }
    }

    return melhor;
  }

  /**
   * Calcula a distância geodésica acumulada (em metros) ao longo de cada vértice da polilinha.
   */
  function calcularComprimentoAcumulado(coords) {
    const acumulado = [0];
    for (let i = 1; i < coords.length; i++) {
      acumulado.push(
        acumulado[i - 1] +
          calcularDistanciaGeodesica(coords[i - 1][1], coords[i - 1][0], coords[i][1], coords[i][0])
      );
    }
    return acumulado;
  }

  /**
   * Converte uma projeção em distância acumulada (metros) desde o início da polilinha.
   */
  function posicaoNaPolilinha(comprimentoAcumulado, projecao) {
    if (!projecao || !Array.isArray(comprimentoAcumulado) || comprimentoAcumulado.length < 2) return 0;
    const i = Math.max(0, Math.min(projecao.indiceSegmento, comprimentoAcumulado.length - 2));
    const inicio = comprimentoAcumulado[i];
    const fim = comprimentoAcumulado[i + 1];
    return inicio + projecao.fracao * (fim - inicio);
  }

  /**
   * Calcula o deslocamento perpendicular (em metros) para uma feature de linha:
   * - Se sentido === "ida" ou "volta" (futuro), aplica +10m ou -10m.
   * - Se sentido === "ambos" (atual), NUNCA duplica a linha; aplica apenas o offset Stamen/MetroMatch
   *   entre linhas diferentes quando há múltiplos traçados visíveis simultaneamente no corredor.
   */
  function obterCoordenadasCartograficas(coords, sentido = 'ambos', indiceCorredor = 0, totalCorredor = 1) {
    let offsetMetros = 0;

    // Futuro: geometrias separadas para ida e volta
    if (sentido === 'ida') {
      offsetMetros += 10;
    } else if (sentido === 'volta') {
      offsetMetros -= 10;
    }

    // Técnica Stamen / MetroMatch: quando mais de uma linha está visível, distribui lateralmente
    // em faixas paralelas (-12m, -6m, 0m, +6m, +12m) para evitar borrão sobreposto
    if (totalCorredor > 1) {
      const faixa = (indiceCorredor % 5) - 2; // -2, -1, 0, 1, 2
      offsetMetros += faixa * 6;
    }

    return deslocarPolilinhaMetros(coords, offsetMetros);
  }

  function escaparHtml(texto) {
    if (texto === null || texto === undefined) return '';
    return String(texto)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function normalizarTexto(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function calcularBbox(coords) {
    let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity;
    for (const [lng, lat] of coords) {
      if (lng < minLng) minLng = lng;
      if (lat < minLat) minLat = lat;
      if (lng > maxLng) maxLng = lng;
      if (lat > maxLat) maxLat = lat;
    }
    return [minLng, minLat, maxLng, maxLat];
  }

  // ---------------------------------------------------------------- regras (tarifa e feriados)
  // As regras ficam em dados/linhas.json → "regras" e são editadas no painel (abas Tarifas e
  // Feriados). Sem nada configurado valem os padrões abaixo.
  //   regras.tarifa   = { valor_padrao: 5.2, gratis_domingo: true }
  //   regras.feriados = { extras: [{ data: 'MM-DD' | 'AAAA-MM-DD', nome, esfera }], desativados: [chave] }
  // Tarifa Zero de uma linha todos os dias: campo "tarifa_zero": "sempre" na própria linha.
  const TARIFA_PADRAO_REAIS = 5.2;
  let regrasDefinidas = null;

  /** O painel (que não carrega os dados do site) informa as regras por aqui */
  function definirRegras(regras) {
    regrasDefinidas = regras || {};
  }

  function regrasAtuais() {
    return regrasDefinidas || window.BuzuDados?.obterEstado?.()?.indice?.regras || {};
  }

  function tarifaPadrao() {
    const v = Number(regrasAtuais().tarifa?.valor_padrao);
    return Number.isFinite(v) && v >= 0 ? v : TARIFA_PADRAO_REAIS;
  }

  /** Domingo é de Tarifa Zero (nas linhas que rodam aos domingos)? */
  function domingoGratis() {
    return regrasAtuais().tarifa?.gratis_domingo !== false;
  }

  /** Hoje é domingo no horário de Natal (UTC−3), não importa o fuso do aparelho */
  function ehDomingoEmNatal(data = new Date()) {
    try {
      return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Fortaleza', weekday: 'short' }).format(data) === 'Sun';
    } catch (_e) {
      return data.getDay() === 0;
    }
  }

  function linhaTemTarifaZeroSempre(linha) {
    return linha?.tarifa_zero === 'sempre';
  }

  function linhaOperaAosDomingos(linha) {
    return (linha?.dias_disponiveis || []).includes('domingos_feriados');
  }

  // ---------------------------------------------------------------- feriados de Natal/RN
  /** Data de hoje no horário de Natal: { ano, mes, dia, iso: 'AAAA-MM-DD' } */
  function dataEmNatal(data = new Date()) {
    let iso;
    try {
      iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza', year: 'numeric', month: '2-digit', day: '2-digit' }).format(data);
    } catch (_e) {
      const p = n => String(n).padStart(2, '0');
      iso = `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}`;
    }
    const [ano, mes, dia] = iso.split('-').map(Number);
    return { ano, mes, dia, iso };
  }

  /** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher) */
  function domingoDePascoa(ano) {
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

  /**
   * Feriados padrão de Natal: nacionais, do RN e municipais. "chave" identifica cada um para
   * desativar no painel: 'MM-DD' para os de data fixa e 'pascoa±N' para os que dependem da Páscoa.
   * Pontos facultativos (Carnaval, Quarta de Cinzas) não entram: dá para incluir no painel.
   */
  const FERIADOS_PADRAO = [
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

  /**
   * Feriados do ano já com as regras do painel: [{ data, nome, esfera, chave, origem, ativo }].
   * Com opcoes.incluirDesativados os desligados também vêm (ativo: false), para o painel listar.
   */
  function feriadosDoAno(ano, opcoes = {}) {
    const cfg = regrasAtuais().feriados || {};
    const desativados = new Set((cfg.desativados || []).map(String));
    const iso = d => d.toISOString().slice(0, 10);
    const pascoa = domingoDePascoa(ano);
    const dataDaChave = chave => {
      const m = /^pascoa([+-]\d+)$/.exec(chave);
      return m ? iso(new Date(pascoa.getTime() + Number(m[1]) * 86400000)) : `${ano}-${chave}`;
    };
    const lista = FERIADOS_PADRAO.map(f => ({ ...f, data: dataDaChave(f.chave), origem: 'padrao', ativo: !desativados.has(f.chave) }));
    for (const ex of cfg.extras || []) {
      const d = String(ex?.data || '');
      let data = null;
      if (/^\d{2}-\d{2}$/.test(d)) data = `${ano}-${d}`; // todo ano
      else if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d.startsWith(`${ano}-`)) data = d; // só naquele ano
      if (!data) continue;
      lista.push({ chave: d, data, nome: String(ex.nome || 'Feriado'), esfera: ex.esfera || 'municipal', origem: 'painel', ativo: !desativados.has(d) });
    }
    return lista.filter(f => opcoes.incluirDesativados || f.ativo).sort((a, b) => a.data.localeCompare(b.data));
  }

  /** Feriado de hoje em Natal ({ data, nome, esfera }) ou null */
  function feriadoEmNatal(data = new Date()) {
    const hoje = dataEmNatal(data);
    return feriadosDoAno(hoje.ano).find(f => f.data === hoje.iso) || null;
  }

  /**
   * Como o sistema funciona hoje:
   * - domingo: horários de domingo e Tarifa Zero (mesmo se também for feriado);
   * - feriado em outro dia: frota e intervalos de domingo, mas tarifa normal;
   * - demais dias: dias úteis e sábados.
   */
  function situacaoDoDia(data = new Date()) {
    const domingo = ehDomingoEmNatal(data);
    const feriado = feriadoEmNatal(data);
    return {
      domingo,
      feriado,
      diaSemana: domingo || feriado ? 'domingos_feriados' : 'dias_uteis_sabados',
      tarifaZero: domingo && domingoGratis()
    };
  }

  /** Tarifa da linha na data: { valor, gratis, motivo: 'sempre' | 'domingo' | 'padrao' } */
  function tarifaDaLinha(linha, data = new Date()) {
    if (linhaTemTarifaZeroSempre(linha)) return { valor: 0, gratis: true, motivo: 'sempre' };
    if (domingoGratis() && ehDomingoEmNatal(data) && linhaOperaAosDomingos(linha)) return { valor: 0, gratis: true, motivo: 'domingo' };
    return { valor: tarifaPadrao(), gratis: false, motivo: 'padrao' };
  }

  function formatarReais(valor) {
    return `R$ ${Number(valor || 0).toFixed(2).replace('.', ',')}`;
  }

  return {
    dataEmNatal,
    feriadosDoAno,
    feriadoEmNatal,
    situacaoDoDia,
    ehDomingoEmNatal,
    linhaTemTarifaZeroSempre,
    linhaOperaAosDomingos,
    tarifaDaLinha,
    formatarReais,
    tarifaPadrao,
    domingoGratis,
    definirRegras,
    regrasAtuais,
    FERIADOS_PADRAO,
    calcularDistanciaGeodesica,
    calcularCaminhada,
    formatarDistancia,
    estaNaAreaDeNatal,
    simplificarLineString,
    projetarPontoNaPolilinha,
    calcularComprimentoAcumulado,
    posicaoNaPolilinha,
    deslocarPolilinhaMetros,
    obterCoordenadasCartograficas,
    escaparHtml,
    normalizarTexto,
    calcularBbox,
    TOLERANCIA_PADRAO_GRAUS
  };
})();
