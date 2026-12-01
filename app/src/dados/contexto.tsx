/** Dados compartilhados pelas telas: linhas, regras do dia e avisos */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { assinarAtualizacoes, carregarAvisos, carregarIndice, estaSemConexao, type Aviso, type Linha } from './api';
import { situacaoDoDia, type RegrasServidor } from '../nucleo/regras';

interface Contexto {
  linhas: Linha[];
  regras: RegrasServidor;
  avisos: Aviso[];
  hoje: ReturnType<typeof situacaoDoDia>;
  carregando: boolean;
  erro: string | null;
  /** abriu com a cópia do aparelho e não conseguiu falar com o servidor */
  semConexao: boolean;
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
  const [semConexao, setSemConexao] = useState(false);

  // chegou versão nova de linhas ou avisos (publicada no painel): recarrega sem fechar o app
  useEffect(
    () =>
      assinarAtualizacoes(nome => {
        if (nome === 'linhas.json' || nome === 'avisos.json') setTentativa(t => t + 1);
      }),
    []
  );

  // a conferência com o servidor roda em segundo plano: olha o resultado alguns segundos depois
  useEffect(() => {
    const t = setTimeout(() => setSemConexao(estaSemConexao()), 6000);
    return () => clearTimeout(t);
  }, [tentativa]);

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
      semConexao,
      recarregar,
      linhaPorNumero: n => porNumero.get(String(n).toUpperCase()),
      avisosDaLinha: n => avisos.filter(a => (a.linhas ?? []).includes(String(n).toUpperCase()))
    };
  }, [linhas, regras, avisos, carregando, erro, semConexao, recarregar]);

  return <DadosContexto.Provider value={valor}>{children}</DadosContexto.Provider>;
}

export function useDados() {
  const c = useContext(DadosContexto);
  if (!c) throw new Error('useDados fora do DadosProvider');
  return c;
}
