namespace TCC.Contabilidade.Application.ContaFacil.DTOs;

public sealed record CurrentUserContext(
    int UserId,
    string Username,
    string Role,
    int? CompanyId,
    string? IpAddress)
{
    public bool IsAdmin => Role == "admin";
    public bool IsAccountant => Role == "accountant";
    public bool IsClient => Role == "client";
    public bool IsStaff => Role is "admin" or "accountant";
}

// Auth & Users
public sealed record CfLoginRequest(string Username, string Password);
public sealed record CfUpdateMeRequest(string? Name, string? Email, string? CurrentPassword, string? NewPassword);
public sealed record CfRegisterRequest(string Name, string Username, string Password, string InviteCode);
public sealed record CfCreateUserRequest(string Name, string Username, string Password, string Role, string? Email, int? CompanyId);

public sealed record CfUserDto(
    int Id,
    string Username,
    string Role,
    string Name,
    string? Email,
    int? CompanyId,
    string? CreatedAt = null);

public sealed record CfAuthResponseDto(string Token, CfUserDto User);

// Core Entities
public sealed record CfCompanyRequest(
    string Name,
    string Cnpj,
    string? Address,
    string? Phone,
    string? Email,
    int? AccountantId,
    int? ClientUserId,
    string? Sector,
    string? TaxRegime,
    string? Status);

public sealed record CfEmployeeRequest(
    string Name,
    string Position,
    string? Department,
    decimal Salary,
    string StartDate,
    string? EndDate,
    string? Status,
    string? Cpf,
    string? Email,
    string? Phone);

public sealed record CfVacationRequest(
    int EmployeeId,
    string? EmployeeName,
    string StartDate,
    string EndDate,
    string? Status,
    string? Notes);

public sealed record CfInvoiceRequest(
    string? Number,
    string? Description,
    decimal? Value,
    string? Date,
    string? Type,
    string? Status,
    string? Recipient,
    string? Notes);

public sealed record CfFinancialRequest(
    int? Month,
    int? Year,
    decimal Revenue,
    decimal Expenses,
    decimal Profit,
    decimal Taxes,
    string? Notes);

// Operations
public sealed record CfObligationRequest(
    string? Name,
    string? Description,
    string? Type,
    string? DueDate,
    int? ReferenceMonth,
    int? ReferenceYear,
    string? Status,
    string? Notes);

public sealed record CfFeeRequest(
    int? Month,
    int? Year,
    decimal? Amount,
    string? Status,
    string? PaidAt,
    string? Notes);

public sealed record CfCreateInviteRequest(int CompanyId, DateTime? ExpiresAt);

public sealed record CfIrCalcRequest(
    double? AnnualRevenue,
    double? AnnualExpenses,
    string? Regime,
    string? Anexo,
    string? Tipo);

// Documents & Messages
public sealed record CfUploadUrlRequest(string FileName, string ContentType, int Size);
public sealed record CfCreateDocumentRequest(
    string Title,
    string Category,
    string? ReferencePeriod,
    string? Description,
    string FileName,
    string ObjectPath,
    string ContentType,
    int Size,
    int? PreviousVersionId,
    int? ReplacesDocumentId);

public sealed record CfReviewDocumentRequest(string Status, string? ReviewNote);
public sealed record CfCreateMessageRequest(string Body, int? DocumentId);
public sealed record CfFileDownloadResult(byte[] Content, string ContentType, string FileName);
