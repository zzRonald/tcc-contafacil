using Microsoft.EntityFrameworkCore;
using Npgsql;
using TCC.Contabilidade.Domain.Entities.ContaFacil;

namespace TCC.Contabilidade.Infrastructure.Data;

public class ContaFacilDbContext : DbContext
{
    public ContaFacilDbContext(DbContextOptions<ContaFacilDbContext> options) : base(options)
    {
    }

    public DbSet<CfUser> Users => Set<CfUser>();
    public DbSet<CfCompany> Companies => Set<CfCompany>();
    public DbSet<CfEmployee> Employees => Set<CfEmployee>();
    public DbSet<CfVacation> Vacations => Set<CfVacation>();
    public DbSet<CfInvoice> Invoices => Set<CfInvoice>();
    public DbSet<CfFinancial> Financials => Set<CfFinancial>();
    public DbSet<CfObligation> Obligations => Set<CfObligation>();
    public DbSet<CfFee> Fees => Set<CfFee>();
    public DbSet<CfInvite> Invites => Set<CfInvite>();
    public DbSet<CfDocument> Documents => Set<CfDocument>();
    public DbSet<CfCompanyMessage> CompanyMessages => Set<CfCompanyMessage>();
    public DbSet<CfAuditLog> AuditLogs => Set<CfAuditLog>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<CfUser>()
            .HasIndex(u => u.Username)
            .IsUnique();

        modelBuilder.Entity<CfInvite>()
            .HasIndex(i => i.Code)
            .IsUnique();
    }
}

public static class DatabaseProviderHelper
{
    public static bool IsPostgreSql(string? provider, string? databaseUrl)
    {
        if (!string.IsNullOrWhiteSpace(provider))
        {
            return provider.Equals("PostgreSQL", StringComparison.OrdinalIgnoreCase)
                || provider.Equals("Postgres", StringComparison.OrdinalIgnoreCase);
        }
        return !string.IsNullOrWhiteSpace(databaseUrl);
    }

    public static string BuildPostgresConnectionString(string databaseUrl)
    {
        if (!databaseUrl.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
            !databaseUrl.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
        {
            return databaseUrl;
        }

        var uri = new Uri(databaseUrl);
        var userInfo = uri.UserInfo.Split(':', 2);
        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = uri.AbsolutePath.TrimStart('/'),
            Username = userInfo.Length > 0 ? Uri.UnescapeDataString(userInfo[0]) : string.Empty,
            Password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty,
        };

        var query = System.Web.HttpUtility.ParseQueryString(uri.Query);
        var sslMode = query["sslmode"];
        if (!string.IsNullOrWhiteSpace(sslMode) &&
            Enum.TryParse<SslMode>(sslMode, true, out var parsedSsl))
        {
            builder.SslMode = parsedSsl;
        }

        return builder.ConnectionString;
    }
}
