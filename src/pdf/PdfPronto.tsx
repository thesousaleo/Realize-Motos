import { useEffect, useState } from 'react';
import { Download, ExternalLink, Share2, FileText, TriangleAlert } from 'lucide-react';
import { useStore, NOMES_PERFIL } from '../store';
import { useNav } from '../nav';
import { Botao, Modal } from '../ui';
import { gerarPDF, type DocSpec } from './motor';
import type { Ctx } from './documentos';

type Runtime = { use?: (n: string) => Promise<{ save: (a: { filename: string; data: Blob }) => Promise<unknown> } | null> };
const runtime = () => (window as unknown as { claude?: Runtime }).claude;
const emArtifact = () => { try { return window.self !== window.top && typeof runtime()?.use === 'function'; } catch { return true; } };

/** Monta o contexto de geração a partir do usuário atual. */
export function useCtxPDF(): Ctx {
  const { db, pode, usuario, perfil } = useStore();
  return { db, verCusto: pode('verCusto'), autor: usuario?.nome || (usuario ? usuario.email : NOMES_PERFIL[perfil]) };
}

export function PdfPronto({ montar }: { montar: (c: Ctx) => DocSpec }) {
  const { toast } = useStore();
  const { fechar } = useNav();
  const ctx = useCtxPDF();
  const [estado, setEstado] = useState<{ spec: DocSpec; blob: Blob; url: string } | { erro: string } | null>(null);

  useEffect(() => {
    let vivo = true;
    let url = '';
    (async () => {
      try {
        const spec = montar(ctx);
        const bytes = await gerarPDF(spec);
        const blob = new Blob([bytes], { type: 'application/pdf' });
        url = URL.createObjectURL(blob);
        if (vivo) setEstado({ spec, blob, url });
      } catch (e) {
        console.error(e);
        if (vivo) setEstado({ erro: 'Não foi possível gerar o PDF.' });
      }
    })();
    return () => { vivo = false; if (url) URL.revokeObjectURL(url); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pronto = estado && 'spec' in estado ? estado : null;
  const arquivo = pronto ? new File([pronto.blob], pronto.spec.arquivo, { type: 'application/pdf' }) : null;
  const podeCompartilhar = !!arquivo && !emArtifact() && typeof navigator.canShare === 'function' && navigator.canShare({ files: [arquivo] });

  const baixar = async () => {
    if (!pronto) return;
    try {
      const rt = runtime();
      const dl = emArtifact() && rt?.use ? await rt.use('downloads') : null;
      if (dl) await dl.save({ filename: pronto.spec.arquivo, data: pronto.blob });
      else {
        const a = document.createElement('a');
        a.href = pronto.url;
        a.download = pronto.spec.arquivo;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      toast('PDF salvo.');
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code !== 'declined') toast('Não foi possível salvar o PDF neste navegador.', 'erro');
    }
  };
  const compartilhar = async () => {
    if (!arquivo || !pronto) return;
    try { await navigator.share({ files: [arquivo], title: `${pronto.spec.tipo} — ${pronto.spec.titulo}` }); } catch { /* cancelado */ }
  };

  return (
    <Modal titulo="Gerar PDF" largura="sm" onFechar={fechar}
      rodape={pronto ? <>
        {!emArtifact() && <Botao variante="secundario" icone={<ExternalLink size={17} />} onClick={() => window.open(pronto.url, '_blank')}>Abrir</Botao>}
        {podeCompartilhar && <Botao variante="secundario" icone={<Share2 size={17} />} onClick={compartilhar}>Compartilhar</Botao>}
        <Botao icone={<Download size={18} />} onClick={baixar}>Baixar PDF</Botao>
      </> : undefined}>
      {!estado && (
        <div className="flex flex-col items-center py-8 text-center">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-realize" />
          <p className="mt-4 text-slate-600">Montando o documento…</p>
        </div>
      )}
      {estado && 'erro' in estado && <p className="flex items-center gap-2 text-red-700"><TriangleAlert size={18} /> {estado.erro}</p>}
      {pronto && (
        <div className="flex items-center gap-4">
          <div className="relative grid h-20 w-16 shrink-0 place-items-center rounded-md border border-borda bg-white shadow-sm">
            <div className="absolute inset-x-0 top-0 h-4 rounded-t-md bg-preto"><div className="h-full w-1/3 rounded-tr bg-realize ml-auto" /></div>
            <FileText className="mt-3 text-realize" size={26} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wide text-realize">{pronto.spec.tipo}</div>
            <div className="truncate font-bold text-grafite">{pronto.spec.titulo}</div>
            <div className="mt-0.5 break-all text-sm text-slate-500">{pronto.spec.arquivo} · {(pronto.blob.size / 1024).toFixed(0)} KB</div>
          </div>
        </div>
      )}
    </Modal>
  );
}
