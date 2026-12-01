/** Linhas: busca por número ou nome, com selo de aviso e de Tarifa Zero */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone } from '../../componentes/Icone';
import { PlacaLinha, Texto } from '../../componentes/Texto';
import { useDados } from '../../dados/contexto';
import { cores, fontes, raio } from '../../tema';

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export default function TelaLinhas() {
  const margem = useSafeAreaInsets();
  const { linhas, carregando, avisosDaLinha, hoje } = useDados();
  const [busca, setBusca] = useState('');

  const filtradas = useMemo(() => {
    const t = normalizar(busca.trim());
    return t ? linhas.filter(l => normalizar(`${l.numero} ${l.nome}`).includes(t)) : linhas;
  }, [linhas, busca]);

  return (
    <View style={{ flex: 1, backgroundColor: cores.fundo, paddingTop: margem.top + 12 }}>
      <View style={{ paddingHorizontal: 18, gap: 12, paddingBottom: 10 }}>
        <Texto peso="titulo" style={{ fontSize: 28 }}>
          Linhas
        </Texto>
        <View style={{ height: 52, borderRadius: raio.medio, backgroundColor: cores.cartao, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }}>
          <Icone nome="busca" cor={cores.sub} />
          <TextInput
            value={busca}
            onChangeText={setBusca}
            placeholder="Número ou nome (ex.: N-02, Ponta Negra)"
            placeholderTextColor={cores.sub}
            accessibilityLabel="Buscar linha"
            autoCorrect={false}
            autoCapitalize="characters"
            style={{ flex: 1, fontFamily: fontes.forte, fontSize: 16, color: cores.tinta }}
          />
        </View>
      </View>

      {carregando && !linhas.length ? (
        <ActivityIndicator color={cores.marca} style={{ marginTop: 30 }} />
      ) : (
        <FlatList
          data={filtradas}
          keyExtractor={l => l.numero}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 8 }}
          ListEmptyComponent={<Texto style={{ color: cores.sub, textAlign: 'center', marginTop: 20 }}>Nenhuma linha encontrada.</Texto>}
          renderItem={({ item: l }) => {
            const temAviso = avisosDaLinha(l.numero).length > 0;
            const naoRodaHoje = !(l.dias_disponiveis ?? ['dias_uteis_sabados']).includes(hoje.diaSemana);
            return (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`Linha ${l.numero}, ${l.nome}`}
                onPress={() => router.push(`/linha/${encodeURIComponent(l.numero)}`)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  padding: 14,
                  borderRadius: raio.medio,
                  backgroundColor: pressed ? cores.suave : cores.cartao
                })}
              >
                <PlacaLinha numero={l.numero} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Texto peso="forte" style={{ fontSize: 15 }} numberOfLines={2}>
                    {l.nome}
                  </Texto>
                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                    {temAviso && <Texto style={{ fontSize: 12, color: cores.alertaTinta }}>● Aviso</Texto>}
                    {l.tarifa_zero === 'sempre' && <Texto style={{ fontSize: 12, color: cores.okTinta }}>Tarifa Zero</Texto>}
                    {naoRodaHoje && <Texto style={{ fontSize: 12, color: cores.sub }}>Não roda hoje</Texto>}
                  </View>
                </View>
                <Icone nome="seta" cor={cores.sub} tamanho={18} />
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}
