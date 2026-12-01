/**
 * Início: mapa em tela cheia com a rede do dia, busca no topo e o painel de baixo com o aviso do dia
 * e as paradas perto de você (GPS).
 */
import { Camera, GeoJSONSource, Layer, Map, UserLocation, type CameraRef } from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone } from '../../componentes/Icone';
import { PlacaLinha, Texto } from '../../componentes/Texto';
import { carregarParadas, tracadosDoDia, type Parada } from '../../dados/api';
import { useDados } from '../../dados/contexto';
import { useSalvos } from '../../dados/salvos';
import { distanciaM } from '../../nucleo/regras';
import { cores, ESTILO_MAPA, raio } from '../../tema';

const CENTRO_NATAL: [number, number] = [-35.225, -5.79];

type EstadoGps = 'pedindo' | 'ok' | 'negado' | 'erro';

export default function TelaMapa() {
  const margem = useSafeAreaInsets();
  const camera = useRef<CameraRef>(null);
  const { hoje, erro, recarregar, semConexao } = useDados();
  const salvos = useSalvos();
  const [rede, setRede] = useState<GeoJSON.FeatureCollection | null>(null);
  const [paradas, setParadas] = useState<Parada[]>([]);
  const [posicao, setPosicao] = useState<[number, number] | null>(null);
  const [gps, setGps] = useState<EstadoGps>('pedindo');

  useEffect(() => {
    tracadosDoDia(hoje.diaSemana).then(setRede).catch(() => setRede(null));
    carregarParadas().then(setParadas).catch(() => setParadas([]));
  }, [hoje.diaSemana]);

  async function localizar(voar = true) {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGps('negado');
        return;
      }
      const pos =
        (await Location.getLastKnownPositionAsync()) ??
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      const coord: [number, number] = [pos.coords.longitude, pos.coords.latitude];
      setPosicao(coord);
      setGps('ok');
      if (voar) camera.current?.flyTo({ center: coord, zoom: 15.5, duration: 900 });
    } catch {
      setGps('erro');
    }
  }

  useEffect(() => {
    localizar();
  }, []);

  /** As 4 paradas mais perto, que funcionam no dia de hoje */
  const perto = useMemo(() => {
    if (!posicao || !paradas.length) return [];
    return paradas
      .filter(p => !p.dias.length || p.dias.includes(hoje.diaSemana))
      .map(p => ({ ...p, metros: distanciaM(posicao, p.coord) }))
      .sort((a, b) => a.metros - b.metros)
      .slice(0, 4);
  }, [posicao, paradas, hoje.diaSemana]);

  const geoPerto = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: perto.map(p => ({ type: 'Feature' as const, properties: { id: p.id }, geometry: { type: 'Point' as const, coordinates: p.coord } }))
    }),
    [perto]
  );

  const avisoDia = hoje.domingo
    ? `Hoje é domingo${hoje.feriado ? ` e feriado (${hoje.feriado.nome})` : ''}: horários de domingo${hoje.tarifaZero ? ' e Tarifa Zero' : ''}.`
    : hoje.feriado
      ? `Hoje é feriado (${hoje.feriado.nome}): frota de domingo, tarifa normal.`
      : null;

  return (
    <View style={{ flex: 1, backgroundColor: cores.mapa }}>
      <Map style={{ flex: 1 }} mapStyle={ESTILO_MAPA} logo={false} compass={false} attributionPosition={{ top: margem.top + 120, right: 8 }}>
        <Camera ref={camera} initialViewState={{ center: CENTRO_NATAL, zoom: 11.6 }} />
        {rede && (
          <GeoJSONSource id="rede" data={rede}>
            <Layer
              id="rede-linhas"
              type="line"
              layout={{ 'line-join': 'round', 'line-cap': 'round' }}
              paint={{ 'line-color': ['coalesce', ['get', 'cor'], cores.marca], 'line-width': 2.4, 'line-opacity': 0.55 }}
            />
          </GeoJSONSource>
        )}
        <GeoJSONSource id="paradas-perto" data={geoPerto}>
          <Layer
            id="paradas-perto-circulo"
            type="circle"
            paint={{ 'circle-radius': 7, 'circle-color': '#FFFFFF', 'circle-stroke-color': cores.marca, 'circle-stroke-width': 3 }}
          />
        </GeoJSONSource>
        {gps === 'ok' && <UserLocation accuracy />}
      </Map>

      {/* Busca e atalhos */}
      <View style={{ position: 'absolute', left: 16, right: 16, top: margem.top + 12, gap: 10 }}>
        <Pressable
          accessibilityRole="search"
          accessibilityLabel="Para onde você vai?"
          onPress={() => router.push('/como-chegar')}
          style={{
            height: 56,
            borderRadius: raio.medio,
            backgroundColor: cores.cartao,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            paddingHorizontal: 16,
            elevation: 6,
            shadowColor: '#0A1626',
            shadowOpacity: 0.16,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 6 }
          }}
        >
          <Icone nome="busca" />
          <Texto peso="forte" style={{ fontSize: 17, color: cores.sub }}>
            Para onde você vai?
          </Texto>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[
            { rotulo: 'Casa', icone: 'casa' as const, lugar: salvos.casa, qual: 'casa' },
            { rotulo: 'Trabalho', icone: 'trabalho' as const, lugar: salvos.trabalho, qual: 'trabalho' }
          ].map(a => (
            <Pressable
              key={a.rotulo}
              accessibilityRole="button"
              accessibilityLabel={a.lugar ? `Como chegar em ${a.rotulo}` : `Salvar ${a.rotulo}`}
              onPress={() =>
                router.push(
                  a.lugar
                    ? { pathname: '/como-chegar', params: { destino: a.rotulo, lat: String(a.lugar.lat), lng: String(a.lugar.lng) } }
                    : { pathname: '/como-chegar', params: { salvar: a.qual } }
                )
              }
              style={{ height: 36, paddingHorizontal: 14, borderRadius: 999, backgroundColor: cores.cartao, flexDirection: 'row', alignItems: 'center', gap: 6, elevation: 3 }}
            >
              <Icone nome={a.icone} tamanho={16} espessura={2.4} />
              <Texto peso="forte" style={{ fontSize: 14 }}>
                {a.rotulo}
              </Texto>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Painel de baixo */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          maxHeight: '48%',
          backgroundColor: cores.cartao,
          borderTopLeftRadius: raio.grande,
          borderTopRightRadius: raio.grande,
          paddingBottom: 10,
          elevation: 12,
          shadowColor: '#0A1626',
          shadowOpacity: 0.16,
          shadowRadius: 20
        }}
      >
        <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: cores.linha, alignSelf: 'center', marginTop: 10, marginBottom: 6 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Centralizar na minha localização"
          onPress={() => localizar()}
          style={{ position: 'absolute', right: 16, top: -68, width: 52, height: 52, borderRadius: raio.medio, backgroundColor: cores.cartao, alignItems: 'center', justifyContent: 'center', elevation: 6 }}
        >
          <Icone nome="mira" cor={cores.link} tamanho={24} />
        </Pressable>

        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, gap: 10, paddingBottom: 6 }}>
          {erro && (
            <Pressable onPress={recarregar} style={{ padding: 12, borderRadius: 16, backgroundColor: cores.alertaFundo }}>
              <Texto style={{ color: cores.alertaTinta }}>Sem conexão com o BuzuRota. Toque para tentar de novo.</Texto>
            </Pressable>
          )}
          {!erro && semConexao && (
            <View style={{ padding: 10, borderRadius: 14, backgroundColor: cores.suave }}>
              <Texto style={{ fontSize: 13, color: cores.sub }}>Sem internet: usando os dados salvos no celular.</Texto>
            </View>
          )}
          {avisoDia && (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: 16, backgroundColor: cores.alertaFundo }}>
              <Icone nome="calendario" cor={cores.alertaTinta} tamanho={20} />
              <Texto style={{ flex: 1, color: cores.alertaTinta, fontSize: 14 }}>{avisoDia}</Texto>
            </View>
          )}

          <Texto peso="titulo" style={{ fontSize: 19 }}>
            Paradas perto de você
          </Texto>

          {gps === 'pedindo' && <ActivityIndicator color={cores.marca} />}
          {(gps === 'negado' || gps === 'erro') && (
            <Pressable onPress={() => localizar()} style={{ padding: 14, borderRadius: 18, backgroundColor: cores.suave }}>
              <Texto peso="forte">{gps === 'negado' ? 'Permita a localização para ver as paradas perto de você.' : 'Não foi possível achar sua localização.'}</Texto>
              <Texto style={{ color: cores.link, marginTop: 4 }}>Tentar de novo</Texto>
            </Pressable>
          )}
          {perto.map(p => (
            <View key={p.id} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, borderRadius: 18, backgroundColor: cores.suave }}>
              <View style={{ width: 48, height: 44, borderRadius: 14, backgroundColor: cores.marca, alignItems: 'center', justifyContent: 'center' }}>
                <Texto peso="titulo" style={{ color: '#FFFFFF', fontSize: 12 }}>
                  {p.metros < 1000 ? Math.round(p.metros / 10) * 10 : (p.metros / 1000).toFixed(1).replace('.', ',')}
                </Texto>
                <Texto style={{ color: '#FFFFFF', fontSize: 10 }}>{p.metros < 1000 ? 'm' : 'km'}</Texto>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Texto peso="titulo" style={{ fontSize: 15 }} numberOfLines={1}>
                  {p.nome}
                </Texto>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {p.linhas.slice(0, 6).map(n => (
                    <Pressable key={n} accessibilityRole="link" accessibilityLabel={`Linha ${n}`} onPress={() => router.push(`/linha/${encodeURIComponent(n)}`)}>
                      <PlacaLinha numero={n} />
                    </Pressable>
                  ))}
                  {!p.linhas.length && <Texto style={{ fontSize: 13, color: cores.sub }}>Sem linhas neste dia</Texto>}
                </View>
              </View>
              <Texto peso="forte" style={{ fontSize: 13, color: cores.sub }}>
                {Math.max(1, Math.round(p.metros / 72))} min
              </Texto>
            </View>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}
