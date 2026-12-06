/**
 * ContaFácil — Seed enxuto e atualizado para apresentação do TCC
 * 4 usuários essenciais, 2 empresas de referência e dados recentes (até 10/12/2026)
 * com valores realistas de pequenas/médias empresas brasileiras.
 *
 * Run: pnpm --filter @workspace/scripts run seed
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import pg from "pg";
import * as schema from "@workspace/db/schema";
import { createHash } from "crypto";

const { Pool } = pg;

function hashPassword(p: string) {
  return createHash("sha256").update(p + "contafacil_salt").digest("hex");
}

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL not set");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool, { schema });

function d(y: number, m: number, day: number) {
  return `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function dt(y: number, m: number, day: number, hour = 10, min = 0) {
  return new Date(Date.UTC(y, m - 1, day, hour + 3, min));
}

async function seed() {
  console.log("🌱 Limpando banco de dados (TRUNCATE + RESTART IDENTITY)...");

  await pool.query(`
    TRUNCATE TABLE
      company_messages, documents, audit_logs, invites, vacations,
      invoices, financials, employees, companies, users, obligations, fees
    RESTART IDENTITY CASCADE
  `);

  console.log("👤 Criando 4 usuários essenciais...");
  const pass = hashPassword("123");

  const users = await db.insert(schema.usersTable).values([
    {
      name: "Carlos Mendes",
      username: "admin",
      passwordHash: pass,
      role: "admin",
      email: "carlos.mendes@contafacil.com.br",
    },
    {
      name: "Maria Silva",
      username: "contador",
      passwordHash: pass,
      role: "accountant",
      email: "maria.silva@contafacil.com.br",
    },
    {
      name: "Rafael Moreira",
      username: "cliente",
      passwordHash: pass,
      role: "client",
      email: "rafael@techinnovations.com.br",
    },
    {
      name: "Beatriz Alves",
      username: "cliente2",
      passwordHash: pass,
      role: "client",
      email: "beatriz@horizonteconstrucoes.com.br",
    },
  ]).returning();

  const [admin, acc, cli1, cli2] = users;

  console.log("🏢 Criando 2 empresas de referência...");
  const companies = await db.insert(schema.companiesTable).values([
    {
      name: "Tech Innovations Ltda",
      cnpj: "12.345.678/0001-95",
      sector: "Tecnologia",
      taxRegime: "simples_nacional",
      email: "contato@techinnovations.com.br",
      phone: "(11) 3456-7890",
      address: "Av. Paulista, 1000 — São Paulo, SP",
      accountantId: acc.id,
      clientUserId: cli1.id,
      status: "active",
    },
    {
      name: "Construções Horizonte Ltda",
      cnpj: "98.765.432/0001-88",
      sector: "Construção Civil",
      taxRegime: "lucro_presumido",
      email: "contato@horizonteconstrucoes.com.br",
      phone: "(21) 2345-6789",
      address: "Rua das Obras, 500 — Rio de Janeiro, RJ",
      accountantId: acc.id,
      clientUserId: cli2.id,
      status: "active",
    },
  ]).returning();

  const [tech, horizonte] = companies;

  // Vincular companyId nos usuários clientes
  await db.update(schema.usersTable).set({ companyId: tech.id }).where(eq(schema.usersTable.id, cli1.id));
  await db.update(schema.usersTable).set({ companyId: horizonte.id }).where(eq(schema.usersTable.id, cli2.id));

  console.log("👥 Criando funcionários (4 por empresa)...");
  const employees = await db.insert(schema.employeesTable).values([
    // Tech Innovations Ltda
    {
      companyId: tech.id,
      name: "Lucas Oliveira",
      cpf: "31245678901",
      position: "Desenvolvedor Full Stack",
      department: "Engenharia",
      salary: "6200.00",
      startDate: d(2024, 3, 10),
      status: "active",
    },
    {
      companyId: tech.id,
      name: "Juliana Santos",
      cpf: "42356789012",
      position: "Designer de Produto",
      department: "Produto",
      salary: "4800.00",
      startDate: d(2024, 8, 1),
      status: "active",
    },
    {
      companyId: tech.id,
      name: "Pedro Henrique Costa",
      cpf: "53467890123",
      position: "Analista de Suporte",
      department: "Operações",
      salary: "3400.00",
      startDate: d(2025, 2, 15),
      status: "vacation",
    },
    {
      companyId: tech.id,
      name: "Mariana Rocha",
      cpf: "64578901234",
      position: "Assistente Administrativo",
      department: "Administrativo",
      salary: "2900.00",
      startDate: d(2025, 6, 2),
      status: "active",
    },
    // Construções Horizonte Ltda
    {
      companyId: horizonte.id,
      name: "Roberto Almeida",
      cpf: "75689012345",
      position: "Engenheiro Civil",
      department: "Obras",
      salary: "6800.00",
      startDate: d(2023, 11, 6),
      status: "active",
    },
    {
      companyId: horizonte.id,
      name: "Marcos Vinícius Lima",
      cpf: "86790123456",
      position: "Mestre de Obras",
      department: "Obras",
      salary: "4500.00",
      startDate: d(2024, 4, 15),
      status: "active",
    },
    {
      companyId: horizonte.id,
      name: "Carla Pereira",
      cpf: "97801234567",
      position: "Técnica em Segurança",
      department: "Qualidade",
      salary: "3800.00",
      startDate: d(2025, 1, 13),
      status: "active",
    },
    {
      companyId: horizonte.id,
      name: "Diego Ferreira",
      cpf: "18912345678",
      position: "Auxiliar de Compras",
      department: "Suprimentos",
      salary: "2950.00",
      startDate: d(2025, 7, 7),
      status: "active",
    },
  ]).returning();

  const [empLucas, empJuliana, empPedro, , empRoberto, empMarcos] = employees;

  console.log("💰 Criando histórico financeiro recente (Jul–Dez/2026)...");
  await db.insert(schema.financialsTable).values([
    // Tech Innovations Ltda (Simples Nacional ~6% a 7,5%)
    { companyId: tech.id, month: 7,  year: 2026, revenue: "29400.00", expenses: "18200.00", taxes: "1911.00", profit: "9289.00",  notes: "Fechamento julho/2026" },
    { companyId: tech.id, month: 8,  year: 2026, revenue: "31200.00", expenses: "18900.00", taxes: "2028.00", profit: "10272.00", notes: "Fechamento agosto/2026" },
    { companyId: tech.id, month: 9,  year: 2026, revenue: "30600.00", expenses: "18650.00", taxes: "1989.00", profit: "9961.00",  notes: "Fechamento setembro/2026" },
    { companyId: tech.id, month: 10, year: 2026, revenue: "32800.00", expenses: "19400.00", taxes: "2132.00", profit: "11268.00", notes: "Fechamento outubro/2026" },
    { companyId: tech.id, month: 11, year: 2026, revenue: "34500.00", expenses: "20100.00", taxes: "2242.50", profit: "12157.50", notes: "Fechamento novembro/2026" },
    { companyId: tech.id, month: 12, year: 2026, revenue: "14800.00", expenses: "8900.00",  taxes: "962.00",  profit: "4938.00",  notes: "Parcial até 10/12/2026" },

    // Construções Horizonte Ltda (Lucro Presumido ~11,33%)
    { companyId: horizonte.id, month: 7,  year: 2026, revenue: "41800.00", expenses: "28400.00", taxes: "4735.94", profit: "8664.06",  notes: "Fechamento julho/2026" },
    { companyId: horizonte.id, month: 8,  year: 2026, revenue: "44200.00", expenses: "29800.00", taxes: "5007.86", profit: "9392.14",  notes: "Fechamento agosto/2026" },
    { companyId: horizonte.id, month: 9,  year: 2026, revenue: "43500.00", expenses: "29300.00", taxes: "4928.55", profit: "9271.45",  notes: "Fechamento setembro/2026" },
    { companyId: horizonte.id, month: 10, year: 2026, revenue: "46900.00", expenses: "31200.00", taxes: "5313.77", profit: "10386.23", notes: "Fechamento outubro/2026" },
    { companyId: horizonte.id, month: 11, year: 2026, revenue: "49200.00", expenses: "32600.00", taxes: "5574.36", profit: "11025.64", notes: "Fechamento novembro/2026" },
    { companyId: horizonte.id, month: 12, year: 2026, revenue: "21600.00", expenses: "14100.00", taxes: "2447.28", profit: "5052.72",  notes: "Parcial até 10/12/2026" },
  ]);

  console.log("🧾 Criando notas fiscais recentes (Out–Dez/2026)...");
  await db.insert(schema.invoicesTable).values([
    // Tech Innovations Ltda
    { companyId: tech.id, number: "NF-2026-101", description: "Desenvolvimento de módulo web", value: "9800.00", type: "servico", date: d(2026, 10, 8), recipient: "Clínica Vida Plena", status: "emitida" },
    { companyId: tech.id, number: "NF-2026-102", description: "Manutenção e suporte mensal", value: "6400.00", type: "servico", date: d(2026, 10, 22), recipient: "Distribuidora Alfa Ltda", status: "emitida" },
    { companyId: tech.id, number: "NF-2026-103", description: "Licenças de nuvem e servidores", value: "2350.00", type: "entrada", date: d(2026, 11, 4), recipient: "CloudBR Serviços", status: "emitida" },
    { companyId: tech.id, number: "NF-2026-104", description: "Consultoria de integração de sistemas", value: "11500.00", type: "servico", date: d(2026, 11, 14), recipient: "Grupo Mercantil Sul", status: "emitida" },
    { companyId: tech.id, number: "NF-2026-105", description: "Suporte mensal de aplicativo", value: "7200.00", type: "servico", date: d(2026, 11, 25), recipient: "Rede Bem-Estar", status: "emitida" },
    { companyId: tech.id, number: "NF-2026-106", description: "Implementação de painel financeiro", value: "8400.00", type: "servico", date: d(2026, 12, 3), recipient: "Studio Criativo SP", status: "emitida" },
    { companyId: tech.id, number: "NF-2026-107", description: "Manutenção preventiva de sistemas", value: "6400.00", type: "servico", date: d(2026, 12, 9), recipient: "Distribuidora Alfa Ltda", status: "emitida" },

    // Construções Horizonte Ltda
    { companyId: horizonte.id, number: "NF-2026-201", description: "Reforma comercial — etapa 1", value: "14500.00", type: "servico", date: d(2026, 10, 12), recipient: "Condomínio Praia Azul", status: "emitida" },
    { companyId: horizonte.id, number: "NF-2026-202", description: "Compra de materiais hidráulicos", value: "6800.00", type: "entrada", date: d(2026, 10, 24), recipient: "Casa Forte Materiais", status: "emitida" },
    { companyId: horizonte.id, number: "NF-2026-203", description: "Adequação elétrica e iluminação", value: "12800.00", type: "servico", date: d(2026, 11, 10), recipient: "Centro Médico Barra", status: "emitida" },
    { companyId: horizonte.id, number: "NF-2026-204", description: "Acabamento e pintura predial", value: "15200.00", type: "servico", date: d(2026, 11, 21), recipient: "Edifício Atlântico", status: "emitida" },
    { companyId: horizonte.id, number: "NF-2026-205", description: "Insumos e ferragens de obra", value: "5400.00", type: "entrada", date: d(2026, 12, 2), recipient: "Distribuidora Constrular", status: "emitida" },
    { companyId: horizonte.id, number: "NF-2026-206", description: "Reforma de recepção — parcela 1", value: "11900.00", type: "servico", date: d(2026, 12, 5), recipient: "Clínica Carioca", status: "emitida" },
    { companyId: horizonte.id, number: "NF-2026-207", description: "Laudo técnico e vistoria estrutural", value: "9700.00", type: "servico", date: d(2026, 12, 10), recipient: "Condomínio Praia Azul", status: "emitida" },
  ]);

  console.log("🏖️ Criando registros de férias...");
  await db.insert(schema.vacationsTable).values([
    {
      companyId: tech.id,
      employeeId: empPedro.id,
      employeeName: empPedro.name,
      startDate: d(2026, 12, 1),
      endDate: d(2026, 12, 15),
      status: "approved",
      notes: "Férias programadas de dezembro",
    },
    {
      companyId: tech.id,
      employeeId: empJuliana.id,
      employeeName: empJuliana.name,
      startDate: d(2027, 1, 11),
      endDate: d(2027, 1, 25),
      status: "scheduled",
      notes: "Aguardando confirmação final do gestor",
    },
    {
      companyId: tech.id,
      employeeId: empLucas.id,
      employeeName: empLucas.name,
      startDate: d(2026, 9, 14),
      endDate: d(2026, 9, 28),
      status: "completed",
      notes: "Período aquisitivo 2025/2026",
    },
    {
      companyId: horizonte.id,
      employeeId: empRoberto.id,
      employeeName: empRoberto.name,
      startDate: d(2027, 1, 4),
      endDate: d(2027, 1, 18),
      status: "scheduled",
      notes: "Recesso pós-entrega de obra",
    },
    {
      companyId: horizonte.id,
      employeeId: empMarcos.id,
      employeeName: empMarcos.name,
      startDate: d(2026, 10, 5),
      endDate: d(2026, 10, 19),
      status: "completed",
      notes: "Férias concluídas",
    },
  ]);

  console.log("📅 Criando obrigações fiscais recentes...");
  await db.insert(schema.obligationsTable).values([
    // Tech Innovations Ltda
    { companyId: tech.id, name: "PGDAS-D Novembro/2026", type: "declaracao", dueDate: d(2026, 12, 20), referenceMonth: 11, referenceYear: 2026, status: "pending", notes: "Apuração mensal do Simples Nacional" },
    { companyId: tech.id, name: "FGTS Digital — Novembro/2026", type: "pagamento", dueDate: d(2026, 12, 15), referenceMonth: 11, referenceYear: 2026, status: "pending", notes: "Guia gerada para conferência" },
    { companyId: tech.id, name: "eSocial Folha — Novembro/2026", type: "entrega", dueDate: d(2026, 12, 14), referenceMonth: 11, referenceYear: 2026, status: "pending", notes: "Fechamento da folha mensal" },
    { companyId: tech.id, name: "DAS — Outubro/2026", type: "pagamento", dueDate: d(2026, 11, 20), referenceMonth: 10, referenceYear: 2026, status: "submitted", notes: "Quitado no prazo" },
    { companyId: tech.id, name: "DCTFWeb — Outubro/2026", type: "declaracao", dueDate: d(2026, 11, 15), referenceMonth: 10, referenceYear: 2026, status: "submitted", notes: "Transmitida com recibo" },

    // Construções Horizonte Ltda
    { companyId: horizonte.id, name: "EFD-Contribuições — Outubro/2026", type: "entrega", dueDate: d(2026, 12, 14), referenceMonth: 10, referenceYear: 2026, status: "pending", notes: "Conferência de PIS/COFINS" },
    { companyId: horizonte.id, name: "DCTFWeb — Novembro/2026", type: "declaracao", dueDate: d(2026, 12, 15), referenceMonth: 11, referenceYear: 2026, status: "pending", notes: "Aguardando fechamento final da folha" },
    { companyId: horizonte.id, name: "ISS Serviços — Novembro/2026", type: "pagamento", dueDate: d(2026, 12, 10), referenceMonth: 11, referenceYear: 2026, status: "submitted", notes: "Guia conferida e entregue" },
    { companyId: horizonte.id, name: "DARF PIS/COFINS — Outubro/2026", type: "pagamento", dueDate: d(2026, 11, 25), referenceMonth: 10, referenceYear: 2026, status: "submitted", notes: "Pago pelo cliente" },
    { companyId: horizonte.id, name: "REINF — Retenções Novembro/2026", type: "declaracao", dueDate: d(2026, 12, 8), referenceMonth: 11, referenceYear: 2026, status: "late", notes: "Pendente nota de prestador terceirizado" },
  ]);

  console.log("💵 Criando honorários (Jul–Dez/2026)...");
  await db.insert(schema.feesTable).values([
    // Tech Innovations Ltda — R$ 850,00/mês
    { companyId: tech.id, month: 7,  year: 2026, amount: "850.00", status: "paid",    paidAt: d(2026, 7, 10),  notes: "Mensalidade contábil" },
    { companyId: tech.id, month: 8,  year: 2026, amount: "850.00", status: "paid",    paidAt: d(2026, 8, 10),  notes: "Mensalidade contábil" },
    { companyId: tech.id, month: 9,  year: 2026, amount: "850.00", status: "paid",    paidAt: d(2026, 9, 10),  notes: "Mensalidade contábil" },
    { companyId: tech.id, month: 10, year: 2026, amount: "850.00", status: "paid",    paidAt: d(2026, 10, 9),  notes: "Mensalidade contábil" },
    { companyId: tech.id, month: 11, year: 2026, amount: "850.00", status: "paid",    paidAt: d(2026, 11, 10), notes: "Mensalidade contábil" },
    { companyId: tech.id, month: 12, year: 2026, amount: "850.00", status: "pending", paidAt: null,            notes: "Vencimento 15/12/2026" },

    // Construções Horizonte Ltda — R$ 1.150,00/mês
    { companyId: horizonte.id, month: 7,  year: 2026, amount: "1150.00", status: "paid",    paidAt: d(2026, 7, 10),  notes: "Mensalidade contábil + DP" },
    { companyId: horizonte.id, month: 8,  year: 2026, amount: "1150.00", status: "paid",    paidAt: d(2026, 8, 11),  notes: "Mensalidade contábil + DP" },
    { companyId: horizonte.id, month: 9,  year: 2026, amount: "1150.00", status: "paid",    paidAt: d(2026, 9, 10),  notes: "Mensalidade contábil + DP" },
    { companyId: horizonte.id, month: 10, year: 2026, amount: "1150.00", status: "paid",    paidAt: d(2026, 10, 12), notes: "Mensalidade contábil + DP" },
    { companyId: horizonte.id, month: 11, year: 2026, amount: "1150.00", status: "overdue", paidAt: null,            notes: "Aguardando confirmação de pagamento" },
    { companyId: horizonte.id, month: 12, year: 2026, amount: "1150.00", status: "pending", paidAt: null,            notes: "Vencimento 15/12/2026" },
  ]);

  console.log("✉️ Criando convites (2 utilizados + 1 disponível para demonstração)...");
  await db.insert(schema.invitesTable).values([
    {
      code: "TECH01",
      companyId: tech.id,
      accountantId: acc.id,
      used: true,
      usedBy: cli1.id,
      expiresAt: dt(2026, 12, 31),
    },
    {
      code: "HORIZ2",
      companyId: horizonte.id,
      accountantId: acc.id,
      used: true,
      usedBy: cli2.id,
      expiresAt: dt(2026, 12, 31),
    },
    {
      code: "TCC26A",
      companyId: tech.id,
      accountantId: acc.id,
      used: false,
      usedBy: null,
      expiresAt: dt(2027, 1, 31),
    },
  ]);

  console.log("📁 Criando documentos de exemplo no portal...");
  await db.insert(schema.documentsTable).values([
    {
      companyId: tech.id,
      title: "Extrato Bancário — Novembro/2026",
      category: "financeiro",
      referencePeriod: "11/2026",
      description: "Extrato consolidado da conta PJ para conciliação mensal.",
      fileName: "extrato-bancario-nov-2026.pdf",
      objectPath: "seed:tech-extrato-nov-2026",
      contentType: "application/pdf",
      size: 148200,
      version: 1,
      status: "pending_review",
      uploadedById: cli1.id,
      createdAt: dt(2026, 12, 8, 10, 45),
    },
    {
      companyId: tech.id,
      title: "Guia DAS Outubro/2026 — Comprovante",
      category: "fiscal",
      referencePeriod: "10/2026",
      description: "Guia do Simples Nacional quitada no prazo.",
      fileName: "das-outubro-2026-pago.pdf",
      objectPath: "seed:tech-das-out-2026",
      contentType: "application/pdf",
      size: 94500,
      version: 1,
      status: "approved",
      reviewNote: "Comprovante conferido e arquivado na competência 10/2026.",
      uploadedById: cli1.id,
      reviewedById: acc.id,
      reviewedAt: dt(2026, 11, 21, 14, 10),
      createdAt: dt(2026, 11, 20, 16, 30),
    },
    {
      companyId: horizonte.id,
      title: "NF Prestador de Pintura — Novembro/2026",
      category: "fiscal",
      referencePeriod: "11/2026",
      description: "Nota fiscal de serviço terceirizado para apuração da REINF.",
      fileName: "nf-prestador-pintura-nov-2026.pdf",
      objectPath: "seed:horizonte-nf-pintura-nov-2026",
      contentType: "application/pdf",
      size: 215400,
      version: 1,
      status: "needs_changes",
      reviewNote: "Falta a página 2 com o detalhamento da retenção de INSS. Envie a versão completa.",
      uploadedById: cli2.id,
      reviewedById: acc.id,
      reviewedAt: dt(2026, 12, 9, 14, 15),
      createdAt: dt(2026, 12, 9, 11, 20),
    },
    {
      companyId: horizonte.id,
      title: "Folha de Pagamento — Novembro/2026",
      category: "trabalhista",
      referencePeriod: "11/2026",
      description: "Resumo da folha mensal e encargos trabalhistas conferidos.",
      fileName: "folha-pagamento-nov-2026.pdf",
      objectPath: "seed:horizonte-folha-nov-2026",
      contentType: "application/pdf",
      size: 182900,
      version: 1,
      status: "approved",
      reviewNote: "Folha aprovada para fechamento do eSocial.",
      uploadedById: acc.id,
      reviewedById: acc.id,
      reviewedAt: dt(2026, 12, 4, 16, 0),
      createdAt: dt(2026, 12, 4, 15, 30),
    },
  ]);

  console.log("💬 Criando mensagens iniciais no portal de documentos...");
  await db.insert(schema.messagesTable).values([
    {
      companyId: tech.id,
      senderId: cli1.id,
      senderName: cli1.name,
      senderRole: "client",
      body: "Olá Maria! Já fechamos as notas da primeira quinzena de dezembro. Precisa do extrato bancário de novembro?",
      createdAt: dt(2026, 12, 8, 9, 40),
    },
    {
      companyId: tech.id,
      senderId: acc.id,
      senderName: acc.name,
      senderRole: "accountant",
      body: "Bom dia, Rafael! Sim, pode enviar o extrato em PDF aqui pela aba de Documentos que eu já finalizo o PGDAS-D.",
      createdAt: dt(2026, 12, 8, 10, 15),
    },
    {
      companyId: horizonte.id,
      senderId: acc.id,
      senderName: acc.name,
      senderRole: "accountant",
      body: "Oi Beatriz, estamos fechando a REINF de novembro. Consegue subir a nota do prestador de pintura quando tiver em mãos?",
      createdAt: dt(2026, 12, 9, 14, 20),
    },
    {
      companyId: horizonte.id,
      senderId: cli2.id,
      senderName: cli2.name,
      senderRole: "client",
      body: "Perfeito, Maria! O financeiro recebeu hoje cedo, vou anexar aqui no portal ainda hoje.",
      createdAt: dt(2026, 12, 9, 15, 5),
    },
  ]);

  console.log("🛡️ Criando eventos recentes de auditoria...");
  await db.insert(schema.auditLogsTable).values([
    { userId: admin.id, username: admin.username, role: admin.role, action: "login", entity: "user", entityId: admin.id, entityName: admin.name, createdAt: dt(2026, 12, 10, 8, 30) },
    { userId: acc.id, username: acc.username, role: acc.role, action: "emit", entity: "invoice", entityId: 14, entityName: "NF-2026-207 — Construções Horizonte Ltda", createdAt: dt(2026, 12, 10, 9, 15) },
    { userId: acc.id, username: acc.username, role: acc.role, action: "emit", entity: "invoice", entityId: 7, entityName: "NF-2026-107 — Tech Innovations Ltda", createdAt: dt(2026, 12, 9, 16, 40) },
    { userId: cli2.id, username: cli2.username, role: cli2.role, action: "login", entity: "user", entityId: cli2.id, entityName: cli2.name, createdAt: dt(2026, 12, 9, 15, 0) },
    { userId: cli1.id, username: cli1.username, role: cli1.role, action: "login", entity: "user", entityId: cli1.id, entityName: cli1.name, createdAt: dt(2026, 12, 8, 9, 35) },
    { userId: acc.id, username: acc.username, role: acc.role, action: "update", entity: "financial", entityId: 6, entityName: "Financeiro Dez/2026 — Tech Innovations Ltda", createdAt: dt(2026, 12, 8, 11, 20) },
    { userId: acc.id, username: acc.username, role: acc.role, action: "update", entity: "financial", entityId: 12, entityName: "Financeiro Dez/2026 — Construções Horizonte Ltda", createdAt: dt(2026, 12, 7, 17, 10) },
    { userId: acc.id, username: acc.username, role: acc.role, action: "approve", entity: "vacation", entityId: 1, entityName: "Férias — Pedro Henrique Costa", createdAt: dt(2026, 12, 1, 10, 0) },
    { userId: acc.id, username: acc.username, role: acc.role, action: "generate_invite", entity: "invite", entityId: 3, entityName: "Convite TCC26A — Tech Innovations Ltda", createdAt: dt(2026, 12, 1, 9, 15) },
  ]);

  console.log("✅ Seed concluído com sucesso!");
  console.log("   • 4 usuários (admin, contador, cliente, cliente2 — senha: 123)");
  console.log("   • 2 empresas (Tech Innovations Ltda e Construções Horizonte Ltda)");
  console.log("   • 8 funcionários, 12 períodos financeiros (Jul–Dez/2026), 14 notas fiscais, 5 férias, 10 obrigações, 12 honorários, 3 convites, 4 mensagens e 9 logs de auditoria.");
}

seed()
  .catch((err) => {
    console.error("❌ Erro no seed:", err);
    process.exit(1);
  })
  .finally(() => pool.end());
