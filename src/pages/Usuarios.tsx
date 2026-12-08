import { useEffect, useState } from 'react';
import { RotateCcw, Trash2, UserCheck } from 'lucide-react';
import { api, type PerfilUsuario } from '../online';
import { NOMES_PERFIL, useStore } from '../store';
import type { Perfil } from '../types';
import { Botao, Cabecalho, Cartao, Confirmar, Lista, Selecao, Selo } from '../ui';
import { fmtData } from '../utils';

export default function Usuarios() {
  const { toast, acoes, usuario } = useStore();
  const [lista, setLista] = useState<PerfilUsuario[] | null>(null);
  const [conf, setConf] = useState<'exemplo' | 'zero' | null>(null);

  const carregar = async () => {
    try { setLista(await api.perfis()); } catch (e) { toast(e instanceof Error ? e.message : 'Erro ao carregar usuários', 'erro'); }
  };
  useEffect(() => { void carregar(); }, []);

  const mudar = async (u: PerfilUsuario, perfil: Perfil | null, ativo: boolean) => {
    try {
      await api.definirPerfil(u.user_id, perfil, ativo);
      toast(perfil && ativo ? `Acesso de ${u.nome || u.email}: ${NOMES_PERFIL[perfil]}.` : `Acesso de ${u.nome || u.email} bloqueado.`);
      void carregar();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Erro', 'erro');
    }
  };

  const pendentes = lista?.filter((u) => !u.perfil || !u.ativo).length ?? 0;

  return (
    <div>
      <Cabecalho titulo="Usuários" descricao="Libere o acesso de cada funcionário e escolha o perfil dele."
        acoes={<Botao variante="secundario" icone={<RotateCcw size={18} />} onClick={carregar}>Atualizar</Botao>} />
      <Cartao className="mb-4 p-4 text-sm text-slate-600">
        Para um funcionário novo: envie o link do sistema, peça para ele tocar em <b>Criar acesso</b> e depois escolha o perfil dele aqui.
        {pendentes > 0 && <span className="ml-1 font-semibold text-realize">{pendentes} aguardando liberação.</span>}
      </Cartao>
      <Cartao>
        {lista === null ? <p className="p-6 text-center text-slate-500">Carregando…</p> : (
          <Lista
            linhas={lista}
            chave={(u) => u.user_id}
            colunas={[
              { rotulo: 'Nome', principal: true, render: (u) => <div><div className="font-semibold">{u.nome || '—'}{u.user_id === usuario?.user_id && <span className="text-slate-500"> (você)</span>}</div><div className="text-xs text-slate-500">{u.email}</div></div> },
              { rotulo: 'Desde', render: (u) => fmtData(u.criado_em.slice(0, 10)) },
              { rotulo: 'Situação', render: (u) => !u.perfil ? <Selo tom="ambar">Aguardando</Selo> : u.ativo ? <Selo tom="verde">Liberado</Selo> : <Selo tom="cinza">Bloqueado</Selo> },
              { rotulo: 'Perfil', render: (u) => (
                <Selecao
                  value={u.perfil ?? ''}
                  disabled={u.user_id === usuario?.user_id}
                  onChange={(e) => mudar(u, (e.target.value || null) as Perfil | null, true)}
                  className="!h-10 !w-auto min-w-[190px]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <option value="">Sem acesso</option>
                  {(Object.keys(NOMES_PERFIL) as Perfil[]).map((p) => <option key={p} value={p}>{NOMES_PERFIL[p]}</option>)}
                </Selecao>
              ) },
            ]}
            acoes={(u) => u.user_id !== usuario?.user_id && u.perfil && (
              u.ativo
                ? <Botao tamanho="sm" variante="perigo" onClick={() => mudar(u, u.perfil, false)}>Bloquear</Botao>
                : <Botao tamanho="sm" variante="secundario" icone={<UserCheck size={15} />} onClick={() => mudar(u, u.perfil, true)}>Desbloquear</Botao>
            )}
          />
        )}
      </Cartao>

      <h2 className="mb-2 mt-8 font-bold">Dados do sistema</h2>
      <Cartao className="flex flex-wrap items-center gap-3 p-4">
        <p className="flex-1 text-sm text-slate-600">Use apenas no início: apaga tudo o que foi cadastrado, para todos os usuários.</p>
        <Botao variante="secundario" icone={<RotateCcw size={16} />} onClick={() => setConf('exemplo')}>Carregar dados de exemplo</Botao>
        <Botao variante="perigo" icone={<Trash2 size={16} />} onClick={() => setConf('zero')}>Zerar para uso real</Botao>
      </Cartao>
      {conf && (
        <Confirmar
          titulo={conf === 'exemplo' ? 'Apagar tudo e carregar exemplos?' : 'Apagar tudo e começar do zero?'}
          texto="Todos os cadastros, vendas, revisões e ordens de serviço serão apagados para todos os usuários. Isso não pode ser desfeito."
          rotulo="Sim, apagar tudo"
          perigo
          onNao={() => setConf(null)}
          onSim={() => { conf === 'exemplo' ? acoes.restaurar() : acoes.comecarDoZero(); setConf(null); }}
        />
      )}
    </div>
  );
}
