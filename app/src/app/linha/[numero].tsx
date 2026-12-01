/** Linha: aviso da equipe, números do edital (intervalo, duração, tarifa) e funcionamento por dia */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone } from '../../componentes/Icone';
import { ParadasDaLinha } from '../../componentes/ParadasDaLinha';
import { PlacaLinha, Texto } from '../../componentes/Texto';
import { useDados } from '../../dados/contexto';
import { sincronizarInscricao } from '../../dados/notificacoes';
import { alternarLinha, marcarAvisosVistos, useSalvos } from '../../dados/salvos';
import { formatarDuracao, formatarReais, tarifaDaLinha } from '../../nucleo/regras';
import { cores, raio, SERVIDOR } from '../../tema';

function Numero({ rotulo, valor, sub, destaque }: { rotulo: string; valor: string; sub: string; destaque?: boolean }) {
  return (
    <View style={{ flex: 1, padding: 12, borderRadius: 16, backgroundColor: cores.cartao, alignItems: 'center', gap: 2 }}>
      <Texto peso="forte" style={{ fontSize: 12, color: cores.sub, textAlign: 'center' }}>
        {rotulo}
      </Texto>
      <Texto peso="titulo" style={{ fontSize: 21, color: destaque ? cores.okTinta : cores.tinta }}>
        {valor}
      </Texto>
      <Texto style={{ fontSize: 11, color: cores.sub }}>{sub}</Texto>
    </View>
  );
}

export default function TelaLinha() {
  const margem = useSafeAreaInsets();
  const { numero = '' } = useLocalSearchParams<{ numero: string }>();
  const { linhaPorNumero, avisosDaLinha, regras, hoje } = useDados();
  const linha = linhaPorNumero(numero);
  const salvos = useSalvos();
  const seguindo = salvos.linhas.includes(String(numero).toUpperCase());
  const [avisoSeguir, setAvisoSeguir] = useState<string | null>(null);
  const idsAvisos = avisosDaLinha(numero)
    .map(a => a.id)
    .join(',');

  // abriu a linha: os avisos dela deixam de ser "novos" em Salvos
  useEffect(() => {
    if (idsAvisos) marcarAvisosVistos(idsAvisos.split(','));
  }, [idsAvisos]);

  async function seguir() {
    const agora = alternarLinha(numero);
    const r = await sincronizarInscricao(agora);
    if (!agora) setAvisoSeguir(null);
    else if (r === 'ok') setAvisoSeguir('Pronto! Você recebe notificação quando a equipe publicar um aviso para esta linha.');
    else if (r === 'negado') setAvisoSeguir('Linha salva. Para receber notificação, permita as notificações do BuzuRota nas configurações do celular.');
    else setAvisoSeguir('Linha salva em Salvos. As notificações ainda não estão disponíveis neste aparelho.');
  }

  if (!linha) {
    return (
      <View style={{ flex: 1, padding: 24, paddingTop: margem.top + 24, gap: 12 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={() => router.back()}>
          <Icone nome="voltar" />
        </Pressable>
        <Texto peso="titulo" style={{ fontSize: 20 }}>
          Linha {numero} não encontrada.
        </Texto>
      </View>
    );
  }

  const op = linha.operacao ?? {};
  const domingo = hoje.diaSemana === 'domingos_feriados';
  const intervaloHoje = domingo ? op.intervalo_dom : op.intervalo_du;
  const tarifa = tarifaDaLinha(linha, regras);
  const avisos = avisosDaLinha(linha.numero);
  const dias = [
    { rotulo: 'Dias úteis', frota: op.frota_du, intervalo: op.intervalo_du, viagens: op.viagens_dia?.du },
    { rotulo: 'Sábado', frota: op.frota_sab, intervalo: op.intervalo_sab, viagens: op.viagens_dia?.sab },
    { rotulo: 'Domingo e feriado', frota: op.frota_dom, intervalo: op.intervalo_dom, viagens: op.viagens_dia?.dom }
  ];
  const viagensTexto = (v?: number) => (typeof v !== 'number' ? '—' : Number.isInteger(v) ? String(v) : `${Math.floor(v)} a ${Math.ceil(v)}`);

  return (
    <View style={{ flex: 1, backgroundColor: cores.fundo }}>
      <View style={{ backgroundColor: cores.marca, paddingTop: margem.top + 10, paddingHorizontal: 16, paddingBottom: 18, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            onPress={() => router.back()}
            style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Icone nome="voltar" cor="#FFFFFF" />
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Compartilhar a linha ${linha.numero}`}
              onPress={() => Share.share({ message: `Linha ${linha.numero} — ${linha.nome}\n${SERVIDOR}/#/linha/${encodeURIComponent(linha.numero)}` })}
              style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }}
            >
              <Icone nome="compartilhar" cor="#FFFFFF" tamanho={20} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: seguindo }}
              accessibilityLabel={seguindo ? `Deixar de seguir a linha ${linha.numero}` : `Seguir a linha ${linha.numero} e receber avisos`}
              onPress={seguir}
              style={{ height: 42, paddingHorizontal: 14, borderRadius: 14, backgroundColor: seguindo ? 'rgba(255,255,255,0.12)' : cores.sol, flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <Icone nome="sino" cor={seguindo ? '#FFFFFF' : cores.tinta} tamanho={18} espessura={2.6} />
              <Texto peso="titulo" style={{ fontSize: 14, color: seguindo ? '#FFFFFF' : cores.tinta }}>
                {seguindo ? 'Seguindo' : 'Seguir'}
              </Texto>
            </Pressable>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <PlacaLinha numero={linha.numero} grande />
          <View style={{ flex: 1 }}>
            <Texto peso="titulo" style={{ color: '#FFFFFF', fontSize: 19 }}>
              {linha.nome}
            </Texto>
            <Texto style={{ color: '#FFFFFF', opacity: 0.8, fontSize: 13 }}>
              Lote {linha.lote} • {op.veiculo ?? linha.categoria_edital ?? 'Ônibus'}
            </Texto>
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: margem.bottom + 24 }}>
        {avisoSeguir && (
          <View style={{ padding: 12, borderRadius: 16, backgroundColor: cores.okFundo }}>
            <Texto style={{ color: cores.okTinta, fontSize: 14 }}>{avisoSeguir}</Texto>
          </View>
        )}
        {avisos.map(a => (
          <View key={a.id} style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 16, backgroundColor: cores.alertaFundo, borderWidth: 1, borderColor: cores.alertaBorda }}>
            <Icone nome="megafone" cor={cores.alertaTinta} tamanho={20} />
            <View style={{ flex: 1 }}>
              {a.titulo ? (
                <Texto peso="titulo" style={{ color: cores.alertaTinta }}>
                  {a.titulo}
                </Texto>
              ) : null}
              {a.mensagem ? <Texto style={{ color: cores.alertaTinta, fontSize: 14 }}>{a.mensagem}</Texto> : null}
            </View>
          </View>
        ))}

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Numero rotulo="Um ônibus a cada" valor={intervaloHoje ? `${Math.round(intervaloHoje)} min` : '—'} sub={domingo ? 'hoje (domingo)' : 'dias úteis'} />
          <Numero rotulo="Ponta a ponta" valor={op.tempo_ciclo_min ? formatarDuracao(op.tempo_ciclo_min) : '—'} sub="ida e volta" />
          <Numero rotulo="Tarifa hoje" valor={tarifa.gratis ? 'R$ 0' : formatarReais(tarifa.valor)} sub={tarifa.motivo === 'sempre' ? 'Tarifa Zero' : tarifa.motivo === 'domingo' ? 'domingo' : 'passagem'} destaque={tarifa.gratis} />
        </View>

        <View style={{ padding: 14, borderRadius: raio.medio, backgroundColor: cores.cartao, gap: 10 }}>
          <Texto peso="titulo" style={{ fontSize: 17 }}>
            Funcionamento
          </Texto>
          {dias.map(d => {
            const naoOpera = !d.frota && !d.intervalo && !d.viagens;
            return (
              <View key={d.rotulo} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderTopWidth: 1, borderTopColor: cores.suave }}>
                <Texto peso="forte" style={{ flex: 1.3, fontSize: 14 }}>
                  {d.rotulo}
                </Texto>
                {naoOpera ? (
                  <Texto style={{ flex: 2, color: cores.sub, fontSize: 14 }}>Não opera</Texto>
                ) : (
                  <>
                    <Texto style={{ flex: 1, fontSize: 14, textAlign: 'center' }}>{d.frota ?? '—'} ônibus</Texto>
                    <Texto style={{ flex: 1, fontSize: 14, textAlign: 'center' }}>{d.intervalo ? `${Math.round(d.intervalo)} min` : 'madrugada'}</Texto>
                    <Texto style={{ flex: 1, fontSize: 14, textAlign: 'right' }}>{viagensTexto(d.viagens)} viag.</Texto>
                  </>
                )}
              </View>
            );
          })}
          <Texto style={{ fontSize: 12, color: cores.sub }}>Fonte: edital (Anexo I.3, Tabela 17). Viagens = idas e voltas completas no dia.</Texto>
        </View>

        <View style={{ padding: 14, borderRadius: raio.medio, backgroundColor: cores.cartao }}>
          <ParadasDaLinha numero={linha.numero} dia={hoje.diaSemana} cor={linha.cor || cores.marca} />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/fale-conosco', params: { tipo: 'correcao', linha: linha.numero } })}
          style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', height: 48, borderRadius: 16, borderWidth: 2, borderStyle: 'dashed', borderColor: cores.linha }}
        >
          <Icone nome="bandeira" tamanho={18} />
          <Texto peso="forte" style={{ fontSize: 14 }}>
            Viu algo errado nesta linha? Avise a equipe
          </Texto>
        </Pressable>
      </ScrollView>
    </View>
  );
}
