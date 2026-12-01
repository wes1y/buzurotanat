/** Mais: tarifa e feriados do ano, Fale com a gente e sobre o projeto */
import * as Linking from 'expo-linking';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone } from '../../componentes/Icone';
import { Texto } from '../../componentes/Texto';
import { useDados } from '../../dados/contexto';
import { dataEmNatal, feriadosDoAno, formatarReais, tarifaPadrao } from '../../nucleo/regras';
import { cores, raio, SERVIDOR } from '../../tema';

export default function TelaMais() {
  const margem = useSafeAreaInsets();
  const { regras } = useDados();
  const hoje = dataEmNatal();
  const proximos = [...feriadosDoAno(hoje.ano, regras), ...feriadosDoAno(hoje.ano + 1, regras)].filter(f => f.data >= hoje.iso).slice(0, 4);
  const fmt = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/');

  return (
    <ScrollView style={{ flex: 1, backgroundColor: cores.fundo }} contentContainerStyle={{ paddingTop: margem.top + 12, padding: 16, gap: 12, paddingBottom: 32 }}>
      <Texto peso="titulo" style={{ fontSize: 28 }}>
        Mais
      </Texto>

      <View style={{ padding: 14, borderRadius: raio.medio, backgroundColor: cores.cartao, gap: 6 }}>
        <Texto peso="titulo" style={{ fontSize: 17 }}>
          Tarifa
        </Texto>
        <Texto style={{ fontSize: 14 }}>Passagem: {formatarReais(tarifaPadrao(regras))}</Texto>
        <Texto style={{ fontSize: 14 }}>Domingo: Tarifa Zero nas linhas que rodam no domingo</Texto>
        <Texto style={{ fontSize: 14 }}>Linhas da UFRN: Tarifa Zero todos os dias</Texto>
      </View>

      <View style={{ padding: 14, borderRadius: raio.medio, backgroundColor: cores.cartao, gap: 6 }}>
        <Texto peso="titulo" style={{ fontSize: 17 }}>
          Próximos feriados
        </Texto>
        {proximos.map(f => (
          <View key={f.data} style={{ flexDirection: 'row', gap: 10 }}>
            <Texto peso="titulo" style={{ width: 52, fontSize: 14 }}>
              {fmt(f.data)}
            </Texto>
            <Texto style={{ flex: 1, fontSize: 14 }}>{f.nome}</Texto>
          </View>
        ))}
        <Texto style={{ fontSize: 12, color: cores.sub }}>Em feriado, frota e horários de domingo. A tarifa só é zero se cair num domingo.</Texto>
      </View>

      <Pressable
        accessibilityRole="link"
        onPress={() => Linking.openURL(`${SERVIDOR}/`)}
        style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14, borderRadius: raio.medio, backgroundColor: cores.cartao }}
      >
        <Icone nome="mensagem" />
        <View style={{ flex: 1 }}>
          <Texto peso="titulo" style={{ fontSize: 16 }}>
            Fale com a gente
          </Texto>
          <Texto style={{ fontSize: 14, color: cores.sub }}>Dúvidas, correções e sugestões (no app, em breve)</Texto>
        </View>
        <Icone nome="seta" cor={cores.sub} tamanho={18} />
      </Pressable>

      <View style={{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: raio.medio, backgroundColor: cores.suave }}>
        <Icone nome="info" />
        <Texto style={{ flex: 1, fontSize: 13, color: cores.sub }}>
          O BuzuRota é um projeto independente, feito por passageiros de Natal. Não somos da Prefeitura nem da STTU. As linhas são as previstas no edital da nova rede.
        </Texto>
      </View>
    </ScrollView>
  );
}
