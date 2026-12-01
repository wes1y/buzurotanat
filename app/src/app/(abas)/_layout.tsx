import { Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone, type NomeIcone } from '../../componentes/Icone';
import { cores, fontes } from '../../tema';

/** Ícone da aba: a selecionada ganha a "pílula" amarela (como na prévia) */
function IconeAba({ nome, ativo }: { nome: NomeIcone; ativo: boolean }) {
  return (
    <View
      style={{
        width: 56,
        height: 30,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: ativo ? cores.sol : 'transparent'
      }}
    >
      <Icone nome={nome} cor={ativo ? cores.tinta : cores.sub} espessura={ativo ? 2.5 : 2.2} />
    </View>
  );
}

export default function LayoutAbas() {
  const margem = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: cores.tinta,
        tabBarInactiveTintColor: cores.sub,
        tabBarLabelStyle: { fontFamily: fontes.forte, fontSize: 12 },
        tabBarStyle: {
          height: 64 + margem.bottom,
          paddingTop: 8,
          paddingBottom: Math.max(8, margem.bottom),
          borderTopColor: cores.linha,
          backgroundColor: cores.cartao
        }
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Mapa', tabBarIcon: ({ focused }) => <IconeAba nome="mapa" ativo={focused} /> }} />
      <Tabs.Screen name="linhas" options={{ title: 'Linhas', tabBarIcon: ({ focused }) => <IconeAba nome="onibus" ativo={focused} /> }} />
      <Tabs.Screen name="salvos" options={{ title: 'Salvos', tabBarIcon: ({ focused }) => <IconeAba nome="salvo" ativo={focused} /> }} />
      <Tabs.Screen name="mais" options={{ title: 'Mais', tabBarIcon: ({ focused }) => <IconeAba nome="mais" ativo={focused} /> }} />
    </Tabs>
  );
}
