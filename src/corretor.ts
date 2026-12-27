// Corretor automático (português do Brasil), feito no próprio aparelho:
// nenhum texto é enviado para fora. Troca palavras escritas sem acento ou cedilha
// pela forma correta, assim que a palavra é terminada (espaço, vírgula, ponto, Enter...).
// Só entram palavras que não têm outro sentido sem acento (por isso "esta", "e", "ha" ficam de fora).

const PARES = `
nao=não voce=você voces=vocês tambem=também ja=já la=lá ate=até alem=além entao=então apos=após
porem=porém atraves=através ninguem=ninguém ola=olá otimo=ótimo
orcamento=orçamento orcamentos=orçamentos servico=serviço servicos=serviços
instalacao=instalação instalacoes=instalações substituicao=substituição manutencao=manutenção
eletrica=elétrica eletricas=elétricas eletrico=elétrico eletricos=elétricos
luminaria=luminária luminarias=luminárias lampada=lâmpada lampadas=lâmpadas iluminacao=iluminação
residencia=residência residencias=residências area=área areas=áreas fiacao=fiação tubulacao=tubulação
comodo=cômodo comodos=cômodos calcada=calçada calcadas=calçadas medicao=medição protecao=proteção
potencia=potência tensao=tensão ligacao=ligação ligacoes=ligações conexao=conexão conexoes=conexões
execucao=execução aprovacao=aprovação observacao=observação observacoes=observações
descricao=descrição condicao=condição condicoes=condições numero=número numeros=números
endereco=endereço tecnico=técnico tecnica=técnica responsavel=responsável util=útil uteis=úteis
rapido=rápido facil=fácil dificil=difícil possivel=possível disponivel=disponível minimo=mínimo
maximo=máximo proximo=próximo proxima=próxima ultimo=último ultima=última unico=único unica=única
publico=público publica=pública predio=prédio condominio=condomínio sao=são estao=estão serao=serão
vao=vão podera=poderá havera=haverá ficara=ficará sera=será agua=água automacao=automação
camera=câmera cameras=câmeras seguranca=segurança portao=portão portoes=portões revisao=revisão
cotacao=cotação periodo=período historico=histórico codigo=código gas=gás frequencia=frequência
emergencia=emergência eficiencia=eficiência experiencia=experiência padrao=padrão padroes=padrões
versao=versão regiao=região regioes=regiões decoracao=decoração acao=ação funcao=função
solucao=solução solucoes=soluções opcao=opção opcoes=opções informacao=informação
informacoes=informações construcao=construção ampliacao=ampliação fixacao=fixação mao=mão
reposicao=reposição inspecao=inspeção avaliacao=avaliação orcar=orçar cobranca=cobrança
garantia=garantia pagamento=pagamento
`

const MAPA = new Map<string, string>()
for (const par of PARES.trim().split(/\s+/)) {
  const [de, para] = par.split('=')
  if (de && para && de !== para) MAPA.set(de, para)
}

// Mantém o formato: "Nao" -> "Não", "NAO" -> "NÃO"
function corrigirPalavra(p: string): string {
  const certa = MAPA.get(p.toLowerCase())
  if (!certa) return p
  if (p.length > 1 && p === p.toUpperCase()) return certa.toUpperCase()
  if (p[0] !== p[0].toLowerCase()) return certa[0].toUpperCase() + certa.slice(1)
  return certa
}

// Texto inteiro (usado ao sair do campo e ao colar)
export const corrigirTexto = (texto: string) => texto.replace(/\p{L}+/gu, corrigirPalavra)

// Chamado a cada tecla: se acabou de terminar uma palavra, corrige só ela
// e devolve o cursor onde estava.
export function corrigirAoDigitar(
  el: HTMLInputElement | HTMLTextAreaElement,
  valor: string,
  aplicar: (v: string) => void,
) {
  const pos = el.selectionStart ?? valor.length
  const ultimo = valor[pos - 1]
  if (!ultimo || /[\p{L}\p{N}]/u.test(ultimo)) return aplicar(valor)
  const antes = valor.slice(0, pos - 1)
  const m = antes.match(/\p{L}+$/u)
  if (!m) return aplicar(valor)
  const certa = corrigirPalavra(m[0])
  if (certa === m[0]) return aplicar(valor)
  aplicar(antes.slice(0, antes.length - m[0].length) + certa + valor.slice(pos - 1))
  const nova = pos + (certa.length - m[0].length)
  requestAnimationFrame(() => el.setSelectionRange(nova, nova))
}

// Props prontas para um campo de texto livre: idioma, sublinhado e correção automática
export function propsCorretor(valor: string, aplicar: (v: string) => void) {
  return {
    lang: 'pt-BR',
    spellCheck: true,
    autoCorrect: 'on',
    value: valor,
    onChange: (e: { target: HTMLInputElement | HTMLTextAreaElement }) => corrigirAoDigitar(e.target, e.target.value, aplicar),
    onBlur: (e: { target: HTMLInputElement | HTMLTextAreaElement }) => {
      const certo = corrigirTexto(e.target.value)
      if (certo !== e.target.value) aplicar(certo)
    },
  }
}
