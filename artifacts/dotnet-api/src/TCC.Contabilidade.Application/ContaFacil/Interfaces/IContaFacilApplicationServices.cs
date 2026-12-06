using TCC.Contabilidade.Application.ContaFacil.DTOs;
using TCC.Contabilidade.Domain.Entities.ContaFacil;

namespace TCC.Contabilidade.Application.ContaFacil.Interfaces;

// ===================== INFRASTRUCTURE PORTS =====================

public interface ICfAuthTokenProvider
{
    string JwtSecret { get; }
    string GenerateToken(CfUser user);
    string HashPassword(string password);
    bool VerifyPassword(string password, string storedHash);
}

public interface ICfCnpjLookupGateway
{
    Task<(bool Ok, int StatusCode, object Payload)> LookupAsync(string rawCnpj);
}

public interface ICfFileStorageService
{
    (string UploadUrl, string ObjectPath) CreateUploadSlot(int companyId, string fileName);
    Task SaveRawFileAsync(string key, Stream body, CancellationToken ct = default);
    Task<byte[]?> ReadLocalFileAsync(string objectPath, CancellationToken ct = default);
    byte[] BuildSeedPdf(CfDocument document);
}

// ===================== APPLICATION USE-CASE SERVICES =====================

public interface ICfAccessControlService
{
    Task<bool> CanAccessCompanyAsync(CurrentUserContext user, int companyId);
    Task EnsureCompanyAccessAsync(CurrentUserContext user, int companyId);
    Task<List<int>> GetAccessibleCompanyIdsAsync(CurrentUserContext user);
}

public interface ICfAuditAppService
{
    Task LogAsync(
        int? userId,
        string username,
        string role,
        string action,
        string entity,
        int? entityId = null,
        string? entityName = null,
        object? details = null,
        string? ipAddress = null);

    Task<List<object>> ListRecentAsync(int limit);
}

public interface ICfAuthAppService
{
    Task<CfAuthResponseDto> LoginAsync(CfLoginRequest req, string? ipAddress);
    Task<CfUserDto> GetMeAsync(int userId);
    Task<CfUserDto> UpdateMeAsync(CurrentUserContext actor, CfUpdateMeRequest req);
    Task<CfAuthResponseDto> RegisterAsync(CfRegisterRequest req, string? ipAddress);
    Task<List<object>> ListUsersAsync();
    Task<CfUserDto> CreateUserAsync(CurrentUserContext actor, CfCreateUserRequest req);
    Task DeleteUserAsync(CurrentUserContext actor, int targetUserId);
}

public interface ICfDashboardAppService
{
    Task<object> GetClientDashboardAsync(CurrentUserContext actor);
    Task<object> GetAccountantDashboardAsync(CurrentUserContext actor);
}

public interface ICfCompanyAppService
{
    Task<List<object>> ListAsync(CurrentUserContext actor);
    Task<object> GetByIdAsync(CurrentUserContext actor, int id);
    Task<object> CreateAsync(CurrentUserContext actor, CfCompanyRequest req);
    Task<object> UpdateAsync(CurrentUserContext actor, int id, CfCompanyRequest req);
    Task DeleteAsync(CurrentUserContext actor, int id);
}

public interface ICfWorkforceAppService
{
    Task<List<object>> ListEmployeesAsync(CurrentUserContext actor, int companyId);
    Task<object> CreateEmployeeAsync(CurrentUserContext actor, int companyId, CfEmployeeRequest req);
    Task<object> UpdateEmployeeAsync(CurrentUserContext actor, int companyId, int employeeId, CfEmployeeRequest req);
    Task DeleteEmployeeAsync(CurrentUserContext actor, int companyId, int employeeId);

    Task<List<object>> ListVacationsAsync(CurrentUserContext actor, int companyId);
    Task<object> CreateVacationAsync(CurrentUserContext actor, int companyId, CfVacationRequest req);
    Task<object> UpdateVacationAsync(CurrentUserContext actor, int companyId, int vacationId, CfVacationRequest req);
    Task DeleteVacationAsync(CurrentUserContext actor, int companyId, int vacationId);
}

public interface ICfAccountingAppService
{
    Task<List<object>> ListInvoicesAsync(CurrentUserContext actor, int companyId);
    Task<object> CreateInvoiceAsync(CurrentUserContext actor, int companyId, CfInvoiceRequest req);
    Task<object> UpdateInvoiceAsync(CurrentUserContext actor, int companyId, int invoiceId, CfInvoiceRequest req);
    Task DeleteInvoiceAsync(CurrentUserContext actor, int companyId, int invoiceId);

    Task<List<object>> ListFinancialsAsync(CurrentUserContext actor, int companyId);
    Task<object> CreateFinancialAsync(CurrentUserContext actor, int companyId, CfFinancialRequest req);
    Task<object> UpdateFinancialAsync(CurrentUserContext actor, int companyId, int financialId, CfFinancialRequest req);
}

public interface ICfOperationsAppService
{
    Task<List<object>> ListAllObligationsAsync(CurrentUserContext actor);
    Task<List<object>> ListCompanyObligationsAsync(CurrentUserContext actor, int companyId);
    Task<object> CreateObligationAsync(CurrentUserContext actor, int companyId, CfObligationRequest req);
    Task<object> PatchObligationAsync(CurrentUserContext actor, int companyId, int id, CfObligationRequest req);
    Task DeleteObligationAsync(CurrentUserContext actor, int companyId, int id);

    Task<List<object>> ListAllFeesAsync(CurrentUserContext actor);
    Task<List<object>> ListCompanyFeesAsync(CurrentUserContext actor, int companyId);
    Task<object> CreateFeeAsync(CurrentUserContext actor, int companyId, CfFeeRequest req);
    Task<object> PatchFeeAsync(CurrentUserContext actor, int companyId, int id, CfFeeRequest req);
    Task DeleteFeeAsync(CurrentUserContext actor, int companyId, int id);

    Task<List<object>> ListInvitesAsync(CurrentUserContext actor);
    Task<object> CreateInviteAsync(CurrentUserContext actor, CfCreateInviteRequest req);
    Task<object> ValidateInviteAsync(string code);
    Task DeleteInviteAsync(int id);

    Task<(bool Ok, int StatusCode, object Payload)> LookupCnpjAsync(string cnpj);
}

public interface ICfTaxCalculatorService
{
    object CalculateIr(CfIrCalcRequest req);
}

public interface ICfDocumentAppService
{
    Task<List<object>> ListAsync(CurrentUserContext actor, int companyId, string? category, string? status);
    Task<object> CreateUploadUrlAsync(CurrentUserContext actor, int companyId, CfUploadUrlRequest req);
    Task UploadRawFileAsync(string key, Stream body, CancellationToken ct = default);
    Task<object> CreateAsync(CurrentUserContext actor, int companyId, CfCreateDocumentRequest req);
    Task<object> ReviewAsync(CurrentUserContext actor, int companyId, int documentId, CfReviewDocumentRequest req);
    Task<CfFileDownloadResult> DownloadAsync(CurrentUserContext actor, int companyId, int documentId, CancellationToken ct = default);
}

public interface ICfMessageAppService
{
    Task<List<object>> ListAsync(CurrentUserContext actor, int companyId);
    Task<object> CreateAsync(CurrentUserContext actor, int companyId, CfCreateMessageRequest req);
}
