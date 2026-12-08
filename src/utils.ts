import type { Revisao } from './types';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

const pad = (n: number) => String(n).padStart(2, '0');

/** Data local no formato YYYY-MM-DD (nunca UTC). */
export const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Data/hora local ISO sem fuso. */
export const agora = () => {
  const d = new Date();
  return `${hoje()}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

const parse = (ymd: string) => {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const somaDias = (ymd: string, dias: number) => {
  const d = parse(ymd);
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const diffDias = (a: string, b: string) =>
  Math.round((parse(a).getTime() - parse(b).getTime()) / 86400000);

export const fmtData = (ymd?: string) => {
  if (!ymd) return '—';
  const [y, m, d] = ymd.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

export const fmtDataHora = (iso: string) => {
  const t = iso.slice(11, 16);
  return t ? `${fmtData(iso)} ${t}` : fmtData(iso);
};

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const fmtMoeda = (v: number) => brl.format(v || 0);

export const soDigitos = (s: string) => s.replace(/\D/g, '');

export const fmtCPF = (s: string) => {
  const d = soDigitos(s).slice(0, 11);
  return d
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
};

export const fmtTel = (s: string) => {
  const d = soDigitos(s).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};

/** Validação de CPF com dígitos verificadores. */
export const cpfValido = (s: string) => {
  const c = soDigitos(s);
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  const calc = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(c[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(c[9]) && calc(10) === Number(c[10]);
};

export const normaliza = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export type SituacaoRevisao = 'atrasada' | 'vencendo' | 'emdia' | 'concluida';

export const situacaoRevisao = (r: Revisao, ref = hoje()): SituacaoRevisao => {
  if (r.status === 'concluida') return 'concluida';
  const d = diffDias(r.prevista, ref);
  if (d < 0) return 'atrasada';
  if (d <= 15) return 'vencendo';
  return 'emdia';
};

export const ordinal = (n: number) => `${n}ª Revisão`;

export const linkWhatsApp = (telefone: string, msg: string) => {
  let d = soDigitos(telefone);
  if (d.startsWith('55') && d.length > 11) d = d.slice(2);
  return `https://wa.me/55${d}?text=${encodeURIComponent(msg)}`;
};

export const garantiaAte = (dataVenda?: string) => (dataVenda ? somaDias(dataVenda, 365) : undefined);
