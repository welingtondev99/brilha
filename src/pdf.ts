import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { baseItens, calcularTotal, subtotalItens, valorImposto, valorItem, type Empresa, type Orcamento } from './orcamentos.ts'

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

// 'cliente': o orçamento que a pessoa recebe, sem nenhuma informação de imposto.
// 'contabilidade': uso interno, com o imposto e o valor líquido.
export type TipoPdf = 'cliente' | 'contabilidade'

export async function gerarPdf(o: Orcamento, e: Empresa, tipo: TipoPdf = 'cliente'): Promise<{ blob: Blob; nome: string }> {
  const antigos = subtotalItens(o.itens)
  const total = calcularTotal(o)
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

  if (tipo === 'contabilidade') {
    doc.setTextColor(176, 0, 32)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.text('VIA DA CONTABILIDADE · USO INTERNO', W / 2, 45, { align: 'center' })
  }

  // Blocos: cliente e empresa
  let y = tipo === 'contabilidade' ? 55 : 50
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
    [e.nome, `CNPJ: ${e.cnpj}`, e.responsavel && `Responsável: ${e.responsavel}`, e.telefone, e.email],
    W / 2 + 4,
    84,
  )
  y = Math.max(y1, y2) + 4

  // Quebra de página quando o próximo pedaço não cabe
  const garantir = (altura: number) => {
    if (y + altura > 276) {
      doc.addPage()
      y = 20
    }
  }
  const tituloSecao = (t: string) => {
    garantir(14)
    doc.setFillColor(...OURO)
    doc.rect(M, y - 3.6, 1.4, 5, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(20, 24, 32)
    doc.text(t.toUpperCase(), M + 4, y)
    y += 7
  }

  // Título: "ORÇAMENTO – SUBSTITUIÇÃO DE LUMINÁRIAS"
  if (o.titulo.trim()) {
    y += 2
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(14)
    doc.setTextColor(20, 24, 32)
    const linhas = doc.splitTextToSize(`ORÇAMENTO – ${o.titulo.trim().toUpperCase()}`, W - 2 * M) as string[]
    doc.text(linhas, W / 2, y, { align: 'center' })
    y += linhas.length * 6.5
    doc.setDrawColor(225, 229, 235)
    doc.setLineWidth(0.3)
    doc.line(M, y - 2, W - M, y - 2)
    y += 6
  }

  // Descrição dos serviços (texto livre):
  //   "1. Área interna"  -> título em negrito
  //   "- Trocar luminárias" -> tópico com marcador
  if (o.escopo.trim()) {
    tituloSecao('Descrição dos serviços')
    doc.setTextColor(20, 24, 32)
    for (const bruta of o.escopo.split(/\r?\n/)) {
      const l = bruta.trim()
      if (!l) {
        y += 2
        continue
      }
      if (/^\d+[.)]\s+\S/.test(l)) {
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(10.5)
        const partes = doc.splitTextToSize(l, W - 2 * M) as string[]
        garantir(4 + partes.length * 5.2)
        y += 2.5
        doc.text(partes, M, y)
        y += partes.length * 5.2 + 0.8
        continue
      }
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(10)
      const topico = l.match(/^[-•*–]\s*(.*)$/)
      if (topico) {
        const partes = doc.splitTextToSize(topico[1], W - 2 * M - 9) as string[]
        garantir(partes.length * 5)
        doc.text('•', M + 3, y)
        doc.text(partes, M + 7, y)
        y += partes.length * 5
      } else {
        const partes = doc.splitTextToSize(l, W - 2 * M) as string[]
        garantir(partes.length * 5)
        doc.text(partes, M, y)
        y += partes.length * 5
      }
    }
    y += 6
  }

  // Itens com valor (só orçamentos do formato antigo)
  const itens = o.itens.filter((i) => i.descricao.trim() || i.valor > 0 || (i.un === '%' && i.qtd > 0))
  if (itens.length) {
    const base = baseItens(o.itens)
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
    y = (doc as any).lastAutoTable.finalY + 8
  }

  // Valores do orçamento: Mão de obra | Materiais | Valor total
  garantir(48)
  tituloSecao('Valores do orçamento')
  const valores: [string, string][] = []
  if (o.maoDeObra > 0) valores.push(['Mão de obra', brl(o.maoDeObra)])
  if (o.materiais > 0) valores.push(['Materiais', brl(o.materiais)])
  if (antigos > 0) valores.push([itens.length ? 'Itens' : 'Outros', brl(antigos)])
  if (o.desconto > 0) valores.push(['Desconto', `- ${brl(o.desconto)}`])
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [['Descrição', 'Valor']],
    body: valores,
    foot: [['Valor total', brl(total)]],
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 10.5, cellPadding: 3.2, lineColor: [225, 229, 235], lineWidth: 0.2, textColor: [20, 24, 32] },
    headStyles: { fillColor: [244, 246, 250], textColor: CINZA, fontStyle: 'bold', fontSize: 9 },
    footStyles: { fillColor: PRETO, textColor: OURO, fontStyle: 'bold', fontSize: 11.5, lineColor: PRETO },
    columnStyles: { 1: { cellWidth: 55, halign: 'right' } },
    didParseCell: (d) => {
      if (d.column.index === 1) d.cell.styles.halign = 'right'
    },
  })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY + 10

  // Imposto: só na via da contabilidade
  if (tipo === 'contabilidade') {
    garantir(48)
    tituloSecao('Imposto (uso interno)')
    const imposto = valorImposto(o)
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      body: [
        ['Valor total do orçamento', brl(total)],
        [`Imposto (${o.imposto.toLocaleString('pt-BR')}% do valor total)`, `- ${brl(imposto)}`],
      ],
      foot: [['Valor líquido (total menos imposto)', brl(total - imposto)]],
      theme: 'grid',
      styles: { font: 'helvetica', fontSize: 10.5, cellPadding: 3.2, lineColor: [225, 229, 235], lineWidth: 0.2, textColor: [20, 24, 32] },
      footStyles: { fillColor: PRETO, textColor: OURO, fontStyle: 'bold', fontSize: 11.5, lineColor: PRETO },
      columnStyles: { 1: { cellWidth: 55, halign: 'right' } },
      didParseCell: (d) => {
        if (d.column.index === 1) d.cell.styles.halign = 'right'
      },
    })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    y = (doc as any).lastAutoTable.finalY + 10
  }

  // Condições
  const condicoes: [string, string][] = [
    ['Prazo de execução', o.prazo],
    ['Condições de pagamento', o.pagamento],
    ['Validade da proposta', `${o.validadeDias} dias, a partir de ${dataBR(o.data)}`],
    ['Observação', o.observacoes],
  ]
  for (const [titulo, texto] of condicoes) {
    if (!texto.trim()) continue
    const linhas = doc.splitTextToSize(texto, W - 2 * M) as string[]
    const altura = 5.5 + linhas.length * 5 + 4
    garantir(altura)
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

  const nomeArquivo = `${tipo === 'contabilidade' ? 'Contabilidade' : 'Orcamento'}-${pad(o.numero)}-${(o.cliente || 'cliente')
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

export async function baixarPdf(o: Orcamento, e: Empresa, tipo: TipoPdf = 'cliente') {
  const { blob, nome } = await gerarPdf(o, e, tipo)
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
