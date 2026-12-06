using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TCC.Contabilidade.Infrastructure.Data;

namespace TCC.Contabilidade.API.Controllers.ContaFacil;

public abstract class CfControllerBase : ControllerBase
{
    protected int CurrentUserId =>
        int.TryParse(User.FindFirstValue("userId") ?? User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;

    protected string CurrentUsername =>
        User.FindFirstValue("username") ?? "";

    protected string CurrentRole =>
        User.FindFirstValue("role") ?? User.FindFirstValue(ClaimTypes.Role) ?? "";

    protected int? CurrentCompanyId =>
        int.TryParse(User.FindFirstValue("companyId"), out var id) ? id : null;

    protected string? ClientIp =>
        HttpContext.Connection.RemoteIpAddress?.ToString();

    protected bool IsStaff => CurrentRole is "admin" or "accountant";

    protected async Task<bool> CanAccessCompanyAsync(ContaFacilDbContext db, int companyId)
    {
        if (CurrentRole == "admin") return true;
        var company = await db.Companies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == companyId);
        if (company == null) return false;
        if (CurrentRole == "accountant") return company.AccountantId == CurrentUserId;
        if (CurrentRole == "client") return company.ClientUserId == CurrentUserId || CurrentCompanyId == companyId;
        return false;
    }

    protected async Task<List<int>> GetAccessibleCompanyIdsAsync(ContaFacilDbContext db)
    {
        if (CurrentRole == "admin")
            return await db.Companies.Select(c => c.Id).ToListAsync();
        if (CurrentRole == "accountant")
            return await db.Companies.Where(c => c.AccountantId == CurrentUserId).Select(c => c.Id).ToListAsync();
        return await db.Companies
            .Where(c => c.ClientUserId == CurrentUserId || (CurrentCompanyId.HasValue && c.Id == CurrentCompanyId.Value))
            .Select(c => c.Id)
            .ToListAsync();
    }
}
