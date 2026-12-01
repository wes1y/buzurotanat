/**
 * Como chegar: origem (sua localização por padrão) e destino, filtros e as opções em cartões.
 * O cálculo é o mesmo do site (src/nucleo/comoChegar.ts), feito no próprio celular.
 */
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Keyboard, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone } from '../componentes/Icone';
import { PlacaLinha, Texto } from '../componentes/Texto';
import { buscarLugares, type Sugestao } from '../dados/busca';
import { useDados } from '../dados/contexto';
import { obterMotor } from '../dados/motor';
import { salvarLugar } from '../dados/salvos';
import { escolherViagem } from '../dados/trajeto';
import type { SolucaoViagem } from '../nucleo/comoChegar';
import { formatarReais, tarifaDaLinha } from '../nucleo/regras';
import { cores, fontes, raio } from '../tema';

interface Lugar {
  nome: string;
  lat: number;
  lng: number;
}

type Filtro = 'agora' | 'caminhada' | 'direta';

const SELOS: Record<string, string> = {
  recomendada: 'RECOMENDADA',
  menos_caminhada: 'MENOS CAMINHADA',
  menos_integracoes: 'MENOS INTEGRAÇÕES',
  mais_rapida: 'MAIS RÁPIDA'
};

export default function TelaComoChegar() {
  const margem = useSafeAreaInsets();
  const params = useLocalSearchParams<{ destino?: string; lat?: string; lng?: string; salvar?: 'casa' | 'trabalho' }>();
  /** veio de Salvos para escolher Casa ou Trabalho: escolher o lugar salva e volta */
  const modoSalvar = params.salvar === 'casa' || params.salvar === 'trabalho' ? params.salvar : null;
  const { hoje, linhaPorNumero, regras } = useDados();
  const [origem, setOrigem] = useState<Lugar | null>(null);
  const [destino, setDestino] = useState<Lugar | null>(
    params.destino && params.lat && params.lng ? { nome: params.destino, lat: Number(params.lat), lng: Number(params.lng) } : null
  );
  const [editando, setEditando] = useState<'origem' | 'destino' | null>(destino ? null : 'destino');
  const [texto, setTexto] = useState('');
  const [sugestoes, setSugestoes] = useState<Sugestao[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>('agora');
  const [opcoes, setOpcoes] = useState<SolucaoViagem[] | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const consulta = useRef(0);

  // origem padrão: onde a pessoa está
  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;
        const pos = (await Location.getLastKnownPositionAsync()) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
        setOrigem(o => o ?? { nome: 'Minha localização', lat: pos.coords.latitude, lng: pos.coords.longitude });
      } catch {
        /* sem GPS: a pessoa escolhe a origem */
      }
    })();
  }, []);

  // sugestões enquanto digita (as locais aparecem na hora, as da internet logo depois)
  useEffect(() => {
    if (!editando) return;
    const minha = ++consulta.current;
    if (texto.trim().length < 2) {
      setSugestoes([]);
      return;
    }
    setBuscando(true);
    const t = setTimeout(() => {
      buscarLugares(texto, parcial => minha === consulta.current && setSugestoes(parcial))
        .then(s => minha === consulta.current && setSugestoes(s))
        .finally(() => minha === consulta.current && setBuscando(false));
    }, 300);
    return () => clearTimeout(t);
  }, [texto, editando]);

  // calcula as opções quando origem e destino estão definidos
  useEffect(() => {
    if (!origem || !destino || editando) return;
    let ativo = true;
    setCalculando(true);
    setAviso(null);
    // deixa a tela mostrar o "calculando" antes do cálculo (que roda no aparelho)
    const t = setTimeout(async () => {
      try {
        const motor = await obterMotor();
        let r = motor.calcular(origem, destino, hoje.diaSemana, { maxBaldeacoes: filtro === 'direta' ? 0 : 2 });
        if (filtro === 'caminhada') r = [...r].sort((a, b) => a.acessoEmbarqueMetros + a.acessoDesembarqueMetros - (b.acessoEmbarqueMetros + b.acessoDesembarqueMetros));
        if (!ativo) return;
        setOpcoes(r);
        if (!r.length) setAviso(filtro === 'direta' ? 'Nenhuma linha direta. Tente com integração.' : 'Nenhuma opção a até 1,2 km de caminhada das paradas.');
      } catch {
        if (ativo) setAviso('Não foi possível calcular agora. Confira a internet e tente de novo.');
      } finally {
        if (ativo) setCalculando(false);
      }
    }, 50);
    return () => {
      ativo = false;
      clearTimeout(t);
    };
  }, [origem, destino, filtro, editando, hoje.diaSemana]);

  function escolher(s: Sugestao) {
    const lugar = { nome: s.titulo, lat: s.lat, lng: s.lng };
    if (modoSalvar) {
      salvarLugar(modoSalvar, lugar);
      router.back();
      return;
    }
    if (editando === 'origem') setOrigem(lugar);
    else setDestino(lugar);
    setEditando(null);
    setTexto('');
    setSugestoes([]);
    Keyboard.dismiss();
  }

  async function usarMinhaLocalizacao() {
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      escolher({ titulo: 'Minha localização', subtitulo: '', lat: pos.coords.latitude, lng: pos.coords.longitude, tipo: 'lugar' });
    } catch {
      setAviso('Não foi possível achar sua localização.');
    }
  }

  function abrirViagem(s: SolucaoViagem) {
    if (!origem || !destino) return;
    escolherViagem({ solucao: s, origem, destino, dia: hoje.diaSemana });
    router.push('/viagem');
  }

  const campo = (tipo: 'origem' | 'destino', valor: Lugar | null, placeholder: string) =>
    editando === tipo ? (
      <TextInput
        autoFocus
        value={texto}
        onChangeText={setTexto}
        placeholder={placeholder}
        placeholderTextColor="rgba(255,255,255,0.6)"
        accessibilityLabel={placeholder}
        style={{ height: 44, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 12, color: '#FFFFFF', fontFamily: fontes.forte, fontSize: 15 }}
      />
    ) : (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${placeholder}: ${valor?.nome ?? 'não escolhido'}`}
        onPress={() => {
          setEditando(tipo);
          setTexto('');
          setOpcoes(null);
        }}
        style={{ height: 44, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 12, justifyContent: 'center' }}
      >
        <Texto peso="forte" numberOfLines={1} style={{ color: valor ? '#FFFFFF' : 'rgba(255,255,255,0.6)', fontSize: 15 }}>
          {valor?.nome ?? placeholder}
        </Texto>
      </Pressable>
    );

  return (
    <View style={{ flex: 1, backgroundColor: cores.fundo }}>
      <View style={{ paddingTop: margem.top + 8, paddingHorizontal: 16, paddingBottom: 14, backgroundColor: cores.marca, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            onPress={() => (editando && (origem || destino) ? setEditando(null) : router.back())}
            style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Icone nome="voltar" cor="#FFFFFF" />
          </Pressable>
          <Texto peso="titulo" style={{ color: '#FFFFFF', fontSize: 20 }}>
            {modoSalvar ? `Salvar ${modoSalvar === 'casa' ? 'Casa' : 'Trabalho'}` : 'Como chegar'}
          </Texto>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ width: 14, alignItems: 'center', paddingVertical: 16 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: cores.sol }} />
            <View style={{ flex: 1, width: 2, backgroundColor: 'rgba(255,255,255,0.4)', marginVertical: 4 }} />
            <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: '#FFFFFF' }} />
          </View>
          <View style={{ flex: 1, gap: 8 }}>
            {!modoSalvar && campo('origem', origem, 'De onde você sai?')}
            {campo('destino', destino, modoSalvar ? 'Busque o endereço ou lugar' : 'Para onde você vai?')}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Inverter origem e destino"
            onPress={() => {
              setOrigem(destino);
              setDestino(origem);
            }}
            style={{ width: 42, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Texto peso="titulo" style={{ color: '#FFFFFF', fontSize: 18 }}>
              ⇅
            </Texto>
          </Pressable>
        </View>
        {!editando && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {(
              [
                ['agora', 'Sair agora'],
                ['caminhada', 'Menos caminhada'],
                ['direta', 'Sem integração']
              ] as [Filtro, string][]
            ).map(([f, rotulo]) => (
              <Pressable
                key={f}
                accessibilityRole="button"
                accessibilityState={{ selected: filtro === f }}
                onPress={() => setFiltro(f)}
                style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: filtro === f ? cores.sol : 'rgba(255,255,255,0.12)' }}
              >
                <Texto peso="titulo" style={{ fontSize: 13, color: filtro === f ? cores.tinta : '#FFFFFF' }}>
                  {rotulo}
                </Texto>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>

      {editando ? (
        <FlatList
          data={sugestoes}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(s, i) => `${s.titulo}-${i}`}
          contentContainerStyle={{ padding: 16, gap: 8 }}
          ListHeaderComponent={
            <View style={{ gap: 8 }}>
              <Pressable onPress={usarMinhaLocalizacao} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14, borderRadius: raio.medio, backgroundColor: cores.cartao }}>
                <Icone nome="mira" cor={cores.link} />
                <Texto peso="forte" style={{ color: cores.link }}>
                  Usar minha localização
                </Texto>
              </Pressable>
              {buscando && <ActivityIndicator color={cores.marca} />}
            </View>
          }
          ListEmptyComponent={
            texto.trim().length >= 2 && !buscando ? <Texto style={{ color: cores.sub, textAlign: 'center' }}>Nada encontrado. Tente o nome da rua ou um ponto de referência.</Texto> : undefined
          }
          renderItem={({ item: s }) => (
            <Pressable onPress={() => escolher(s)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14, borderRadius: raio.medio, backgroundColor: cores.cartao }}>
              <Icone nome={s.tipo === 'parada' ? 'onibus' : s.tipo === 'rua' || s.tipo === 'cep' ? 'mapa' : 'bandeira'} cor={cores.sub} />
              <View style={{ flex: 1 }}>
                <Texto peso="titulo" style={{ fontSize: 15 }} numberOfLines={1}>
                  {s.titulo}
                </Texto>
                {s.subtitulo ? (
                  <Texto style={{ fontSize: 13, color: cores.sub }} numberOfLines={1}>
                    {s.subtitulo}
                  </Texto>
                ) : null}
              </View>
            </Pressable>
          )}
        />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: margem.bottom + 24 }}>
          {calculando && (
            <View style={{ padding: 30, alignItems: 'center', gap: 10 }}>
              <ActivityIndicator color={cores.marca} size="large" />
              <Texto style={{ color: cores.sub }}>Calculando as melhores opções…</Texto>
            </View>
          )}
          {!calculando && aviso && (
            <View style={{ padding: 14, borderRadius: raio.medio, backgroundColor: cores.alertaFundo }}>
              <Texto style={{ color: cores.alertaTinta }}>{aviso}</Texto>
            </View>
          )}
          {!calculando && opcoes && opcoes.length > 0 && (
            <Texto peso="forte" style={{ fontSize: 13, color: cores.sub }}>
              {opcoes.length} {opcoes.length === 1 ? 'opção' : 'opções'} • {hoje.diaSemana === 'domingos_feriados' ? 'horários de domingo' : 'dias úteis e sábados'}
              {hoje.tarifaZero ? ' • Tarifa Zero hoje' : ''}
            </Texto>
          )}
          {!calculando &&
            opcoes?.map((s, i) => {
              const primeira = linhaPorNumero(s.linhas[0]?.numero ?? '');
              const op = primeira?.operacao;
              const intervalo = hoje.diaSemana === 'domingos_feriados' ? op?.intervalo_dom : op?.intervalo_du;
              const tarifa = primeira ? tarifaDaLinha(primeira, regras) : null;
              const recomendada = s.selos?.includes('recomendada');
              const selo = s.selos?.[0];
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={`${s.tempoEstimadoMin} minutos, linhas ${s.linhas.map(l => l.numero).join(' e ')}`}
                  onPress={() => abrirViagem(s)}
                  style={{ padding: 14, borderRadius: 20, backgroundColor: cores.cartao, borderWidth: recomendada ? 2 : 0, borderColor: cores.sol, gap: 10 }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Texto peso="titulo" style={{ fontSize: recomendada ? 26 : 22 }}>
                      {s.tempoEstimadoMin} min
                    </Texto>
                    {selo ? (
                      <Texto peso="titulo" style={{ fontSize: 11, color: recomendada ? '#FFFFFF' : cores.sub, backgroundColor: recomendada ? cores.marca : 'transparent', paddingHorizontal: recomendada ? 10 : 0, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' }}>
                        {SELOS[selo] ?? ''}
                      </Texto>
                    ) : (
                      <Texto peso="titulo" style={{ fontSize: 11, color: cores.sub }}>
                        {s.numTransferencias === 0 ? 'DIRETA' : `${s.numTransferencias} INTEGRAÇÃO${s.numTransferencias > 1 ? 'ÕES' : ''}`}
                      </Texto>
                    )}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                      <Icone nome="pessoa" tamanho={16} cor={cores.sub} />
                      <Texto style={{ fontSize: 13, color: cores.sub }}>{s.embarque.tempoMinutos} min</Texto>
                    </View>
                    {s.linhas.map(l => (
                      <View key={l.numero} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Icone nome="seta" tamanho={12} cor={cores.sub} />
                        <PlacaLinha numero={l.numero} />
                      </View>
                    ))}
                    <Icone nome="seta" tamanho={12} cor={cores.sub} />
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                      <Icone nome="pessoa" tamanho={16} cor={cores.sub} />
                      <Texto style={{ fontSize: 13, color: cores.sub }}>{s.desembarque.tempoMinutos} min</Texto>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Texto style={{ flex: 1, fontSize: 13, color: cores.sub }} numberOfLines={1}>
                      Embarque: {s.embarque.nome}
                    </Texto>
                    {tarifa && (
                      <Texto peso="forte" style={{ fontSize: 13, color: tarifa.gratis ? cores.okTinta : cores.sub }}>
                        {tarifa.gratis ? 'R$ 0,00' : formatarReais(tarifa.valor)}
                      </Texto>
                    )}
                  </View>
                  {intervalo ? (
                    <Texto style={{ fontSize: 13, color: cores.sub }}>
                      {s.linhas[0].numero}: um ônibus a cada {Math.round(intervalo)} min
                      {s.numTransferencias ? ' • integração gratuita em até 90 min' : ''}
                    </Texto>
                  ) : null}
                </Pressable>
              );
            })}
          {!calculando && opcoes && opcoes.length > 0 && (
            <Texto style={{ fontSize: 12, color: cores.sub, lineHeight: 17 }}>
              Tempos estimados pelo edital (intervalo e tempo de ciclo de cada linha) e caminhada a 4,3 km/h. Toque numa opção para ver o passo a passo.
            </Texto>
          )}
          {!origem && !calculando && (
            <Texto style={{ color: cores.sub, textAlign: 'center' }}>Escolha de onde você sai (ou permita a localização).</Texto>
          )}
        </ScrollView>
      )}
    </View>
  );
}
