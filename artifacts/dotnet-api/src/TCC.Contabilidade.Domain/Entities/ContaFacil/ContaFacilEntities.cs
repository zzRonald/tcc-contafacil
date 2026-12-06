using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace TCC.Contabilidade.Domain.Entities.ContaFacil;

[Table("users")]
public class CfUser
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Column("username")]
    [Required]
    public string Username { get; set; } = string.Empty;

    [Column("password_hash")]
    [Required]
    public string PasswordHash { get; set; } = string.Empty;

    [Column("role")]
    [Required]
    public string Role { get; set; } = "client";

    [Column("name")]
    [Required]
    public string Name { get; set; } = string.Empty;

    [Column("email")]
    public string? Email { get; set; }

    [Column("company_id")]
    public int? CompanyId { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

[Table("companies")]
public class CfCompany
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Column("name")]
    [Required]
    public string Name { get; set; } = string.Empty;

    [Column("cnpj")]
    [Required]
    public string Cnpj { get; set; } = string.Empty;

    [Column("address")]
    public string? Address { get; set; }

    [Column("phone")]
    public string? Phone { get; set; }

    [Column("email")]
    public string? Email { get; set; }

    [Column("accountant_id")]
    public int? AccountantId { get; set; }

    [Column("client_user_id")]
    public int? ClientUserId { get; set; }

    [Column("sector")]
    public string? Sector { get; set; }

    [Column("tax_regime")]
    public string? TaxRegime { get; set; }

    [Column("status")]
    [Required]
    public string Status { get; set; } = "active";

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [Column("updated_at")]
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

[Table("employees")]
public class CfEmployee
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Column("company_id")]
    public int CompanyId { get; set; }

    [Column("name")]
    [Required]
    public string Name { get; set; } = string.Empty;

    [Column("position")]
    [Required]
    public string Position { get; set; } = string.Empty;

    [Column("department")]
    public string? Department { get; set; }

    [Column("salary", TypeName = "decimal(12,2)")]
    public decimal Salary { get; set; }

    [Column("start_date")]
    [Required]
    public string StartDate { get; set; } = string.Empty;

    [Column("end_date")]
    public string? EndDate { get; set; }

    [Column("status")]
    [Required]
    public string Status { get; set; } = "active";

    [Column("cpf")]
    public string? Cpf { get; set; }

    [Column("email")]
    public string? Email { get; set; }

    [Column("phone")]
    public string? Phone { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [Column("updated_at")]
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

[Table("vacations")]
public class CfVacation
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Column("company_id")]
    public int CompanyId { get; set; }

    [Column("employee_id")]
    public int EmployeeId { get; set; }

    [Column("employee_name")]
    [Required]
    public string EmployeeName { get; set; } = string.Empty;

    [Column("start_date")]
    [Required]
    public string StartDate { get; set; } = string.Empty;

    [Column("end_date")]
    [Required]
    public string EndDate { get; set; } = string.Empty;

    [Column("status")]
    [Required]
    public string Status { get; set; } = "scheduled";

    [Column("notes")]
    public string? Notes { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [Column("updated_at")]
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

[Table("invoices")]
public class CfInvoice
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Column("company_id")]
    public int CompanyId { get; set; }

    [Column("number")]
    [Required]
    public string Number { get; set; } = string.Empty;

    [Column("description")]
    [Required]
    public string Description { get; set; } = string.Empty;

    [Column("value", TypeName = "decimal(12,2)")]
    public decimal Value { get; set; }

    [Column("date")]
    [Required]
    public string Date { get; set; } = string.Empty;

    [Column("type")]
    [Required]
    public string Type { get; set; } = "servico";

    [Column("status")]
    [Required]
    public string Status { get; set; } = "emitida";

    [Column("recipient")]
    public string? Recipient { get; set; }

    [Column("notes")]
    public string? Notes { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [Column("updated_at")]
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

[Table("financials")]
public class CfFinancial
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Column("company_id")]
    public int CompanyId { get; set; }

    [Column("month")]
    public int Month { get; set; }

    [Column("year")]
    public int Year { get; set; }

    [Column("revenue", TypeName = "decimal(12,2)")]
    public decimal Revenue { get; set; }

    [Column("expenses", TypeName = "decimal(12,2)")]
    public decimal Expenses { get; set; }

    [Column("profit", TypeName = "decimal(12,2)")]
    public decimal Profit { get; set; }

    [Column("taxes", TypeName = "decimal(12,2)")]
    public decimal Taxes { get; set; }

    [Column("notes")]
    public string? Notes { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [Column("updated_at")]
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

[Table("obligations")]
public class CfObligation
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Column("company_id")]
    public int CompanyId { get; set; }

    [Column("name")]
    [Required]
    public string Name { get; set; } = string.Empty;

    [Column("description")]
    public string? Description { get; set; }

    [Column("type")]
    [Required]
    public string Type { get; set; } = "declaracao";

    [Column("due_date")]
    [Required]
    public string DueDate { get; set; } = string.Empty;

    [Column("reference_month")]
    public int? ReferenceMonth { get; set; }

    [Column("reference_year")]
    public int? ReferenceYear { get; set; }

    [Column("status")]
    [Required]
    public string Status { get; set; } = "pending";

    [Column("notes")]
    public string? Notes { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [Column("updated_at")]
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

[Table("fees")]
public class CfFee
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Column("company_id")]
    public int CompanyId { get; set; }

    [Column("month")]
    public int Month { get; set; }

    [Column("year")]
    public int Year { get; set; }

    [Column("amount", TypeName = "decimal(12,2)")]
    public decimal Amount { get; set; }

    [Column("status")]
    [Required]
    public string Status { get; set; } = "pending";

    [Column("paid_at")]
    public string? PaidAt { get; set; }

    [Column("notes")]
    public string? Notes { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [Column("updated_at")]
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

[Table("invites")]
public class CfInvite
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Column("code")]
    [Required]
    public string Code { get; set; } = string.Empty;

    [Column("company_id")]
    public int CompanyId { get; set; }

    [Column("accountant_id")]
    public int AccountantId { get; set; }

    [Column("used")]
    public bool Used { get; set; }

    [Column("used_by")]
    public int? UsedBy { get; set; }

    [Column("expires_at")]
    public DateTime? ExpiresAt { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

[Table("documents")]
public class CfDocument
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Column("company_id")]
    public int CompanyId { get; set; }

    [Column("title")]
    [Required]
    public string Title { get; set; } = string.Empty;

    [Column("category")]
    [Required]
    public string Category { get; set; } = "outros";

    [Column("reference_period")]
    public string? ReferencePeriod { get; set; }

    [Column("description")]
    public string? Description { get; set; }

    [Column("file_name")]
    [Required]
    public string FileName { get; set; } = string.Empty;

    [Column("object_path")]
    [Required]
    public string ObjectPath { get; set; } = string.Empty;

    [Column("content_type")]
    [Required]
    public string ContentType { get; set; } = "application/pdf";

    [Column("size")]
    public int Size { get; set; }

    [Column("version")]
    public int Version { get; set; } = 1;

    [Column("previous_version_id")]
    public int? PreviousVersionId { get; set; }

    [Column("status")]
    [Required]
    public string Status { get; set; } = "pending_review";

    [Column("review_note")]
    public string? ReviewNote { get; set; }

    [Column("uploaded_by_id")]
    public int UploadedById { get; set; }

    [Column("reviewed_by_id")]
    public int? ReviewedById { get; set; }

    [Column("reviewed_at")]
    public DateTime? ReviewedAt { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [Column("updated_at")]
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

[Table("company_messages")]
public class CfCompanyMessage
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Column("company_id")]
    public int CompanyId { get; set; }

    [Column("document_id")]
    public int? DocumentId { get; set; }

    [Column("sender_id")]
    public int SenderId { get; set; }

    [Column("sender_name")]
    [Required]
    public string SenderName { get; set; } = string.Empty;

    [Column("sender_role")]
    [Required]
    public string SenderRole { get; set; } = "client";

    [Column("body")]
    [Required]
    public string Body { get; set; } = string.Empty;

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

[Table("audit_logs")]
public class CfAuditLog
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Column("user_id")]
    public int? UserId { get; set; }

    [Column("username")]
    [Required]
    public string Username { get; set; } = string.Empty;

    [Column("role")]
    [Required]
    public string Role { get; set; } = string.Empty;

    [Column("action")]
    [Required]
    public string Action { get; set; } = string.Empty;

    [Column("entity")]
    [Required]
    public string Entity { get; set; } = string.Empty;

    [Column("entity_id")]
    public int? EntityId { get; set; }

    [Column("entity_name")]
    public string? EntityName { get; set; }

    [Column("details")]
    public string? Details { get; set; }

    [Column("ip_address")]
    public string? IpAddress { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
