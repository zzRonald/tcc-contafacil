using Microsoft.EntityFrameworkCore;
using TCC.Contabilidade.Domain.Entities.ContaFacil;
using TCC.Contabilidade.Domain.Interfaces.ContaFacil;
using TCC.Contabilidade.Infrastructure.Data;

namespace TCC.Contabilidade.Infrastructure.Repositories.ContaFacil;

public sealed class ContaFacilUnitOfWork : IContaFacilUnitOfWork
{
    private readonly ContaFacilDbContext _db;

    public ContaFacilUnitOfWork(ContaFacilDbContext db) => _db = db;

    public Task<int> SaveChangesAsync(CancellationToken ct = default) => _db.SaveChangesAsync(ct);
}

public sealed class CfUserRepository : ICfUserRepository
{
    private readonly ContaFacilDbContext _db;
    public CfUserRepository(ContaFacilDbContext db) => _db = db;

    public Task<CfUser?> GetByIdAsync(int id, bool asNoTracking = false) =>
        (asNoTracking ? _db.Users.AsNoTracking() : _db.Users).FirstOrDefaultAsync(u => u.Id == id);

    public Task<CfUser?> GetByUsernameAsync(string username) =>
        _db.Users.FirstOrDefaultAsync(u => u.Username == username);

    public Task<bool> ExistsByUsernameAsync(string username) =>
        _db.Users.AnyAsync(u => u.Username == username);

    public Task<List<CfUser>> ListAllAsync() =>
        _db.Users.AsNoTracking().OrderBy(u => u.Id).ToListAsync();

    public Task<Dictionary<int, string>> GetUserNamesDictionaryAsync() =>
        _db.Users.AsNoTracking().ToDictionaryAsync(u => u.Id, u => u.Name);

    public Task AddAsync(CfUser user) { _db.Users.Add(user); return Task.CompletedTask; }
    public void Remove(CfUser user) => _db.Users.Remove(user);
}

public sealed class CfCompanyRepository : ICfCompanyRepository
{
    private readonly ContaFacilDbContext _db;
    public CfCompanyRepository(ContaFacilDbContext db) => _db = db;

    public Task<CfCompany?> GetByIdAsync(int id, bool asNoTracking = false) =>
        (asNoTracking ? _db.Companies.AsNoTracking() : _db.Companies).FirstOrDefaultAsync(c => c.Id == id);

    public Task<List<CfCompany>> ListAllAsync() =>
        _db.Companies.AsNoTracking().OrderBy(c => c.Id).ToListAsync();

    public Task<List<CfCompany>> ListByAccountantAsync(int accountantId) =>
        _db.Companies.AsNoTracking().Where(c => c.AccountantId == accountantId).OrderBy(c => c.Id).ToListAsync();

    public Task<List<CfCompany>> ListByIdsAsync(IEnumerable<int> ids)
    {
        var idList = ids.ToList();
        return _db.Companies.AsNoTracking().Where(c => idList.Contains(c.Id)).OrderBy(c => c.Id).ToListAsync();
    }

    public Task<List<int>> ListAllIdsAsync() =>
        _db.Companies.Select(c => c.Id).ToListAsync();

    public Task<List<int>> ListIdsByAccountantAsync(int accountantId) =>
        _db.Companies.Where(c => c.AccountantId == accountantId).Select(c => c.Id).ToListAsync();

    public Task<List<int>> ListIdsByClientAsync(int clientUserId, int? companyId) =>
        _db.Companies
            .Where(c => c.ClientUserId == clientUserId || (companyId.HasValue && c.Id == companyId.Value))
            .Select(c => c.Id)
            .ToListAsync();

    public Task<Dictionary<int, string>> GetNamesDictionaryAsync() =>
        _db.Companies.AsNoTracking().ToDictionaryAsync(c => c.Id, c => c.Name);

    public Task AddAsync(CfCompany company) { _db.Companies.Add(company); return Task.CompletedTask; }
    public void Remove(CfCompany company) => _db.Companies.Remove(company);
}

public sealed class CfEmployeeRepository : ICfEmployeeRepository
{
    private readonly ContaFacilDbContext _db;
    public CfEmployeeRepository(ContaFacilDbContext db) => _db = db;

    public Task<CfEmployee?> GetByIdAsync(int companyId, int employeeId, bool asNoTracking = false) =>
        (asNoTracking ? _db.Employees.AsNoTracking() : _db.Employees)
            .FirstOrDefaultAsync(e => e.CompanyId == companyId && e.Id == employeeId);

    public Task<List<CfEmployee>> ListByCompanyAsync(int companyId) =>
        _db.Employees.AsNoTracking().Where(e => e.CompanyId == companyId).OrderBy(e => e.Id).ToListAsync();

    public Task<List<CfEmployee>> ListByCompaniesAsync(IEnumerable<int> companyIds)
    {
        var idList = companyIds.ToList();
        return _db.Employees.AsNoTracking().Where(e => idList.Contains(e.CompanyId)).ToListAsync();
    }

    public Task AddAsync(CfEmployee employee) { _db.Employees.Add(employee); return Task.CompletedTask; }
    public void Remove(CfEmployee employee) => _db.Employees.Remove(employee);
}

public sealed class CfVacationRepository : ICfVacationRepository
{
    private readonly ContaFacilDbContext _db;
    public CfVacationRepository(ContaFacilDbContext db) => _db = db;

    public Task<CfVacation?> GetByIdAsync(int companyId, int vacationId) =>
        _db.Vacations.FirstOrDefaultAsync(v => v.CompanyId == companyId && v.Id == vacationId);

    public Task<List<CfVacation>> ListByCompanyAsync(int companyId) =>
        _db.Vacations.AsNoTracking().Where(v => v.CompanyId == companyId).OrderBy(v => v.StartDate).ToListAsync();

    public Task<List<CfVacation>> ListByCompaniesAsync(IEnumerable<int> companyIds)
    {
        var idList = companyIds.ToList();
        return _db.Vacations.AsNoTracking().Where(v => idList.Contains(v.CompanyId)).ToListAsync();
    }

    public Task<List<CfVacation>> ListUpcomingByCompanyAsync(int companyId, int take = 5) =>
        _db.Vacations.AsNoTracking()
            .Where(v => v.CompanyId == companyId && (v.Status == "scheduled" || v.Status == "approved"))
            .OrderBy(v => v.StartDate)
            .Take(take)
            .ToListAsync();

    public Task AddAsync(CfVacation vacation) { _db.Vacations.Add(vacation); return Task.CompletedTask; }
    public void Remove(CfVacation vacation) => _db.Vacations.Remove(vacation);
}

public sealed class CfInvoiceRepository : ICfInvoiceRepository
{
    private readonly ContaFacilDbContext _db;
    public CfInvoiceRepository(ContaFacilDbContext db) => _db = db;

    public Task<CfInvoice?> GetByIdAsync(int companyId, int invoiceId) =>
        _db.Invoices.FirstOrDefaultAsync(i => i.CompanyId == companyId && i.Id == invoiceId);

    public Task<List<CfInvoice>> ListByCompanyAsync(int companyId) =>
        _db.Invoices.AsNoTracking().Where(i => i.CompanyId == companyId)
            .OrderByDescending(i => i.Date).ThenByDescending(i => i.Id).ToListAsync();

    public Task<List<CfInvoice>> ListByCompaniesAsync(IEnumerable<int> companyIds)
    {
        var idList = companyIds.ToList();
        return _db.Invoices.AsNoTracking().Where(i => idList.Contains(i.CompanyId)).ToListAsync();
    }

    public Task AddAsync(CfInvoice invoice) { _db.Invoices.Add(invoice); return Task.CompletedTask; }
    public void Remove(CfInvoice invoice) => _db.Invoices.Remove(invoice);
}

public sealed class CfFinancialRepository : ICfFinancialRepository
{
    private readonly ContaFacilDbContext _db;
    public CfFinancialRepository(ContaFacilDbContext db) => _db = db;

    public Task<CfFinancial?> GetByIdAsync(int companyId, int financialId) =>
        _db.Financials.FirstOrDefaultAsync(f => f.CompanyId == companyId && f.Id == financialId);

    public Task<List<CfFinancial>> ListByCompanyAsync(int companyId) =>
        _db.Financials.AsNoTracking().Where(f => f.CompanyId == companyId)
            .OrderByDescending(f => f.Year).ThenByDescending(f => f.Month).ToListAsync();

    public Task<List<CfFinancial>> ListByCompaniesAsync(IEnumerable<int> companyIds)
    {
        var idList = companyIds.ToList();
        return _db.Financials.AsNoTracking().Where(f => idList.Contains(f.CompanyId)).ToListAsync();
    }

    public Task AddAsync(CfFinancial financial) { _db.Financials.Add(financial); return Task.CompletedTask; }
}

public sealed class CfObligationRepository : ICfObligationRepository
{
    private readonly ContaFacilDbContext _db;
    public CfObligationRepository(ContaFacilDbContext db) => _db = db;

    public Task<CfObligation?> GetByIdAsync(int companyId, int id) =>
        _db.Obligations.FirstOrDefaultAsync(o => o.CompanyId == companyId && o.Id == id);

    public Task<List<CfObligation>> ListByCompanyAsync(int companyId) =>
        _db.Obligations.AsNoTracking().Where(o => o.CompanyId == companyId).ToListAsync();

    public Task<List<CfObligation>> ListByCompaniesAsync(IEnumerable<int> companyIds)
    {
        var idList = companyIds.ToList();
        return _db.Obligations.AsNoTracking().Where(o => idList.Contains(o.CompanyId)).ToListAsync();
    }

    public Task AddAsync(CfObligation obligation) { _db.Obligations.Add(obligation); return Task.CompletedTask; }
    public void Remove(CfObligation obligation) => _db.Obligations.Remove(obligation);
}

public sealed class CfFeeRepository : ICfFeeRepository
{
    private readonly ContaFacilDbContext _db;
    public CfFeeRepository(ContaFacilDbContext db) => _db = db;

    public Task<CfFee?> GetByIdAsync(int companyId, int id) =>
        _db.Fees.FirstOrDefaultAsync(f => f.CompanyId == companyId && f.Id == id);

    public Task<List<CfFee>> ListByCompanyAsync(int companyId) =>
        _db.Fees.AsNoTracking().Where(f => f.CompanyId == companyId).ToListAsync();

    public Task<List<CfFee>> ListByCompaniesAsync(IEnumerable<int> companyIds)
    {
        var idList = companyIds.ToList();
        return _db.Fees.AsNoTracking().Where(f => idList.Contains(f.CompanyId)).ToListAsync();
    }

    public Task AddAsync(CfFee fee) { _db.Fees.Add(fee); return Task.CompletedTask; }
    public void Remove(CfFee fee) => _db.Fees.Remove(fee);
}

public sealed class CfInviteRepository : ICfInviteRepository
{
    private readonly ContaFacilDbContext _db;
    public CfInviteRepository(ContaFacilDbContext db) => _db = db;

    public Task<CfInvite?> GetByIdAsync(int id) =>
        _db.Invites.FirstOrDefaultAsync(i => i.Id == id);

    public Task<CfInvite?> GetByCodeAsync(string code, bool asNoTracking = false) =>
        (asNoTracking ? _db.Invites.AsNoTracking() : _db.Invites).FirstOrDefaultAsync(i => i.Code == code);

    public Task<List<CfInvite>> ListAllAsync() =>
        _db.Invites.AsNoTracking().ToListAsync();

    public Task<List<CfInvite>> ListByAccountantAsync(int accountantId) =>
        _db.Invites.AsNoTracking().Where(i => i.AccountantId == accountantId).ToListAsync();

    public Task AddAsync(CfInvite invite) { _db.Invites.Add(invite); return Task.CompletedTask; }
    public void Remove(CfInvite invite) => _db.Invites.Remove(invite);
}

public sealed class CfDocumentRepository : ICfDocumentRepository
{
    private readonly ContaFacilDbContext _db;
    public CfDocumentRepository(ContaFacilDbContext db) => _db = db;

    public Task<CfDocument?> GetByIdAsync(int companyId, int documentId, bool asNoTracking = false) =>
        (asNoTracking ? _db.Documents.AsNoTracking() : _db.Documents)
            .FirstOrDefaultAsync(d => d.Id == documentId && d.CompanyId == companyId);

    public Task<List<CfDocument>> ListByCompanyAsync(int companyId, string? category, string? status)
    {
        var query = _db.Documents.AsNoTracking().Where(d => d.CompanyId == companyId);
        if (!string.IsNullOrWhiteSpace(category)) query = query.Where(d => d.Category == category);
        if (!string.IsNullOrWhiteSpace(status)) query = query.Where(d => d.Status == status);
        return query.OrderByDescending(d => d.CreatedAt).ToListAsync();
    }

    public Task AddAsync(CfDocument document) { _db.Documents.Add(document); return Task.CompletedTask; }
}

public sealed class CfMessageRepository : ICfMessageRepository
{
    private readonly ContaFacilDbContext _db;
    public CfMessageRepository(ContaFacilDbContext db) => _db = db;

    public Task<List<CfCompanyMessage>> ListByCompanyAsync(int companyId) =>
        _db.CompanyMessages.AsNoTracking()
            .Where(m => m.CompanyId == companyId)
            .OrderBy(m => m.CreatedAt)
            .ToListAsync();

    public Task AddAsync(CfCompanyMessage message) { _db.CompanyMessages.Add(message); return Task.CompletedTask; }
}

public sealed class CfAuditLogRepository : ICfAuditLogRepository
{
    private readonly ContaFacilDbContext _db;
    public CfAuditLogRepository(ContaFacilDbContext db) => _db = db;

    public Task AddAsync(CfAuditLog log) { _db.AuditLogs.Add(log); return Task.CompletedTask; }

    public Task<List<CfAuditLog>> ListRecentAsync(int limit) =>
        _db.AuditLogs.AsNoTracking()
            .OrderByDescending(a => a.CreatedAt)
            .Take(limit)
            .ToListAsync();
}
