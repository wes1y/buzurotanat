/**
 * Busca de lugar para o Como chegar — a mesma lógica do site (js/dados.js):
 * 1) lugares conhecidos de Natal (com a entrada certa) e paradas, na hora e sem internet;
 * 2) Photon (OpenStreetMap) para ruas, números e estabelecimentos;
 * 3) ViaCEP quando a pessoa digita um CEP.
 * Os mapas abertos têm poucos números de casa: quando o número não existe, a sugestão aponta a
 * rua e avisa que é aproximado.
 */
import { carregarLocais, carregarTodasParadas } from './api';
import { distanciaM } from '../nucleo/regras';

export interface Sugestao {
  titulo: string;
  subtitulo: string;
  lat: number;
  lng: number;
  tipo: 'lugar' | 'parada' | 'rua' | 'endereco' | 'cep';
  aproximado?: boolean;
}

const BBOX_PHOTON = '-35.45,-6.05,-35.10,-5.60';

export const normalizar = (s: string) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

async function buscarJson<T>(url: string, ms = 4500): Promise<T | null> {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), ms);
  try {
    const r = await fetch(url, { headers: { 'Accept-Language': 'pt-BR' }, signal: controle.signal });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null; // sem internet: a base local continua funcionando
  } finally {
    clearTimeout(timer);
  }
}

/** "Rua Tal, 123" → { rua: 'Rua Tal', numero: '123' } */
function separarNumero(texto: string) {
  const m = /^(.*\D)[,\s]+(?:n[º°o.]?\s*)?(\d{1,5})\s*[a-zA-Z]?\s*$/.exec(texto.trim());
  if (!m || m[1].trim().length < 3) return { rua: texto.trim(), numero: null as string | null };
  return { rua: m[1].replace(/[,\s]+$/, '').trim(), numero: m[2] };
}

/** Sugestões que não dependem de internet: lugares conhecidos e paradas em uso */
export async function buscarLocal(consulta: string): Promise<Sugestao[]> {
  const q = normalizar(consulta);
  if (q.length < 2) return [];
  const palavras = q.split(/\s+/).filter(Boolean);
  const [locais, paradas] = await Promise.all([carregarLocais().catch(() => []), carregarTodasParadas().catch(() => [])]);

  const destaque: Sugestao[] = [];
  const outros: Sugestao[] = [];
  for (const l of locais) {
    const texto = normalizar(`${l.nome} ${l.bairro ?? ''} ${l.cep ?? ''} ${(l.apelidos ?? []).join(' ')}`);
    if (!palavras.every(p => texto.includes(p))) continue;
    const s: Sugestao = {
      titulo: l.nome,
      subtitulo: [l.tipo, l.bairro, l.cep ? `CEP ${l.cep}` : ''].filter(Boolean).join(' • '),
      lat: l.lat,
      lng: l.lng,
      tipo: 'lugar'
    };
    (l.destaque ? destaque : outros).push(s);
  }

  const achadas = paradas
    .filter(p => !p.virtual && p.linhas.length && normalizar(`${p.nome} ${p.bairro ?? ''} ${p.tipo ?? ''}`).includes(q))
    .sort((a, b) => Number(/terminal|integra/i.test(b.tipo ?? '')) - Number(/terminal|integra/i.test(a.tipo ?? '')))
    .slice(0, 4)
    .map<Sugestao>(p => ({
      titulo: p.nome,
      subtitulo: [/terminal/i.test(p.tipo ?? '') ? 'Terminal' : 'Parada', p.bairro, `Linhas: ${p.linhas.slice(0, 6).join(', ')}${p.linhas.length > 6 ? ` +${p.linhas.length - 6}` : ''}`]
        .filter(Boolean)
        .join(' • '),
      lat: p.coord[1],
      lng: p.coord[0],
      tipo: 'parada'
    }));

  return [...destaque.slice(0, 3), ...achadas, ...outros];
}

interface FeaturePhoton {
  geometry?: { coordinates?: [number, number] };
  properties?: Record<string, string | undefined>;
}

async function buscarPhoton(texto: string, numero: string | null): Promise<Sugestao[] | null> {
  const json = await buscarJson<{ features?: FeaturePhoton[] }>(
    `https://photon.komoot.io/api/?q=${encodeURIComponent(texto)}&lat=-5.80&lon=-35.21&limit=12&lang=default&bbox=${BBOX_PHOTON}`
  );
  if (!json?.features) return null;
  const itens: (Sugestao & { exato: boolean })[] = [];
  const ruasVistas = new Set<string>();
  for (const f of json.features) {
    const p = f.properties ?? {};
    if (p.osm_value === 'bus_stop' || p.osm_value === 'platform' || p.osm_key === 'boundary') continue;
    const [lng, lat] = f.geometry?.coordinates ?? [];
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    const bairro = p.district || p.locality || p.suburb;
    const municipio = p.city || p.county;
    const sufixo = municipio && !/^natal\b/i.test(municipio) ? ` — ${municipio}` : '';
    const ehRua = p.osm_key === 'highway' || (p.type === 'street' && !p.housenumber);
    if (ehRua) {
      const chave = `${p.name || p.street}|${bairro ?? ''}`;
      if (ruasVistas.has(chave)) continue;
      ruasVistas.add(chave);
      itens.push({
        titulo: `${p.name || p.street}${numero ? `, ${numero}` : ''}${sufixo}`,
        subtitulo: [bairro, numero ? 'número aproximado' : 'Rua'].filter(Boolean).join(' • '),
        lat,
        lng,
        tipo: 'rua',
        aproximado: Boolean(numero),
        exato: false
      });
      continue;
    }
    const endereco = p.street ? `${p.street}${p.housenumber ? `, ${p.housenumber}` : ''}` : null;
    itens.push({
      titulo: `${p.name || endereco || 'Local'}${sufixo}`,
      subtitulo: (p.name ? [endereco, bairro] : [bairro, municipio]).filter(Boolean).join(' • '),
      lat,
      lng,
      tipo: p.name ? 'lugar' : 'endereco',
      exato: Boolean(numero) && String(p.housenumber ?? '') === numero
    });
  }
  itens.sort((a, b) => Number(b.exato) - Number(a.exato));
  return itens.map(({ exato: _e, ...s }) => s);
}

async function buscarCep(cep: string): Promise<Sugestao[]> {
  const d = await buscarJson<{ erro?: boolean; logradouro?: string; bairro?: string; localidade?: string }>(`https://viacep.com.br/ws/${cep}/json/`);
  if (!d || d.erro) return [];
  const achados = (await buscarPhoton([d.logradouro, d.bairro, d.localidade ?? 'Natal'].filter(Boolean).join(', '), null)) ?? [];
  return achados.slice(0, 2).map(r => ({
    ...r,
    titulo: d.logradouro ? `${d.logradouro}${d.bairro ? ` — ${d.bairro}` : ''}` : r.titulo,
    subtitulo: `CEP ${cep.slice(0, 5)}-${cep.slice(5)} • aproximado`,
    tipo: 'cep' as const,
    aproximado: true
  }));
}

const cache = new Map<string, Sugestao[]>();

/** Sugestões completas (local + internet). `aoParcial` recebe as locais antes da internet responder. */
export async function buscarLugares(consulta: string, aoParcial?: (s: Sugestao[]) => void): Promise<Sugestao[]> {
  const q = normalizar(consulta);
  if (q.length < 2) return [];
  const pronto = cache.get(q);
  if (pronto) return pronto;

  const locais = await buscarLocal(consulta);
  aoParcial?.(locais.slice(0, 8));
  const texto = consulta.trim();
  let online: Sugestao[] = [];
  let respondeu = false;
  if (texto.length >= 3) {
    const digitos = texto.replace(/\D/g, '');
    if (/^\d{5}-?\d{3}$/.test(texto) && digitos.length === 8) {
      online = await buscarCep(digitos);
      respondeu = true;
    } else {
      const ph = await buscarPhoton(texto, separarNumero(texto).numero);
      if (ph) {
        online = ph;
        respondeu = true;
      }
    }
  }

  const destaque = locais.filter(r => r.tipo === 'lugar').slice(0, 3);
  const resto = locais.filter(r => !destaque.includes(r));
  const semRepetir = online.filter(r => !destaque.some(d => distanciaM([d.lng, d.lat], [r.lng, r.lat]) < 150));
  const vistos = new Set<string>();
  const final = [...destaque, ...semRepetir.slice(0, 5), ...resto]
    .filter(r => {
      const k = `${normalizar(r.titulo)}|${r.lat.toFixed(3)}|${r.lng.toFixed(3)}`;
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    })
    .slice(0, 8);
  if (respondeu || final.length) cache.set(q, final);
  if (cache.size > 60) cache.delete(cache.keys().next().value as string);
  return final;
}
