/** Ida, volta e mapa da linha: paradas em linha do tempo e o traçado no mapa */
import { Camera, GeoJSONSource, Layer, Map } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { paradasDaLinha, tracadoDaLinha, type Parada } from '../dados/api';
import type { DiaSemana } from '../nucleo/regras';
import { cores, ESTILO_MAPA, raio } from '../tema';
import { Texto } from './Texto';

type Aba = 'ida' | 'volta' | 'mapa';

export function ParadasDaLinha({ numero, dia, cor }: { numero: string; dia: DiaSemana; cor: string }) {
  const [aba, setAba] = useState<Aba>('ida');
  const [paradas, setParadas] = useState<{ ida: Parada[]; volta: Parada[] } | null>(null);
  const [tracado, setTracado] = useState<{ ida: [number, number][]; volta: [number, number][] } | null>(null);

  useEffect(() => {
    paradasDaLinha(numero, dia).then(setParadas).catch(() => setParadas({ ida: [], volta: [] }));
    tracadoDaLinha(numero, dia).then(setTracado).catch(() => setTracado(null));
  }, [numero, dia]);

  const geo = useMemo(() => {
    if (!tracado) return null;
    const todas = [...tracado.ida, ...tracado.volta];
    if (!todas.length) return null;
    const xs = todas.map(c => c[0]);
    const ys = todas.map(c => c[1]);
    return {
      linhas: {
        type: 'FeatureCollection' as const,
        features: [
          { type: 'Feature' as const, properties: { s: 'volta' }, geometry: { type: 'LineString' as const, coordinates: tracado.volta } },
          { type: 'Feature' as const, properties: { s: 'ida' }, geometry: { type: 'LineString' as const, coordinates: tracado.ida } }
        ]
      },
      limites: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as [number, number, number, number]
    };
  }, [tracado]);

  const lista = aba === 'volta' ? paradas?.volta : paradas?.ida;

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, backgroundColor: cores.suave }}>
        {(
          [
            ['ida', `Ida${paradas ? ` (${paradas.ida.length})` : ''}`],
            ['volta', `Volta${paradas ? ` (${paradas.volta.length})` : ''}`],
            ['mapa', 'Mapa']
          ] as [Aba, string][]
        ).map(([a, rotulo]) => (
          <Pressable
            key={a}
            accessibilityRole="button"
            accessibilityState={{ selected: aba === a }}
            onPress={() => setAba(a)}
            style={{ flex: 1, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: aba === a ? cores.cartao : 'transparent' }}
          >
            <Texto peso={aba === a ? 'titulo' : 'forte'} style={{ fontSize: 14 }}>
              {rotulo}
            </Texto>
          </Pressable>
        ))}
      </View>

      {aba === 'mapa' ? (
        geo ? (
          <View style={{ height: 320, borderRadius: raio.medio, overflow: 'hidden' }}>
            <Map style={{ flex: 1 }} mapStyle={ESTILO_MAPA} logo={false} compass={false}>
              <Camera initialViewState={{ bounds: geo.limites, padding: { top: 30, bottom: 30, left: 30, right: 30 } }} />
              <GeoJSONSource id={`linha-${numero}`} data={geo.linhas}>
                <Layer
                  id={`linha-${numero}-tracado`}
                  type="line"
                  layout={{ 'line-cap': 'round', 'line-join': 'round' }}
                  paint={{ 'line-color': ['match', ['get', 's'], 'ida', cor, '#8FA6C4'], 'line-width': ['match', ['get', 's'], 'ida', 5, 4] }}
                />
              </GeoJSONSource>
            </Map>
          </View>
        ) : (
          <Texto style={{ color: cores.sub }}>{tracado === null ? 'Traçado ainda não disponível para este dia.' : ''}</Texto>
        )
      ) : !paradas ? (
        <ActivityIndicator color={cores.marca} />
      ) : !lista?.length ? (
        <Texto style={{ color: cores.sub }}>Paradas ainda não cadastradas neste sentido.</Texto>
      ) : (
        <View style={{ paddingLeft: 4 }}>
          {lista.map((p, i) => {
            const ponta = i === 0 || i === lista.length - 1;
            return (
              <View key={`${p.id}-${i}`} style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ width: 18, alignItems: 'center' }}>
                  <View style={{ width: 4, height: 6, backgroundColor: i === 0 ? 'transparent' : cores.marca }} />
                  <View
                    style={{
                      width: ponta ? 16 : 13,
                      height: ponta ? 16 : 13,
                      borderRadius: 8,
                      backgroundColor: ponta ? cores.marca : '#FFFFFF',
                      borderWidth: 3,
                      borderColor: cores.marca
                    }}
                  />
                  <View style={{ width: 4, flex: 1, backgroundColor: i === lista.length - 1 ? 'transparent' : cores.marca }} />
                </View>
                <View style={{ flex: 1, paddingVertical: 6 }}>
                  <Texto peso={ponta ? 'titulo' : 'forte'} style={{ fontSize: 15 }}>
                    {p.nome}
                  </Texto>
                  {p.bairro || p.linhas.length > 1 ? (
                    <Texto style={{ fontSize: 12, color: cores.sub }} numberOfLines={1}>
                      {[p.bairro, p.linhas.length > 1 ? `Também: ${p.linhas.filter(l => l.toUpperCase() !== numero.toUpperCase()).slice(0, 5).join(', ')}` : ''].filter(Boolean).join(' • ')}
                    </Texto>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
