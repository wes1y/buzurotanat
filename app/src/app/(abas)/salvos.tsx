/** Salvos: Casa e Trabalho (um toque para ir) e as linhas que você segue, com os avisos */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone } from '../../componentes/Icone';
import { PlacaLinha, Texto } from '../../componentes/Texto';
import { useDados } from '../../dados/contexto';
import { sincronizarInscricao, type EstadoNotificacao } from '../../dados/notificacoes';
import { alternarLinha, salvarLugar, useSalvos } from '../../dados/salvos';
import { cores, raio } from '../../tema';

export default function TelaSalvos() {
  const margem = useSafeAreaInsets();
  const salvos = useSalvos();
  const { linhaPorNumero, avisosDaLinha, semConexao } = useDados();
  const [notif, setNotif] = useState<EstadoNotificacao | null>(null);

  useEffect(() => {
    if (salvos.linhas.length) sincronizarInscricao(false).then(setNotif);
  }, [salvos.linhas.length]);

  const lugar = (qual: 'casa' | 'trabalho', rotulo: string) => {
    const l = salvos[qual];
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={l ? `Ir para ${rotulo}: ${l.nome}` : `Salvar ${rotulo}`}
        onPress={() =>
          l
            ? router.push({ pathname: '/como-chegar', params: { destino: rotulo, lat: String(l.lat), lng: String(l.lng) } })
            : router.push({ pathname: '/como-chegar', params: { salvar: qual } })
        }
        onLongPress={() => l && salvarLugar(qual, null)}
        style={{ flex: 1, padding: 14, borderRadius: raio.medio, backgroundColor: cores.cartao, gap: 6 }}
      >
        <Icone nome={qual} tamanho={24} />
        <Texto peso="titulo" style={{ fontSize: 16 }}>
          {rotulo}
        </Texto>
        <Texto style={{ fontSize: 13, color: cores.sub }} numberOfLines={2}>
          {l ? l.nome : 'Toque para salvar'}
        </Texto>
      </Pressable>
    );
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: cores.fundo }} contentContainerStyle={{ paddingTop: margem.top + 12, padding: 16, gap: 16, paddingBottom: 32 }}>
      <View>
        <Texto peso="titulo" style={{ fontSize: 28 }}>
          Salvos
        </Texto>
        <Texto style={{ color: cores.sub, fontSize: 14 }}>Seus lugares e as linhas que você segue</Texto>
      </View>

      <View style={{ gap: 8 }}>
        <Texto peso="titulo" style={{ fontSize: 13, color: cores.sub, letterSpacing: 0.5 }}>
          LUGARES
        </Texto>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {lugar('casa', 'Casa')}
          {lugar('trabalho', 'Trabalho')}
        </View>
        {(salvos.casa || salvos.trabalho) && <Texto style={{ fontSize: 12, color: cores.sub }}>Segure um lugar para apagar.</Texto>}
      </View>

      <View style={{ gap: 8 }}>
        <Texto peso="titulo" style={{ fontSize: 13, color: cores.sub, letterSpacing: 0.5 }}>
          LINHAS QUE VOCÊ SEGUE
        </Texto>
        {!salvos.linhas.length && (
          <View style={{ padding: 14, borderRadius: raio.medio, backgroundColor: cores.cartao, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Icone nome="sino" />
            <Texto style={{ flex: 1, fontSize: 14, color: cores.sub }}>Na página de uma linha, toque em Seguir para ver os avisos dela aqui e receber notificação.</Texto>
          </View>
        )}
        {salvos.linhas.map(n => {
          const l = linhaPorNumero(n);
          const novos = avisosDaLinha(n).filter(a => !salvos.avisosVistos.includes(a.id)).length;
          return (
            <Pressable
              key={n}
              accessibilityRole="link"
              onPress={() => router.push(`/linha/${encodeURIComponent(n)}`)}
              style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, borderRadius: raio.medio, backgroundColor: cores.cartao }}
            >
              <PlacaLinha numero={n} />
              <View style={{ flex: 1 }}>
                <Texto peso="titulo" style={{ fontSize: 15 }} numberOfLines={1}>
                  {l?.nome ?? `Linha ${n}`}
                </Texto>
                <Texto peso="forte" style={{ fontSize: 13, color: novos ? cores.alertaTinta : cores.sub }}>
                  {novos ? `${novos} aviso${novos > 1 ? 's' : ''} novo${novos > 1 ? 's' : ''}` : 'Sem avisos novos'}
                </Texto>
              </View>
              <Switch
                value
                onValueChange={() => {
                  alternarLinha(n);
                  sincronizarInscricao(false);
                }}
                accessibilityLabel={`Deixar de seguir a linha ${n}`}
              />
            </Pressable>
          );
        })}
        {salvos.linhas.length > 0 && notif && notif !== 'ok' && (
          <Texto style={{ fontSize: 12, color: cores.sub }}>
            {notif === 'negado'
              ? 'As notificações estão desligadas para o BuzuRota nas configurações do celular. Os avisos continuam aparecendo aqui.'
              : 'As notificações ainda não estão disponíveis neste aparelho. Os avisos continuam aparecendo aqui.'}
          </Texto>
        )}
      </View>

      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14, borderRadius: raio.medio, backgroundColor: cores.okFundo }}>
        <Icone nome="info" cor={cores.okTinta} />
        <View style={{ flex: 1 }}>
          <Texto peso="titulo" style={{ color: cores.okTinta }}>
            Funciona sem internet
          </Texto>
          <Texto style={{ fontSize: 13, color: cores.okTinta }}>
            {semConexao ? 'Agora você está sem internet: usando os dados salvos no celular.' : 'Linhas, paradas e horários ficam salvos no celular.'}
          </Texto>
        </View>
      </View>

      <Pressable
        accessibilityRole="link"
        onPress={() => router.push({ pathname: '/fale-conosco', params: { aba: 'acompanhar' } })}
        style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 14, borderRadius: raio.medio, backgroundColor: cores.cartao }}
      >
        <Icone nome="mensagem" />
        <View style={{ flex: 1 }}>
          <Texto peso="titulo" style={{ fontSize: 15 }}>
            Suas mensagens
          </Texto>
          <Texto style={{ fontSize: 13, color: cores.sub }}>Protocolos e respostas do Fale com a gente</Texto>
        </View>
        <Icone nome="seta" cor={cores.sub} tamanho={18} />
      </Pressable>
    </ScrollView>
  );
}
