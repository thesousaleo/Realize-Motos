import { useEffect, useState, type ReactNode } from 'react';
import { LogOut, RotateCcw } from 'lucide-react';
import { auth, api, sessaoAtual, type PerfilUsuario } from './online';
import { StoreProvider, type Inicial } from './store';
import { criarSeed, bancoVazio } from './seed';
import { normalizar } from './comissao';
import type { DB } from './types';
import App, { Logo } from './App';
import { Botao, Campo, Entrada, cx } from './ui';

type Tela = 'carregando' | 'entrar' | 'cadastrar' | 'recuperar' | 'novaSenha' | 'pendente' | 'configurar' | 'aguardandoConfig' | 'pronto' | 'erro';

/** Porta de entrada do modo online: login, liberação do perfil e carga dos dados. */
export default function Acesso() {
  const [tela, setTela] = useState<Tela>('carregando');
  const [usuario, setUsuario] = useState<PerfilUsuario | null>(null);
  const [inicial, setInicial] = useState<Inicial | null>(null);
  const [erro, setErro] = useState('');

  const carregar = async () => {
    setTela('carregando');
    try {
      if (!sessaoAtual()) return setTela('entrar');
      const p = await api.meuPerfil();
      setUsuario(p);
      if (!p || !p.perfil || !p.ativo) return setTela('pendente');
      const e = await api.lerEstado();
      const vazio = !e || !(e.dados as DB).unidades;
      if (vazio) return setTela(p.perfil === 'admin' ? 'configurar' : 'aguardandoConfig');
      setInicial({ db: normalizar(e.dados as DB), versao: e.versao, usuario: p });
      setTela('pronto');
    } catch (x) {
      if (!sessaoAtual()) return setTela('entrar');
      setErro(x instanceof Error ? x.message : 'Erro ao carregar.');
      setTela('erro');
    }
  };

  useEffect(() => {
    const link = auth.lerLinkEmail();
    if (link === 'recovery') setTela('novaSenha');
    else void carregar();
  }, []);

  const sair = async () => { await auth.sair(); setInicial(null); setUsuario(null); setTela('entrar'); };

  if (tela === 'pronto' && inicial) {
    return <StoreProvider inicial={inicial}><App onSair={sair} /></StoreProvider>;
  }

  if (tela === 'carregando') {
    return <Moldura><p className="text-center text-slate-500">Carregando…</p></Moldura>;
  }
  if (tela === 'entrar' || tela === 'cadastrar' || tela === 'recuperar') {
    return <Moldura><FormAcesso modo={tela} onModo={setTela} onEntrou={carregar} /></Moldura>;
  }
  if (tela === 'novaSenha') return <Moldura><NovaSenha onPronto={carregar} /></Moldura>;
  if (tela === 'pendente') {
    return (
      <Moldura>
        <h1 className="text-xl font-extrabold">Aguardando liberação</h1>
        <p className="mt-2 text-slate-600">Olá{usuario?.nome ? `, ${usuario.nome.split(' ')[0]}` : ''}! Seu cadastro foi recebido. Peça para a Diretoria liberar seu acesso em <b>Usuários</b> e depois toque em “Verificar novamente”.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Botao icone={<RotateCcw size={18} />} onClick={carregar}>Verificar novamente</Botao>
          <Botao variante="secundario" icone={<LogOut size={18} />} onClick={sair}>Sair</Botao>
        </div>
      </Moldura>
    );
  }
  if (tela === 'aguardandoConfig') {
    return (
      <Moldura>
        <h1 className="text-xl font-extrabold">Sistema ainda não configurado</h1>
        <p className="mt-2 text-slate-600">A Diretoria precisa fazer a configuração inicial antes do primeiro uso.</p>
        <div className="mt-5 flex gap-2"><Botao onClick={carregar}>Verificar novamente</Botao><Botao variante="secundario" onClick={sair}>Sair</Botao></div>
      </Moldura>
    );
  }
  if (tela === 'configurar') return <Moldura><Configurar onPronto={carregar} /></Moldura>;
  return (
    <Moldura>
      <h1 className="text-xl font-extrabold">Não foi possível carregar</h1>
      <p className="mt-2 text-slate-600">{erro}</p>
      <div className="mt-5 flex gap-2"><Botao onClick={carregar}>Tentar de novo</Botao><Botao variante="secundario" onClick={sair}>Sair</Botao></div>
    </Moldura>
  );
}

function Moldura({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr] bg-fundo">
      <div className="relative hidden overflow-hidden bg-preto p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <Logo />
        <svg className="pointer-events-none absolute -right-24 top-0 h-full opacity-95" viewBox="0 0 400 600" aria-hidden="true">
          <path d="M240 0h160v600H90z" fill="#C8102E" />
          <path d="M190 0h34L80 600H46z" fill="#C8102E" opacity=".5" />
          <path d="M330 170l-70 130h52l-34 120 110-160h-58l38-90z" fill="#111" opacity=".85" />
        </svg>
        <div className="relative max-w-sm">
          <p className="text-3xl font-extrabold leading-tight">Estoque, clientes, vendas e oficina num só lugar.</p>
          <p className="mt-3 text-zinc-400">Sistema de gestão da rede Realize Motos.</p>
        </div>
      </div>
      <div className="flex flex-col items-center justify-center px-5 py-10">
        <div className="mb-8 lg:hidden"><Logo claro={false} /></div>
        <div className="w-full max-w-sm rounded-2xl border border-borda bg-white p-6 shadow-sm">{children}</div>
      </div>
    </div>
  );
}

function FormAcesso({ modo, onModo, onEntrou }: { modo: 'entrar' | 'cadastrar' | 'recuperar'; onModo: (t: Tela) => void; onEntrou: () => void }) {
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [msg, setMsg] = useState<{ tipo: 'erro' | 'ok'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setOcupado(true);
    try {
      if (modo === 'entrar') {
        await auth.entrar(email, senha);
        onEntrou();
      } else if (modo === 'cadastrar') {
        if (nome.trim().split(/\s+/).length < 2) throw new Error('Informe nome e sobrenome.');
        if (senha.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
        const entrou = await auth.cadastrar(nome, email, senha);
        if (entrou) onEntrou();
        else setMsg({ tipo: 'ok', texto: 'Cadastro feito! Abra o e-mail de confirmação que enviamos e depois entre aqui.' });
      } else {
        await auth.recuperar(email);
        setMsg({ tipo: 'ok', texto: 'Se o e-mail estiver cadastrado, você vai receber um link para criar uma nova senha.' });
      }
    } catch (x) {
      setMsg({ tipo: 'erro', texto: x instanceof Error ? x.message : 'Não foi possível continuar.' });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold">{modo === 'entrar' ? 'Entrar' : modo === 'cadastrar' ? 'Criar acesso' : 'Recuperar senha'}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {modo === 'entrar' ? 'Use o e-mail e a senha cadastrados.' : modo === 'cadastrar' ? 'Depois do cadastro, a Diretoria libera o seu perfil.' : 'Enviaremos um link para o seu e-mail.'}
        </p>
      </div>
      {modo === 'cadastrar' && <Campo rotulo="Nome completo"><Entrada value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" required /></Campo>}
      <Campo rotulo="E-mail"><Entrada type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></Campo>
      {modo !== 'recuperar' && <Campo rotulo="Senha"><Entrada type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} required minLength={6} /></Campo>}
      {msg && <p className={cx('rounded-lg px-3 py-2 text-sm', msg.tipo === 'erro' ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-800')}>{msg.texto}</p>}
      <Botao type="submit" className="w-full" disabled={ocupado}>{ocupado ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : modo === 'cadastrar' ? 'Criar acesso' : 'Enviar link'}</Botao>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        {modo !== 'entrar' && <button type="button" className="font-semibold text-realize" onClick={() => onModo('entrar')}>Já tenho acesso</button>}
        {modo === 'entrar' && <button type="button" className="font-semibold text-realize" onClick={() => onModo('cadastrar')}>Criar acesso</button>}
        {modo === 'entrar' && <button type="button" className="text-slate-500" onClick={() => onModo('recuperar')}>Esqueci a senha</button>}
      </div>
    </form>
  );
}

function NovaSenha({ onPronto }: { onPronto: () => void }) {
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      try { await auth.novaSenha(senha); onPronto(); } catch (x) { setErro(x instanceof Error ? x.message : 'Erro'); }
    }}>
      <h1 className="text-xl font-extrabold">Criar nova senha</h1>
      <Campo rotulo="Nova senha"><Entrada type="password" value={senha} onChange={(e) => setSenha(e.target.value)} minLength={6} required autoComplete="new-password" /></Campo>
      {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{erro}</p>}
      <Botao type="submit" className="w-full">Salvar e entrar</Botao>
    </form>
  );
}

function Configurar({ onPronto }: { onPronto: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const iniciar = async (db: DB) => {
    setOcupado(true);
    try {
      const v = await api.salvar(db, 0);
      if (v < 0) throw new Error('Outro administrador já configurou o sistema.');
      onPronto();
    } catch (x) {
      setErro(x instanceof Error ? x.message : 'Erro');
      setOcupado(false);
    }
  };
  return (
    <div>
      <h1 className="text-xl font-extrabold">Bem-vindo! Como deseja começar?</h1>
      <p className="mt-2 text-sm text-slate-600">Você é o primeiro acesso, por isso entrou como <b>Diretoria</b>. Escolha uma opção (dá para trocar depois em Usuários):</p>
      <div className="mt-5 space-y-3">
        <button disabled={ocupado} onClick={() => iniciar(criarSeed())} className="w-full rounded-xl border-2 border-borda p-4 text-left hover:border-realize">
          <div className="font-bold">Com dados de exemplo</div>
          <div className="text-sm text-slate-500">Bom para apresentar e treinar a equipe.</div>
        </button>
        <button disabled={ocupado} onClick={() => iniciar(bancoVazio())} className="w-full rounded-xl border-2 border-borda p-4 text-left hover:border-realize">
          <div className="font-bold">Do zero, para uso real</div>
          <div className="text-sm text-slate-500">Começa só com as 3 unidades, que você pode renomear.</div>
        </button>
      </div>
      {erro && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{erro}</p>}
    </div>
  );
}
