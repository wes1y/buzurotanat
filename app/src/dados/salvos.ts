/**
 * Salvos: Casa, Trabalho e as linhas que a pessoa segue. Ficam só no celular (sem conta).
 * As linhas seguidas também vão para o servidor junto com o código de notificação do aparelho,
 * para a pessoa receber os avisos que a equipe publicar para essas linhas (ver notificacoes.ts).
 */
import { Directory, File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';

export interface LugarSalvo {
  nome: string;
  lat: number;
  lng: number;
}

export interface Salvos {
  casa: LugarSalvo | null;
  trabalho: LugarSalvo | null;
  linhas: string[];
  /** ids dos avisos já vistos, para marcar "aviso novo" nas linhas seguidas */
  avisosVistos: string[];
}

const VAZIO: Salvos = { casa: null, trabalho: null, linhas: [], avisosVistos: [] };
let estado: Salvos = VAZIO;
let carregado = false;
const ouvintes = new Set<() => void>();

function arquivo() {
  const d = new Directory(Paths.document, 'dados');
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return new File(d, 'salvos.json');
}

function carregar() {
  if (carregado) return;
  carregado = true;
  try {
    const f = arquivo();
    if (f.exists) estado = { ...VAZIO, ...JSON.parse(f.textSync()) };
  } catch {
    estado = VAZIO;
  }
}

function gravar(novo: Salvos) {
  estado = novo;
  ouvintes.forEach(fn => fn());
  arquivo()
    .write(JSON.stringify(novo))
    .catch(() => {});
}

export function lerSalvos(): Salvos {
  carregar();
  return estado;
}

export function useSalvos(): Salvos {
  return useSyncExternalStore(
    fn => {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
    lerSalvos
  );
}

export const salvarLugar = (qual: 'casa' | 'trabalho', lugar: LugarSalvo | null) => gravar({ ...lerSalvos(), [qual]: lugar });

export function alternarLinha(numero: string) {
  const s = lerSalvos();
  const n = numero.toUpperCase();
  const linhas = s.linhas.includes(n) ? s.linhas.filter(l => l !== n) : [...s.linhas, n].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  gravar({ ...s, linhas });
  return linhas.includes(n);
}

export function marcarAvisosVistos(ids: string[]) {
  const s = lerSalvos();
  const novos = ids.filter(id => !s.avisosVistos.includes(id));
  if (novos.length) gravar({ ...s, avisosVistos: [...s.avisosVistos, ...novos].slice(-200) });
}
