import Link from "next/link";
import { LegalFooter } from "@/components/marketing/legal-footer";

export const metadata = {
  title: "Termos de Uso · Jurídico Online",
};

export default function TermosPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white dark:bg-zinc-950">
      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-12">
        <Link href="/" className="text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400">
          ← Voltar
        </Link>
        <h1 className="mt-6 text-3xl font-semibold text-slate-900 dark:text-white">Termos de Uso</h1>
        <p className="mt-2 text-sm text-slate-500">Última atualização: 03 de maio de 2026</p>

        <div className="prose prose-slate mt-8 max-w-none dark:prose-invert">
          <h2>1. Aceitação dos Termos</h2>
          <p>
            Estes Termos de Uso (&ldquo;Termos&rdquo;) regulam o acesso e a utilização da plataforma
            <strong> Jurídico Online</strong> (&ldquo;Plataforma&rdquo;), um software como serviço (SaaS) destinado à
            gestão de escritórios de advocacia, processos, clientes e documentos jurídicos. Ao se cadastrar,
            acessar ou utilizar a Plataforma, o usuário declara ter lido, compreendido e aceito integralmente
            estes Termos e a <Link href="/privacidade">Política de Privacidade</Link>.
          </p>
          <p>
            Caso não concorde com qualquer disposição, o usuário não deve utilizar a Plataforma.
          </p>

          <h2>2. Definições</h2>
          <ul>
            <li><strong>Contratante:</strong> pessoa jurídica ou profissional autônomo titular da assinatura.</li>
            <li><strong>Usuário:</strong> pessoa física autorizada pelo Contratante a acessar a Plataforma (advogados, estagiários, secretárias, clientes vinculados).</li>
            <li><strong>Conteúdo do Cliente:</strong> dados, documentos, processos e demais informações inseridos pelo Contratante e seus Usuários.</li>
            <li><strong>LGPD:</strong> Lei nº 13.709/2018 — Lei Geral de Proteção de Dados Pessoais.</li>
          </ul>

          <h2>3. Cadastro e Conta</h2>
          <p>
            O Contratante é responsável por manter os dados de cadastro atualizados e por preservar a
            confidencialidade das credenciais de acesso de seus Usuários. Toda atividade realizada com as
            credenciais é de responsabilidade do Contratante. A Plataforma poderá suspender contas em caso de
            uso indevido, fraude, inadimplência ou violação destes Termos.
          </p>

          <h2>4. Licença de Uso</h2>
          <p>
            Concedemos ao Contratante uma licença limitada, não exclusiva, intransferível e revogável para
            utilizar a Plataforma estritamente conforme estes Termos e o plano contratado. É vedado:
          </p>
          <ul>
            <li>realizar engenharia reversa, descompilação ou qualquer tentativa de obter o código-fonte;</li>
            <li>revender, sublicenciar ou disponibilizar a Plataforma a terceiros não autorizados;</li>
            <li>utilizar a Plataforma para fins ilícitos, fraudulentos ou que violem direitos de terceiros;</li>
            <li>realizar ataques, varreduras ou tentativas de acesso não autorizado à infraestrutura.</li>
          </ul>

          <h2>5. Conteúdo do Cliente</h2>
          <p>
            O Contratante mantém a titularidade integral do Conteúdo do Cliente. A Plataforma atua apenas como
            <strong> operadora</strong> dos dados pessoais inseridos, conforme art. 5º, VII, da LGPD, executando o
            tratamento em nome e segundo as instruções do Contratante (controlador). O Contratante declara
            possuir base legal adequada para o tratamento dos dados pessoais que insere na Plataforma,
            inclusive de seus clientes, partes processuais e colaboradores.
          </p>

          <h2>6. Disponibilidade e Suporte</h2>
          <p>
            Envidamos esforços razoáveis para manter a Plataforma disponível 24x7, podendo haver janelas de
            manutenção programada com aviso prévio sempre que possível. Não há garantia de disponibilidade
            ininterrupta. O suporte é prestado por e-mail em horário comercial.
          </p>

          <h2>7. Pagamentos e Cancelamento</h2>
          <p>
            As assinaturas são cobradas conforme o plano contratado. O atraso superior a 15 (quinze) dias pode
            resultar em suspensão do acesso. O Contratante pode cancelar a assinatura a qualquer momento, sem
            reembolso de valores já pagos referentes ao período em curso, salvo previsão legal em contrário.
            Após o cancelamento, os dados ficarão disponíveis para exportação por 30 (trinta) dias e, decorrido
            esse prazo, serão eliminados conforme a Política de Privacidade.
          </p>

          <h2>8. Propriedade Intelectual</h2>
          <p>
            Todo o software, marca, layout, código-fonte, documentação e materiais da Plataforma são de
            titularidade exclusiva do Jurídico Online ou de seus licenciadores. Estes Termos não transferem
            qualquer direito de propriedade intelectual ao Contratante.
          </p>

          <h2>9. Limitação de Responsabilidade</h2>
          <p>
            Na máxima extensão permitida em lei, a responsabilidade do Jurídico Online por quaisquer danos
            diretos relacionados à Plataforma fica limitada ao valor efetivamente pago pelo Contratante nos 12
            (doze) meses anteriores ao evento que originar a responsabilidade. Não respondemos por lucros
            cessantes, perda de chance, danos indiretos ou pela perda de prazos processuais decorrentes de uso
            inadequado, falhas de conectividade do Contratante ou indisponibilidade de serviços de terceiros
            (PJe, DataJud, e-mail, provedores de nuvem etc.).
          </p>

          <h2>10. Atualizações dos Termos</h2>
          <p>
            Estes Termos podem ser atualizados a qualquer tempo. Alterações materiais serão comunicadas com
            antecedência mínima de 15 (quinze) dias por e-mail e/ou aviso na Plataforma. O uso continuado após
            a vigência das alterações implica concordância com a nova versão.
          </p>

          <h2>11. Lei Aplicável e Foro</h2>
          <p>
            Estes Termos são regidos pelas leis da República Federativa do Brasil. Fica eleito o foro da
            comarca de domicílio do Contratante para dirimir eventuais controvérsias, com renúncia a qualquer
            outro, por mais privilegiado que seja.
          </p>

          <h2>12. Contato</h2>
          <p>
            Dúvidas sobre estes Termos podem ser encaminhadas para
            {" "}<a href="mailto:info@machinarius.com.br">info@machinarius.com.br</a>.
          </p>
        </div>
      </div>
      <LegalFooter />
    </div>
  );
}
