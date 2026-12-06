using TCC.Contabilidade.Application.ContaFacil.DTOs;
using TCC.Contabilidade.Application.ContaFacil.Interfaces;
using TCC.Contabilidade.Domain.Entities.ContaFacil;
using TCC.Contabilidade.Domain.Exceptions;
using TCC.Contabilidade.Domain.Interfaces.ContaFacil;
using TCC.Contabilidade.Domain.ValueObjects;

namespace TCC.Contabilidade.Application.ContaFacil.Services;

internal static class CfSerializers
{
    public static object Company(CfCompany c) => new
    {
        id = c.Id, name = c.Name, cnpj = c.Cnpj, address = c.Address, phone = c.Phone,
        email = c.Email, accountantId = c.AccountantId, clientUserId = c.ClientUserId,
        sector = c.Sector, taxRegime = c.TaxRegime, status = c.Status,
        createdAt = c.CreatedAt.ToString("O"), updatedAt = c.UpdatedAt.ToString("O"),
    };

    public static object Employee(CfEmployee e) => new
    {
        id = e.Id, companyId = e.CompanyId, name = e.Name, position = e.Position,
        department = e.Department, salary = (double)e.Salary, startDate = e.StartDate,
        endDate = e.EndDate, status = e.Status, cpf = e.Cpf, email = e.Email, phone = e.Phone,
        createdAt = e.CreatedAt.ToString("O"), updatedAt = e.UpdatedAt.ToString("O"),
    };

    public static object Vacation(CfVacation v) => new
    {
        id = v.Id, companyId = v.CompanyId, employeeId = v.EmployeeId, employeeName = v.EmployeeName,
        startDate = v.StartDate, endDate = v.EndDate, status = v.Status, notes = v.Notes,
        createdAt = v.CreatedAt.ToString("O"), updatedAt = v.UpdatedAt.ToString("O"),
    };

    public static object Invoice(CfInvoice i) => new
    {
        id = i.Id, companyId = i.CompanyId, number = i.Number, description = i.Description,
        value = (double)i.Value, date = i.Date, type = i.Type, status = i.Status,
        recipient = i.Recipient, notes = i.Notes,
        createdAt = i.CreatedAt.ToString("O"), updatedAt = i.UpdatedAt.ToString("O"),
    };

    public static object Financial(CfFinancial f) => new
    {
        id = f.Id, companyId = f.CompanyId, month = f.Month, year = f.Year,
        revenue = (double)f.Revenue, expenses = (double)f.Expenses,
        profit = (double)f.Profit, taxes = (double)f.Taxes, notes = f.Notes,
        createdAt = f.CreatedAt.ToString("O"), updatedAt = f.UpdatedAt.ToString("O"),
    };
}

public sealed class CfDashboardAppService : ICfDashboardAppService
{
    private readonly ICfUserRepository _users;
    private readonly ICfCompanyRepository _companies;
    private readonly ICfEmployeeRepository _employees;
    private readonly ICfFinancialRepository _financials;
    private readonly ICfInvoiceRepository _invoices;
    private readonly ICfVacationRepository _vacations;

    public CfDashboardAppService(
        ICfUserRepository users,
        ICfCompanyRepository companies,
        ICfEmployeeRepository employees,
        ICfFinancialRepository financials,
        ICfInvoiceRepository invoices,
        ICfVacationRepository vacations)
    {
        _users = users;
        _companies = companies;
        _employees = employees;
        _financials = financials;
        _invoices = invoices;
        _vacations = vacations;
    }

    public async Task<object> GetClientDashboardAsync(CurrentUserContext actor)
    {
        var companyId = actor.CompanyId;
        if (!companyId.HasValue)
        {
            var user = await _users.GetByIdAsync(actor.UserId, asNoTracking: true);
            companyId = user?.CompanyId;
        }
        if (!companyId.HasValue)
            throw new NotFoundDomainException("No company linked to this account");

        var company = await _companies.GetByIdAsync(companyId.Value, asNoTracking: true)
            ?? throw new NotFoundDomainException("Company not found");

        var employees = await _employees.ListByCompanyAsync(companyId.Value);
        var financials = await _financials.ListByCompanyAsync(companyId.Value);
        var currentMonthFinancial = financials.OrderByDescending(f => f.Year).ThenByDescending(f => f.Month).FirstOrDefault();

        int? refMonth = currentMonthFinancial?.Month;
        int? refYear = currentMonthFinancial?.Year;
        int? refIndex = refYear.HasValue && refMonth.HasValue ? refYear.Value * 12 + refMonth.Value : null;
        int? startIndex = refIndex.HasValue ? refIndex.Value - 5 : null;
        string? refKey = refYear.HasValue && refMonth.HasValue ? $"{refYear.Value}-{refMonth.Value:D2}" : null;

        var invoices = await _invoices.ListByCompanyAsync(companyId.Value);
        var recentInvoices = invoices
            .OrderByDescending(i => i.Date).ThenByDescending(i => i.Id)
            .Take(5)
            .Select(CfSerializers.Invoice)
            .ToList();
        var thisMonthInvoices = refKey == null ? 0 : invoices.Count(i => i.Date.StartsWith(refKey));

        var vacations = await _vacations.ListUpcomingByCompanyAsync(companyId.Value, 5);

        var history = financials
            .Where(f => !startIndex.HasValue || (f.Year * 12 + f.Month >= startIndex.Value && f.Year * 12 + f.Month <= refIndex!.Value))
            .OrderBy(f => f.Year).ThenBy(f => f.Month)
            .Select(CfSerializers.Financial)
            .ToList();

        return new
        {
            company = CfSerializers.Company(company),
            currentMonthFinancial = currentMonthFinancial == null ? null : new
            {
                revenue = (double)currentMonthFinancial.Revenue,
                expenses = (double)currentMonthFinancial.Expenses,
                profit = (double)currentMonthFinancial.Profit,
                taxes = (double)currentMonthFinancial.Taxes,
                month = currentMonthFinancial.Month,
                year = currentMonthFinancial.Year,
            },
            totalEmployees = employees.Count,
            activeEmployees = employees.Count(e => e.Status == "active"),
            recentInvoices,
            totalInvoicesThisMonth = thisMonthInvoices,
            upcomingVacations = vacations.Select(CfSerializers.Vacation),
            financialHistory = history,
        };
    }

    public async Task<object> GetAccountantDashboardAsync(CurrentUserContext actor)
    {
        var companies = actor.IsAdmin
            ? await _companies.ListAllAsync()
            : await _companies.ListByAccountantAsync(actor.UserId);

        var companyIds = companies.Select(c => c.Id).ToList();
        var allEmployees = await _employees.ListByCompaniesAsync(companyIds);
        var allFinancials = await _financials.ListByCompaniesAsync(companyIds);
        var allInvoices = await _invoices.ListByCompaniesAsync(companyIds);
        var allVacations = await _vacations.ListByCompaniesAsync(companyIds);

        var summaries = companies.Select(c =>
        {
            var lastFin = allFinancials
                .Where(f => f.CompanyId == c.Id)
                .OrderByDescending(f => f.Year).ThenByDescending(f => f.Month)
                .FirstOrDefault();
            return new
            {
                id = c.Id,
                name = c.Name,
                cnpj = c.Cnpj,
                sector = c.Sector,
                status = c.Status,
                employeeCount = allEmployees.Count(e => e.CompanyId == c.Id),
                lastMonthProfit = lastFin == null ? (double?)null : (double)lastFin.Profit,
                lastFinancialMonth = lastFin?.Month,
                lastFinancialYear = lastFin?.Year,
            };
        }).ToList();

        var latestPeriod = summaries
            .Where(s => s.lastFinancialYear.HasValue && s.lastFinancialMonth.HasValue)
            .OrderByDescending(s => s.lastFinancialYear).ThenByDescending(s => s.lastFinancialMonth)
            .FirstOrDefault();

        var refKey = latestPeriod == null ? null : $"{latestPeriod.lastFinancialYear}-{latestPeriod.lastFinancialMonth:D2}";
        var thisMonthInvoices = refKey == null ? 0 : allInvoices.Count(i => i.Date.StartsWith(refKey));

        var recentInvoices = allInvoices
            .OrderByDescending(i => i.Date).ThenByDescending(i => i.Id)
            .Take(5)
            .Select(CfSerializers.Invoice)
            .ToList();

        var pendingVacations = allVacations
            .Where(v => v.Status == "scheduled")
            .OrderBy(v => v.StartDate)
            .Take(10)
            .Select(CfSerializers.Vacation)
            .ToList();

        return new
        {
            totalCompanies = companies.Count,
            activeCompanies = companies.Count(c => c.Status == "active"),
            totalEmployeesManaged = summaries.Sum(s => s.employeeCount),
            totalInvoicesThisMonth = thisMonthInvoices,
            invoiceReferenceMonth = latestPeriod?.lastFinancialMonth,
            invoiceReferenceYear = latestPeriod?.lastFinancialYear,
            companies = summaries,
            pendingVacations,
            recentInvoices,
        };
    }
}

public sealed class CfCompanyAppService : ICfCompanyAppService
{
    private readonly ICfCompanyRepository _companies;
    private readonly IContaFacilUnitOfWork _uow;
    private readonly ICfAccessControlService _access;
    private readonly ICfAuditAppService _audit;

    public CfCompanyAppService(
        ICfCompanyRepository companies,
        IContaFacilUnitOfWork uow,
        ICfAccessControlService access,
        ICfAuditAppService audit)
    {
        _companies = companies;
        _uow = uow;
        _access = access;
        _audit = audit;
    }

    public async Task<List<object>> ListAsync(CurrentUserContext actor)
    {
        var ids = await _access.GetAccessibleCompanyIdsAsync(actor);
        var companies = await _companies.ListByIdsAsync(ids);
        return companies.Select(CfSerializers.Company).ToList();
    }

    public async Task<object> GetByIdAsync(CurrentUserContext actor, int id)
    {
        await _access.EnsureCompanyAccessAsync(actor, id);
        var company = await _companies.GetByIdAsync(id, asNoTracking: true)
            ?? throw new NotFoundDomainException("Empresa não encontrada.");
        return CfSerializers.Company(company);
    }

    public async Task<object> CreateAsync(CurrentUserContext actor, CfCompanyRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Name) || !CnpjValidator.IsValid(req.Cnpj))
            throw new BadRequestException("Informe nome e CNPJ válido.");

        var company = new CfCompany
        {
            Name = req.Name.Trim(),
            Cnpj = CnpjValidator.Normalize(req.Cnpj),
            Address = req.Address,
            Phone = req.Phone,
            Email = req.Email,
            AccountantId = req.AccountantId ?? (actor.IsAccountant ? actor.UserId : null),
            ClientUserId = req.ClientUserId,
            Sector = req.Sector,
            TaxRegime = req.TaxRegime,
            Status = string.IsNullOrWhiteSpace(req.Status) ? "active" : req.Status,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
        };
        await _companies.AddAsync(company);
        await _uow.SaveChangesAsync();

        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "create", "company", company.Id, company.Name,
            new { cnpj = company.Cnpj }, actor.IpAddress);

        return CfSerializers.Company(company);
    }

    public async Task<object> UpdateAsync(CurrentUserContext actor, int id, CfCompanyRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, id);
        var company = await _companies.GetByIdAsync(id)
            ?? throw new NotFoundDomainException("Empresa não encontrada.");

        if (!string.IsNullOrWhiteSpace(req.Name)) company.Name = req.Name.Trim();
        if (!string.IsNullOrWhiteSpace(req.Cnpj))
        {
            if (!CnpjValidator.IsValid(req.Cnpj))
                throw new BadRequestException("CNPJ inválido.");
            company.Cnpj = CnpjValidator.Normalize(req.Cnpj);
        }
        if (req.Address != null) company.Address = req.Address;
        if (req.Phone != null) company.Phone = req.Phone;
        if (req.Email != null) company.Email = req.Email;
        if (req.Sector != null) company.Sector = req.Sector;
        if (req.TaxRegime != null) company.TaxRegime = req.TaxRegime;
        if (req.Status != null) company.Status = req.Status;
        if (req.AccountantId.HasValue) company.AccountantId = req.AccountantId;
        if (req.ClientUserId.HasValue) company.ClientUserId = req.ClientUserId;
        company.UpdatedAt = DateTime.UtcNow;

        await _uow.SaveChangesAsync();
        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "update", "company", company.Id, company.Name,
            null, actor.IpAddress);

        return CfSerializers.Company(company);
    }

    public async Task DeleteAsync(CurrentUserContext actor, int id)
    {
        await _access.EnsureCompanyAccessAsync(actor, id);
        var company = await _companies.GetByIdAsync(id)
            ?? throw new NotFoundDomainException("Empresa não encontrada.");

        _companies.Remove(company);
        await _uow.SaveChangesAsync();
        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "delete", "company", id, company.Name,
            null, actor.IpAddress);
    }
}

public sealed class CfWorkforceAppService : ICfWorkforceAppService
{
    private readonly ICfEmployeeRepository _employees;
    private readonly ICfVacationRepository _vacations;
    private readonly IContaFacilUnitOfWork _uow;
    private readonly ICfAccessControlService _access;
    private readonly ICfAuditAppService _audit;

    public CfWorkforceAppService(
        ICfEmployeeRepository employees,
        ICfVacationRepository vacations,
        IContaFacilUnitOfWork uow,
        ICfAccessControlService access,
        ICfAuditAppService audit)
    {
        _employees = employees;
        _vacations = vacations;
        _uow = uow;
        _access = access;
        _audit = audit;
    }

    public async Task<List<object>> ListEmployeesAsync(CurrentUserContext actor, int companyId)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var items = await _employees.ListByCompanyAsync(companyId);
        return items.Select(CfSerializers.Employee).ToList();
    }

    public async Task<object> CreateEmployeeAsync(CurrentUserContext actor, int companyId, CfEmployeeRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var emp = new CfEmployee
        {
            CompanyId = companyId,
            Name = req.Name.Trim(),
            Position = req.Position.Trim(),
            Department = req.Department,
            Salary = req.Salary,
            StartDate = req.StartDate,
            EndDate = req.EndDate,
            Status = string.IsNullOrWhiteSpace(req.Status) ? "active" : req.Status,
            Cpf = req.Cpf,
            Email = req.Email,
            Phone = req.Phone,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
        };
        await _employees.AddAsync(emp);
        await _uow.SaveChangesAsync();
        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "create", "employee", emp.Id, emp.Name,
            new { companyId }, actor.IpAddress);
        return CfSerializers.Employee(emp);
    }

    public async Task<object> UpdateEmployeeAsync(CurrentUserContext actor, int companyId, int employeeId, CfEmployeeRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var emp = await _employees.GetByIdAsync(companyId, employeeId)
            ?? throw new NotFoundDomainException("Funcionário não encontrado.");

        if (!string.IsNullOrWhiteSpace(req.Name)) emp.Name = req.Name.Trim();
        if (!string.IsNullOrWhiteSpace(req.Position)) emp.Position = req.Position.Trim();
        if (req.Department != null) emp.Department = req.Department;
        if (req.Salary > 0) emp.Salary = req.Salary;
        if (!string.IsNullOrWhiteSpace(req.StartDate)) emp.StartDate = req.StartDate;
        if (req.EndDate != null) emp.EndDate = req.EndDate;
        if (!string.IsNullOrWhiteSpace(req.Status)) emp.Status = req.Status;
        if (req.Cpf != null) emp.Cpf = req.Cpf;
        if (req.Email != null) emp.Email = req.Email;
        if (req.Phone != null) emp.Phone = req.Phone;
        emp.UpdatedAt = DateTime.UtcNow;

        await _uow.SaveChangesAsync();
        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "update", "employee", emp.Id, emp.Name,
            new { companyId, status = emp.Status }, actor.IpAddress);
        return CfSerializers.Employee(emp);
    }

    public async Task DeleteEmployeeAsync(CurrentUserContext actor, int companyId, int employeeId)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var emp = await _employees.GetByIdAsync(companyId, employeeId)
            ?? throw new NotFoundDomainException("Funcionário não encontrado.");

        _employees.Remove(emp);
        await _uow.SaveChangesAsync();
        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "delete", "employee", employeeId, emp.Name,
            new { companyId }, actor.IpAddress);
    }

    public async Task<List<object>> ListVacationsAsync(CurrentUserContext actor, int companyId)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var items = await _vacations.ListByCompanyAsync(companyId);
        return items.Select(CfSerializers.Vacation).ToList();
    }

    public async Task<object> CreateVacationAsync(CurrentUserContext actor, int companyId, CfVacationRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var emp = await _employees.GetByIdAsync(companyId, req.EmployeeId, asNoTracking: true);
        var vac = new CfVacation
        {
            CompanyId = companyId,
            EmployeeId = req.EmployeeId,
            EmployeeName = req.EmployeeName ?? emp?.Name ?? "Funcionário",
            StartDate = req.StartDate,
            EndDate = req.EndDate,
            Status = string.IsNullOrWhiteSpace(req.Status) ? "scheduled" : req.Status,
            Notes = req.Notes,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
        };
        await _vacations.AddAsync(vac);
        await _uow.SaveChangesAsync();
        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "create", "vacation", vac.Id, vac.EmployeeName,
            new { companyId }, actor.IpAddress);
        return CfSerializers.Vacation(vac);
    }

    public async Task<object> UpdateVacationAsync(CurrentUserContext actor, int companyId, int vacationId, CfVacationRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var vac = await _vacations.GetByIdAsync(companyId, vacationId)
            ?? throw new NotFoundDomainException("Registro de férias não encontrado.");

        if (!string.IsNullOrWhiteSpace(req.StartDate)) vac.StartDate = req.StartDate;
        if (!string.IsNullOrWhiteSpace(req.EndDate)) vac.EndDate = req.EndDate;
        if (!string.IsNullOrWhiteSpace(req.Status)) vac.Status = req.Status;
        if (req.Notes != null) vac.Notes = req.Notes;
        vac.UpdatedAt = DateTime.UtcNow;

        await _uow.SaveChangesAsync();
        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "update", "vacation", vac.Id, vac.EmployeeName,
            new { companyId, status = vac.Status }, actor.IpAddress);
        return CfSerializers.Vacation(vac);
    }

    public async Task DeleteVacationAsync(CurrentUserContext actor, int companyId, int vacationId)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var vac = await _vacations.GetByIdAsync(companyId, vacationId)
            ?? throw new NotFoundDomainException("Registro de férias não encontrado.");
        _vacations.Remove(vac);
        await _uow.SaveChangesAsync();
    }
}

public sealed class CfAccountingAppService : ICfAccountingAppService
{
    private readonly ICfInvoiceRepository _invoices;
    private readonly ICfFinancialRepository _financials;
    private readonly IContaFacilUnitOfWork _uow;
    private readonly ICfAccessControlService _access;
    private readonly ICfAuditAppService _audit;

    public CfAccountingAppService(
        ICfInvoiceRepository invoices,
        ICfFinancialRepository financials,
        IContaFacilUnitOfWork uow,
        ICfAccessControlService access,
        ICfAuditAppService audit)
    {
        _invoices = invoices;
        _financials = financials;
        _uow = uow;
        _access = access;
        _audit = audit;
    }

    public async Task<List<object>> ListInvoicesAsync(CurrentUserContext actor, int companyId)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var items = await _invoices.ListByCompanyAsync(companyId);
        return items.Select(CfSerializers.Invoice).ToList();
    }

    public async Task<object> CreateInvoiceAsync(CurrentUserContext actor, int companyId, CfInvoiceRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var inv = new CfInvoice
        {
            CompanyId = companyId,
            Number = (req.Number ?? "").Trim(),
            Description = (req.Description ?? "").Trim(),
            Value = req.Value ?? 0,
            Date = req.Date ?? DateTime.UtcNow.ToString("yyyy-MM-dd"),
            Type = string.IsNullOrWhiteSpace(req.Type) ? "servico" : req.Type,
            Status = string.IsNullOrWhiteSpace(req.Status) ? "emitida" : req.Status,
            Recipient = req.Recipient,
            Notes = req.Notes,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
        };
        await _invoices.AddAsync(inv);
        await _uow.SaveChangesAsync();
        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "emit", "invoice", inv.Id, inv.Number,
            new { companyId, value = inv.Value }, actor.IpAddress);
        return CfSerializers.Invoice(inv);
    }

    public async Task<object> UpdateInvoiceAsync(CurrentUserContext actor, int companyId, int invoiceId, CfInvoiceRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var inv = await _invoices.GetByIdAsync(companyId, invoiceId)
            ?? throw new NotFoundDomainException("Nota fiscal não encontrada.");

        if (!string.IsNullOrWhiteSpace(req.Number)) inv.Number = req.Number.Trim();
        if (!string.IsNullOrWhiteSpace(req.Description)) inv.Description = req.Description.Trim();
        if (req.Value.HasValue) inv.Value = req.Value.Value;
        if (!string.IsNullOrWhiteSpace(req.Date)) inv.Date = req.Date;
        if (!string.IsNullOrWhiteSpace(req.Type)) inv.Type = req.Type;
        if (!string.IsNullOrWhiteSpace(req.Status)) inv.Status = req.Status;
        if (req.Recipient != null) inv.Recipient = req.Recipient;
        if (req.Notes != null) inv.Notes = req.Notes;
        inv.UpdatedAt = DateTime.UtcNow;

        await _uow.SaveChangesAsync();
        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "update", "invoice", inv.Id, inv.Number,
            new { companyId, status = inv.Status }, actor.IpAddress);
        return CfSerializers.Invoice(inv);
    }

    public async Task DeleteInvoiceAsync(CurrentUserContext actor, int companyId, int invoiceId)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var inv = await _invoices.GetByIdAsync(companyId, invoiceId)
            ?? throw new NotFoundDomainException("Nota fiscal não encontrada.");
        _invoices.Remove(inv);
        await _uow.SaveChangesAsync();
    }

    public async Task<List<object>> ListFinancialsAsync(CurrentUserContext actor, int companyId)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var items = await _financials.ListByCompanyAsync(companyId);
        return items.Select(CfSerializers.Financial).ToList();
    }

    public async Task<object> CreateFinancialAsync(CurrentUserContext actor, int companyId, CfFinancialRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var fin = new CfFinancial
        {
            CompanyId = companyId,
            Month = req.Month ?? DateTime.UtcNow.Month,
            Year = req.Year ?? DateTime.UtcNow.Year,
            Revenue = req.Revenue,
            Expenses = req.Expenses,
            Profit = req.Profit,
            Taxes = req.Taxes,
            Notes = req.Notes,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
        };
        await _financials.AddAsync(fin);
        await _uow.SaveChangesAsync();
        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "create", "financial", fin.Id,
            $"{fin.Month:D2}/{fin.Year}", new { companyId }, actor.IpAddress);
        return CfSerializers.Financial(fin);
    }

    public async Task<object> UpdateFinancialAsync(CurrentUserContext actor, int companyId, int financialId, CfFinancialRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var fin = await _financials.GetByIdAsync(companyId, financialId)
            ?? throw new NotFoundDomainException("Registro financeiro não encontrado.");

        fin.Revenue = req.Revenue;
        fin.Expenses = req.Expenses;
        fin.Profit = req.Profit;
        fin.Taxes = req.Taxes;
        if (req.Notes != null) fin.Notes = req.Notes;
        fin.UpdatedAt = DateTime.UtcNow;

        await _uow.SaveChangesAsync();
        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "update", "financial", fin.Id,
            $"{fin.Month:D2}/{fin.Year}", new { companyId }, actor.IpAddress);
        return CfSerializers.Financial(fin);
    }
}
