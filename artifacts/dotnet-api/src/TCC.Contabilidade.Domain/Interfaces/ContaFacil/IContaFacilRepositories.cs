using TCC.Contabilidade.Domain.Entities.ContaFacil;

namespace TCC.Contabilidade.Domain.Interfaces.ContaFacil;

public interface IContaFacilUnitOfWork
{
    Task<int> SaveChangesAsync(CancellationToken ct = default);
}

public interface ICfUserRepository
{
    Task<CfUser?> GetByIdAsync(int id, bool asNoTracking = false);
    Task<CfUser?> GetByUsernameAsync(string username);
    Task<bool> ExistsByUsernameAsync(string username);
    Task<List<CfUser>> ListAllAsync();
    Task<Dictionary<int, string>> GetUserNamesDictionaryAsync();
    Task AddAsync(CfUser user);
    void Remove(CfUser user);
}

public interface ICfCompanyRepository
{
    Task<CfCompany?> GetByIdAsync(int id, bool asNoTracking = false);
    Task<List<CfCompany>> ListAllAsync();
    Task<List<CfCompany>> ListByAccountantAsync(int accountantId);
    Task<List<CfCompany>> ListByIdsAsync(IEnumerable<int> ids);
    Task<List<int>> ListAllIdsAsync();
    Task<List<int>> ListIdsByAccountantAsync(int accountantId);
    Task<List<int>> ListIdsByClientAsync(int clientUserId, int? companyId);
    Task<Dictionary<int, string>> GetNamesDictionaryAsync();
    Task AddAsync(CfCompany company);
    void Remove(CfCompany company);
}

public interface ICfEmployeeRepository
{
    Task<CfEmployee?> GetByIdAsync(int companyId, int employeeId, bool asNoTracking = false);
    Task<List<CfEmployee>> ListByCompanyAsync(int companyId);
    Task<List<CfEmployee>> ListByCompaniesAsync(IEnumerable<int> companyIds);
    Task AddAsync(CfEmployee employee);
    void Remove(CfEmployee employee);
}

public interface ICfVacationRepository
{
    Task<CfVacation?> GetByIdAsync(int companyId, int vacationId);
    Task<List<CfVacation>> ListByCompanyAsync(int companyId);
    Task<List<CfVacation>> ListByCompaniesAsync(IEnumerable<int> companyIds);
    Task<List<CfVacation>> ListUpcomingByCompanyAsync(int companyId, int take = 5);
    Task AddAsync(CfVacation vacation);
    void Remove(CfVacation vacation);
}

public interface ICfInvoiceRepository
{
    Task<CfInvoice?> GetByIdAsync(int companyId, int invoiceId);
    Task<List<CfInvoice>> ListByCompanyAsync(int companyId);
    Task<List<CfInvoice>> ListByCompaniesAsync(IEnumerable<int> companyIds);
    Task AddAsync(CfInvoice invoice);
    void Remove(CfInvoice invoice);
}

public interface ICfFinancialRepository
{
    Task<CfFinancial?> GetByIdAsync(int companyId, int financialId);
    Task<List<CfFinancial>> ListByCompanyAsync(int companyId);
    Task<List<CfFinancial>> ListByCompaniesAsync(IEnumerable<int> companyIds);
    Task AddAsync(CfFinancial financial);
}

public interface ICfObligationRepository
{
    Task<CfObligation?> GetByIdAsync(int companyId, int id);
    Task<List<CfObligation>> ListByCompanyAsync(int companyId);
    Task<List<CfObligation>> ListByCompaniesAsync(IEnumerable<int> companyIds);
    Task AddAsync(CfObligation obligation);
    void Remove(CfObligation obligation);
}

public interface ICfFeeRepository
{
    Task<CfFee?> GetByIdAsync(int companyId, int id);
    Task<List<CfFee>> ListByCompanyAsync(int companyId);
    Task<List<CfFee>> ListByCompaniesAsync(IEnumerable<int> companyIds);
    Task AddAsync(CfFee fee);
    void Remove(CfFee fee);
}

public interface ICfInviteRepository
{
    Task<CfInvite?> GetByIdAsync(int id);
    Task<CfInvite?> GetByCodeAsync(string code, bool asNoTracking = false);
    Task<List<CfInvite>> ListAllAsync();
    Task<List<CfInvite>> ListByAccountantAsync(int accountantId);
    Task AddAsync(CfInvite invite);
    void Remove(CfInvite invite);
}

public interface ICfDocumentRepository
{
    Task<CfDocument?> GetByIdAsync(int companyId, int documentId, bool asNoTracking = false);
    Task<List<CfDocument>> ListByCompanyAsync(int companyId, string? category, string? status);
    Task AddAsync(CfDocument document);
}

public interface ICfMessageRepository
{
    Task<List<CfCompanyMessage>> ListByCompanyAsync(int companyId);
    Task AddAsync(CfCompanyMessage message);
}

public interface ICfAuditLogRepository
{
    Task AddAsync(CfAuditLog log);
    Task<List<CfAuditLog>> ListRecentAsync(int limit);
}
