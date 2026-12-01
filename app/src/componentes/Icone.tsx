/** Ícones de traço (mesmo desenho da prévia), sem depender de fonte de ícones */
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { cores } from '../tema';

export type NomeIcone =
  | 'mapa'
  | 'onibus'
  | 'salvo'
  | 'mais'
  | 'busca'
  | 'mira'
  | 'casa'
  | 'trabalho'
  | 'calendario'
  | 'voltar'
  | 'sino'
  | 'compartilhar'
  | 'bandeira'
  | 'seta'
  | 'pessoa'
  | 'megafone'
  | 'mensagem'
  | 'info';

export function Icone({ nome, tamanho = 22, cor = cores.tinta, espessura = 2.3 }: { nome: NomeIcone; tamanho?: number; cor?: string; espessura?: number }) {
  const p = { stroke: cor, strokeWidth: espessura, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {nome === 'mapa' && (
        <>
          <Path {...p} d="M9 20l-6-3V4l6 3 6-3 6 3v13l-6-3z" />
          <Path {...p} d="M9 7v13M15 4v13" />
        </>
      )}
      {nome === 'onibus' && (
        <>
          <Rect {...p} x={5} y={3} width={14} height={15} rx={3} />
          <Path {...p} d="M5 11h14M8 21v-3M16 21v-3" />
        </>
      )}
      {nome === 'salvo' && <Path {...p} d="M6 3h12v18l-6-4-6 4z" />}
      {nome === 'mais' && (
        <>
          <Circle {...p} cx={5} cy={12} r={1} />
          <Circle {...p} cx={12} cy={12} r={1} />
          <Circle {...p} cx={19} cy={12} r={1} />
        </>
      )}
      {nome === 'busca' && (
        <>
          <Circle {...p} cx={11} cy={11} r={7} />
          <Path {...p} d="M20 20l-4-4" />
        </>
      )}
      {nome === 'mira' && (
        <>
          <Circle {...p} cx={12} cy={12} r={4} />
          <Path {...p} d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        </>
      )}
      {nome === 'casa' && <Path {...p} d="M3 11l9-7 9 7v9H4z" />}
      {nome === 'trabalho' && (
        <>
          <Rect {...p} x={3} y={7} width={18} height={13} rx={2} />
          <Path {...p} d="M9 7V4h6v3" />
        </>
      )}
      {nome === 'calendario' && (
        <>
          <Rect {...p} x={3} y={5} width={18} height={16} rx={2} />
          <Path {...p} d="M3 10h18M8 3v4M16 3v4" />
        </>
      )}
      {nome === 'voltar' && <Path {...p} d="M15 6l-6 6 6 6" />}
      {nome === 'seta' && <Path {...p} d="M9 6l6 6-6 6" />}
      {nome === 'sino' && (
        <>
          <Path {...p} d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <Path {...p} d="M10 21h4" />
        </>
      )}
      {nome === 'compartilhar' && <Path {...p} d="M12 3v13M7 8l5-5 5 5M5 14v6h14v-6" />}
      {nome === 'bandeira' && <Path {...p} d="M5 21V4M5 4h11l-2 4 2 4H5" />}
      {nome === 'pessoa' && (
        <>
          <Circle {...p} cx={13} cy={4} r={2} />
          <Path {...p} d="M9 21l3-7 3 3v4M8 12l3-4 3 2 3 1" />
        </>
      )}
      {nome === 'megafone' && (
        <>
          <Path {...p} d="M3 11v2h3l9 5V6L6 11z" />
          <Path {...p} d="M19 9a4 4 0 0 1 0 6" />
        </>
      )}
      {nome === 'mensagem' && <Path {...p} d="M4 5h16v11H9l-5 4z" />}
      {nome === 'info' && (
        <>
          <Circle {...p} cx={12} cy={12} r={9} />
          <Path {...p} d="M12 11v6M12 7.5v.5" />
        </>
      )}
    </Svg>
  );
}
