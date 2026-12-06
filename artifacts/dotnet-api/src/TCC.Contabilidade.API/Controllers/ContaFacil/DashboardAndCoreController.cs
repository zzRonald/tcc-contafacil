using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TCC.Contabilidade.Domain.Entities.ContaFacil;
using TCC.Contabilidade.Infrastructure.Data;
using TCC.Contabilidade.Infrastructure.Services;

namespace TCC.Contabilidade.API.Controllers.ContaFacil;

[ApiController]
[Route("api")]
[Authorize]
public class DashboardAndCoreController : CfControllerBase
{
    private readonly ContaFacilDbContext _db;
    private readonly ContaFacilAuditService _audit;

    public DashboardAndCoreController(ContaFacilDbContext db, ContaFacilAuditService audit)
    {
        _db = db;
        _audit = audit;
    }

    private static object SerializeCompany(CfCompany c) => new
    {
        id = c.Id, name = c.Name, cnpj = c.Cnpj, address = c.Address, phone = c.Phone,
        email = c.Email, accountantId = c.AccountantId, clientUserId = c.ClientUserId,
        sector = c.Sector, taxRegime = c.TaxRegime, status = c.Status,
        createdAt = c.CreatedAt.ToString("O"), updatedAt = c.UpdatedAt.ToString("O"),
    };

    private static object SerializeEmployee(CfEmployee e) => new
    {
        id = e.Id, companyId = e.CompanyId, name = e.Name, position = e.Position,
        department = e.Department, salary = (double)e.Salary, startDate = e.StartDate,
        endDate = e.EndDate, status = e.Status, cpf = e.Cpf, email = e.Email, phone = e.Phone,
        createdAt = e.CreatedAt.ToString("O"), updatedAt = e.UpdatedAt.ToString("O"),
    };

    private static object SerializeVacation(CfVacation v) => new
    {
        id = v.Id, companyId = v.CompanyId, employeeId = v.EmployeeId, employeeName = v.EmployeeName,
        startDate = v.StartDate, endDate = v.EndDate, status = v.Status, notes = v.Notes,
        createdAt = v.CreatedAt.ToString("O"), updatedAt = v.UpdatedAt.ToString("O"),
    };

    private static object SerializeInvoice(CfInvoice i) => new
    {
        id = i.Id, companyId = i.CompanyId, number = i.Number, description = i.Description,
        value = (double)i.Value, date = i.Date, type = i.Type, status = i.Status,
        recipient = i.Recipient, notes = i.Notes,
        createdAt = i.CreatedAt.ToString("O"), updatedAt = i.UpdatedAt.ToString("O"),
    };

    private static object SerializeFinancial(CfFinancial f) => new
    {
        id = f.Id, companyId = f.CompanyId, month = f.Month, year = f.Year,
        revenue = (double)f.Revenue, expenses = (double)f.Expenses,
        profit = (double)f.Profit, taxes = (double)f.Taxes, notes = f.Notes,
        createdAt = f.CreatedAt.ToString("O"), updatedAt = f.UpdatedAt.ToString("O"),
    };

    // ===================== DASHBOARDS =====================

    [HttpGet("dashboard/client")]
    [Authorize(Roles = "client,admin")]
    public async Task<IActionResult> ClientDashboard()
    {
        var companyId = CurrentCompanyId;
        if (!companyId.HasValue)
        {
            var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == CurrentUserId);
            companyId = user?.CompanyId;
        }
        if (!companyId.HasValue)
            return NotFound(new { error = "No company linked to this account" });

        var company = await _db.Companies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == companyId.Value);
        if (company == null) return NotFound(new { error = "Company not found" });

        var employees = await _db.Employees.AsNoTracking().Where(e => e.CompanyId == companyId.Value).ToListAsync();
        var financials = await _db.Financials.AsNoTracking().Where(f => f.CompanyId == companyId.Value).ToListAsync();
        var currentMonthFinancial = financials.OrderByDescending(f => f.Year).ThenByDescending(f => f.Month).FirstOrDefault();

        int? refMonth = currentMonthFinancial?.Month;
        int? refYear = currentMonthFinancial?.Year;
        int? refIndex = refYear.HasValue && refMonth.HasValue ? refYear.Value * 12 + refMonth.Value : null;
        int? startIndex = refIndex.HasValue ? refIndex.Value - 5 : null;
        string? refKey = refYear.HasValue && refMonth.HasValue ? $"{refYear.Value}-{refMonth.Value:D2}" : null;

        var invoices = await _db.Invoices.AsNoTracking().Where(i => i.CompanyId == companyId.Value).ToListAsync();
        var recentInvoices = invoices
            .OrderByDescending(i => i.Date).ThenByDescending(i => i.Id)
            .Take(5)
            .Select(SerializeInvoice)
            .ToList();
        var thisMonthInvoices = refKey == null ? 0 : invoices.Count(i => i.Date.StartsWith(refKey));

        var vacations = await _db.Vacations.AsNoTracking()
            .Where(v => v.CompanyId == companyId.Value && (v.Status == "scheduled" || v.Status == "approved"))
            .OrderBy(v => v.StartDate)
            .Take(5)
            .ToListAsync();

        var history = financials
            .Where(f => !startIndex.HasValue || (f.Year * 12 + f.Month >= startIndex.Value && f.Year * 12 + f.Month <= refIndex!.Value))
            .OrderBy(f => f.Year).ThenBy(f => f.Month)
            .Select(SerializeFinancial)
            .ToList();

        return Ok(new
        {
            company = SerializeCompany(company),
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
            upcomingVacations = vacations.Select(SerializeVacation),
            financialHistory = history,
        });
    }

    [HttpGet("dashboard/accountant")]
    [Authorize(Roles = "accountant,admin")]
    public async Task<IActionResult> AccountantDashboard()
    {
        var companies = CurrentRole == "admin"
            ? await _db.Companies.AsNoTracking().ToListAsync()
            : await _db.Companies.AsNoTracking().Where(c => c.AccountantId == CurrentUserId).ToListAsync();

        var companyIds = companies.Select(c => c.Id).ToList();
        var allEmployees = await _db.Employees.AsNoTracking().Where(e => companyIds.Contains(e.CompanyId)).ToListAsync();
        var allFinancials = await _db.Financials.AsNoTracking().Where(f => companyIds.Contains(f.CompanyId)).ToListAsync();
        var allInvoices = await _db.Invoices.AsNoTracking().Where(i => companyIds.Contains(i.CompanyId)).ToListAsync();
        var allVacations = await _db.Vacations.AsNoTracking().Where(v => companyIds.Contains(v.CompanyId)).ToListAsync();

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
            .Select(SerializeInvoice)
            .ToList();

        var pendingVacations = allVacations
            .Where(v => v.Status == "scheduled")
            .OrderBy(v => v.StartDate)
            .Take(10)
            .Select(SerializeVacation)
            .ToList();

        return Ok(new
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
        });
    }

    // ===================== COMPANIES =====================

    [HttpGet("companies")]
    public async Task<IActionResult> ListCompanies()
    {
        var ids = await GetAccessibleCompanyIdsAsync(_db);
        var companies = await _db.Companies.AsNoTracking()
            .Where(c => ids.Contains(c.Id))
            .OrderBy(c => c.Id)
            .ToListAsync();
        return Ok(companies.Select(SerializeCompany));
    }

    [HttpGet("companies/{id:int}")]
    public async Task<IActionResult> GetCompany(int id)
    {
        if (!await CanAccessCompanyAsync(_db, id)) return Forbid();
        var company = await _db.Companies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == id);
        if (company == null) return NotFound(new { error = "Empresa não encontrada." });
        return Ok(SerializeCompany(company));
    }

    public record CompanyRequest(string Name, string Cnpj, string? Address, string? Phone, string? Email,
        int? AccountantId, int? ClientUserId, string? Sector, string? TaxRegime, string? Status);

    [HttpPost("companies")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> CreateCompany([FromBody] CompanyRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Name) || !ContaFacilCnpjService.IsValid(req.Cnpj))
            return BadRequest(new { error = "Informe nome e CNPJ válido." });

        var company = new CfCompany
        {
            Name = req.Name.Trim(),
            Cnpj = ContaFacilCnpjService.Normalize(req.Cnpj),
            Address = req.Address,
            Phone = req.Phone,
            Email = req.Email,
            AccountantId = req.AccountantId ?? (CurrentRole == "accountant" ? CurrentUserId : null),
            ClientUserId = req.ClientUserId,
            Sector = req.Sector,
            TaxRegime = req.TaxRegime,
            Status = string.IsNullOrWhiteSpace(req.Status) ? "active" : req.Status,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
        };
        _db.Companies.Add(company);
        await _db.SaveChangesAsync();

        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "create", "company", company.Id, company.Name,
            new { cnpj = company.Cnpj }, ClientIp);
        return StatusCode(201, SerializeCompany(company));
    }

    [HttpPut("companies/{id:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> UpdateCompany(int id, [FromBody] CompanyRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, id)) return Forbid();
        var company = await _db.Companies.FirstOrDefaultAsync(c => c.Id == id);
        if (company == null) return NotFound(new { error = "Empresa não encontrada." });

        if (!string.IsNullOrWhiteSpace(req.Name)) company.Name = req.Name.Trim();
        if (!string.IsNullOrWhiteSpace(req.Cnpj))
        {
            if (!ContaFacilCnpjService.IsValid(req.Cnpj))
                return BadRequest(new { error = "CNPJ inválido." });
            company.Cnpj = ContaFacilCnpjService.Normalize(req.Cnpj);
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

        await _db.SaveChangesAsync();
        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "update", "company", company.Id, company.Name, null, ClientIp);
        return Ok(SerializeCompany(company));
    }

    [HttpDelete("companies/{id:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> DeleteCompany(int id)
    {
        if (!await CanAccessCompanyAsync(_db, id)) return Forbid();
        var company = await _db.Companies.FirstOrDefaultAsync(c => c.Id == id);
        if (company == null) return NotFound(new { error = "Empresa não encontrada." });

        _db.Companies.Remove(company);
        await _db.SaveChangesAsync();
        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "delete", "company", id, company.Name, null, ClientIp);
        return NoContent();
    }

    // ===================== EMPLOYEES =====================

    [HttpGet("companies/{companyId:int}/employees")]
    public async Task<IActionResult> ListEmployees(int companyId)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var items = await _db.Employees.AsNoTracking().Where(e => e.CompanyId == companyId).OrderBy(e => e.Id).ToListAsync();
        return Ok(items.Select(SerializeEmployee));
    }

    public record EmployeeRequest(string Name, string Position, string? Department, decimal Salary, string StartDate,
        string? EndDate, string? Status, string? Cpf, string? Email, string? Phone);

    [HttpPost("companies/{companyId:int}/employees")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> CreateEmployee(int companyId, [FromBody] EmployeeRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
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
        _db.Employees.Add(emp);
        await _db.SaveChangesAsync();
        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "create", "employee", emp.Id, emp.Name,
            new { companyId }, ClientIp);
        return StatusCode(201, SerializeEmployee(emp));
    }

    [HttpPut("companies/{companyId:int}/employees/{employeeId:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> UpdateEmployee(int companyId, int employeeId, [FromBody] EmployeeRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var emp = await _db.Employees.FirstOrDefaultAsync(e => e.CompanyId == companyId && e.Id == employeeId);
        if (emp == null) return NotFound(new { error = "Funcionário não encontrado." });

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

        await _db.SaveChangesAsync();
        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "update", "employee", emp.Id, emp.Name,
            new { companyId, status = emp.Status }, ClientIp);
        return Ok(SerializeEmployee(emp));
    }

    [HttpDelete("companies/{companyId:int}/employees/{employeeId:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> DeleteEmployee(int companyId, int employeeId)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var emp = await _db.Employees.FirstOrDefaultAsync(e => e.CompanyId == companyId && e.Id == employeeId);
        if (emp == null) return NotFound(new { error = "Funcionário não encontrado." });

        _db.Employees.Remove(emp);
        await _db.SaveChangesAsync();
        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "delete", "employee", employeeId, emp.Name,
            new { companyId }, ClientIp);
        return NoContent();
    }

    // ===================== VACATIONS =====================

    [HttpGet("companies/{companyId:int}/vacations")]
    public async Task<IActionResult> ListVacations(int companyId)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var items = await _db.Vacations.AsNoTracking().Where(v => v.CompanyId == companyId).OrderBy(v => v.StartDate).ToListAsync();
        return Ok(items.Select(SerializeVacation));
    }

    public record VacationRequest(int EmployeeId, string? EmployeeName, string StartDate, string EndDate, string? Status, string? Notes);

    [HttpPost("companies/{companyId:int}/vacations")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> CreateVacation(int companyId, [FromBody] VacationRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var emp = await _db.Employees.AsNoTracking().FirstOrDefaultAsync(e => e.Id == req.EmployeeId && e.CompanyId == companyId);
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
        _db.Vacations.Add(vac);
        await _db.SaveChangesAsync();
        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "create", "vacation", vac.Id, vac.EmployeeName,
            new { companyId }, ClientIp);
        return StatusCode(201, SerializeVacation(vac));
    }

    [HttpPut("companies/{companyId:int}/vacations/{vacationId:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> UpdateVacation(int companyId, int vacationId, [FromBody] VacationRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var vac = await _db.Vacations.FirstOrDefaultAsync(v => v.CompanyId == companyId && v.Id == vacationId);
        if (vac == null) return NotFound(new { error = "Registro de férias não encontrado." });

        if (!string.IsNullOrWhiteSpace(req.StartDate)) vac.StartDate = req.StartDate;
        if (!string.IsNullOrWhiteSpace(req.EndDate)) vac.EndDate = req.EndDate;
        if (!string.IsNullOrWhiteSpace(req.Status)) vac.Status = req.Status;
        if (req.Notes != null) vac.Notes = req.Notes;
        vac.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "update", "vacation", vac.Id, vac.EmployeeName,
            new { companyId, status = vac.Status }, ClientIp);
        return Ok(SerializeVacation(vac));
    }

    [HttpDelete("companies/{companyId:int}/vacations/{vacationId:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> DeleteVacation(int companyId, int vacationId)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var vac = await _db.Vacations.FirstOrDefaultAsync(v => v.CompanyId == companyId && v.Id == vacationId);
        if (vac == null) return NotFound();
        _db.Vacations.Remove(vac);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ===================== INVOICES =====================

    [HttpGet("companies/{companyId:int}/invoices")]
    public async Task<IActionResult> ListInvoices(int companyId)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var items = await _db.Invoices.AsNoTracking().Where(i => i.CompanyId == companyId)
            .OrderByDescending(i => i.Date).ThenByDescending(i => i.Id).ToListAsync();
        return Ok(items.Select(SerializeInvoice));
    }

    public record InvoiceRequest(string? Number, string? Description, decimal? Value, string? Date, string? Type, string? Status, string? Recipient, string? Notes);

    [HttpPost("companies/{companyId:int}/invoices")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> CreateInvoice(int companyId, [FromBody] InvoiceRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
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
        _db.Invoices.Add(inv);
        await _db.SaveChangesAsync();
        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "emit", "invoice", inv.Id, inv.Number,
            new { companyId, value = inv.Value }, ClientIp);
        return StatusCode(201, SerializeInvoice(inv));
    }

    [HttpPut("companies/{companyId:int}/invoices/{invoiceId:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> UpdateInvoice(int companyId, int invoiceId, [FromBody] InvoiceRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var inv = await _db.Invoices.FirstOrDefaultAsync(i => i.CompanyId == companyId && i.Id == invoiceId);
        if (inv == null) return NotFound();

        if (!string.IsNullOrWhiteSpace(req.Number)) inv.Number = req.Number.Trim();
        if (!string.IsNullOrWhiteSpace(req.Description)) inv.Description = req.Description.Trim();
        if (req.Value.HasValue) inv.Value = req.Value.Value;
        if (!string.IsNullOrWhiteSpace(req.Date)) inv.Date = req.Date;
        if (!string.IsNullOrWhiteSpace(req.Type)) inv.Type = req.Type;
        if (!string.IsNullOrWhiteSpace(req.Status)) inv.Status = req.Status;
        if (req.Recipient != null) inv.Recipient = req.Recipient;
        if (req.Notes != null) inv.Notes = req.Notes;
        inv.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "update", "invoice", inv.Id, inv.Number,
            new { companyId, status = inv.Status }, ClientIp);
        return Ok(SerializeInvoice(inv));
    }

    [HttpDelete("companies/{companyId:int}/invoices/{invoiceId:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> DeleteInvoice(int companyId, int invoiceId)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var inv = await _db.Invoices.FirstOrDefaultAsync(i => i.CompanyId == companyId && i.Id == invoiceId);
        if (inv == null) return NotFound();
        _db.Invoices.Remove(inv);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ===================== FINANCIALS =====================

    [HttpGet("companies/{companyId:int}/financials")]
    public async Task<IActionResult> ListFinancials(int companyId)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var items = await _db.Financials.AsNoTracking().Where(f => f.CompanyId == companyId)
            .OrderByDescending(f => f.Year).ThenByDescending(f => f.Month).ToListAsync();
        return Ok(items.Select(SerializeFinancial));
    }

    public record FinancialRequest(int? Month, int? Year, decimal Revenue, decimal Expenses, decimal Profit, decimal Taxes, string? Notes);

    [HttpPost("companies/{companyId:int}/financials")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> CreateFinancial(int companyId, [FromBody] FinancialRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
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
        _db.Financials.Add(fin);
        await _db.SaveChangesAsync();
        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "create", "financial", fin.Id,
            $"{fin.Month:D2}/{fin.Year}", new { companyId }, ClientIp);
        return StatusCode(201, SerializeFinancial(fin));
    }

    [HttpPut("companies/{companyId:int}/financials/{financialId:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> UpdateFinancial(int companyId, int financialId, [FromBody] FinancialRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var fin = await _db.Financials.FirstOrDefaultAsync(f => f.CompanyId == companyId && f.Id == financialId);
        if (fin == null) return NotFound();

        fin.Revenue = req.Revenue;
        fin.Expenses = req.Expenses;
        fin.Profit = req.Profit;
        fin.Taxes = req.Taxes;
        if (req.Notes != null) fin.Notes = req.Notes;
        fin.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "update", "financial", fin.Id,
            $"{fin.Month:D2}/{fin.Year}", new { companyId }, ClientIp);
        return Ok(SerializeFinancial(fin));
    }
}
