import type { ConfigComissao, DB, Mecanico, OrdemServico, RegraComissao } from './types';
import { TIPOS_OS } from './types';

export const regraPadrao = (): RegraComissao => ({
  Montagem: { modo: 'fixo', valor: 40 },
  'Revisão Trimestral': { modo: 'percMaoObra', valor: 30 },
  'Manutenção Corretiva': { modo: 'percMaoObra', valor: 30 },
  Garantia: { modo: 'fixo', valor: 15 },
  'Instalação de Acessório': { modo: 'fixo', valor: 10 },
});

export const configPadrao = (): ConfigComissao => ({ regra: regraPadrao(), divisao: 'igual', periodo: 'mensal' });

export const ROTULO_MODO = { fixo: 'Valor fixo (R$)', percMaoObra: '% da mão de obra', percTotal: '% do total da OS' } as const;

/** Completa dados salvos antes desta versão (sem perder nada). */
export function normalizar(db: DB): DB {
  db.mecanicos ??= [];
  db.comissao ??= configPadrao();
  for (const t of TIPOS_OS) db.comissao.regra[t] ??= regraPadrao()[t];
  for (const o of db.os) o.mecanicos ??= [];
  return db;
}

const totalOS = (o: OrdemServico) => o.maoDeObra + o.pecas.reduce((s, p) => s + p.qtd * p.valorUnit, 0);

/** Valor da comissão do serviço inteiro pela regra de um mecânico. */
export function valorServico(regra: RegraComissao, o: OrdemServico) {
  const r = regra[o.tipo];
  if (!r) return 0;
  if (r.modo === 'fixo') return r.valor;
  if (r.modo === 'percMaoObra') return (o.maoDeObra * r.valor) / 100;
  return (totalOS(o) * r.valor) / 100;
}

/** Comissão de cada mecânico da OS, considerando a divisão. */
export function calcularComissoes(db: DB, o: OrdemServico) {
  const ms = o.mecanicos ?? [];
  return ms.map((x) => {
    const mec = db.mecanicos.find((m) => m.id === x.id);
    const regra = mec?.regraPropria ?? db.comissao.regra;
    const valor = Math.round(valorServico(regra, o) * (x.parte / 100) * 100) / 100;
    return { mecanicoId: x.id, valor };
  });
}

/** Partes iguais que somam exatamente 100. */
export function partesIguais(ids: string[]) {
  const n = ids.length;
  const base = Math.floor((100 / n) * 100) / 100;
  return ids.map((id, i) => ({ id, parte: i === n - 1 ? Math.round((100 - base * (n - 1)) * 100) / 100 : base }));
}

export const nomeMec = (db: DB, id: string) => db.mecanicos.find((m: Mecanico) => m.id === id)?.nome ?? 'Mecânico';
