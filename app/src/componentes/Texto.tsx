/** Texto com a fonte Nunito do BuzuRota (peso por nome) */
import { Text, type TextProps } from 'react-native';
import { cores, fontes } from '../tema';

type Peso = keyof typeof fontes;

export function Texto({ peso = 'normal', style, ...resto }: TextProps & { peso?: Peso }) {
  return <Text {...resto} style={[{ fontFamily: fontes[peso], color: cores.tinta }, style]} />;
}

/** Plaquinha amarela com o número da linha */
export function PlacaLinha({ numero, grande = false }: { numero: string; grande?: boolean }) {
  return (
    <Texto
      peso="titulo"
      style={{
        backgroundColor: cores.sol,
        color: cores.tinta,
        paddingHorizontal: grande ? 12 : 8,
        paddingVertical: grande ? 4 : 2,
        borderRadius: grande ? 12 : 8,
        fontSize: grande ? 26 : 13,
        overflow: 'hidden'
      }}
    >
      {numero}
    </Texto>
  );
}
