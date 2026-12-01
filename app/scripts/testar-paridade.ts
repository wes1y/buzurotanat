/**
 * Confere se o motor do app (src/nucleo/comoChegar.ts) dá o mesmo resultado do site.
 * Uso (na pasta app/): node scripts/testar-paridade.ts <resultados-do-site.json>
 * O JSON tem { pares: [{ o, d, dia }], res: [[ "linhas|tempo|custo|selos", ... ]] },
 * gerado no navegador com BuzuDados.calcularLinhasViagem(o, d, dia, { maxBaldeacoes: 2, hora: 10 }).
 * Os dados (linhas, paradas e vínculos) são lidos da pasta dados/ do repositório.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { criarMotorViagem, type DiaRede } from '../src/nucleo/comoChegar.ts';

const raiz = join(import.meta.dirname, '..', '..', 'dados');
const ler = (f: string) => JSON.parse(readFileSync(join(raiz, f), 'utf8'));

const indice = ler('linhas.json');
const paradas = ler('paradas.json')
  .features.filter((f: any) => f.properties?.ativo !== false)
  .map((f: any) => ({ id: String(f.properties.id), nome: f.properties.nome || 'Parada', tipo: f.properties.tipo, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] }));
const motor = criarMotorViagem({ paradas, vinculos: ler('linha_paradas.json'), linhas: indice.linhas });

const site = JSON.parse(readFileSync(process.argv[2], 'utf8'));
let iguais = 0;
const t0 = Date.now();
site.pares.forEach((p: { o: any; d: any; dia: DiaRede }, i: number) => {
  const r = motor.calcular(p.o, p.d, p.dia, { maxBaldeacoes: 2, hora: 10 });
  const app = r.map(s => `${s.linhas.map(l => l.numero).join('>')}|${s.tempoEstimadoMin}|${s.custoDijkstraMin}|${(s.selos ?? []).join(',')}`);
  const ok = JSON.stringify(app) === JSON.stringify(site.res[i]);
  if (ok) iguais++;
  else console.log(`DIFERENTE #${i}\n  site: ${site.res[i].slice(0, 4).join('  ')}\n  app:  ${app.slice(0, 4).join('  ')}`);
});
console.log(`${iguais}/${site.pares.length} viagens idênticas ao site • ${Date.now() - t0} ms`);
process.exit(iguais === site.pares.length ? 0 : 1);
