import React from "react";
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
  X
} from "lucide-react";
import { Button } from "@/components/ui/button";

export function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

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
            <Button variant="ghost" className="font-medium">Entrar</Button>
            <Button className="bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-sm">
              Começar grátis
            </Button>
          </div>

          <button 
            className="md:hidden text-slate-600"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? <X /> : <Menu />}
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative pt-24 pb-32 overflow-hidden bg-slate-900 text-white">
        <div className="absolute inset-0 z-0">
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-[#0f172a] to-blue-950 z-10 opacity-90"></div>
          <div 
            className="absolute inset-0 z-0 opacity-30 bg-[url('https://cd9ef839-03e3-4e1f-8eae-27a89f1dfb6c-00-agdpy9dbf08s.kirk.replit.dev/__mockup/images/hero-bg.png')] bg-cover bg-center mix-blend-overlay"
          ></div>
          <div 
            className="absolute inset-0 z-10 opacity-20"
            style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '40px 40px' }}
          ></div>
        </div>

        <div className="container relative z-20 mx-auto px-4 text-center max-w-4xl">
          <div className="inline-flex items-center rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-sm font-medium text-blue-300 mb-8 backdrop-blur-sm">
            <span className="flex h-2 w-2 rounded-full bg-blue-400 mr-2 animate-pulse"></span>
            Plataforma jurídica #1 do Brasil
          </div>
          
          <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight mb-8 leading-[1.1]">
            Gerencie seu escritório com <br className="hidden md:block"/>
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-300">mais produtividade</span>,<br className="hidden md:block"/>
            segurança e conformidade LGPD
          </h1>
          
          <p className="text-lg md:text-xl text-slate-300 mb-10 max-w-2xl mx-auto leading-relaxed">
            Centralize processos, agenda, tarefas e documentos. Controle total com white-label para o seu escritório.
          </p>
          
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-16">
            <Button size="lg" className="w-full sm:w-auto bg-blue-600 hover:bg-blue-500 text-white font-semibold h-12 px-8 rounded-lg shadow-lg shadow-blue-900/20">
              Criar conta gratuita <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            <Button size="lg" variant="outline" className="w-full sm:w-auto border-slate-600 text-slate-900 bg-white/10 hover:bg-white/20 hover:text-white font-medium h-12 px-8 rounded-lg backdrop-blur-sm">
              Ver demonstração
            </Button>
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
            {/* Feature 1 */}
            <div className="p-6 rounded-2xl border border-slate-100 bg-white shadow-sm hover:shadow-md transition-shadow">
              <div className="h-12 w-12 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center mb-6">
                <FolderOpen className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-semibold mb-3">Gestão de Processos</h3>
              <p className="text-slate-600 leading-relaxed">Acompanhe casos, partes, área jurídica, fase e risco em um só lugar com atualizações automáticas.</p>
            </div>
            
            {/* Feature 2 */}
            <div className="p-6 rounded-2xl border border-slate-100 bg-white shadow-sm hover:shadow-md transition-shadow">
              <div className="h-12 w-12 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center mb-6">
                <Calendar className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-semibold mb-3">Agenda Compartilhada</h3>
              <p className="text-slate-600 leading-relaxed">Calendário de equipe com convites, salas e links de reunião integrados para audiências e prazos.</p>
            </div>
            
            {/* Feature 3 */}
            <div className="p-6 rounded-2xl border border-slate-100 bg-white shadow-sm hover:shadow-md transition-shadow">
              <div className="h-12 w-12 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center mb-6">
                <Kanban className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-semibold mb-3">Kanban de Tarefas</h3>
              <p className="text-slate-600 leading-relaxed">Quadro visual com prioridades, responsáveis e colunas personalizáveis para o fluxo do escritório.</p>
            </div>
            
            {/* Feature 4 */}
            <div className="p-6 rounded-2xl border border-slate-100 bg-white shadow-sm hover:shadow-md transition-shadow">
              <div className="h-12 w-12 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center mb-6">
                <FileText className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-semibold mb-3">Documentos</h3>
              <p className="text-slate-600 leading-relaxed">Upload e organização de arquivos por cliente e processo com armazenamento seguro e versionamento.</p>
            </div>
            
            {/* Feature 5 */}
            <div className="p-6 rounded-2xl border border-slate-100 bg-white shadow-sm hover:shadow-md transition-shadow">
              <div className="h-12 w-12 rounded-lg bg-purple-100 text-purple-600 flex items-center justify-center mb-6">
                <Users className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-semibold mb-3">Portal do Cliente</h3>
              <p className="text-slate-600 leading-relaxed">Clientes acompanham processos, movimentações e documentos com acesso próprio e sua marca.</p>
            </div>
            
            {/* Feature 6 */}
            <div className="p-6 rounded-2xl border border-slate-100 bg-white shadow-sm hover:shadow-md transition-shadow">
              <div className="h-12 w-12 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center mb-6">
                <Bell className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-semibold mb-3">Notificações</h3>
              <p className="text-slate-600 leading-relaxed">Alertas em tempo real por e-mail, push e cloche para nunca perder um prazo ou andamento.</p>
            </div>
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
            <div className="hidden md:block absolute top-12 left-[10%] right-[10%] h-0.5 bg-slate-200 z-0"></div>
            
            {/* Step 1 */}
            <div className="flex-1 relative z-10 flex flex-col items-center text-center">
              <div className="h-24 w-24 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-3xl font-bold border-8 border-slate-50 mb-6 shadow-sm">
                1
              </div>
              <h3 className="text-xl font-bold mb-3">Crie seu escritório</h3>
              <p className="text-slate-600">Configure em minutos com seu logo, cores e domínio personalizado.</p>
            </div>
            
            {/* Step 2 */}
            <div className="flex-1 relative z-10 flex flex-col items-center text-center">
              <div className="h-24 w-24 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-3xl font-bold border-8 border-slate-50 mb-6 shadow-sm">
                2
              </div>
              <h3 className="text-xl font-bold mb-3">Adicione sua equipe</h3>
              <p className="text-slate-600">Convide advogados com perfis e permissões granulares por função.</p>
            </div>
            
            {/* Step 3 */}
            <div className="flex-1 relative z-10 flex flex-col items-center text-center">
              <div className="h-24 w-24 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-3xl font-bold border-8 border-slate-50 mb-6 shadow-sm">
                3
              </div>
              <h3 className="text-xl font-bold mb-3">Comece a produzir</h3>
              <p className="text-slate-600">Processe casos, documente e acompanhe tudo com seus clientes.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Social Proof Stats */}
      <section className="py-16 bg-slate-900 text-white">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 divide-x divide-slate-800">
            <div className="text-center px-4">
              <div className="text-4xl md:text-5xl font-extrabold text-blue-400 mb-2">500+</div>
              <div className="text-slate-400 font-medium uppercase tracking-wider text-sm">Escritórios ativos</div>
            </div>
            <div className="text-center px-4">
              <div className="text-4xl md:text-5xl font-extrabold text-blue-400 mb-2">12.000+</div>
              <div className="text-slate-400 font-medium uppercase tracking-wider text-sm">Processos gerenciados</div>
            </div>
            <div className="text-center px-4">
              <div className="text-4xl md:text-5xl font-extrabold text-blue-400 mb-2">99,9%</div>
              <div className="text-slate-400 font-medium uppercase tracking-wider text-sm">Uptime garantido</div>
            </div>
            <div className="text-center px-4">
              <div className="text-4xl md:text-5xl font-extrabold text-blue-400 mb-2">LGPD</div>
              <div className="text-slate-400 font-medium uppercase tracking-wider text-sm">Conformidade total</div>
            </div>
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
                <li className="flex gap-4">
                  <div className="mt-1 h-8 w-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                    <Server className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-lg">Dados hospedados no Brasil</h4>
                    <p className="text-slate-600">Latência mínima e adequação jurídica com servidores em território nacional.</p>
                  </div>
                </li>
                <li className="flex gap-4">
                  <div className="mt-1 h-8 w-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                    <Shield className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-lg">Conformidade total com a LGPD</h4>
                    <p className="text-slate-600">Criptografia end-to-end e trilhas de auditoria imutáveis.</p>
                  </div>
                </li>
                <li className="flex gap-4">
                  <div className="mt-1 h-8 w-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                    <Lock className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-lg">Controle de acesso por perfil</h4>
                    <p className="text-slate-600">Níveis de acesso para Admin, Gestor, Advogado e Cliente.</p>
                  </div>
                </li>
                <li className="flex gap-4">
                  <div className="mt-1 h-8 w-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                    <Fingerprint className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-lg">White-label completo</h4>
                    <p className="text-slate-600">Use seu logo, suas cores e seu domínio próprio.</p>
                  </div>
                </li>
              </ul>
            </div>
            
            <div className="flex-1 w-full max-w-md mx-auto relative perspective-1000">
              <div className="absolute inset-0 bg-gradient-to-tr from-blue-100 to-indigo-50 rounded-3xl transform rotate-3 scale-105 opacity-50"></div>
              <div className="bg-white rounded-2xl shadow-2xl shadow-slate-200/50 border border-slate-200 overflow-hidden relative z-10">
                <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Shield className="h-5 w-5 text-slate-700" />
                    <span className="font-semibold text-sm">Controle de Acessos</span>
                  </div>
                </div>
                <div className="p-4 space-y-4">
                  {/* Mockup User Row 1 */}
                  <div className="flex items-center justify-between p-3 rounded-lg border border-slate-100 hover:bg-slate-50">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-slate-200 flex items-center justify-center font-bold text-slate-500">AS</div>
                      <div>
                        <div className="font-medium text-sm">Aline Silva</div>
                        <div className="text-xs text-slate-500">aline@escritorio.com</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700">Admin</span>
                      <div className="h-5 w-9 rounded-full bg-blue-600 relative"><div className="absolute right-0.5 top-0.5 h-4 w-4 rounded-full bg-white"></div></div>
                    </div>
                  </div>
                  
                  {/* Mockup User Row 2 */}
                  <div className="flex items-center justify-between p-3 rounded-lg border border-slate-100 hover:bg-slate-50">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-slate-200 flex items-center justify-center font-bold text-slate-500">RC</div>
                      <div>
                        <div className="font-medium text-sm">Roberto Costa</div>
                        <div className="text-xs text-slate-500">roberto@escritorio.com</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">Gestor</span>
                      <div className="h-5 w-9 rounded-full bg-blue-600 relative"><div className="absolute right-0.5 top-0.5 h-4 w-4 rounded-full bg-white"></div></div>
                    </div>
                  </div>
                  
                  {/* Mockup User Row 3 */}
                  <div className="flex items-center justify-between p-3 rounded-lg border border-slate-100 hover:bg-slate-50">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-slate-200 flex items-center justify-center font-bold text-slate-500">ML</div>
                      <div>
                        <div className="font-medium text-sm">Mariana Lima</div>
                        <div className="text-xs text-slate-500">mariana@escritorio.com</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">Advogado</span>
                      <div className="h-5 w-9 rounded-full bg-slate-200 relative"><div className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm"></div></div>
                    </div>
                  </div>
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
                <li className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-blue-500" /> Até 2 usuários</li>
                <li className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-blue-500" /> 50 processos</li>
                <li className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-blue-500" /> Agenda e Tarefas</li>
                <li className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-blue-500" /> Documentos (5GB)</li>
              </ul>
              <Button className="w-full bg-slate-900 hover:bg-slate-800 text-white" variant="default">Começar agora</Button>
            </div>
            
            {/* Professional (Highlighted) */}
            <div className="bg-white rounded-2xl border-2 border-blue-600 p-8 shadow-xl relative transform md:-translate-y-4">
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
                <li className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-blue-500" /> Até 10 usuários</li>
                <li className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-blue-500" /> Processos ilimitados</li>
                <li className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-blue-500" /> Portal do Cliente</li>
                <li className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-blue-500" /> White-label (sua marca)</li>
                <li className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-blue-500" /> Documentos (50GB)</li>
              </ul>
              <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white">Começar agora</Button>
            </div>
            
            {/* Enterprise */}
            <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
              <h3 className="text-xl font-bold text-slate-900 mb-2">Enterprise</h3>
              <p className="text-slate-500 text-sm mb-6">Para grandes bancas e operações</p>
              <div className="mb-6">
                <span className="text-4xl font-extrabold text-slate-900">Sob consulta</span>
              </div>
              <ul className="space-y-4 mb-8 text-sm text-slate-700">
                <li className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-slate-300" /> Usuários ilimitados</li>
                <li className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-slate-300" /> SLA dedicado</li>
                <li className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-slate-300" /> Onboarding personalizado</li>
                <li className="flex items-center gap-3"><CheckCircle2 className="h-4 w-4 text-slate-300" /> Acesso à API</li>
              </ul>
              <Button className="w-full" variant="outline">Falar com vendas</Button>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-24 bg-slate-900 text-white text-center relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-t from-blue-900/50 to-transparent"></div>
        <div className="container relative z-10 mx-auto px-4 max-w-3xl">
          <h2 className="text-4xl md:text-5xl font-bold tracking-tight mb-6">Pronto para transformar o seu escritório?</h2>
          <p className="text-xl text-slate-300 mb-10">Crie sua conta gratuita e teste por 14 dias sem cartão de crédito.</p>
          <Button size="lg" className="bg-blue-600 hover:bg-blue-500 text-white font-semibold h-14 px-10 text-lg rounded-lg shadow-lg shadow-blue-900/20">
            Criar conta gratuita <ArrowRight className="ml-2 h-5 w-5" />
          </Button>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#0b1120] text-slate-400 py-16 border-t border-slate-800">
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12">
            <div className="col-span-1 md:col-span-1">
              <div className="flex items-center gap-2 text-white mb-6">
                <Scale className="h-6 w-6 text-blue-500" />
                <span className="font-bold text-xl tracking-tight">Jurídico Online</span>
              </div>
              <p className="text-sm">A plataforma completa para gestão inteligente de escritórios de advocacia modernos.</p>
            </div>
            
            <div>
              <h4 className="text-white font-semibold mb-6">Produto</h4>
              <ul className="space-y-3 text-sm">
                <li><a href="#" className="hover:text-white transition-colors">Funcionalidades</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Preços</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Casos de Uso</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Integrações</a></li>
              </ul>
            </div>
            
            <div>
              <h4 className="text-white font-semibold mb-6">Empresa</h4>
              <ul className="space-y-3 text-sm">
                <li><a href="#" className="hover:text-white transition-colors">Sobre Nós</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Carreiras</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Blog</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Contato</a></li>
              </ul>
            </div>
            
            <div>
              <h4 className="text-white font-semibold mb-6">Legal</h4>
              <ul className="space-y-3 text-sm">
                <li><a href="#" className="hover:text-white transition-colors">Termos de Uso</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Política de Privacidade</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Conformidade LGPD</a></li>
              </ul>
            </div>
          </div>
          
          <div className="pt-8 border-t border-slate-800 text-sm text-center md:text-left flex flex-col md:flex-row justify-between items-center">
            <p>© 2026 Jurídico Online · Todos os direitos reservados</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
