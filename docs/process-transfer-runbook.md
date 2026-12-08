# Transferência seletiva de processos entre ambientes

## Estado desta entrega

Há um serviço interno de dados e testes com fixtures isoladas. **Não há endpoint,
ação pública, executor conectado a produção ou publicação automática.**
O serviço não altera estrutura de banco, não acessa provedores nem copia contas.

O escopo aprovado é o conjunto selecionado por responsável, conciliado por CNJ
normalizado no mesmo escritório. Registros de produção prevalecem; complementação
nunca é uma substituição integral do banco.

## Componentes

- `process-transfer-bundle`: exportação em leitura de dados judiciais e relações.
- `process-transfer`: autorização, validação, transação por registro e retomada.
- `process-transfer-relations`: correspondência de ocorrências e relações.
- `ProcessTransferReceipt`: recibo atômico de cada registro, com digest da origem
  e decisões e mapa das entidades de origem para destino.

Não guardar pacotes reais no Git. Os inventários e pacotes privados deste projeto
ficam em `.validation-data/`, já excluído do versionamento. Um pacote de processos
**não é backup restaurável** de produção.

## Antes de habilitar uma execução

1. Fazer backup integral restaurável do destino e conferir também o armazenamento
   de arquivos. Definir janela de corte e critérios de recuperação.
2. Atualizar a estrutura pelo fluxo oficial de publicação. Revisar o SQL exibido:
   remover `ownerId` só após comprovar os vínculos de responsáveis. O diff
   estrutural não garante execução de backfills descritos nas migrações Prisma.
   Não adicionar DDL no build, startup ou scripts direcionados a produção.
3. Preparar pacote privado completo e imutável com `exportProcessTransferBundle`
   em uma transação de leitura consistente, usando identidade autorizada no servidor.
   Revalidar seleção e contagens; conservar seu SHA-256 e versão.
4. Revisar o mapa explícito de usuários. Somente responsáveis elegíveis e autores de
   documentos do escritório de destino são aceitos. Nenhuma conta é criada.
5. Resolver clientes com identidade comprovada. O mapa de clientes é uma aprovação
   explícita de acesso ao portal: não deve ser derivado de nome aproximado ou
   recebido diretamente do navegador sem validação/aprovação no servidor.
   Cliente principal existente permanece; outros aprovados são interessados.
6. Verificar existência, conteúdo e acesso de cada arquivo no destino antes do commit.
   Implementar um verificador confiável de armazenamento que retorne chave, URL e
   SHA-256 após conferir os bytes. A interface existente **não é esse verificador**;
   os testes fornecem somente arquivos sintéticos. Sem verificador a linha falha.
7. Concluir um plano de roteamento de instâncias. CNJ é a identidade do caso;
   grau conhecido divergente não pode ser achatado no mesmo histórico.
   `TRAMITATION` cria registro separado em abas com a âncora explicitamente aprovada.
   Vários registros com o mesmo CNJ no destino exigem escolha explícita do destino.
   Grau desconhecido não é inventado. Isso não impõe unicidade global ao CNJ.
8. O coordenador futuro deve autenticar o operador no servidor, vincular pacote,
   decisões e lote à aprovação e revalidar escritório antes de invocar o serviço.
   Não expor `actorId` ou decisões como autoridade confiável de um formulário.

## Regras de complementação

- Campo preenchido, `false` ou zero não é vazio. Diferenças são relatadas no recibo;
  os valores completos da origem permanecem no pacote privado imutável.
- Decimal usa string de duas casas, sem passagem por `Number`; datas usam ISO UTC
  que preserva o instante BRT. Datas de distribuição permanecem independentes.
- Metadados legados exportados são limitados a rótulos judiciais conhecidos.
  Metadados de coleta, chaves de provedores e estados de execução não são copiados.
- Movimentos são comparados por título, descrição e instante exatos, contando
  ocorrências. Duas ocorrências idênticas não são reduzidas a uma. Diferenças de
  redação não são tratadas como equivalência sem resolução adicional.
- Partes, externos, assuntos, prioridades e audiências são conciliados por conteúdo
  exato, desconsiderando apenas ordem visual. Entidades diferentes não são fundidas
  por nomes parecidos. IDs existentes e representações são preservados.
- Documentos existentes só são reutilizados quando a chave verificada e atributos
  coincidem. Nome de arquivo sozinho não identifica conteúdo.
- Movimentos novos e valor da causa não ganham visibilidade automática no portal.
  Visibilidade existente não é alterada.
- Não são importados pedidos ativos, tracking, aliases de sincronização automática,
  agendas ou notificações. Novos registros ficam em DataJud sem sincronização
  agendada. Configurações de produção existentes não são alteradas.
- Fontes com operações/intimações MNI ou agrupamentos existentes são bloqueadas:
  exigem plano adicional de preservação, nunca são descartadas silenciosamente.

## Execução futura, após as condições anteriores

Usar `executeProcessTransfer` com o cliente de dados fornecido pelo coordenador
autenticado, pacote aprovado, decisões aprovadas e `batchId` estável.

Cada registro é uma transação. O recibo só aparece se todos os seus dados forem
gravados. Origem ou decisões alteradas tornam a repetição inválida.
Se a comunicação cair após um commit, repetir **o mesmo lote** retorna o recibo,
sem reaplicar as alterações. O progresso pode ser salvo em manifesto privado.

Não trocar de lote para contornar erro. Resolver a causa e preservar o histórico
do que já foi confirmado. Não remover recibos para forçar repetição.

## Conferência final obrigatória

Comparar origem e destino por caso/tramitação, recibos, movimentos e ocorrências,
valores, datas, audiências, partes, responsáveis, clientes aprovados, representações
e arquivos. Comprovar preservação dos processos preexistentes e ausência de efeitos
em usuários, provedores, monitoramento, notificações e agenda.

Os 249 registros selecionados contêm 236 CNJs: 195 não constavam no destino e
41 já constavam na prévia. Essas contagens devem ser atualizadas na janela de corte.
Não confundir quantidade de casos por CNJ com quantidade física de tramitações.

## Verificação local sem importação real

```sh
node --import tsx --test --test-concurrency=1 src/lib/process-transfer.test.ts
npx tsc --noEmit
npx prisma validate
npx prisma migrate status
```

Os testes usam escritórios, contas e processos sintéticos, transações e limpeza em
`finally`, com comparação do estado original antes e depois. Não exigem usuários,
senhas, arquivos privados ou consultas a provedores.
