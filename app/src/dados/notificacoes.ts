/**
 * Notificações dos avisos por linha.
 * Quando a pessoa segue uma linha, o app pede permissão, pega o código de notificação do aparelho
 * (Expo push token) e manda ao servidor junto com as linhas seguidas. Quando a equipe publica no
 * painel um aviso para uma dessas linhas, o servidor envia a notificação. Nada mais é guardado:
 * nem nome, nem localização.
 */
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { SERVIDOR } from '../tema';
import { lerSalvos } from './salvos';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false })
});

export type EstadoNotificacao = 'ok' | 'negado' | 'sem-suporte' | 'erro';

let tokenAtual: string | null = null;

async function obterToken(pedir: boolean): Promise<string | EstadoNotificacao> {
  if (!Device.isDevice) return 'sem-suporte';
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('avisos', {
      name: 'Avisos das linhas',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 300, 200, 300]
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && pedir) status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return 'negado';
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  try {
    const t = await Notifications.getExpoPushTokenAsync({ projectId });
    tokenAtual = t.data;
    return t.data;
  } catch {
    return 'erro';
  }
}

/**
 * Manda ao servidor as linhas que a pessoa segue (lista vazia = parar de receber).
 * `pedir`: pede a permissão de notificação se ainda não foi dada (só quando a pessoa toca em Seguir).
 */
export async function sincronizarInscricao(pedir = false): Promise<EstadoNotificacao> {
  const token = tokenAtual ?? (await obterToken(pedir));
  if (token === 'negado' || token === 'sem-suporte' || token === 'erro') return token;
  try {
    const r = await fetch(`${SERVIDOR}/api/app/inscricao`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-BuzuRota-App': '1' },
      body: JSON.stringify({ token, linhas: lerSalvos().linhas, plataforma: Platform.OS })
    });
    return r.ok ? 'ok' : 'erro';
  } catch {
    return 'erro';
  }
}

/** Tocar na notificação abre a linha do aviso */
export function ligarAberturaDeNotificacoes() {
  const abrir = (n: Notifications.Notification) => {
    const linha = (n.request.content.data as { linha?: string } | undefined)?.linha;
    if (linha) router.push(`/linha/${encodeURIComponent(linha)}`);
  };
  const sub = Notifications.addNotificationResponseReceivedListener(r => abrir(r.notification));
  const ultima = Notifications.getLastNotificationResponse();
  if (ultima) abrir(ultima.notification);
  return () => sub.remove();
}
