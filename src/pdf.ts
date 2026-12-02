import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { baseItens, calcularTotal, subtotalItens, valorItem, type Empresa, type Orcamento } from './orcamentos.ts'

// Geração do PDF do orçamento e envio pelo WhatsApp.

export const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataBR = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '')
const pad = (n: number) => String(n).padStart(4, '0')

// Converte o logo em PNG (com fundo transparente) para colocar no PDF.
async function carregarLogo(): Promise<{ dataUrl: string; w: number; h: number } | null> {
  try {
    const img = new Image()
    img.src = `${import.meta.env.BASE_URL}logo.webp`
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.naturalWidth
    c.height = img.naturalHeight
    c.getContext('2d')!.drawImage(img, 0, 0)
    return { dataUrl: c.toDataURL('image/png'), w: c.width, h: c.height }
  } catch {
    return null
  }
}

export async function gerarPdf(o: Orcamento, e: Empresa): Promise<{ blob: Blob; nome: string }> {
  const subtotal = subtotalItens(o.itens)
  const total = calcularTotal(o)
  const base = baseItens(o.itens)
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210
  const M = 16
  const PRETO: [number, number, number] = [9, 11, 15]
  const OURO: [number, number, number] = [255, 214, 0]
  const CINZA: [number, number, number] = [95, 105, 120]

  // Cabeçalho escuro com logo e número do orçamento
  doc.setFillColor(...PRETO)
  doc.rect(0, 0, W, 38, 'F')
  doc.setFillColor(...OURO)
  doc.rect(0, 38, W, 1.2, 'F')

  const logo = await carregarLogo()
  if (logo) {
    const h = 24
    const w = (logo.w / logo.h) * h
    doc.addImage(logo.dataUrl, 'PNG', M, 7, Math.min(w, 70), w > 70 ? (70 / w) * h : h)
  } else {
    doc.setTextColor(...OURO)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(18)
    doc.text(e.nome, M, 22)
  }
  doc.setTextColor(...OURO)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.text('ORÇAMENTO', W - M, 18, { align: 'right' })
  doc.setTextColor(244, 246, 250)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(`Nº ${pad(o.numero)}`, W - M, 25, { align: 'right' })
  doc.text(`Emitido em ${dataBR(o.data)}`, W - M, 31, { align: 'right' })

  // Blocos: cliente e empresa
  let y = 50
  const bloco = (titulo: string, linhas: string[], x: number, largura: number) => {
    doc.setTextColor(...CINZA)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text(titulo.toUpperCase(), x, y)
    doc.setTextColor(20, 24, 32)
    doc.setFontSize(10)
    let yy = y + 5.5
    linhas.filter(Boolean).forEach((l, i) => {
      doc.setFont('helvetica', i === 0 ? 'bold' : 'normal')
      const partes = doc.splitTextToSize(l, largura) as string[]
      doc.text(partes, x, yy)
      yy += partes.length * 5
    })
    return yy
  }
  const y1 = bloco('Cliente', [o.cliente || '—', o.contato, o.local], M, 84)
  const y2 = bloco(
    'Prestador',
    [e.nome, `CNPJ ${e.cnpj}`, e.telefone, e.email, e.cidade],
    W / 2 + 4,
    84,
  )
  y = Math.max(y1, y2) + 4

  // Tabela de itens
  const itens = o.itens.filter((i) => i.descricao.trim() || i.valor > 0 || (i.un === '%' && i.qtd > 0))
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [['#', 'Descrição', 'Qtd', 'Un', 'Valor unit.', 'Subtotal']],
    body: itens.map((i, n) => [
      String(n + 1),
      i.descricao,
      i.un === '%' ? `${String(i.qtd).replace('.', ',')}%` : String(i.qtd).replace('.', ','),
      i.un,
      i.un === '%' ? `sobre ${brl(base)}` : brl(i.valor),
      brl(valorItem(i, o.itens)),
    ]),
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 9.5, cellPadding: 2.6, lineColor: [225, 229, 235], lineWidth: 0.2, textColor: [20, 24, 32] },
    headStyles: { fillColor: PRETO, textColor: OURO, fontStyle: 'bold', lineColor: PRETO },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      2: { cellWidth: 16, halign: 'right' },
      3: { cellWidth: 12, halign: 'center' },
      4: { cellWidth: 30, halign: 'right' },
      5: { cellWidth: 32, halign: 'right' },
    },
    didParseCell: (d) => {
      if (d.section === 'head') d.cell.styles.halign = d.column.index === 1 ? 'left' : [0, 3].includes(d.column.index) ? 'center' : 'right'
    },
    alternateRowStyles: { fillColor: [248, 249, 251] },
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY + 6

  // Totais
  if (y > 250) {
    doc.addPage()
    y = 20
  }
  const xr = W - M
  doc.setFontSize(10)
  doc.setTextColor(...CINZA)
  doc.setFont('helvetica', 'normal')
  doc.text('Subtotal', xr - 60, y)
  doc.setTextColor(20, 24, 32)
  doc.text(brl(subtotal), xr, y, { align: 'right' })
  if (o.desconto > 0) {
    y += 6
    doc.setTextColor(...CINZA)
    doc.text('Desconto', xr - 60, y)
    doc.setTextColor(20, 24, 32)
    doc.text(`- ${brl(o.desconto)}`, xr, y, { align: 'right' })
  }
  y += 4
  doc.setFillColor(...PRETO)
  doc.rect(xr - 80, y, 80, 11, 'F')
  doc.setTextColor(...OURO)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text('TOTAL', xr - 76, y + 7.2)
  doc.text(brl(total), xr - 4, y + 7.2, { align: 'right' })
  y += 21

  // Condições
  const condicoes: [string, string][] = [
    ['Prazo de execução', o.prazo],
    ['Condições de pagamento', o.pagamento],
    ['Validade da proposta', `${o.validadeDias} dias, a partir de ${dataBR(o.data)}`],
    ['Observações', o.observacoes],
  ]
  for (const [titulo, texto] of condicoes) {
    if (!texto.trim()) continue
    const linhas = doc.splitTextToSize(texto, W - 2 * M) as string[]
    const altura = 5.5 + linhas.length * 5 + 4
    if (y + altura > 275) {
      doc.addPage()
      y = 20
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...CINZA)
    doc.text(titulo.toUpperCase(), M, y)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.setTextColor(20, 24, 32)
    doc.text(linhas, M, y + 5.5)
    y += altura
  }

  // Rodapé em todas as páginas
  const paginas = doc.getNumberOfPages()
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p)
    doc.setDrawColor(...OURO)
    doc.setLineWidth(0.5)
    doc.line(M, 284, W - M, 284)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...CINZA)
    doc.text(`${e.nome}  ·  ${e.telefone}  ·  ${e.email}  ·  ${e.instagram}`, M, 289)
    doc.text(`Página ${p} de ${paginas}`, W - M, 289, { align: 'right' })
  }

  const nomeArquivo = `Orcamento-${pad(o.numero)}-${(o.cliente || 'cliente')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}.pdf`
  return { blob: doc.output('blob'), nome: nomeArquivo }
}

export function baixarArquivo(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export async function baixarPdf(o: Orcamento, e: Empresa) {
  const { blob, nome } = await gerarPdf(o, e)
  baixarArquivo(blob, nome)
}

// "(61) 99207-8961 · email" -> "5561992078961" (ou '' se não houver telefone)
export function numeroWhats(contato: string) {
  for (const parte of contato.split(/[·,;/|]/)) {
    const d = parte.replace(/\D/g, '')
    if (d.length === 10 || d.length === 11) return `55${d}`
    if ((d.length === 12 || d.length === 13) && d.startsWith('55')) return d
  }
  return ''
}

export type EnvioWhats = {
  nome: string
  // Precisa ser chamado direto num toque/clique (regra do navegador para compartilhar arquivos).
  enviar: () => Promise<'enviado' | 'cancelado' | 'baixado'>
}

// Gera o PDF e prepara o envio.
// Celular (e Windows/Mac com navegadores recentes): abre a janela de compartilhar com o PDF
// anexado; é só escolher o WhatsApp e o contato.
// Sem esse recurso: baixa o PDF e abre a conversa no WhatsApp com a mensagem pronta,
// para anexar o arquivo baixado.
export async function prepararEnvioWhats(o: Orcamento, e: Empresa): Promise<EnvioWhats> {
  const { blob, nome } = await gerarPdf(o, e)
  const arquivo = new File([blob], nome, { type: 'application/pdf' })
  const primeiro = o.cliente.trim().split(/\s+/)[0] ?? ''
  const texto = `Olá${primeiro ? `, ${primeiro}` : ''}! Segue o orçamento nº ${pad(o.numero)} da ${e.nome}, no valor de ${brl(calcularTotal(o))}. Qualquer dúvida, estou à disposição.`
  return {
    nome,
    enviar: async () => {
      if (navigator.canShare?.({ files: [arquivo] })) {
        try {
          await navigator.share({ files: [arquivo], text: texto })
          return 'enviado'
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return 'cancelado'
          throw err
        }
      }
      baixarArquivo(blob, nome)
      const fone = numeroWhats(o.contato)
      const w = window.open(`https://wa.me/${fone}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener')
      if (!w) location.href = `https://wa.me/${fone}?text=${encodeURIComponent(texto)}`
      return 'baixado'
    },
  }
}
