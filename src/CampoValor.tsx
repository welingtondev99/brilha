// Campo de dinheiro que preenche pelos centavos, como em aplicativo de banco:
// digitar 1, 5, 0, 0 mostra 0,01 -> 0,15 -> 1,50 -> 15,00. Apagar faz o caminho de volta.

const MAX_DIGITOS = 12 // limite do banco: numeric(12, 2)

export function CampoValor({ valor, onValor, className }: { valor: number; onValor: (v: number) => void; className?: string }) {
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="0,00"
      className={className}
      value={valor > 0 ? valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''}
      onChange={(e) => {
        const digitos = e.target.value.replace(/\D/g, '').replace(/^0+/, '')
        // cheio: ignora o dígito a mais em vez de mudar o valor
        if (digitos.length <= MAX_DIGITOS) onValor(Number(digitos) / 100)
      }}
      // o cursor fica sempre no fim (selecionar tudo para trocar o valor continua funcionando)
      onSelect={(e) => {
        const i = e.currentTarget
        if (i.selectionStart === i.selectionEnd && i.selectionEnd !== i.value.length) i.setSelectionRange(i.value.length, i.value.length)
      }}
    />
  )
}
