/**
 * Viagem guiada: mapa do trajeto, passo a passo e, com "Iniciar", o GPS acompanha a viagem e
 * o celular vibra quando o ônibus estiver chegando à parada de descer (ou de trocar de ônibus).
 * Nesta versão o acompanhamento funciona com o app aberto (tela ligada).
 */
import { Camera, GeoJSONSource, Layer, Map, UserLocation, type CameraRef } from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone } from '../componentes/Icone';
import { PlacaLinha, Texto } from '../componentes/Texto';
import { useDados } from '../dados/contexto';
import { desenharViagem, viagemEscolhida, type TrechoDesenhado } from '../dados/trajeto';
import { distanciaM, formatarReais, tarifaDaLinha } from '../nucleo/regras';
import { cores, ESTILO_MAPA, raio } from '../tema';

/** A que distância da parada de descer o celular avisa (≈ 1 parada antes) */
const DISTANCIA_AVISO_M = 450;

export default function TelaViagem() {
  const margem = useSafeAreaInsets();
  const camera = useRef<CameraRef>(null);
  const { linhaPorNumero, regras } = useDados();
  const viagem = viagemEscolhida();
  const [trechos, setTrechos] = useState<TrechoDesenhado[]>([]);
  const [guiando, setGuiando] = useState(false);
  const [alerta, setAlerta] = useState<string | null>(null);
  const avisados = useRef(new Set<number>());
  const vigia = useRef<Location.LocationSubscription | null>(null);

  useEffect(() => {
    if (viagem) desenharViagem(viagem.solucao, viagem.dia).then(setTrechos).catch(() => setTrechos([]));
    return () => vigia.current?.remove();
  }, [viagem]);

  const s = viagem?.solucao;

  const geo = useMemo(() => {
    if (!viagem || !s) return null;
    const o: [number, number] = [viagem.origem.lng, viagem.origem.lat];
    const d: [number, number] = [viagem.destino.lng, viagem.destino.lat];
    const emb: [number, number] = [s.embarque.lng, s.embarque.lat];
    const des: [number, number] = [s.desembarque.lng, s.desembarque.lat];
    const linha = (coords: [number, number][], tipo: string, cor: string) => ({ type: 'Feature' as const, properties: { tipo, cor }, geometry: { type: 'LineString' as const, coordinates: coords } });
    const ponto = (c: [number, number], tipo: string) => ({ type: 'Feature' as const, properties: { tipo }, geometry: { type: 'Point' as const, coordinates: c } });
    return {
      linhas: {
        type: 'FeatureCollection' as const,
        features: [
          linha([o, emb], 'pe', cores.sub),
          ...trechos.filter(t => t.paradas.length > 1).map(t => linha(t.paradas.map(p => p.coord), 'onibus', t.cor)),
          linha([des, d], 'pe', cores.sub)
        ]
      },
      pontos: {
        type: 'FeatureCollection' as const,
        features: [ponto(o, 'origem'), ponto(emb, 'parada'), ...s.transferencias.map(t => ponto([t.lng, t.lat], 'parada')), ponto(des, 'parada'), ponto(d, 'destino')]
      },
      limites: [o, d, emb, des, ...trechos.flatMap(t => t.paradas.map(p => p.coord))]
    };
  }, [viagem, s, trechos]);

  // enquadra o trajeto inteiro
  useEffect(() => {
    if (!geo) return;
    const xs = geo.limites.map(c => c[0]);
    const ys = geo.limites.map(c => c[1]);
    const t = setTimeout(
      () => camera.current?.fitBounds([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], { padding: { top: 90, bottom: 40, left: 40, right: 40 }, duration: 600 }),
      300
    );
    return () => clearTimeout(t);
  }, [geo]);

  async function iniciar() {
    if (!s) return;
    if (guiando) {
      vigia.current?.remove();
      vigia.current = null;
      setGuiando(false);
      setAlerta(null);
      return;
    }
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      setAlerta('Permita a localização para a viagem guiada.');
      return;
    }
    avisados.current.clear();
    setGuiando(true);
    setAlerta('Viagem guiada ligada: deixe o app aberto. O celular vibra perto da parada de descer.');
    vigia.current = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, distanceInterval: 25, timeInterval: 5000 }, pos => {
      const aqui: [number, number] = [pos.coords.longitude, pos.coords.latitude];
      s.trechos.forEach((t, i) => {
        if (avisados.current.has(i) || !t.desembarqueCoord) return;
        const alvo: [number, number] = [t.desembarqueCoord.lng, t.desembarqueCoord.lat];
        if (distanciaM(aqui, alvo) <= DISTANCIA_AVISO_M) {
          avisados.current.add(i);
          Vibration.vibrate([0, 600, 300, 600, 300, 600]);
          const ultima = i === s.trechos.length - 1;
          setAlerta(ultima ? `Prepare-se para descer: ${t.paradaDesembarqueNome}` : `Prepare-se para descer e trocar para a ${s.trechos[i + 1].numero}: ${t.paradaDesembarqueNome}`);
        }
      });
    });
  }

  if (!viagem || !s || !geo) {
    return (
      <View style={{ flex: 1, padding: 24, paddingTop: margem.top + 24, gap: 12, backgroundColor: cores.fundo }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={() => router.back()}>
          <Icone nome="voltar" />
        </Pressable>
        <Texto peso="titulo">Escolha uma opção no Como chegar.</Texto>
      </View>
    );
  }

  const primeira = linhaPorNumero(s.linhas[0]?.numero ?? '');
  const tarifa = primeira ? tarifaDaLinha(primeira, regras) : null;

  return (
    <View style={{ flex: 1, backgroundColor: cores.mapa }}>
      <Map style={{ height: '42%' }} mapStyle={ESTILO_MAPA} logo={false} compass={false}>
        <Camera ref={camera} initialViewState={{ center: [viagem.origem.lng, viagem.origem.lat], zoom: 13 }} />
        <GeoJSONSource id="viagem-linhas" data={geo.linhas}>
          <Layer id="viagem-pe" type="line" filter={['==', ['get', 'tipo'], 'pe']} paint={{ 'line-color': cores.sub, 'line-width': 4, 'line-dasharray': [1, 2] }} layout={{ 'line-cap': 'round' }} />
          <Layer
            id="viagem-onibus"
            type="line"
            filter={['==', ['get', 'tipo'], 'onibus']}
            paint={{ 'line-color': ['coalesce', ['get', 'cor'], cores.marca], 'line-width': 6 }}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="viagem-pontos" data={geo.pontos}>
          <Layer
            id="viagem-pontos-c"
            type="circle"
            paint={{
              'circle-radius': ['match', ['get', 'tipo'], 'parada', 7, 8],
              'circle-color': ['match', ['get', 'tipo'], 'origem', cores.sol, 'destino', cores.marca, '#FFFFFF'],
              'circle-stroke-color': cores.marca,
              'circle-stroke-width': 3
            }}
          />
        </GeoJSONSource>
        {guiando && <UserLocation accuracy />}
      </Map>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Voltar às opções"
        onPress={() => router.back()}
        style={{ position: 'absolute', left: 16, top: margem.top + 8, width: 44, height: 44, borderRadius: 14, backgroundColor: cores.cartao, alignItems: 'center', justifyContent: 'center', elevation: 6 }}
      >
        <Icone nome="voltar" />
      </Pressable>

      <View style={{ flex: 1, marginTop: -24, borderTopLeftRadius: raio.grande, borderTopRightRadius: raio.grande, backgroundColor: cores.cartao }}>
        <ScrollView contentContainerStyle={{ padding: 18, gap: 4, paddingBottom: 16 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
            <Texto peso="titulo" style={{ fontSize: 21, flex: 1 }} numberOfLines={2}>
              {s.tempoEstimadoMin} min até {viagem.destino.nome}
            </Texto>
            {tarifa && (
              <Texto peso="titulo" style={{ color: tarifa.gratis ? cores.okTinta : cores.tinta }}>
                {tarifa.gratis ? 'R$ 0,00' : formatarReais(tarifa.valor)}
              </Texto>
            )}
          </View>

          <Passo icone="pessoa" titulo={`Caminhe ${s.embarque.tempoMinutos} min até a parada`} texto={`${s.embarque.nome} • ${s.embarque.distanciaPeMetros} m`} />
          {s.trechos.map((t, i) => {
            const linha = linhaPorNumero(t.numero);
            const qtd = trechos[i]?.paradas.length;
            return (
              <View key={`${t.numero}-${i}`}>
                <Passo
                  placa={t.numero}
                  titulo={`Pegue a ${t.numero} (${t.sentido === 'IDA' ? 'ida' : 'volta'})`}
                  texto={`${linha?.nome ?? ''}${qtd ? ` • ${Math.max(1, qtd - 1)} paradas` : ''}`}
                  forte
                />
                <Passo
                  icone="bandeira"
                  titulo={i === s.trechos.length - 1 ? `Desça em ${t.paradaDesembarqueNome}` : `Desça em ${t.paradaDesembarqueNome} e troque de ônibus`}
                  texto={i === s.trechos.length - 1 ? `Caminhe ${s.desembarque.tempoMinutos} min até ${viagem.destino.nome}` : 'Integração gratuita em até 90 min'}
                />
              </View>
            );
          })}
        </ScrollView>

        <View style={{ paddingHorizontal: 16, paddingBottom: margem.bottom + 14, gap: 10 }}>
          {alerta && (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: 16, backgroundColor: cores.alertaFundo }}>
              <Icone nome="sino" cor={cores.alertaTinta} />
              <Texto style={{ flex: 1, color: cores.alertaTinta, fontSize: 14 }}>{alerta}</Texto>
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={iniciar}
            style={{ height: 56, borderRadius: raio.medio, backgroundColor: guiando ? cores.marca : cores.sol, alignItems: 'center', justifyContent: 'center' }}
          >
            <Texto peso="titulo" style={{ fontSize: 17, color: guiando ? '#FFFFFF' : cores.tinta }}>
              {guiando ? 'Encerrar viagem guiada' : 'Iniciar viagem guiada'}
            </Texto>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function Passo({ icone, placa, titulo, texto, forte }: { icone?: 'pessoa' | 'bandeira'; placa?: string; titulo: string; texto: string; forte?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingVertical: 8 }}>
      <View style={{ width: 36, alignItems: 'center' }}>{placa ? <PlacaLinha numero={placa} /> : icone ? <Icone nome={icone} cor={cores.sub} /> : null}</View>
      <View style={{ flex: 1 }}>
        <Texto peso="titulo" style={{ fontSize: forte ? 16 : 15 }}>
          {titulo}
        </Texto>
        {texto ? <Texto style={{ fontSize: 13, color: cores.sub }}>{texto}</Texto> : null}
      </View>
    </View>
  );
}
