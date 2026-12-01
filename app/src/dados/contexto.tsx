/** Dados compartilhados pelas telas: linhas, regras do dia e avisos */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { carregarAvisos, carregarIndice, type Aviso, type Linha } from './api';
import { situacaoDoDia, type RegrasServidor } from '../nucleo/regras';

interface Contexto {
  linhas: Linha[];
  regras: RegrasServidor;
  avisos: Aviso[];
  hoje: ReturnType<typeof situacaoDoDia>;
  carregando: boolean;
  erro: string | null;
  recarregar: () => void;
  linhaPorNumero: (numero: string) => Linha | undefined;
  avisosDaLinha: (numero: string) => Aviso[];
}

const DadosContexto = createContext<Contexto | null>(null);

export function DadosProvider({ children }: { children: ReactNode }) {
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [regras, setRegras] = useState<RegrasServidor>({});
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    setErro(null);
    Promise.all([carregarIndice(), carregarAvisos()])
      .then(([indice, av]) => {
        if (!ativo) return;
        setLinhas(
          [...(indice.linhas ?? [])].sort((a, b) => String(a.numero).localeCompare(String(b.numero), 'pt-BR', { numeric: true }))
        );
        setRegras(indice.regras ?? {});
        setAvisos(av);
      })
      .catch(e => ativo && setErro(e instanceof Error ? e.message : 'Sem conexão com o BuzuRota.'))
      .finally(() => ativo && setCarregando(false));
    return () => {
      ativo = false;
    };
  }, [tentativa]);

  const recarregar = useCallback(() => setTentativa(t => t + 1), []);

  const valor = useMemo<Contexto>(() => {
    const porNumero = new Map(linhas.map(l => [String(l.numero).toUpperCase(), l]));
    return {
      linhas,
      regras,
      avisos,
      hoje: situacaoDoDia(regras),
      carregando,
      erro,
      recarregar,
      linhaPorNumero: n => porNumero.get(String(n).toUpperCase()),
      avisosDaLinha: n => avisos.filter(a => (a.linhas ?? []).includes(String(n).toUpperCase()))
    };
  }, [linhas, regras, avisos, carregando, erro, recarregar]);

  return <DadosContexto.Provider value={valor}>{children}</DadosContexto.Provider>;
}

export function useDados() {
  const c = useContext(DadosContexto);
  if (!c) throw new Error('useDados fora do DadosProvider');
  return c;
}
