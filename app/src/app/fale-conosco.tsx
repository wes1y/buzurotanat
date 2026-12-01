/**
 * Fale com a gente: o mesmo atendimento do site (cai na aba Atendimento do painel).
 * Sem conta: a pessoa recebe um protocolo e acompanha a resposta aqui; os protocolos ficam no celular.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone } from '../componentes/Icone';
import { Texto } from '../componentes/Texto';
import { cores, fontes, raio, SERVIDOR } from '../tema';

const TIPOS = [
  { valor: 'duvida', rotulo: 'Dúvida', ajuda: 'Pergunte sobre linhas, paradas, tarifa ou a nova rede.' },
  { valor: 'correcao', rotulo: 'Correção de rota, parada ou horário', ajuda: 'Diga a linha e o trecho ou a parada que está errado e como é de verdade.' },
  { valor: 'erro', rotulo: 'Erro no app', ajuda: 'Conte o que você fez e o que aconteceu.' },
  { valor: 'sugestao', rotulo: 'Sugestão de melhoria', ajuda: 'O que deixaria o BuzuRota mais útil para você?' },
  { valor: 'elogio', rotulo: 'Elogio', ajuda: 'Gostou de algo? Conte para a gente.' },
  { valor: 'outro', rotulo: 'Outro assunto', ajuda: '' }
] as const;

const STATUS: Record<string, string> = {
  novo: 'Recebida, aguardando leitura',
  em_andamento: 'Em análise pela equipe',
  respondido: 'Respondida',
  encaminhado_sttu: 'Orientamos procurar a STTU',
  arquivado: 'Encerrada'
};

function arquivoProtocolos() {
  const d = new Directory(Paths.document, 'dados');
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return new File(d, 'protocolos.json');
}

async function lerProtocolos(): Promise<string[]> {
  try {
    const f = arquivoProtocolos();
    return f.exists ? JSON.parse(await f.text()) : [];
  } catch {
    return [];
  }
}

async function guardarProtocolo(p: string) {
  const lista = [p, ...(await lerProtocolos()).filter(x => x !== p)].slice(0, 20);
  try {
    await arquivoProtocolos().write(JSON.stringify(lista));
  } catch {
    /* sem espaço: o protocolo continua na tela */
  }
}

interface Situacao {
  protocolo: string;
  status: string;
  tipo: string;
  linha?: string;
  criadoEm: string;
  resposta?: string;
  respondidoEm?: string;
}

const estiloCampo = { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: cores.linha, backgroundColor: cores.fundo, paddingHorizontal: 12, fontFamily: fontes.forte, fontSize: 15, color: cores.tinta } as const;

export default function TelaFaleConosco() {
  const margem = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tipo?: string; linha?: string; local?: string; aba?: string }>();
  const [aba, setAba] = useState<'enviar' | 'acompanhar'>(params.aba === 'acompanhar' ? 'acompanhar' : 'enviar');
  const [tipo, setTipo] = useState<string>(TIPOS.some(t => t.valor === params.tipo) ? String(params.tipo) : 'duvida');
  const [linha, setLinha] = useState(String(params.linha ?? ''));
  const [local, setLocal] = useState(String(params.local ?? ''));
  const [mensagem, setMensagem] = useState('');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [autorizo, setAutorizo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState<string | null>(null);
  const [info, setInfo] = useState<{ contatoSttu?: string; prazoDias?: number }>({});
  const [protocolos, setProtocolos] = useState<string[]>([]);
  const [situacoes, setSituacoes] = useState<Situacao[] | null>(null);

  useEffect(() => {
    fetch(`${SERVIDOR}/api/atendimento/info`)
      .then(r => (r.ok ? r.json() : {}))
      .then(setInfo)
      .catch(() => {});
    lerProtocolos().then(setProtocolos);
  }, []);

  useEffect(() => {
    if (aba !== 'acompanhar') return;
    setSituacoes(null);
    Promise.all(
      protocolos.map(p =>
        fetch(`${SERVIDOR}/api/atendimento/protocolo/${encodeURIComponent(p)}`)
          .then(r => (r.ok ? r.json() : null))
          .catch(() => null)
      )
    ).then(l => setSituacoes(l.filter((x): x is Situacao => Boolean(x?.ok))));
  }, [aba, protocolos]);

  async function enviar() {
    setErro(null);
    if (mensagem.trim().length < 10) return setErro('Escreva a mensagem com pelo menos 10 caracteres.');
    if (!autorizo) return setErro('Marque a autorização para usarmos os dados só para responder.');
    setEnviando(true);
    try {
      const r = await fetch(`${SERVIDOR}/api/atendimento`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-BuzuRota-App': '1' },
        body: JSON.stringify({ tipo, linha, local, mensagem, nome, email, consentimento: true, pagina: linha ? `linha ${linha}` : 'app' })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.erro || 'Não foi possível enviar agora. Tente de novo.');
      await guardarProtocolo(j.protocolo);
      setProtocolos(await lerProtocolos());
      setEnviado(j.protocolo);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Sem conexão. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  const ajuda = TIPOS.find(t => t.valor === tipo)?.ajuda;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: cores.fundo }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: margem.top + 8, paddingHorizontal: 16, paddingBottom: 12, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={() => router.back()} style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: cores.cartao, alignItems: 'center', justifyContent: 'center' }}>
            <Icone nome="voltar" />
          </Pressable>
          <Texto peso="titulo" style={{ fontSize: 22 }}>
            Fale com a gente
          </Texto>
        </View>
        <View style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, backgroundColor: cores.suave }}>
          {(
            [
              ['enviar', 'Enviar mensagem'],
              ['acompanhar', 'Minhas mensagens']
            ] as const
          ).map(([a, rotulo]) => (
            <Pressable key={a} onPress={() => setAba(a)} accessibilityState={{ selected: aba === a }} style={{ flex: 1, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: aba === a ? cores.cartao : 'transparent' }}>
              <Texto peso={aba === a ? 'titulo' : 'forte'} style={{ fontSize: 14 }}>
                {rotulo}
              </Texto>
            </Pressable>
          ))}
        </View>
      </View>

      {aba === 'acompanhar' ? (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
          {!protocolos.length && <Texto style={{ color: cores.sub }}>Você ainda não enviou mensagens por este celular.</Texto>}
          {protocolos.length > 0 && !situacoes && <ActivityIndicator color={cores.marca} />}
          {situacoes?.map(s => (
            <View key={s.protocolo} style={{ padding: 14, borderRadius: raio.medio, backgroundColor: cores.cartao, gap: 6 }}>
              <Texto peso="titulo">{s.protocolo}</Texto>
              <Texto peso="forte" style={{ color: s.resposta ? cores.okTinta : cores.sub }}>
                {STATUS[s.status] ?? s.status}
              </Texto>
              <Texto style={{ fontSize: 13, color: cores.sub }}>
                {TIPOS.find(t => t.valor === s.tipo)?.rotulo ?? 'Mensagem'}
                {s.linha ? ` • linha ${s.linha}` : ''} • {new Date(s.criadoEm).toLocaleDateString('pt-BR')}
              </Texto>
              {s.resposta ? (
                <View style={{ padding: 12, borderRadius: 12, backgroundColor: cores.okFundo }}>
                  <Texto style={{ color: cores.okTinta, fontSize: 14 }}>{s.resposta}</Texto>
                </View>
              ) : null}
            </View>
          ))}
        </ScrollView>
      ) : enviado ? (
        <View style={{ padding: 24, alignItems: 'center', gap: 10 }}>
          <Texto peso="titulo" style={{ fontSize: 20 }}>
            Mensagem enviada. Obrigado!
          </Texto>
          <Texto>Seu protocolo:</Texto>
          <Texto peso="titulo" selectable style={{ fontSize: 26, letterSpacing: 1, backgroundColor: cores.suave, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12, overflow: 'hidden' }}>
            {enviado}
          </Texto>
          <Texto style={{ textAlign: 'center', color: cores.sub }}>
            {email.trim() ? `Vamos responder no seu e-mail${info.prazoDias ? ` em até ${info.prazoDias} dias` : ''}. ` : ''}A resposta também aparece em "Minhas mensagens".
          </Texto>
          <Pressable onPress={() => router.back()} style={{ marginTop: 8, height: 50, paddingHorizontal: 28, borderRadius: raio.medio, backgroundColor: cores.sol, justifyContent: 'center' }}>
            <Texto peso="titulo">Fechar</Texto>
          </Pressable>
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: margem.bottom + 24 }}>
          <Texto peso="forte" style={{ color: cores.sub, fontSize: 13 }}>
            Sobre o que é?
          </Texto>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {TIPOS.map(t => (
              <Pressable
                key={t.valor}
                accessibilityRole="radio"
                accessibilityState={{ checked: tipo === t.valor }}
                onPress={() => setTipo(t.valor)}
                style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: tipo === t.valor ? cores.sol : cores.linha, backgroundColor: tipo === t.valor ? cores.alertaFundo : cores.cartao }}
              >
                <Texto peso="forte" style={{ fontSize: 13 }}>
                  {t.rotulo}
                </Texto>
              </Pressable>
            ))}
          </View>
          {ajuda ? <Texto style={{ fontSize: 13, color: cores.sub }}>{ajuda}</Texto> : null}

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TextInput value={linha} onChangeText={setLinha} placeholder="Linha (opcional)" placeholderTextColor={cores.sub} autoCapitalize="characters" style={[estiloCampo, { flex: 1 }]} />
            <TextInput value={local} onChangeText={setLocal} placeholder="Parada ou rua (opcional)" placeholderTextColor={cores.sub} style={[estiloCampo, { flex: 2 }]} />
          </View>
          <TextInput
            value={mensagem}
            onChangeText={setMensagem}
            placeholder="Escreva aqui com o máximo de detalhes"
            placeholderTextColor={cores.sub}
            multiline
            maxLength={2000}
            accessibilityLabel="Mensagem"
            style={[estiloCampo, { minHeight: 120, paddingTop: 12, textAlignVertical: 'top' }]}
          />
          <TextInput value={nome} onChangeText={setNome} placeholder="Seu nome (opcional)" placeholderTextColor={cores.sub} autoComplete="name" style={estiloCampo} />
          <TextInput value={email} onChangeText={setEmail} placeholder="E-mail para a resposta (opcional)" placeholderTextColor={cores.sub} keyboardType="email-address" autoCapitalize="none" autoComplete="email" style={estiloCampo} />

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Switch value={autorizo} onValueChange={setAutorizo} accessibilityLabel="Autorizo o uso dos meus dados só para responder esta mensagem" />
            <Texto style={{ flex: 1, fontSize: 14 }}>Autorizo o uso dos meus dados só para responder esta mensagem.</Texto>
          </View>

          <View style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, backgroundColor: cores.suave }}>
            <Icone nome="info" cor={cores.sub} />
            <Texto style={{ flex: 1, fontSize: 13, color: cores.sub }}>O BuzuRota é um projeto independente: não somos da Prefeitura nem da STTU. {info.contatoSttu ?? ''}</Texto>
          </View>

          {erro && (
            <View style={{ padding: 12, borderRadius: 12, backgroundColor: '#FDE8E8' }}>
              <Texto style={{ color: '#9B1C1C' }}>{erro}</Texto>
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            disabled={enviando}
            onPress={enviar}
            style={{ height: 54, borderRadius: raio.medio, backgroundColor: cores.sol, alignItems: 'center', justifyContent: 'center', opacity: enviando ? 0.6 : 1 }}
          >
            <Texto peso="titulo" style={{ fontSize: 16 }}>
              {enviando ? 'Enviando…' : 'Enviar'}
            </Texto>
          </Pressable>
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
