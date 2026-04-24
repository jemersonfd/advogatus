"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Scale,
  CheckCircle2,
  FolderOpen,
  Calendar,
  Kanban,
  FileText,
  Users,
  Bell,
  Shield,
  Lock,
  Server,
  Fingerprint,
  ArrowRight,
  Menu,
  X,
} from "lucide-react";

export default function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 selection:bg-blue-100 selection:text-blue-900">
      {/* Navigation */}
      <header className="sticky top-0 z-50 w-full border-b border-slate-200/50 bg-white/80 backdrop-blur-md">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 text-blue-600">
            <Scale className="h-6 w-6" />
            <span className="font-bold text-xl tracking-tight text-slate-900">Jurídico Online</span>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600">
            <a href="#funcionalidades" className="hover:text-blue-600 transition-colors">Funcionalidades</a>
            <a href="#seguranca" className="hover:text-blue-600 transition-colors">Segurança</a>
            <a href="#precos" className="hover:text-blue-600 transition-colors">Preços</a>
          </nav>

          <div className="hidden md:flex items-center gap-4">
            <Link
              href="/login"
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
            >
              Entrar
            </Link>
            <Link
              href="/cadastro"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors shadow-sm"
            >
              Começar grátis
            </Link>
          </div>

          <button
            className="md:hidden text-slate-600 p-2"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-100 bg-white px-4 py-4 flex flex-col gap-4 text-sm font-medium">
            <a href="#funcionalidades" className="text-slate-700 hover:text-blue-600" onClick={() => setMobileMenuOpen(false)}>Funcionalidades</a>
            <a href="#seguranca" className="text-slate-700 hover:text-blue-600" onClick={() => setMobileMenuOpen(false)}>Segurança</a>
            <a href="#precos" className="text-slate-700 hover:text-blue-600" onClick={() => setMobileMenuOpen(false)}>Preços</a>
            <hr className="border-slate-100" />
            <Link href="/login" className="text-slate-700">Entrar</Link>
            <Link href="/cadastro" className="rounded-lg bg-blue-600 px-4 py-2 text-white text-center font-medium">Começar grátis</Link>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative pt-24 pb-32 overflow-hidden bg-slate-900 text-white">
        <div className="absolute inset-0 z-0">
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-[#0f172a] to-blue-950 z-10" />
          <div
            className="absolute inset-0 z-10 opacity-10"
            style={{
              backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
              backgroundSize: "40px 40px",
            }}
          />
        </div>

        <div className="container relative z-20 mx-auto px-4 text-center max-w-4xl">
          <div className="inline-flex items-center rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-sm font-medium text-blue-300 mb-8 backdrop-blur-sm">
            <span className="flex h-2 w-2 rounded-full bg-blue-400 mr-2 animate-pulse" />
            Plataforma jurídica #1 do Brasil
          </div>

          <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight mb-8 leading-[1.1]">
            Gerencie seu escritório com{" "}
            <br className="hidden md:block" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-300">
              mais produtividade
            </span>
            ,<br className="hidden md:block" />
            segurança e conformidade LGPD
          </h1>

          <p className="text-lg md:text-xl text-slate-300 mb-10 max-w-2xl mx-auto leading-relaxed">
            Centralize processos, agenda, tarefas e documentos. Controle total com white-label para o seu escritório.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-16">
            <Link
              href="/cadastro"
              className="inline-flex items-center justify-center w-full sm:w-auto rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold h-12 px-8 shadow-lg shadow-blue-900/20 transition-colors"
            >
              Criar conta gratuita <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center justify-center w-full sm:w-auto rounded-lg border border-slate-600 bg-white/10 hover:bg-white/20 text-white font-medium h-12 px-8 backdrop-blur-sm transition-colors"
            >
              Acesso para equipe
            </Link>
          </div>

          <div className="pt-8 border-t border-slate-700/50 flex flex-wrap justify-center items-center gap-x-8 gap-y-4 text-sm font-medium text-slate-400">
            <div className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-blue-400" /> LGPD Compliant</div>
            <div className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-blue-400" /> White-label</div>
            <div className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-blue-400" /> Suporte dedicado</div>
            <div className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-blue-400" /> Dados no Brasil</div>
          </div>
        </div>
      </section>

      {/* Feature Grid */}
      <section id="funcionalidades" className="py-24 bg-white">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-slate-900 mb-4">Tudo que seu escritório precisa</h2>
            <p className="text-lg text-slate-600 max-w-2xl mx-auto">Uma suíte completa de ferramentas projetadas especificamente para a rotina jurídica moderna.</p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              { icon: FolderOpen, color: "bg-blue-100 text-blue-600", title: "Gestão de Processos", body: "Acompanhe casos, partes, área jurídica, fase e risco em um só lugar com atualizações automáticas." },
              { icon: Calendar, color: "bg-indigo-100 text-indigo-600", title: "Agenda Compartilhada", body: "Calendário de equipe com convites, salas e links de reunião integrados para audiências e prazos." },
              { icon: Kanban, color: "bg-emerald-100 text-emerald-600", title: "Kanban de Tarefas", body: "Quadro visual com prioridades, responsáveis e colunas personalizáveis para o fluxo do escritório." },
              { icon: FileText, color: "bg-amber-100 text-amber-600", title: "Documentos", body: "Upload e organização de arquivos por cliente e processo com armazenamento seguro e versionamento." },
              { icon: Users, color: "bg-purple-100 text-purple-600", title: "Portal do Cliente", body: "Clientes acompanham processos, movimentações e documentos com acesso próprio e sua marca." },
              { icon: Bell, color: "bg-rose-100 text-rose-600", title: "Notificações", body: "Alertas em tempo real por e-mail, push e sino para nunca perder um prazo ou andamento." },
            ].map(({ icon: Icon, color, title, body }) => (
              <div key={title} className="p-6 rounded-2xl border border-slate-100 bg-white shadow-sm hover:shadow-md transition-shadow">
                <div className={`h-12 w-12 rounded-lg ${color} flex items-center justify-center mb-6`}>
                  <Icon className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-semibold mb-3">{title}</h3>
                <p className="text-slate-600 leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Steps Section */}
      <section className="py-24 bg-slate-50 border-y border-slate-200/60">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-slate-900 mb-4">Como funciona</h2>
            <p className="text-lg text-slate-600 max-w-2xl mx-auto">Três passos simples para modernizar a gestão do seu escritório.</p>
          </div>

          <div className="flex flex-col md:flex-row gap-8 relative">
            <div className="hidden md:block absolute top-12 left-[10%] right-[10%] h-0.5 bg-slate-200 z-0" />
            {[
              { n: "1", title: "Crie seu escritório", body: "Configure em minutos com seu logo, cores e domínio personalizado." },
              { n: "2", title: "Adicione sua equipe", body: "Convide advogados com perfis e permissões granulares por função." },
              { n: "3", title: "Comece a produzir", body: "Processe casos, documente e acompanhe tudo com seus clientes." },
            ].map(({ n, title, body }) => (
              <div key={n} className="flex-1 relative z-10 flex flex-col items-center text-center">
                <div className="h-24 w-24 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-3xl font-bold border-8 border-slate-50 mb-6 shadow-sm">
                  {n}
                </div>
                <h3 className="text-xl font-bold mb-3">{title}</h3>
                <p className="text-slate-600">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Social Proof Stats */}
      <section className="py-16 bg-slate-900 text-white">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 divide-x divide-slate-800">
            {[
              { value: "500+", label: "Escritórios ativos" },
              { value: "12.000+", label: "Processos gerenciados" },
              { value: "99,9%", label: "Uptime garantido" },
              { value: "LGPD", label: "Conformidade total" },
            ].map(({ value, label }) => (
              <div key={label} className="text-center px-4">
                <div className="text-4xl md:text-5xl font-extrabold text-blue-400 mb-2">{value}</div>
                <div className="text-slate-400 font-medium uppercase tracking-wider text-sm">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Security Section */}
      <section id="seguranca" className="py-24 bg-white overflow-hidden">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="flex flex-col lg:flex-row items-center gap-16">
            <div className="flex-1">
              <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-slate-900 mb-6">Segurança e Privacidade em primeiro lugar</h2>
              <p className="text-lg text-slate-600 mb-8">Protegemos os dados do seu escritório e dos seus clientes com os mais altos padrões de segurança do mercado.</p>

              <ul className="space-y-6">
                {[
                  { icon: Server, title: "Dados hospedados no Brasil", body: "Latência mínima e adequação jurídica com servidores em território nacional." },
                  { icon: Shield, title: "Conformidade total com a LGPD", body: "Criptografia end-to-end e trilhas de auditoria imutáveis." },
                  { icon: Lock, title: "Controle de acesso por perfil", body: "Níveis de acesso para Admin, Gestor, Advogado e Cliente." },
                  { icon: Fingerprint, title: "White-label completo", body: "Use seu logo, suas cores e seu domínio próprio." },
                ].map(({ icon: Icon, title, body }) => (
                  <li key={title} className="flex gap-4">
                    <div className="mt-1 h-8 w-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-lg">{title}</h4>
                      <p className="text-slate-600">{body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex-1 w-full max-w-md mx-auto relative">
              <div className="absolute inset-0 bg-gradient-to-tr from-blue-100 to-indigo-50 rounded-3xl rotate-3 scale-105 opacity-50" />
              <div className="bg-white rounded-2xl shadow-2xl shadow-slate-200/50 border border-slate-200 overflow-hidden relative z-10">
                <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center gap-2">
                  <Shield className="h-5 w-5 text-slate-700" />
                  <span className="font-semibold text-sm">Controle de Acessos</span>
                </div>
                <div className="p-4 space-y-4">
                  {[
                    { initials: "AS", name: "Aline Silva", email: "aline@escritorio.com", role: "Admin", roleColor: "bg-purple-100 text-purple-700", active: true },
                    { initials: "RC", name: "Roberto Costa", email: "roberto@escritorio.com", role: "Gestor", roleColor: "bg-blue-100 text-blue-700", active: true },
                    { initials: "ML", name: "Mariana Lima", email: "mariana@escritorio.com", role: "Advogado", roleColor: "bg-slate-100 text-slate-700", active: false },
                  ].map(({ initials, name, email, role, roleColor, active }) => (
                    <div key={email} className="flex items-center justify-between p-3 rounded-lg border border-slate-100 hover:bg-slate-50">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-slate-200 flex items-center justify-center font-bold text-slate-500 text-sm">{initials}</div>
                        <div>
                          <div className="font-medium text-sm">{name}</div>
                          <div className="text-xs text-slate-500">{email}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${roleColor}`}>{role}</span>
                        <div className={`h-5 w-9 rounded-full relative ${active ? "bg-blue-600" : "bg-slate-200"}`}>
                          <div className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all ${active ? "right-0.5" : "left-0.5"}`} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="precos" className="py-24 bg-slate-50 border-t border-slate-200/60">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-slate-900 mb-4">Planos para cada tamanho de escritório</h2>
            <p className="text-lg text-slate-600 max-w-2xl mx-auto">Comece pequeno e escale conforme seu escritório cresce. Preços transparentes.</p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto items-center">
            {/* Starter */}
            <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
              <h3 className="text-xl font-bold text-slate-900 mb-2">Starter</h3>
              <p className="text-slate-500 text-sm mb-6">Para escritórios em estágio inicial</p>
              <div className="mb-6">
                <span className="text-4xl font-extrabold text-slate-900">R$ 97</span>
                <span className="text-slate-500">/mês</span>
              </div>
              <ul className="space-y-4 mb-8 text-sm text-slate-700">
                {["Até 2 usuários", "50 processos", "Agenda e Tarefas", "Documentos (5 GB)"].map((f) => (
                  <li key={f} className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-blue-500 shrink-0" /> {f}</li>
                ))}
              </ul>
              <Link href="/cadastro" className="block w-full text-center rounded-xl bg-slate-900 hover:bg-slate-800 text-white py-2.5 text-sm font-semibold transition-colors">
                Começar agora
              </Link>
            </div>

            {/* Professional (Highlighted) */}
            <div className="bg-white rounded-2xl border-2 border-blue-600 p-8 shadow-xl relative md:-translate-y-4">
              <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-blue-600 text-white px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide">
                Mais Popular
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">Profissional</h3>
              <p className="text-slate-500 text-sm mb-6">O ideal para a maioria dos escritórios</p>
              <div className="mb-6">
                <span className="text-4xl font-extrabold text-slate-900">R$ 197</span>
                <span className="text-slate-500">/mês</span>
              </div>
              <ul className="space-y-4 mb-8 text-sm text-slate-700">
                {["Até 10 usuários", "Processos ilimitados", "Portal do Cliente", "White-label (sua marca)", "Documentos (50 GB)"].map((f) => (
                  <li key={f} className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-blue-500 shrink-0" /> {f}</li>
                ))}
              </ul>
              <Link href="/cadastro" className="block w-full text-center rounded-xl bg-blue-600 hover:bg-blue-700 text-white py-2.5 text-sm font-semibold transition-colors">
                Começar agora
              </Link>
            </div>

            {/* Enterprise */}
            <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
              <h3 className="text-xl font-bold text-slate-900 mb-2">Enterprise</h3>
              <p className="text-slate-500 text-sm mb-6">Para grandes bancas e operações</p>
              <div className="mb-6">
                <span className="text-2xl font-extrabold text-slate-900">Sob consulta</span>
              </div>
              <ul className="space-y-4 mb-8 text-sm text-slate-700">
                {["Usuários ilimitados", "SLA dedicado", "Onboarding personalizado", "Acesso à API"].map((f) => (
                  <li key={f} className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-slate-300 shrink-0" /> {f}</li>
                ))}
              </ul>
              <Link href="/cadastro" className="block w-full text-center rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 py-2.5 text-sm font-semibold transition-colors">
                Falar com vendas
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-24 bg-slate-900 text-white text-center relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-t from-blue-900/50 to-transparent" />
        <div className="container relative z-10 mx-auto px-4 max-w-3xl">
          <h2 className="text-4xl md:text-5xl font-bold tracking-tight mb-6">Pronto para transformar o seu escritório?</h2>
          <p className="text-xl text-slate-300 mb-10">Crie sua conta gratuita e teste por 14 dias sem cartão de crédito.</p>
          <Link
            href="/cadastro"
            className="inline-flex items-center justify-center rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold h-14 px-10 text-lg shadow-lg shadow-blue-900/20 transition-colors"
          >
            Criar conta gratuita <ArrowRight className="ml-2 h-5 w-5" />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#0b1120] text-slate-400 py-16 border-t border-slate-800">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12">
            <div>
              <div className="flex items-center gap-2 text-white mb-4">
                <Scale className="h-6 w-6 text-blue-500" />
                <span className="font-bold text-xl tracking-tight">Jurídico Online</span>
              </div>
              <p className="text-sm">A plataforma completa para gestão inteligente de escritórios de advocacia modernos.</p>
            </div>

            <div>
              <h4 className="text-white font-semibold mb-6">Produto</h4>
              <ul className="space-y-3 text-sm">
                <li><a href="#funcionalidades" className="hover:text-white transition-colors">Funcionalidades</a></li>
                <li><a href="#precos" className="hover:text-white transition-colors">Preços</a></li>
                <li><a href="#seguranca" className="hover:text-white transition-colors">Segurança</a></li>
              </ul>
            </div>

            <div>
              <h4 className="text-white font-semibold mb-6">Acesso</h4>
              <ul className="space-y-3 text-sm">
                <li><Link href="/login" className="hover:text-white transition-colors">Entrar</Link></li>
                <li><Link href="/cadastro" className="hover:text-white transition-colors">Criar conta</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-white font-semibold mb-6">Legal</h4>
              <ul className="space-y-3 text-sm">
                <li><Link href="/termos" className="hover:text-white transition-colors">Termos de Uso</Link></li>
                <li><Link href="/privacidade" className="hover:text-white transition-colors">Política de Privacidade</Link></li>
                <li><a href="#" className="hover:text-white transition-colors">Conformidade LGPD</a></li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-slate-800 text-sm text-center flex flex-col md:flex-row justify-between items-center gap-4">
            <p>© {new Date().getFullYear()} Jurídico Online · Todos os direitos reservados</p>
            <p className="text-slate-600">White label para escritórios de advocacia</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
