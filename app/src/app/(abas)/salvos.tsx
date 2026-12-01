/** Salvos: lugares e linhas seguidas (a parte de salvar e notificar entra na etapa 4) */
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone, type NomeIcone } from '../../componentes/Icone';
import { Texto } from '../../componentes/Texto';
import { cores, raio } from '../../tema';

function Item({ icone, titulo, texto }: { icone: NomeIcone; titulo: string; texto: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: raio.medio, backgroundColor: cores.cartao, alignItems: 'center' }}>
      <Icone nome={icone} />
      <View style={{ flex: 1 }}>
        <Texto peso="titulo" style={{ fontSize: 16 }}>
          {titulo}
        </Texto>
        <Texto style={{ fontSize: 14, color: cores.sub }}>{texto}</Texto>
      </View>
    </View>
  );
}

export default function TelaSalvos() {
  const margem = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: cores.fundo }} contentContainerStyle={{ paddingTop: margem.top + 12, padding: 16, gap: 12 }}>
      <Texto peso="titulo" style={{ fontSize: 28 }}>
        Salvos
      </Texto>
      <Texto style={{ color: cores.sub, fontSize: 14, marginTop: -6 }}>Seus lugares e as linhas que você segue</Texto>
      <Item icone="casa" titulo="Casa" texto="Salve para ir com um toque (em breve)" />
      <Item icone="trabalho" titulo="Trabalho" texto="Salve para ir com um toque (em breve)" />
      <Item icone="sino" titulo="Linhas que você segue" texto="Toque em Seguir numa linha para receber os avisos dela (em breve)" />
    </ScrollView>
  );
}
