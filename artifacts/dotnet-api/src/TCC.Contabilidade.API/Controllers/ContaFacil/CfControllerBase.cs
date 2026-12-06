using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using TCC.Contabilidade.Application.ContaFacil.DTOs;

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

    protected CurrentUserContext CurrentUser =>
        new(CurrentUserId, CurrentUsername, CurrentRole, CurrentCompanyId, ClientIp);
}
