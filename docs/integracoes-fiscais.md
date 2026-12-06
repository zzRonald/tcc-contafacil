# Integrações fiscais: fontes e limites

## Escopo

ContaFácil é um sistema de gestão operacional. Os registros acadêmicos existentes
continuam sendo demonstrativos. Consultar um CNPJ não transforma os registros
financeiros, funcionários ou notas da demonstração em informações oficiais.

Esta implementação oferece consulta cadastral revisável e preparação autorizada
de dados. Não transmite eventos ao eSocial, não emite NFS-e oficial, não contrata
serviços pagos e não armazena certificados ou credenciais fiscais.

## Fontes consultadas

Documentação verificada em **05/12/2026**. Revise os manuais vigentes antes de
implementar operações online; os portais e os leiautes podem mudar.

| Fonte | Acesso e custo | Atualização e limites | Decisão |
| --- | --- | --- | --- |
| [BrasilAPI — CNPJ](https://brasilapi.com.br/docs) | Consulta pública, sem chave e sem contratação. `GET https://brasilapi.com.br/api/cnpj/v1/{cnpj}` | Agregador de dados cadastrais, com Minha Receita como origem documentada do endpoint; não é uma consulta autenticada diretamente à Receita. Sem garantia de disponibilidade ou atualização em tempo real. A resposta não oferece uma data confiável de atualização da base. Suporte ao CNPJ alfanumérico não é presumido. | Usado somente para sugerir campos, após ação do contador. Sem consultas em lote ou transmissão de dados de empregados. |
| [CNPJ — Conecta](https://www.gov.br/conecta/catalogo/apis/consulta-cnpj) | API governamental, disponibilizada pelo Conecta para órgãos habilitados. Acesso sujeito a requisitos e autorização. | A disponibilidade no catálogo não concede acesso irrestrito a uma aplicação privada. | Não conectado sem elegibilidade e autorização. |
| [Consulta CNPJ — SERPRO](https://apicenter.estaleiro.serpro.gov.br/documentacao/consulta-cnpj/pt/faq) | Serviço comercial; requisitos contratuais e de identificação/e-CNPJ devem ser cumpridos pelo responsável. | Não usar períodos de teste, contratos ou credenciais de terceiros implicitamente. | Não contratado nem ativado. |
| [eSocial — documentação técnica](https://www.gov.br/esocial/pt-br/documentacao-tecnica) | Transmissão por web service envolve eventos assinados, certificado digital e representação válida do empregador. | Usar o leiaute vigente e distinguir produção restrita de produção. A importação CSV local não equivale à validação XSD, assinatura, recibo ou aceitação pelo eSocial. | Apenas preparação/importação autorizada no cadastro de empregados. |
| [NFS-e — produção](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual) / [homologação](https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-em-homologacao) | Requer compatibilidade do município/serviço, autorização do contribuinte e configuração técnica adequada. APIs de contribuintes e de municípios têm públicos e operações diferentes. | Consultar o manual de contribuintes, esquemas e ambientes corretos; não tratar qualquer endpoint municipal como disponível a um escritório. | Nenhuma operação remota habilitada. |

A E-FiscalAPI da ANTT trata de autorizações de viagem; não faz parte desta
integração contábil.

## Consulta de CNPJ

1. Administrador ou contador informa um CNPJ numérico ou alfanumérico válido.
2. O servidor valida seus dígitos verificadores antes de acessar o agregador.
3. A consulta tem prazo de seis segundos. Não há retorno fictício em falhas.
4. Razão social, CNAE/setor, endereço, telefone e e-mail disponíveis são
   sugeridos no formulário. Regime tributário não é inferido.
5. A interface mostra a fonte, a data/hora da **consulta** e que a data de
   **atualização da base é desconhecida**. A situação cadastral retornada não
   é tratada como comprovação de regularidade fiscal.
6. O responsável revisa os campos e confirma a revisão antes de salvar.
   Ele pode descartar a consulta e continuar manualmente.

Ausência no agregador não significa inexistência na Receita. Erros, tempo
excedido ou incompatibilidade do formato permitem o cadastro manual, com
validação local do CNPJ. Consultas não fazem download de comprovantes oficiais.

Referência do dígito verificador, incluindo a atribuição ASCII menos 48:
[manual da Receita Federal](https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/documentos-tecnicos/cnpj).

## Preparação de empregados para eSocial

Na página de funcionários da empresa, **Importar para eSocial** aceita CSV
UTF-8, com separador `;` ou `,`, cabeçalho e até 100 funcionários / 64 KB.
O modelo para download contém apenas cabeçalho, sem pessoas fictícias
apresentadas como dados oficiais:

```csv
nome;cpf;cargo;departamento;salario;data_admissao;email;telefone
```

- Obrigatórios: nome, CPF, cargo, salário e data de admissão (`AAAA-MM-DD`).
- Salários com vírgula decimal são aceitos em CSV delimitado por `;`.
- Todos os registros ficam disponíveis para revisão antes da importação.
- É obrigatória a confirmação de autorização da empresa.
- A API verifica acesso à empresa, papel de administrador/contador, formato,
  CPF com dígitos verificadores, data real e duplicidade por empresa.
- A inserção é atômica: um registro inválido ou CPF já existente rejeita o lote
  inteiro. Importações simultâneas para a mesma empresa são serializadas.
- O arquivo não é armazenado; apenas os campos de cadastro aprovados são
  gravados. A auditoria registra empresa e quantidade, não o conteúdo do CSV.
- Os dados importados são informações fornecidas pelo responsável. Não são
  extraídos do eSocial, nem geram eventos XML, transmissão ou recibos oficiais.

## Estado das integrações

`GET /api/companies/{companyId}/fiscal-integrations` exige autenticação, papel
de administrador/contador e acesso à empresa.

- **eSocial: preparação somente.** Não existe rota de transmissão.
- **NFS-e: não configurada, ambiente não configurado.** Links separados para
  os manuais oficiais de homologação e produção. Não existe rota de emissão
  remota nem opção de inserir credenciais no banco comum.

Futura ativação online exige um trabalho separado: confirmar operação oficial
compatível e ambiente habilitado, comprovar autorização/procuração, usar
armazenamento seguro para credenciais/certificados e validar assinatura,
esquemas, recibos e rejeições no ambiente documentado. Nenhum checkbox local
deve habilitar transmissão de produção por si só.

## Verificação

```sh
pnpm --filter @workspace/api-server test
pnpm --filter @workspace/contabil-web test
pnpm --filter @workspace/scripts test:fiscal-api
# Opcional: inclui uma consulta real à BrasilAPI e depende de sua disponibilidade.
pnpm --filter @workspace/scripts test:fiscal-api --live-cnpj
pnpm run typecheck
```

O teste da API usa dados isolados no banco de desenvolvimento e remove somente
os registros que ele próprio cria. Não reinicialize a base demonstrativa para
executar verificações.

Verificação desta entrega: tipagem de todos os pacotes aprovada, 16 testes
unitários aprovados e 34 verificações HTTP aprovadas, incluindo consulta real
de CNPJ, validação, autorização, isolamento por empresa e atomicidade da
importação. A consulta real usa uma identificação explícita do ContaFácil no
cabeçalho User-Agent; o identificador padrão do cliente HTTP recebeu rejeição
do provedor durante a verificação.

O teste de navegador confirmou o cadastro manual com CNPJ alfanumérico, a
abertura da importação e os estados seguros de eSocial/NFS-e. A seleção/envio
do CSV pelo navegador não foi verificada por restrição de autorização de
upload da ferramenta de teste. O processamento do CSV e a gravação/rejeição
de lotes foram verificados pelos testes de parser e da API.
