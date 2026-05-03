import Link from "next/link";
import { LegalFooter } from "@/components/marketing/legal-footer";

export const metadata = {
  title: "Política de Privacidade · Jurídico Online",
};

export default function PrivacidadePage() {
  return (
    <div className="flex min-h-screen flex-col bg-white dark:bg-zinc-950">
      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-12">
        <Link href="/" className="text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400">
          ← Voltar
        </Link>
        <h1 className="mt-6 text-3xl font-semibold text-slate-900 dark:text-white">
          Política de Privacidade (LGPD)
        </h1>
        <p className="mt-2 text-sm text-slate-500">Última atualização: 03 de maio de 2026</p>

        <div className="prose prose-slate mt-8 max-w-none dark:prose-invert">
          <h2>1. Quem somos</h2>
          <p>
            Esta Política descreve como o <strong>Jurídico Online</strong> (&ldquo;Plataforma&rdquo;, &ldquo;nós&rdquo;)
            trata dados pessoais em conformidade com a Lei nº 13.709/2018 (&ldquo;LGPD&rdquo;), o Marco Civil da
            Internet (Lei nº 12.965/2014) e demais normas aplicáveis. A Plataforma é um SaaS multi-tenant
            destinado à gestão de escritórios de advocacia.
          </p>
          <p>
            Para os dados pessoais inseridos pelos escritórios contratantes (relativos a seus clientes,
            partes processuais, colaboradores e documentos), o Jurídico Online atua como
            <strong> operador</strong> (art. 5º, VII, da LGPD), e o escritório contratante atua como
            <strong> controlador</strong>. Para os dados de cadastro dos próprios usuários da Plataforma e dados
            de navegação, atuamos como <strong>controlador</strong>.
          </p>

          <h2>2. Encarregado pelo Tratamento de Dados (DPO)</h2>
          <p>
            Em atendimento ao art. 41 da LGPD, indicamos o seguinte canal para contato com o Encarregado:
          </p>
          <p>
            <strong>E-mail:</strong> <a href="mailto:info@machinarius.com.br">info@machinarius.com.br</a>
          </p>

          <h2>3. Dados que coletamos</h2>
          <h3>3.1. Dados cadastrais e de uso (controlador)</h3>
          <ul>
            <li>nome completo, e-mail, telefone, foto de perfil;</li>
            <li>credenciais de acesso (senha armazenada em hash);</li>
            <li>dados da pessoa jurídica contratante (razão social, CNPJ, endereço);</li>
            <li>dados de navegação (endereço IP, user-agent, páginas visitadas, registros de acesso);</li>
            <li>preferências de notificação e configuração da conta.</li>
          </ul>
          <h3>3.2. Dados inseridos pelo escritório contratante (operador)</h3>
          <ul>
            <li>dados de clientes (nome, CPF/CNPJ, contato, endereço);</li>
            <li>dados de processos judiciais (número CNJ, partes, advogados, movimentações, documentos);</li>
            <li>dados extraídos de fontes públicas oficiais (ex.: PJe e DataJud do CNJ).</li>
          </ul>

          <h2>4. Bases legais e finalidades (art. 7º e 11 da LGPD)</h2>
          <ul>
            <li><strong>Execução de contrato</strong> (art. 7º, V): operar a Plataforma, autenticar usuários, processar pagamentos, prestar suporte.</li>
            <li><strong>Cumprimento de obrigação legal ou regulatória</strong> (art. 7º, II): guarda de registros de acesso (Marco Civil), obrigações fiscais e contábeis.</li>
            <li><strong>Exercício regular de direitos em processo judicial, administrativo ou arbitral</strong> (art. 7º, VI): tratamento de dados de partes processuais e documentos.</li>
            <li><strong>Legítimo interesse</strong> (art. 7º, IX): segurança da informação, prevenção a fraudes, melhoria do produto e métricas agregadas.</li>
            <li><strong>Consentimento</strong> (art. 7º, I): comunicações de marketing, quando aplicável; pode ser revogado a qualquer tempo.</li>
          </ul>
          <p>
            Não tratamos dados pessoais de crianças e adolescentes de forma intencional. Dados sensíveis
            eventualmente presentes em peças processuais são tratados sob a hipótese do art. 11, II, &ldquo;d&rdquo;
            (exercício regular de direitos em processo judicial).
          </p>

          <h2>5. Compartilhamento de dados</h2>
          <p>Compartilhamos dados pessoais somente quando necessário, com:</p>
          <ul>
            <li><strong>Provedores de infraestrutura em nuvem</strong> que hospedam a Plataforma e seus backups;</li>
            <li><strong>Provedores de e-mail transacional</strong> para envio de notificações e recuperação de senha;</li>
            <li><strong>Processadores de pagamento</strong> para cobrança de assinaturas;</li>
            <li><strong>Órgãos públicos e tribunais</strong>, quando requisitado por ordem legal ou para integração com sistemas oficiais (PJe, DataJud);</li>
            <li><strong>Autoridades competentes</strong>, em cumprimento de obrigação legal ou ordem judicial.</li>
          </ul>
          <p>
            Não vendemos dados pessoais. Eventuais transferências internacionais ocorrem para países que
            ofereçam grau de proteção adequado ou mediante garantias contratuais específicas (cláusulas
            padrão), conforme art. 33 da LGPD.
          </p>

          <h2>6. Retenção e eliminação</h2>
          <ul>
            <li>Dados cadastrais ativos: enquanto durar a relação contratual.</li>
            <li>Conteúdo do Cliente após cancelamento: disponível para exportação por 30 dias e eliminado em até 90 dias, salvo retenção exigida por lei.</li>
            <li>Registros de acesso: 6 (seis) meses, conforme art. 15 do Marco Civil da Internet.</li>
            <li>Dados fiscais e contábeis: pelo prazo legal aplicável (em regra, 5 anos).</li>
          </ul>

          <h2>7. Segurança da informação</h2>
          <p>Adotamos medidas técnicas e organizacionais compatíveis com o estado da arte, incluindo:</p>
          <ul>
            <li>criptografia em trânsito (TLS) e em repouso para dados sensíveis;</li>
            <li>senhas armazenadas com algoritmo de hash forte e salt único por usuário;</li>
            <li>segregação multi-tenant com escopo de acesso por escritório;</li>
            <li>controles de acesso baseados em papéis (RBAC) e princípio do menor privilégio;</li>
            <li>registro de auditoria de ações sensíveis;</li>
            <li>backups periódicos e plano de recuperação de desastres;</li>
            <li>monitoramento contínuo e processo de resposta a incidentes.</li>
          </ul>
          <p>
            Em caso de incidente de segurança que possa acarretar risco ou dano relevante aos titulares,
            comunicaremos a Autoridade Nacional de Proteção de Dados (ANPD) e os titulares afetados em prazo
            razoável, conforme art. 48 da LGPD.
          </p>

          <h2>8. Direitos dos titulares (art. 18 da LGPD)</h2>
          <p>O titular pode, a qualquer momento e gratuitamente, solicitar:</p>
          <ul>
            <li>confirmação da existência de tratamento;</li>
            <li>acesso aos dados;</li>
            <li>correção de dados incompletos, inexatos ou desatualizados;</li>
            <li>anonimização, bloqueio ou eliminação de dados desnecessários ou tratados em desconformidade;</li>
            <li>portabilidade a outro fornecedor;</li>
            <li>eliminação dos dados tratados com consentimento;</li>
            <li>informação sobre entidades com as quais houve uso compartilhado;</li>
            <li>informação sobre a possibilidade de não fornecer consentimento e suas consequências;</li>
            <li>revogação do consentimento;</li>
            <li>oposição a tratamento realizado com fundamento em uma das hipóteses de dispensa de consentimento, em caso de descumprimento.</li>
          </ul>
          <p>
            Solicitações devem ser enviadas para
            {" "}<a href="mailto:info@machinarius.com.br">info@machinarius.com.br</a>{" "}
            e serão respondidas no prazo legal. Quando a Plataforma for apenas operadora dos dados, a
            solicitação será encaminhada ao escritório contratante (controlador) responsável.
          </p>

          <h2>9. Cookies e tecnologias semelhantes</h2>
          <p>
            Utilizamos cookies estritamente necessários para autenticação e funcionamento da Plataforma, além
            de cookies de preferência (ex.: tema visual). Não utilizamos cookies publicitários de terceiros.
          </p>

          <h2>10. Alterações desta Política</h2>
          <p>
            Esta Política pode ser atualizada para refletir mudanças legais, regulatórias ou no produto.
            Alterações materiais serão comunicadas com antecedência mínima de 15 (quinze) dias por e-mail e/ou
            aviso na Plataforma.
          </p>

          <h2>11. Contato</h2>
          <p>
            Para dúvidas, solicitações ou denúncias relacionadas à privacidade e proteção de dados pessoais:
          </p>
          <p>
            <strong>Encarregado (DPO):</strong>{" "}
            <a href="mailto:info@machinarius.com.br">info@machinarius.com.br</a>
          </p>
          <p>
            O titular também pode apresentar reclamação à Autoridade Nacional de Proteção de Dados (ANPD)
            por meio do site <a href="https://www.gov.br/anpd" target="_blank" rel="noreferrer">gov.br/anpd</a>.
          </p>
        </div>
      </div>
      <LegalFooter />
    </div>
  );
}
