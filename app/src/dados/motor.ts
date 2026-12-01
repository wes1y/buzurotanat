/** Motor do Como chegar montado com os dados do aparelho (refeito quando chega versão nova) */
import { criarMotorViagem } from '../nucleo/comoChegar';
import { assinarAtualizacoes, carregarIndice, carregarVinculos, paradasDaRede } from './api';

let motor: Promise<ReturnType<typeof criarMotorViagem>> | null = null;

export function obterMotor() {
  motor ??= Promise.all([paradasDaRede(), carregarVinculos(), carregarIndice()])
    .then(([paradas, vinculos, indice]) => criarMotorViagem({ paradas, vinculos, linhas: indice.linhas ?? [] }))
    .catch(err => {
      motor = null;
      throw err;
    });
  return motor;
}

assinarAtualizacoes(nome => {
  if (['linhas.json', 'paradas.json', 'linha_paradas.json'].includes(nome)) motor = null;
});
