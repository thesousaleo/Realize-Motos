import { createContext, useContext } from 'react';
import type { Id, Revisao } from './types';
import type { Ctx } from './pdf/documentos';
import type { DocSpec } from './pdf/motor';
import { useConsultas, useStore } from './store';
import { fmtData, linkWhatsApp } from './utils';

export type Rota = 'painel' | 'vendas' | 'motos' | 'pecas' | 'clientes' | 'revisoes' | 'oficina' | 'unidades' | 'usuarios' | 'documentos' | 'equipe';

export type ModalGlobal =
  | { tipo: 'moto'; id: Id }
  | { tipo: 'cliente'; id: Id; aba?: string }
  | { tipo: 'os'; id: Id }
  | { tipo: 'novaOS'; revisaoId?: Id; clienteId?: Id; motoId?: Id; tipoOS?: import('./types').TipoOS }
  | { tipo: 'comprovante'; osId: Id }
  | { tipo: 'transferencia'; item?: 'moto' | 'peca'; motoId?: Id; pecaId?: Id }
  | { tipo: 'pdf'; montar: (c: Ctx) => DocSpec };

export interface Nav {
  rota: Rota;
  ir: (r: Rota, filtro?: string) => void;
  filtroInicial?: string;
  abrir: (m: ModalGlobal) => void;
  fechar: () => void;
}

export const NavCtx = createContext<Nav | null>(null);
export const useNav = () => {
  const n = useContext(NavCtx);
  if (!n) throw new Error('useNav fora do provider');
  return n;
};

/** Monta o link do WhatsApp para lembrar o cliente da revisão e registra o contato. */
export function useWhatsRevisao() {
  const { acoes } = useStore();
  const { cli, moto, un } = useConsultas();
  return (r: Revisao) => {
    const c = cli(r.clienteId);
    const m = moto(r.motoId);
    const u = un(r.unidadeId);
    const primeiro = c?.nome.split(' ')[0] ?? '';
    const msg = `Olá ${primeiro}, aqui é da Realize Motos (${u?.nome ?? ''})! A revisão trimestral da sua ${m?.modelo ?? 'moto'} está prevista para ${fmtData(r.prevista)}. Vamos agendar o melhor horário para você?`;
    return { href: linkWhatsApp(c?.telefone ?? '', msg), onClick: () => acoes.registrarContato(r.id) };
  };
}
