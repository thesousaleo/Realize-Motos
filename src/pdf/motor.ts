/**
 * Motor de PDF da Realize Motos (pdf-lib): cabeçalho com a marca, rodapé com
 * paginação e blocos reutilizáveis (seções, dados, cartões, tabelas, checklist,
 * assinaturas). Cada documento é descrito como uma lista de blocos.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';

export type Tom = 'verde' | 'ambar' | 'vermelho' | 'cinza' | 'escuro' | 'marca' | 'azul';
export type Celula = string | { t: string; tom?: Tom; negrito?: boolean };
export interface Coluna { rot: string; larg: number; dir?: boolean }

export type Bloco =
  | { t: 'secao'; texto: string }
  | { t: 'kv'; itens: [string, string][]; cols?: number }
  | { t: 'cards'; itens: [string, string, Tom?][] }
  | { t: 'tabela'; colunas: Coluna[]; linhas: Celula[][]; total?: Celula[]; vazio?: string }
  | { t: 'texto'; texto: string; tam?: number; cor?: 'cinza' }
  | { t: 'aviso'; texto: string }
  | { t: 'checklist'; itens: [string, boolean][] }
  | { t: 'assinaturas'; nomes: string[] }
  | { t: 'espaco'; h: number }
  | { t: 'quebra' };

export interface DocSpec {
  arquivo: string;
  tipo: string; // ex.: "Ficha do cliente"
  titulo: string; // ex.: nome do cliente
  subtitulo?: string;
  codigo?: string; // ex.: "OS nº 503"
  blocos: Bloco[];
  rodape: string; // ex.: "Gerado em 08/12/2026 13:00 por Leonardo"
  paisagem?: boolean;
}

const C = {
  preto: rgb(0.067, 0.067, 0.067),
  grafite: rgb(0.094, 0.094, 0.106),
  marca: rgb(0.784, 0.063, 0.18),
  cinza: rgb(0.392, 0.455, 0.545),
  cinzaClaro: rgb(0.58, 0.64, 0.72),
  borda: rgb(0.886, 0.91, 0.941),
  fundo: rgb(0.973, 0.98, 0.988),
  branco: rgb(1, 1, 1),
};
const TONS: Record<Tom, [RGB, RGB]> = {
  verde: [rgb(0.925, 0.992, 0.961), rgb(0.016, 0.471, 0.341)],
  ambar: [rgb(1, 0.984, 0.922), rgb(0.573, 0.251, 0.055)],
  vermelho: [rgb(0.996, 0.949, 0.949), rgb(0.725, 0.11, 0.11)],
  cinza: [rgb(0.945, 0.961, 0.976), rgb(0.278, 0.333, 0.412)],
  escuro: [C.grafite, C.branco],
  marca: [rgb(0.98, 0.91, 0.925), C.marca],
  azul: [rgb(0.941, 0.976, 1), rgb(0.012, 0.412, 0.631)],
};

const M = 40; // margem
const TOPO = 92; // altura do cabeçalho
const BASE = 46; // espaço do rodapé

export async function gerarPDF(spec: DocSpec): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${spec.tipo} — ${spec.titulo}`);
  pdf.setAuthor('Realize Motos');
  pdf.setCreator('Sistema de Gestão Realize Motos');
  pdf.setProducer('Realize Motos');
  const R = await pdf.embedFont(StandardFonts.Helvetica);
  const N = await pdf.embedFont(StandardFonts.HelveticaBold);
  const [PW, PH] = spec.paisagem ? [841.89, 595.28] : [595.28, 841.89];
  const L = PW - 2 * M; // largura útil

  /* ---- texto seguro (WinAnsi) e quebra de linhas ---- */
  const cache = new Map<string, boolean>();
  const ok = (ch: string) => {
    let v = cache.get(ch);
    if (v === undefined) {
      try { N.encodeText(ch); v = true; } catch { v = false; }
      cache.set(ch, v);
    }
    return v;
  };
  const TROCA: Record<string, string> = { '→': '->', '✓': 'v', '☑': '[x]', '☐': '[ ]', '…': '...', '“': '"', '”': '"', '‘': "'", '’': "'", ' ': ' ', ' ': ' ' };
  const limpa = (s: string) => Array.from(String(s ?? '')).map((ch) => (ch === '\n' ? ch : TROCA[ch] ?? (ok(ch) ? ch : '?'))).join('');
  const larg = (s: string, f: PDFFont, t: number) => f.widthOfTextAtSize(s, t);
  const quebra = (s: string, f: PDFFont, t: number, max: number): string[] => {
    const linhas: string[] = [];
    for (const par of limpa(s).split('\n')) {
      let atual = '';
      for (const palavra of par.split(/\s+/).filter(Boolean)) {
        const teste = atual ? `${atual} ${palavra}` : palavra;
        if (larg(teste, f, t) <= max) atual = teste;
        else {
          if (atual) linhas.push(atual);
          // palavra maior que a linha: corta
          let p = palavra;
          while (larg(p, f, t) > max) {
            let i = p.length;
            while (i > 1 && larg(p.slice(0, i), f, t) > max) i--;
            linhas.push(p.slice(0, i));
            p = p.slice(i);
          }
          atual = p;
        }
      }
      linhas.push(atual);
    }
    return linhas;
  };
  const corta = (s: string, f: PDFFont, t: number, max: number) => {
    let x = limpa(s);
    if (larg(x, f, t) <= max) return x;
    while (x.length > 1 && larg(`${x}...`, f, t) > max) x = x.slice(0, -1);
    return `${x}...`;
  };

  /* ---- páginas ---- */
  let pg!: PDFPage;
  let y = 0;
  const paginas: PDFPage[] = [];
  const escreve = (s: string, x: number, yy: number, t: number, f: PDFFont = R, cor: RGB = C.grafite) =>
    pg.drawText(limpa(s), { x, y: yy, size: t, font: f, color: cor });

  const cabecalho = (primeira: boolean) => {
    const h = primeira ? TOPO : 54;
    pg.drawRectangle({ x: 0, y: PH - h, width: PW, height: h, color: C.preto });
    pg.drawRectangle({ x: 0, y: PH - h - 4, width: PW, height: 4, color: C.marca });
    // diagonal da marca
    pg.drawSvgPath(`M ${PW - 150} 0 L ${PW} 0 L ${PW} ${h} L ${PW - 190} ${h} Z`, { x: 0, y: PH, color: C.marca });
    pg.drawSvgPath(`M ${PW - 175} 0 L ${PW - 163} 0 L ${PW - 203} ${h} L ${PW - 215} ${h} Z`, { x: 0, y: PH, color: C.marca, opacity: 0.5 });
    // logotipo
    const s = primeira ? 0.95 : 0.7;
    const lx = M;
    const ly = PH - (h - 38 * s) / 2;
    pg.drawSvgPath('M9 0h22a9 9 0 0 1 9 9v22a9 9 0 0 1-9 9H9a9 9 0 0 1-9-9V9a9 9 0 0 1 9-9z', { x: lx, y: ly, scale: s, color: C.marca });
    pg.drawSvgPath('M11 30V10h9.5c4.4 0 7 2.4 7 6.1 0 2.8-1.6 4.8-4.2 5.6L28.5 30h-5.3l-4.6-7.7H16V30zm5-11.6h4.1c1.7 0 2.6-.8 2.6-2.2s-.9-2.2-2.6-2.2H16z', { x: lx, y: ly, scale: s, color: C.branco });
    const tx = lx + 46 * s;
    escreve('REALIZE', tx, ly - 17 * s, 17 * s, N, C.branco);
    let xx = tx;
    for (const ch of 'MOTOS') { escreve(ch, xx, ly - 30 * s, 8 * s, N, C.marca); xx += 9.2 * s; }
    // tipo de documento (à direita, sobre a faixa vermelha)
    const tipo = limpa(spec.tipo.toUpperCase());
    const tt = primeira ? 9 : 8;
    escreve(tipo, PW - M - larg(tipo, N, tt), PH - (primeira ? 34 : 26), tt, N, C.branco);
    if (spec.codigo) {
      const ct = primeira ? 15 : 11;
      escreve(spec.codigo, PW - M - larg(limpa(spec.codigo), N, ct), PH - (primeira ? 54 : 40), ct, N, C.branco);
    }
    y = PH - h - 4 - (primeira ? 30 : 24);
  };

  const novaPagina = () => {
    pg = pdf.addPage([PW, PH]);
    paginas.push(pg);
    cabecalho(paginas.length === 1);
  };
  const garante = (h: number) => { if (y - h < BASE) novaPagina(); };

  novaPagina();
  // título
  for (const l of quebra(spec.titulo, N, 20, L)) { escreve(l, M, y - 4, 20, N, C.preto); y -= 24; }
  if (spec.subtitulo) { for (const l of quebra(spec.subtitulo, R, 10, L)) { escreve(l, M, y, 10, R, C.cinza); y -= 13; } }
  y -= 12;

  /* ---- blocos ---- */
  const pill = (txt: string, x: number, yy: number, tom: Tom, t = 7.5) => {
    const s = limpa(txt);
    const w = larg(s, N, t) + 10;
    const [bg, fg] = TONS[tom];
    pg.drawRectangle({ x, y: yy - 3, width: w, height: t + 6, color: bg, borderColor: fg, borderWidth: tom === 'escuro' ? 0 : 0.4, borderOpacity: 0.35 });
    escreve(s, x + 5, yy, t, N, fg);
    return w;
  };

  for (const b of spec.blocos) {
    switch (b.t) {
      case 'espaco': y -= b.h; break;
      case 'quebra': novaPagina(); break;

      case 'secao': {
        garante(90);
        y -= 6;
        pg.drawRectangle({ x: M, y: y - 1, width: 4, height: 12, color: C.marca });
        escreve(b.texto, M + 11, y, 11.5, N, C.preto);
        y -= 9;
        pg.drawLine({ start: { x: M, y }, end: { x: M + L, y }, thickness: 0.6, color: C.borda });
        y -= 16;
        break;
      }

      case 'kv': {
        const cols = b.cols ?? 3;
        const w = L / cols;
        for (let i = 0; i < b.itens.length; i += cols) {
          const linha = b.itens.slice(i, i + cols);
          const alturas = linha.map(([, v]) => quebra(v || '—', R, 10, w - 12).length);
          const h = 12 + Math.max(...alturas) * 12.5 + 8;
          garante(h);
          linha.forEach(([r, v], k) => {
            const x = M + k * w;
            escreve(r.toUpperCase(), x, y, 7, N, C.cinza);
            quebra(v || '—', R, 10, w - 12).forEach((l, j) => escreve(l, x, y - 13 - j * 12.5, 10, R, C.preto));
          });
          y -= h;
        }
        y -= 4;
        break;
      }

      case 'cards': {
        const n = b.itens.length;
        const gap = 8;
        const w = (L - gap * (n - 1)) / n;
        const h = 50;
        garante(h + 10);
        b.itens.forEach(([r, v, tom], k) => {
          const x = M + k * (w + gap);
          const [bg, fg] = tom ? TONS[tom] : [C.fundo, C.preto];
          pg.drawRectangle({ x, y: y - h + 10, width: w, height: h, color: bg, borderColor: C.borda, borderWidth: 0.6 });
          escreve(corta(r.toUpperCase(), N, 7, w - 16), x + 9, y - 3, 7, N, tom ? fg : C.cinza);
          const tv = larg(limpa(v), N, 16) > w - 18 ? 12 : 16;
          escreve(corta(v, N, tv, w - 18), x + 9, y - 27, tv, N, tom ? fg : C.preto);
        });
        y -= h + 10;
        break;
      }

      case 'texto': {
        const t = b.tam ?? 10;
        for (const l of quebra(b.texto, R, t, L)) { garante(t + 4); escreve(l, M, y, t, R, b.cor === 'cinza' ? C.cinza : C.grafite); y -= t + 4; }
        y -= 6;
        break;
      }

      case 'aviso': {
        const ls = quebra(b.texto, R, 9.5, L - 26);
        const h = ls.length * 13 + 14;
        garante(h + 6);
        pg.drawRectangle({ x: M, y: y - h + 10, width: L, height: h, color: C.fundo });
        pg.drawRectangle({ x: M, y: y - h + 10, width: 3, height: h, color: C.marca });
        ls.forEach((l, i) => escreve(l, M + 14, y - 2 - i * 13, 9.5, R, C.grafite));
        y -= h + 8;
        break;
      }

      case 'checklist': {
        const w = L / 2;
        for (let i = 0; i < b.itens.length; i += 2) {
          garante(20);
          b.itens.slice(i, i + 2).forEach(([txt, v], k) => {
            const x = M + k * w;
            pg.drawRectangle({ x, y: y - 3, width: 11, height: 11, color: v ? rgb(0.02, 0.59, 0.41) : C.branco, borderColor: v ? rgb(0.02, 0.59, 0.41) : C.cinzaClaro, borderWidth: 0.8 });
            if (v) pg.drawSvgPath('M2 5.5 L4.5 8 L9 2.5', { x, y: y + 8, borderColor: C.branco, borderWidth: 1.5 });
            escreve(corta(txt, R, 9, w - 24), x + 17, y - 1, 9, R, C.grafite);
          });
          y -= 19;
        }
        y -= 4;
        break;
      }

      case 'assinaturas': {
        garante(70);
        y -= 40;
        const n = b.nomes.length;
        const gap = 30;
        const w = (L - gap * (n - 1)) / n;
        b.nomes.forEach((nome, k) => {
          const x = M + k * (w + gap);
          pg.drawLine({ start: { x, y }, end: { x: x + w, y }, thickness: 0.7, color: C.cinzaClaro });
          const s = corta(nome, R, 8.5, w);
          escreve(s, x + (w - larg(s, R, 8.5)) / 2, y - 12, 8.5, R, C.cinza);
        });
        y -= 28;
        break;
      }

      case 'tabela': {
        const total = b.colunas.reduce((s, c) => s + c.larg, 0);
        const ws = b.colunas.map((c) => (c.larg / total) * L);
        const xs = ws.map((_, i) => M + ws.slice(0, i).reduce((a, x) => a + x, 0));
        const T = 8.5;
        const hdr = () => {
          pg.drawRectangle({ x: M, y: y - 6, width: L, height: 19, color: C.grafite });
          b.colunas.forEach((c, i) => {
            const s = corta(c.rot.toUpperCase(), N, 7, ws[i] - 10);
            const x = c.dir ? xs[i] + ws[i] - 5 - larg(s, N, 7) : xs[i] + 5;
            escreve(s, x, y, 7, N, C.branco);
          });
          y -= 19;
        };
        garante(40);
        hdr();
        if (!b.linhas.length) {
          escreve(b.vazio ?? 'Nenhum registro.', M + 5, y - 8, 9, R, C.cinza);
          y -= 24;
          break;
        }
        const linhaTab = (cel: Celula[], zebra: boolean, destaque = false) => {
          const txts = cel.map((c, i) => {
            const o = typeof c === 'string' ? { t: c } : c;
            return { ...o, ls: o.tom ? [corta(o.t, N, 7.5, ws[i] - 18)] : quebra(o.t ?? '', o.negrito || destaque ? N : R, T, ws[i] - 10) };
          });
          const h = Math.max(...txts.map((x) => x.ls.length)) * 11 + 8;
          if (y - h < BASE) { novaPagina(); hdr(); }
          if (destaque) pg.drawRectangle({ x: M, y: y - h + 8, width: L, height: h, color: rgb(0.98, 0.91, 0.925) });
          else if (zebra) pg.drawRectangle({ x: M, y: y - h + 8, width: L, height: h, color: C.fundo });
          txts.forEach((x, i) => {
            const col = b.colunas[i];
            if (x.tom) { pill(x.ls[0], xs[i] + 4, y - 3, x.tom); return; }
            x.ls.forEach((l, j) => {
              const f = x.negrito || destaque ? N : R;
              const xx = col.dir ? xs[i] + ws[i] - 5 - larg(l, f, T) : xs[i] + 5;
              escreve(l, xx, y - 3 - j * 11, T, f, C.preto);
            });
          });
          y -= h;
          pg.drawLine({ start: { x: M, y: y + 8 }, end: { x: M + L, y: y + 8 }, thickness: 0.4, color: C.borda });
        };
        b.linhas.forEach((l, i) => linhaTab(l, i % 2 === 1));
        if (b.total) linhaTab(b.total, false, true);
        y -= 12;
        break;
      }
    }
  }

  /* ---- rodapés ---- */
  paginas.forEach((p, i) => {
    pg = p;
    pg.drawLine({ start: { x: M, y: 30 }, end: { x: PW - M, y: 30 }, thickness: 0.5, color: C.borda });
    escreve(corta(`Realize Motos · ${spec.rodape}`, R, 7.5, L - 80), M, 18, 7.5, R, C.cinza);
    const pgTxt = `Página ${i + 1} de ${paginas.length}`;
    escreve(pgTxt, PW - M - larg(pgTxt, R, 7.5), 18, 7.5, R, C.cinza);
  });

  return pdf.save();
}
