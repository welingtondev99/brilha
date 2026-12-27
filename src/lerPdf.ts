import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { montarLinhas, type Linha, type Pedaco } from './interpretarOrcamento.ts'

// Lê o texto do PDF no próprio aparelho: o arquivo não é enviado para lugar nenhum.
// Carregado só quando a pessoa escolhe um PDF.

GlobalWorkerOptions.workerSrc = worker

const MAX_MB = 15
const MAX_PAGINAS = 20

export async function lerPdf(arquivo: File): Promise<Linha[]> {
  if (arquivo.size > MAX_MB * 1024 * 1024) throw new Error(`O PDF é grande demais (máximo ${MAX_MB} MB).`)
  const dados = new Uint8Array(await arquivo.arrayBuffer())
  if (!new TextDecoder('latin1').decode(dados.subarray(0, 1024)).includes('%PDF-')) throw new Error('Este arquivo não é um PDF.')
  const tarefa = getDocument({ data: dados, disableFontFace: true, useSystemFonts: false })
  try {
    const doc = await tarefa.promise
    const linhas: Linha[] = []
    for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGINAS); n++) {
      const { items } = await (await doc.getPage(n)).getTextContent()
      const pedacos: Pedaco[] = []
      for (const i of items) {
        if (!('str' in i) || !i.str) continue
        const tam = Math.hypot(i.transform[2], i.transform[3])
        pedacos.push({ x: i.transform[4], y: i.transform[5], larg: i.width, tam, t: i.str })
      }
      linhas.push(...montarLinhas(pedacos))
    }
    if (linhas.map((l) => l.celulas.map((c) => c.t).join('')).join('').replace(/\s/g, '').length < 30)
      throw new Error('Este PDF é uma imagem (foto ou digitalização), sem texto para ler. Peça o PDF original ou copie os dados à mão.')
    return linhas
  } catch (e) {
    if (e instanceof Error && e.name === 'PasswordException') throw new Error('Este PDF tem senha. Salve uma cópia sem senha e tente de novo.')
    if (e instanceof Error && /^Este /.test(e.message)) throw e
    throw new Error('Não consegui abrir este PDF. Ele pode estar danificado.')
  } finally {
    await tarefa.destroy()
  }
}
