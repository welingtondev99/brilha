import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { KELVIN_PRESETS } from './lighting'
import LabScene from './LabScene'
import BrilhaLogoReveal from './BrilhaLogoReveal'

const WHATSAPP_NUMBER = '5561992078961'
const WHATSAPP_DISPLAY = '(61) 99207-8961'
const EMAIL = 'brilhaservicoseletricosoficial@gmail.com'
const INSTAGRAM = 'https://www.instagram.com/brilhaservicoseletricos/'
const CNPJ = '60.687.466/0001-39'

const SERVICES = [
  'Infraestrutura elétrica completa',
  'Instalação de acabamentos',
  'Montagem de quadros',
  'Instalação de luminárias',
  'Instalação de fitas LED',
  'Infraestrutura para cabos VDI',
  'Instalação de câmeras',
  'Instalação de cercas elétricas',
  'Instalação de ar condicionado',
  'Automação descentralizada',
  'Visita técnica',
]

const NAV = [
  { href: '#servicos', label: 'Serviços' },
  { href: '#lighting-lab', label: 'Lighting Lab' },
  { href: '#projetos', label: 'Projetos' },
  { href: '#sobre', label: 'Sobre' },
  { href: '#orcamento', label: 'Orçamento' },
]

const FACTS = [
  { big: '24 h', small: 'Atendimento' },
  { big: 'Brasília e entorno', small: 'Área de atendimento' },
  { big: 'Equipe capacitada', small: 'Do projeto à entrega' },
]

const btnPrimary =
  'inline-flex items-center justify-center rounded-button bg-primary px-6 py-3 font-semibold text-background transition-colors hover:bg-primary-hover'
const btnOutline =
  'inline-flex items-center justify-center rounded-button border border-border px-6 py-3 font-semibold text-text-primary transition-colors hover:border-primary hover:text-primary'

function Header() {
  const [open, setOpen] = useState(false)
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-border/70 bg-background/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
        <a href="#inicio" className="flex items-center gap-3" aria-label="Brilha Serviços Elétricos — início">
          <img src={`${import.meta.env.BASE_URL}logo-128.webp`} alt="" width={40} height={40} decoding="async" className="h-10 w-auto object-contain" />
          <span className="font-heading text-lg font-bold tracking-[0.12em]">BRILHA</span>
        </a>

        <nav className="hidden items-center gap-8 md:flex" aria-label="Principal">
          {NAV.map((n) => (
            <a key={n.href} href={n.href} className="text-sm text-text-secondary transition-colors hover:text-primary">
              {n.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <a
            href="#orcamento"
            className="hidden items-center justify-center rounded-button bg-primary px-4 py-2 text-sm font-semibold text-background transition-colors hover:bg-primary-hover sm:inline-flex"
          >
            Solicitar orçamento
          </a>
          <button
            type="button"
            className="rounded-button border border-border px-3 py-2 text-sm md:hidden"
            aria-expanded={open}
            aria-controls="menu-mobile"
            onClick={() => setOpen((v) => !v)}
          >
            Menu
          </button>
        </div>
      </div>

      {open && (
        <nav id="menu-mobile" className="border-t border-border bg-background px-6 py-4 md:hidden" aria-label="Mobile">
          {NAV.map((n) => (
            <a key={n.href} href={n.href} onClick={() => setOpen(false)} className="block py-2 text-text-secondary hover:text-primary">
              {n.label}
            </a>
          ))}
        </nav>
      )}
    </header>
  )
}

function Hero() {
  return (
    <section id="inicio" className="relative">
      <div className="mx-auto grid min-h-[88vh] max-w-6xl items-center gap-12 px-6 pb-16 pt-32 md:grid-cols-[1.1fr_0.9fr]">
        <div>
          <p className="font-technical text-xs uppercase tracking-[0.3em] text-text-secondary">
            Residencial · Predial · Infraestrutura
          </p>
          <h1 className="mt-6 text-5xl font-bold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
            Energia que transforma.
            <span className="block text-primary">Segurança que conecta.</span>
          </h1>
          <p className="mt-8 max-w-xl text-lg leading-relaxed text-text-secondary">
            Soluções elétricas para ambientes mais inteligentes, eficientes e seguros, em Brasília e entorno.
          </p>
          <div className="mt-10 flex flex-wrap gap-4">
            <a href="#orcamento" className={btnPrimary}>Solicitar orçamento</a>
            <a href="#servicos" className={btnOutline}>Conhecer serviços</a>
          </div>
        </div>

        {/* A luz do site fica só aqui: um brilho suave atrás da logo */}
        <div className="relative order-first md:order-last">
          <div
            className="absolute inset-0 -z-10"
            style={{ background: 'radial-gradient(closest-side, rgba(255,214,0,0.10), transparent 75%)' }}
            aria-hidden="true"
          />
          <BrilhaLogoReveal className="max-w-[300px] md:max-w-[460px]" />
        </div>
      </div>

      <div className="border-t border-border">
        <dl className="mx-auto grid max-w-6xl divide-y divide-border px-6 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {FACTS.map((f) => (
            <div key={f.big} className="py-6 sm:px-6 sm:first:pl-0 sm:last:pr-0">
              <dt className="font-technical text-xs uppercase tracking-[0.2em] text-text-secondary">{f.small}</dt>
              <dd className="mt-2 font-heading text-xl font-semibold">{f.big}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

function Section({ id, alt = false, children }: { id: string; alt?: boolean; children: ReactNode }) {
  return (
    <section id={id} className={`scroll-mt-16 border-t border-border ${alt ? 'bg-surface/40' : ''}`}>
      <div className="mx-auto max-w-6xl px-6 py-24 md:py-32">{children}</div>
    </section>
  )
}

function SectionHead({ n, label, title, intro }: { n: string; label: string; title: string; intro?: string }) {
  return (
    <header className="max-w-3xl">
      <p className="flex items-center gap-4 font-technical text-xs uppercase tracking-[0.3em] text-text-secondary">
        <span className="text-primary">{n}</span>
        <span className="h-px w-10 bg-primary/60" aria-hidden="true" />
        {label}
      </p>
      <h2 className="mt-6 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">{title}</h2>
      {intro && <p className="mt-5 max-w-xl text-lg leading-relaxed text-text-secondary">{intro}</p>}
    </header>
  )
}

function Services() {
  return (
    <Section id="servicos">
      <SectionHead n="01" label="Serviços" title="Do projeto à instalação final." intro="Atendimento residencial, predial e de infraestrutura, com equipe capacitada." />
      <ol className="mt-16 grid gap-x-16 md:grid-cols-2">
        {SERVICES.map((s, i) => (
          <li key={s} className="led-hover group flex items-baseline gap-6 py-6">
            <span className="font-technical text-sm text-primary">{String(i + 1).padStart(2, '0')}</span>
            <span className="font-heading text-xl font-medium transition-colors group-hover:text-primary">{s}</span>
          </li>
        ))}
      </ol>
    </Section>
  )
}

function LightingLab() {
  const [kelvin, setKelvin] = useState(3000)
  const [strip, setStrip] = useState(true)
  const [spots, setSpots] = useState(true)
  const [intensity, setIntensity] = useState(80)
  const [resetSignal, setResetSignal] = useState(0)

  return (
    <Section id="lighting-lab" alt>
      <SectionHead n="02" label="Interativo" title="Brilha Lighting Lab" intro="Veja como a temperatura de cor muda a percepção de um ambiente." />

      <div className="mt-16 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        {/* Cena */}
        <div>
          <LabScene kelvin={kelvin} strip={strip} spots={spots} intensity={intensity} resetSignal={resetSignal} />
          <div className="mt-3 flex items-center justify-between gap-4">
            <p className="text-xs text-text-secondary">Arraste a cena para olhar em volta.</p>
            <button
              type="button"
              onClick={() => setResetSignal((n) => n + 1)}
              className="rounded-button border border-border px-3 py-2 text-xs text-text-secondary transition-colors hover:border-primary hover:text-primary"
            >
              Restaurar câmera
            </button>
          </div>
        </div>

        {/* Controles */}
        <div className="rounded-card border border-border bg-surface p-6">
          <label htmlFor="kelvin" className="flex items-baseline justify-between">
            <span className="font-heading text-lg font-semibold">Temperatura de cor</span>
            <span className="font-technical text-sm text-technology">{kelvin} K</span>
          </label>
          <input
            id="kelvin"
            type="range"
            min={2000}
            max={6500}
            step={100}
            value={kelvin}
            onChange={(e) => setKelvin(Number(e.target.value))}
            className="mt-4 w-full accent-primary"
          />
          <div className="mt-4 grid grid-cols-3 gap-2">
            {KELVIN_PRESETS.map((p) => (
              <button
                key={p.kelvin}
                type="button"
                onClick={() => setKelvin(p.kelvin)}
                className={`rounded-button border px-2 py-2 text-xs transition-colors ${
                  kelvin === p.kelvin ? 'border-primary text-primary' : 'border-border text-text-secondary hover:border-primary/60'
                }`}
              >
                {p.kelvin} K
                <span className="block text-[10px] opacity-75">{p.label}</span>
              </button>
            ))}
          </div>

          <fieldset className="mt-6">
            <legend className="mb-3 font-heading text-lg font-semibold">Luminárias</legend>
            <div className="flex flex-wrap gap-3">
              <button type="button" aria-pressed={strip} onClick={() => setStrip((v) => !v)} className={`rounded-button border px-4 py-2 text-sm ${strip ? 'border-primary text-primary' : 'border-border text-text-secondary'}`}>
                Fita LED {strip ? 'ligada' : 'desligada'}
              </button>
              <button type="button" aria-pressed={spots} onClick={() => setSpots((v) => !v)} className={`rounded-button border px-4 py-2 text-sm ${spots ? 'border-primary text-primary' : 'border-border text-text-secondary'}`}>
                Spots {spots ? 'ligados' : 'desligados'}
              </button>
            </div>
          </fieldset>

          <div className="mt-6">
            <label htmlFor="intensidade" className="flex justify-between text-sm">
              <span>Intensidade</span>
              <span className="font-technical text-technology">{intensity}%</span>
            </label>
            <input id="intensidade" type="range" min={0} max={100} step={5} value={intensity} onChange={(e) => setIntensity(Number(e.target.value))} className="mt-2 w-full accent-primary" />
          </div>

          <p className="mt-6 text-xs leading-relaxed text-text-secondary">
            Representação visual aproximada, sujeita à tela e aos materiais do ambiente. Não substitui projeto luminotécnico.
            Kelvin indica a cor da luz, não brilho, potência ou consumo.
          </p>
        </div>
      </div>
    </Section>
  )
}

function Projects() {
  return (
    <Section id="projetos">
      <SectionHead n="03" label="Projetos" title="Projetos realizados." intro="Obras reais serão publicadas aqui assim que as fotos forem autorizadas." />
      <ul className="mt-16 grid gap-6 sm:grid-cols-3">
        {['Residencial', 'Predial', 'Infraestrutura'].map((cat) => (
          <li key={cat} className="flex aspect-[4/3] flex-col justify-between rounded-card border border-border bg-surface/50 p-6">
            <span className="h-px w-10 bg-primary/60" aria-hidden="true" />
            <div>
              <span className="font-technical text-xs uppercase tracking-[0.25em] text-text-secondary">{cat}</span>
              <p className="mt-2 text-text-secondary">Fotos em breve</p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function About() {
  const items = [
    { t: 'Equipe capacitada', d: 'Profissionais dedicados a instalações seguras e bem executadas.' },
    { t: 'Atendimento 24 horas', d: 'Suporte disponível a qualquer hora, pelo WhatsApp.' },
    { t: 'Do projeto à entrega', d: 'Atendimento organizado em etapas, do primeiro contato à conclusão.' },
  ]
  return (
    <Section id="sobre" alt>
      <SectionHead n="04" label="Sobre" title="Confiança em cada etapa." />
      <ul className="mt-16 grid gap-x-12 gap-y-10 md:grid-cols-3">
        {items.map((i, idx) => (
          <li key={i.t} className="led-hover group pt-6">
            <span className="font-technical text-sm text-primary">{String(idx + 1).padStart(2, '0')}</span>
            <h3 className="mt-4 text-2xl font-semibold transition-colors group-hover:text-primary">{i.t}</h3>
            <p className="mt-3 leading-relaxed text-text-secondary">{i.d}</p>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function BudgetForm() {
  const [tipo, setTipo] = useState('Residencial')
  const [servico, setServico] = useState(SERVICES[0])
  const [regiao, setRegiao] = useState('')
  const [descricao, setDescricao] = useState('')
  const [nome, setNome] = useState('')
  const [telefone, setTelefone] = useState('')
  const [revisao, setRevisao] = useState(false)
  const [erro, setErro] = useState('')
  // Anti-robô: campo-isca invisível (pessoas não preenchem) e tempo mínimo de preenchimento.
  const [isca, setIsca] = useState('')
  const abertoEm = useRef(Date.now())
  const digitos = telefone.replace(/\D/g, '')
  const telefoneOk = digitos.length === 10 || digitos.length === 11 || ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith('55'))

  const mensagem = [
    'Olá! Gostaria de solicitar um orçamento.',
    nome && `Nome: ${nome}`,
    telefone && `Telefone: ${telefone}`,
    `Tipo: ${tipo}`,
    `Serviço: ${servico}`,
    regiao && `Localização: ${regiao}`,
    descricao && `Descrição: ${descricao}`,
  ]
    .filter(Boolean)
    .join('\n')

  const waLink = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(mensagem)}`
  const inputCls = 'mt-2 w-full rounded-button border border-border bg-background px-4 py-3 text-text-primary focus:border-primary focus:outline-none'

  return (
    <Section id="orcamento">
      <div className="grid gap-16 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <SectionHead n="05" label="Orçamento" title="Solicitar orçamento." intro="Preencha os dados, revise a mensagem e envie pelo WhatsApp." />
          <ul className="mt-10 space-y-4 text-text-secondary">
            <li>
              <span className="block font-technical text-xs uppercase tracking-[0.2em]">WhatsApp</span>
              <a className="text-lg text-text-primary hover:text-primary" href={`https://wa.me/${WHATSAPP_NUMBER}`}>{WHATSAPP_DISPLAY}</a>
            </li>
            <li>
              <span className="block font-technical text-xs uppercase tracking-[0.2em]">E-mail</span>
              <a className="text-lg text-text-primary hover:text-primary" href={`mailto:${EMAIL}`}>{EMAIL}</a>
            </li>
            <li>
              <span className="block font-technical text-xs uppercase tracking-[0.2em]">Atendimento</span>
              <span className="text-lg text-text-primary">24 horas · Brasília e entorno</span>
            </li>
          </ul>
        </div>

        <form
          className="relative grid gap-5 rounded-card border border-border bg-surface/50 p-6 md:grid-cols-2 md:p-8"
          onSubmit={(e) => {
            e.preventDefault()
            if (nome.trim().length < 2) return setErro('Informe seu nome.')
            if (!telefoneOk) return setErro('Informe um telefone ou WhatsApp com DDD, para podermos retornar o contato.')
            setErro('')
            if (revisao) {
              // abre o WhatsApp na hora (antes de qualquer espera, para o navegador não bloquear)...
              window.open(waLink, '_blank', 'noopener')
              // ...e registra o pedido para a equipe; se falhar, o WhatsApp já foi aberto e nada se perde
              // robôs (isca preenchida ou envio rápido demais) não entram no painel
              const robo = isca !== '' || Date.now() - abertoEm.current < 4000
              if (!robo)
                import('./orcamentos.ts')
                  .then((m) => m.criarSolicitacao({ nome, telefone, tipo, servico, regiao, descricao }))
                  .catch(() => {})
            } else setRevisao(true)
          }}
        >
          <label className="block text-sm">
            Nome<span className="ml-0.5 text-error" aria-hidden="true">*</span>
            <input className={inputCls} required minLength={2} maxLength={120} value={nome} onChange={(e) => { setNome(e.target.value); setRevisao(false) }} autoComplete="name" />
          </label>
          <label className="block text-sm">
            Telefone ou WhatsApp<span className="ml-0.5 text-error" aria-hidden="true">*</span>
            <input className={inputCls} type="tel" inputMode="tel" required maxLength={20} aria-invalid={erro !== '' && !telefoneOk} value={telefone} onChange={(e) => { setTelefone(e.target.value); setRevisao(false) }} autoComplete="tel" placeholder="(61) 99999-9999" />
          </label>
          <label className="block text-sm">
            Tipo de imóvel ou obra
            <select className={inputCls} value={tipo} onChange={(e) => { setTipo(e.target.value); setRevisao(false) }}>
              <option>Residencial</option>
              <option>Predial</option>
              <option>Infraestrutura</option>
            </select>
          </label>
          <label className="block text-sm">
            Serviço
            <select className={inputCls} value={servico} onChange={(e) => { setServico(e.target.value); setRevisao(false) }}>
              {SERVICES.map((s) => <option key={s}>{s}</option>)}
              <option>Outro serviço (descrevo abaixo)</option>
            </select>
          </label>
          <label className="block text-sm">
            Bairro ou região
            <input className={inputCls} maxLength={120} value={regiao} onChange={(e) => { setRegiao(e.target.value); setRevisao(false) }} placeholder="Ex.: Asa Norte, Gama" />
          </label>
          <label className="block text-sm md:col-span-2">
            Descreva o serviço
            <textarea lang="pt-BR" spellCheck autoCorrect="on" rows={4} maxLength={2000} className={inputCls} value={descricao} onChange={(e) => { setDescricao(e.target.value); setRevisao(false) }} />
          </label>

          {/* campo-isca: escondido de pessoas e leitores de tela; robôs costumam preencher */}
          <label aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
            Site
            <input tabIndex={-1} autoComplete="off" value={isca} onChange={(e) => setIsca(e.target.value)} />
          </label>

          {erro && (
            <p role="alert" className="text-sm text-error md:col-span-2">
              {erro}
            </p>
          )}

          {revisao && (
            <div className="md:col-span-2">
              <p className="text-sm font-semibold text-technology">Revise a mensagem antes de enviar:</p>
              <pre className="mt-2 whitespace-pre-wrap rounded-button border border-border bg-background p-4 font-body text-sm text-text-secondary">{mensagem}</pre>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 md:col-span-2">
            <button type="submit" className={btnPrimary}>
              {revisao ? 'Enviar pelo WhatsApp' : 'Revisar mensagem'}
            </button>
            <span className="text-xs text-text-secondary">
              <span className="text-error">*</span> Campos obrigatórios. Nada é enviado sem o seu clique final. Ao enviar, o pedido também fica registrado para a equipe da Brilha retornar o contato.
            </span>
          </div>
        </form>
      </div>
    </Section>
  )
}

function Footer() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-12 md:grid-cols-3">
        <div>
          <p className="font-heading text-lg font-bold tracking-[0.08em]">BRILHA SERVIÇOS ELÉTRICOS</p>
          <p className="mt-2 text-sm text-text-secondary">Brasília e entorno</p>
        </div>
        <ul className="space-y-2 text-sm text-text-secondary">
          <li>WhatsApp: <a className="hover:text-primary" href={`https://wa.me/${WHATSAPP_NUMBER}`}>{WHATSAPP_DISPLAY}</a></li>
          <li>E-mail: <a className="hover:text-primary" href={`mailto:${EMAIL}`}>{EMAIL}</a></li>
          <li>Instagram: <a className="hover:text-primary" href={INSTAGRAM} target="_blank" rel="noopener noreferrer">@brilhaservicoseletricos</a></li>
        </ul>
        <div className="text-xs leading-relaxed text-text-secondary">
          <p>CNPJ: {CNPJ}</p>
        </div>
      </div>
    </footer>
  )
}

export default function App() {
  return (
    <>
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-primary focus:px-4 focus:py-2 focus:text-background">
        Pular para o conteúdo
      </a>
      <Header />
      <main id="conteudo">
        <Hero />
        <Services />
        <LightingLab />
        <Projects />
        <About />
        <BudgetForm />
      </main>
      <Footer />
      <a
        href={`https://wa.me/${WHATSAPP_NUMBER}`}
        className="fixed bottom-5 right-5 z-40 rounded-button bg-primary px-4 py-3 text-sm font-semibold text-background shadow-lg transition-colors hover:bg-primary-hover"
        aria-label="Falar no WhatsApp"
      >
        WhatsApp
      </a>
    </>
  )
}
