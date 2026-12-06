# ContaFácil — Visão Geral do Sistema, Funcionalidades e Integrações

## 1. Para que o ContaFácil serve?

O **ContaFácil** é uma plataforma web e móvel de **gestão contábil e relacionamento entre escritórios de contabilidade e seus clientes**.

Ele foi projetado para resolver problemas comuns na rotina contábil de pequenas e médias empresas:
- **Comunicação dispersa** (e-mails, WhatsApp e planilhas soltas) na troca de documentos fiscais, extratos e comprovantes;
- **Falta de visibilidade para o empresário**, que muitas vezes não acompanha com clareza o faturamento mensal, despesas, impostos, folha de equipe e notas fiscais;
- **Controle manual de prazos e cobranças** pelo contador, como vencimentos de obrigações fiscais (PGDAS-D, DCTFWeb, FGTS, eSocial, ISS, REINF) e honorários mensais;
- **Ausência de rastreabilidade** para o gestor do escritório saber quem alterou registros, aprovou férias, revisou documentos ou emitiu notas.

Com o ContaFácil, **Gestor**, **Contador** e **Cliente** trabalham sobre a mesma base de dados, cada um com permissões e painéis dedicados ao seu papel.

---

## 2. O que o sistema oferece

### Perfis de acesso e permissões (RBAC)

| Perfil | Público | O que pode fazer |
|---|---|---|
| **Gestor (`admin`)** | Sócio ou administrador do escritório | Visão gerencial de toda a carteira, acesso aos módulos de empresas, documentos, agenda fiscal e honorários, **gestão completa de usuários** (criar e remover contas) e **Auditoria exclusiva** de ações do sistema. |
| **Contador (`accountant`)** | Contador responsável pela carteira | Gestão completa das empresas: cadastro com consulta de CNPJ, funcionários, férias, notas fiscais, financeiro (DRE), agenda fiscal, honorários, portal de documentos com revisão, convites de cadastro e Calculadora de IR. |
| **Cliente (`client`)** | Empresário / sócio da empresa atendida | Portal da sua própria empresa com dashboard executivo, consulta de equipe, notas fiscais, histórico financeiro com exportação em PDF/CSV, envio e substituição de documentos e chat direto com o contador. |

---

### Módulos e funcionalidades principais (Web)

1. **Autenticação, Convites e Perfil**
   - Login com redirecionamento automático por perfil (Gestor, Contador ou Cliente).
   - **Auto-cadastro de clientes via código de convite** (`/register?code=CODIGO`), vinculando automaticamente o novo usuário à empresa cadastrada pelo contador.
   - **Tela de Perfil completa** para todos os perfis: edição de nome e e-mail, alteração de senha com verificação da senha atual, atalhos rápidos por perfil e gerenciamento de usuários para o Gestor.

2. **Dashboards Interativos por Perfil**
   - **Dashboard do Gestor**: KPIs consolidados (empresas ativas, funcionários, NFs do mês, obrigações pendentes/atrasadas, honorários recebidos e em atraso), carteira clicável e feed de atividades recentes.
   - **Dashboard do Contador**: resumo da carteira, alertas de obrigações urgentes (próximos 7 dias ou atrasadas), honorários, férias pendentes e NFs recentes.
   - **Dashboard do Cliente**: dados cadastrais da empresa, indicadores do mês, gráfico de evolução financeira de 6 meses, notas fiscais recentes e férias agendadas.
   - **Indicadores (badges) no menu lateral**: sinalização automática de obrigações urgentes/atrasadas, honorários vencidos e documentos que precisam de ajuste pelo cliente.

3. **Gestão de Empresas**
   - Cadastro e edição de empresas com razão social, CNPJ validado, setor, regime tributário (Simples Nacional, Lucro Presumido, Lucro Real, MEI), endereço, telefone, e-mail e status (Ativa/Inativa).
   - Importação em lote de dados via **CSV** (empresas, funcionários, notas fiscais e lançamentos financeiros).

4. **Portal de Documentos e Mensagens**
   - Troca organizada de arquivos entre contador e cliente por categoria (*Fiscal*, *Contábil*, *Trabalhista*, *Societário*, *Financeiro*, *Outros*) e competência (`MM/AAAA`).
   - Fluxo formal de revisão: **Em análise**, **Aprovado** e **Ajustes solicitados** (com observação do contador e envio de nova versão do arquivo).
   - Download seguro de arquivos e **chat integrado por empresa** no mesmo ambiente.
   - Exportação do relatório de documentos em PDF.

5. **Financeiro e Demonstrativo (DRE Simplificado)**
   - Registro mensal de receita bruta, despesas, impostos e lucro líquido com **cálculo automático do lucro líquido** (`Receita − Despesas − Impostos`) e estimativa inicial de impostos.
   - Gráfico comparativo mensal (Receita × Despesas × Lucro).
   - Exportação em **CSV** e **Demonstrativo Financeiro (DRE Simplificado) em PDF** com total acumulado (disponível para Contador e Cliente).

6. **Notas Fiscais**
   - Registro, listagem, filtros por tipo (*Entrada*, *Saída*, *Serviço*) e status (*Emitida*, *Pendente*, *Cancelada*), cancelamento e totalizadores.

7. **Funcionários e Férias (Departamento Pessoal)**
   - Cadastro de colaboradores com CPF, cargo, departamento, salário, data de admissão e status (*Ativo*, *Férias*, *Licença*, *Demitido*).
   - Controle de férias com agendamento, aprovação, conclusão e cancelamento.

8. **Agenda Fiscal (Obrigações Acessórias)**
   - Acompanhamento de declarações, guias e entregas (PGDAS-D, DCTFWeb, FGTS Digital, eSocial, ISS, REINF, EFD-Contribuições) com alertas de vencimento, marcação de entrega e exportação em CSV e PDF.

9. **Honorários Contábeis**
   - Controle das mensalidades do escritório por empresa, status (*Pago*, *Pendente*, *Em atraso*), baixa de pagamento e exportação em CSV.

10. **Simulador / Calculadora de Imposto de Renda (IRPJ / Tributação)**
    - Simulação comparativa entre **Simples Nacional**, **Lucro Presumido** e **Lucro Real** (IRPJ, CSLL, PIS, COFINS e alíquota efetiva).
    - **Integração direta com as empresas cadastradas**: permite selecionar uma empresa para preencher automaticamente receita acumulada, despesas e regime tributário a partir dos lançamentos financeiros reais, além de exportar o parecer em PDF.

11. **Auditoria do Sistema (Exclusiva do Gestor)**
    - Registro automático de ações críticas (login, criação/edição de registros, emissão/cancelamento de NFs, aprovação de férias, revisão de documentos, geração de convites e alteração de perfil), com filtros e exportação CSV.

### Aplicativo Móvel (Expo / React Native)
- Aplicativo complementar conectado à mesma API REST do ContaFácil, oferecendo login por perfil e acompanhamento de **Dashboard**, **Empresas**, **Funcionários**, **Notas Fiscais** e **Perfil** para Contador e Cliente.

---

## 3. Integrações e Arquitetura Técnica

### Integrações ativas no sistema

1. **Consulta Pública de CNPJ — BrasilAPI**
   - **O que faz**: ao digitar um CNPJ no cadastro de empresas, o backend valida o algoritmo de dígitos verificadores (incluindo suporte ao novo padrão alfanumérico) e consulta a **BrasilAPI** (`https://brasilapi.com.br/docs`) para preencher automaticamente razão social, nome fantasia, endereço, telefone, e-mail e atividade/setor.
   - **Transparência**: a BrasilAPI atua como agregador público de dados cadastrais (não substitui consulta autenticada direta na Receita Federal).

2. **Armazenamento de Arquivos — Upload e Download Autenticado**
   - **O que faz**: o Portal de Documentos oferece upload seguro e download autenticado de PDFs, imagens (PNG/JPG), DOCX, XLSX e CSV de até 15 MB, com validação de acesso por empresa e controle de versões, além de geração de PDF para os documentos iniciais de demonstração.

3. **Banco de Dados Relacional — Entity Framework Core (SQL Server + PostgreSQL)**
   - Persistência estruturada em **12 tabelas** via **Entity Framework Core 8** (`ContaFacilDbContext`): usuários, empresas, funcionários, férias, notas fiscais, financeiro, obrigações fiscais, honorários, convites, documentos, mensagens e logs de auditoria.
   - **Suporte duplo de provedor**: configurado com **SQL Server** (`Microsoft.EntityFrameworkCore.SqlServer`) para execução local no Visual Studio / SQL Server (`EnsureCreated()` automático) e **PostgreSQL** (`Npgsql.EntityFrameworkCore.PostgreSQL`) quando executado em ambiente de nuvem via `DATABASE_URL`.

4. **API REST em ASP.NET Core 8 + JWT Authentication + Swagger / OpenAPI**
   - Arquitetura em camadas (`TCC.Contabilidade.Domain`, `TCC.Contabilidade.Application`, `TCC.Contabilidade.Infrastructure` e `TCC.Contabilidade.API`) servindo tanto a aplicação Web quanto o aplicativo móvel.
   - Autenticação via **JWT Bearer (`Microsoft.AspNetCore.Authentication.JwtBearer`)** com controle de acesso por perfil (Gestor, Contador e Cliente) e isolamento de dados por empresa.
   - Documentação interativa **Swagger / OpenAPI (`Swashbuckle.AspNetCore`)** disponível em `/api/swagger` com suporte a autenticação Bearer.

5. **Exportação de Relatórios (PDF e CSV)**
   - Geração de relatórios estruturados em **CSV** (planilhas) e **PDF** (Agenda Fiscal, Portal de Documentos, Demonstrativo Financeiro / DRE e Simulação de IR).

### Escopo e fronteiras fiscais (importante para a banca)
- O ContaFácil **organiza, calcula, controla prazos e centraliza a comunicação e os documentos** entre escritório e cliente.
- O sistema **não realiza transmissão fiscal oficial direta** para sistemas governamentais (como SEFAZ para NF-e, prefeituras para NFS-e, e-CAC / Receita Federal ou eSocial), pois essas operações exigem credenciamento oficial e certificado digital (e-CNPJ A1/A3) de cada empresa. A arquitetura, porém, já está preparada para receber conectores fiscais especializados em evoluções futuras.

---

## 4. Resumo da Stack Tecnológica

- **Backend (API REST)**: **.NET 8 / ASP.NET Core** (Clean Architecture em 4 camadas: `Domain`, `Application`, `Infrastructure`, `API`).
- **ORM e Banco de Dados**: **Entity Framework Core 8** com **SQL Server** (`Microsoft.EntityFrameworkCore.SqlServer`) pronto para execução local e **PostgreSQL** (`Npgsql.EntityFrameworkCore.PostgreSQL`) para execução em nuvem.
- **Autenticação e Segurança**: **JWT Authentication** (`Microsoft.AspNetCore.Authentication.JwtBearer`) + controle de acesso por perfil (RBAC) e trilha de auditoria.
- **Documentação da API**: **Swagger / OpenAPI** (`Swashbuckle.AspNetCore`) em `/api/swagger`.
- **Versionamento**: **Git / GitHub** (`https://github.com/zzRonald/tcc-contafacil`).
- **Frontend Web**: React 19, TypeScript, Vite, Tailwind CSS, shadcn/ui (Radix), Recharts, TanStack Query, Wouter.
- **Aplicativo Móvel**: Expo (React Native) + Expo Router.

---

## 5. Como executar o backend .NET 8 localmente com SQL Server

1. Abra a solução em `artifacts/dotnet-api/` no Visual Studio ou VS Code.
2. Configure a string de conexão do seu SQL Server em `artifacts/dotnet-api/src/TCC.Contabilidade.API/appsettings.json` (`ConnectionStrings:DefaultConnection`) e defina `"Database": { "Provider": "SqlServer" }`.
3. Execute o projeto `TCC.Contabilidade.API` (`dotnet run`). O Entity Framework Core criará o schema automaticamente e o Swagger estará disponível em `/api/swagger`.
