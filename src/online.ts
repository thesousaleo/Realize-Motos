/**
 * Cliente mínimo do Supabase (Auth + REST) usando apenas fetch — sem dependências.
 * Se SUPABASE_URL estiver vazio, o sistema roda em modo demonstração (localStorage).
 */
import type { DB, Perfil } from './types';

declare const __SUPABASE_URL__: string;
declare const __SUPABASE_KEY__: string;

export const SUPABASE_URL: string = typeof __SUPABASE_URL__ !== 'undefined' ? __SUPABASE_URL__ : '';
const KEY: string = typeof __SUPABASE_KEY__ !== 'undefined' ? __SUPABASE_KEY__ : '';
export const MODO_ONLINE = !!SUPABASE_URL;

const CHAVE_SESSAO = 'realize-motos-sessao';

export interface Sessao {
  access_token: string;
  refresh_token: string;
  expires_at: number; // segundos
  user: { id: string; email: string };
}
export interface PerfilUsuario {
  user_id: string;
  email: string;
  nome: string;
  perfil: Perfil | null;
  ativo: boolean;
  criado_em: string;
}

let sessao: Sessao | null = (() => {
  try {
    const s = localStorage.getItem(CHAVE_SESSAO);
    return s ? (JSON.parse(s) as Sessao) : null;
  } catch {
    return null;
  }
})();

const guardar = (s: Sessao | null) => {
  sessao = s;
  try {
    if (s) localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s));
    else localStorage.removeItem(CHAVE_SESSAO);
  } catch { /* sem armazenamento */ }
};

export const sessaoAtual = () => sessao;

/** Converte mensagens do Supabase em português. */
const traduz = (msg: string) => {
  const m = msg.toLowerCase();
  if (m.includes('invalid login')) return 'E-mail ou senha incorretos.';
  if (m.includes('email not confirmed')) return 'Confirme seu e-mail antes de entrar (veja sua caixa de entrada).';
  if (m.includes('already registered') || m.includes('already been registered')) return 'Este e-mail já tem cadastro. Use "Entrar".';
  if (m.includes('password should be') || m.includes('weak')) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (m.includes('rate limit') || m.includes('security purposes')) return 'Muitas tentativas. Aguarde um minuto e tente de novo.';
  if (m.includes('invalid email') || m.includes('unable to validate email')) return 'E-mail inválido.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'Sem conexão com a internet.';
  return msg;
};

async function pedir<T>(caminho: string, init: RequestInit = {}, autenticado = true): Promise<T> {
  if (autenticado) await garantirToken();
  const headers: Record<string, string> = { apikey: KEY, 'Content-Type': 'application/json', ...(init.headers as Record<string, string>) };
  if (autenticado && sessao) headers.Authorization = `Bearer ${sessao.access_token}`;
  let r: Response;
  try {
    r = await fetch(`${SUPABASE_URL}${caminho}`, { ...init, headers });
  } catch {
    throw new Error('Sem conexão com a internet. Tente novamente.');
  }
  const txt = await r.text();
  const corpo = txt ? JSON.parse(txt) : null;
  if (!r.ok) {
    if (r.status === 401 && autenticado) guardar(null);
    const msg = corpo?.msg || corpo?.error_description || corpo?.message || corpo?.error || `Erro ${r.status}`;
    throw new Error(traduz(String(msg)));
  }
  return corpo as T;
}

const aceitarSessao = (s: { access_token: string; refresh_token: string; expires_in: number; expires_at?: number; user: { id: string; email: string } }) =>
  guardar({
    access_token: s.access_token,
    refresh_token: s.refresh_token,
    expires_at: s.expires_at ?? Math.floor(Date.now() / 1000) + s.expires_in,
    user: { id: s.user.id, email: s.user.email },
  });

let renovando: Promise<void> | null = null;
async function garantirToken() {
  if (!sessao) throw new Error('Sessão encerrada. Entre novamente.');
  if (sessao.expires_at - 60 > Date.now() / 1000) return;
  renovando ??= (async () => {
    try {
      const s = await pedir<Parameters<typeof aceitarSessao>[0]>('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST', body: JSON.stringify({ refresh_token: sessao!.refresh_token }),
      }, false);
      aceitarSessao(s);
    } catch (e) {
      guardar(null);
      throw e;
    } finally {
      renovando = null;
    }
  })();
  return renovando;
}

const voltarPara = () => location.origin + location.pathname;

export const auth = {
  async entrar(email: string, senha: string) {
    const s = await pedir<Parameters<typeof aceitarSessao>[0]>('/auth/v1/token?grant_type=password', {
      method: 'POST', body: JSON.stringify({ email: email.trim(), password: senha }),
    }, false);
    aceitarSessao(s);
  },
  /** Retorna true se já entrou direto; false se precisa confirmar o e-mail. */
  async cadastrar(nome: string, email: string, senha: string) {
    const r = await pedir<Partial<Parameters<typeof aceitarSessao>[0]>>(`/auth/v1/signup?redirect_to=${encodeURIComponent(voltarPara())}`, {
      method: 'POST', body: JSON.stringify({ email: email.trim(), password: senha, data: { nome: nome.trim() } }),
    }, false);
    if (r?.access_token) {
      aceitarSessao(r as Parameters<typeof aceitarSessao>[0]);
      return true;
    }
    return false;
  },
  async recuperar(email: string) {
    await pedir(`/auth/v1/recover?redirect_to=${encodeURIComponent(voltarPara())}`, { method: 'POST', body: JSON.stringify({ email: email.trim() }) }, false);
  },
  async novaSenha(senha: string) {
    await pedir('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password: senha }) });
  },
  async sair() {
    try {
      await pedir('/auth/v1/logout', { method: 'POST' });
    } catch { /* ignora */ }
    guardar(null);
  },
  /** Lê tokens vindos de links de e-mail (#access_token=...&type=recovery|signup). */
  lerLinkEmail(): 'recovery' | 'signup' | null {
    const h = new URLSearchParams(location.hash.replace(/^#/, ''));
    const at = h.get('access_token');
    if (!at) return null;
    const tipo = h.get('type');
    const exp = Number(h.get('expires_in') || 3600);
    let uid = '';
    let email = '';
    try {
      const p = JSON.parse(atob(at.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      uid = p.sub;
      email = p.email;
    } catch { /* token inválido */ }
    aceitarSessao({ access_token: at, refresh_token: h.get('refresh_token') || '', expires_in: exp, user: { id: uid, email } });
    try { history.replaceState(null, '', location.pathname); } catch { /* ignora */ }
    return tipo === 'recovery' ? 'recovery' : 'signup';
  },
};

export const api = {
  meuPerfil: async () => {
    const r = await pedir<PerfilUsuario[]>(`/rest/v1/perfis?user_id=eq.${sessao!.user.id}&select=*`);
    return r[0] ?? null;
  },
  perfis: () => pedir<PerfilUsuario[]>('/rest/v1/perfis?select=*&order=criado_em.asc'),
  definirPerfil: (alvo: string, perfil: Perfil | null, ativo: boolean) =>
    pedir('/rest/v1/rpc/definir_perfil', { method: 'POST', body: JSON.stringify({ alvo, novo_perfil: perfil, novo_ativo: ativo }) }),
  lerEstado: async () => {
    const r = await pedir<{ dados: DB | Record<string, never>; versao: number }[]>('/rest/v1/estado?id=eq.1&select=dados,versao');
    return r[0];
  },
  versao: async () => {
    const r = await pedir<{ versao: number }[]>('/rest/v1/estado?id=eq.1&select=versao');
    return r[0]?.versao ?? 0;
  },
  /** Retorna a nova versão, ou -1 se alguém salvou antes (conflito). */
  salvar: (novo: DB, versaoEsperada: number) =>
    pedir<number>('/rest/v1/rpc/salvar_estado', { method: 'POST', body: JSON.stringify({ novo, versao_esperada: versaoEsperada }) }),
};
