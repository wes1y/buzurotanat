import { Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black, useFonts } from '@expo-google-fonts/nunito';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useEffect } from 'react';
import { DadosProvider } from '../dados/contexto';
import { ligarAberturaDeNotificacoes, sincronizarInscricao } from '../dados/notificacoes';
import { lerSalvos } from '../dados/salvos';
import { cores } from '../tema';

export default function LayoutRaiz() {
  const [fontesProntas] = useFonts({ Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black });

  // tocar numa notificação de aviso abre a linha; e reenvia as linhas seguidas ao servidor
  useEffect(() => {
    if (!fontesProntas) return;
    const desligar = ligarAberturaDeNotificacoes();
    if (lerSalvos().linhas.length) sincronizarInscricao(false);
    return desligar;
  }, [fontesProntas]);

  if (!fontesProntas) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: cores.marca }}>
        <ActivityIndicator color={cores.sol} size="large" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <DadosProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cores.fundo } }}>
          <Stack.Screen name="(abas)" />
          <Stack.Screen name="linha/[numero]" />
          <Stack.Screen name="como-chegar" />
          <Stack.Screen name="viagem" />
          <Stack.Screen name="fale-conosco" />
        </Stack>
      </DadosProvider>
    </SafeAreaProvider>
  );
}
