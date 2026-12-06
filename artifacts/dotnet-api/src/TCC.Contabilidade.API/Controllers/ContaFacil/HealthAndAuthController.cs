using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TCC.Contabilidade.Application.ContaFacil.DTOs;
using TCC.Contabilidade.Application.ContaFacil.Interfaces;

namespace TCC.Contabilidade.API.Controllers.ContaFacil;

[ApiController]
[Route("api")]
public sealed class HealthAndAuthController : CfControllerBase
{
    private readonly ICfAuthAppService _authService;

    public HealthAndAuthController(ICfAuthAppService authService)
    {
        _authService = authService;
    }

    [HttpGet("healthz")]
    [AllowAnonymous]
    public IActionResult Health() =>
        Ok(new { status = "ok", runtime = ".NET 8 / ASP.NET Core (Clean Architecture)" });

    [HttpPost("auth/login")]
    [AllowAnonymous]
    public async Task<IActionResult> Login([FromBody] CfLoginRequest req) =>
        Ok(await _authService.LoginAsync(req, ClientIp));

    [HttpGet("auth/me")]
    [Authorize]
    public async Task<IActionResult> GetMe() =>
        Ok(await _authService.GetMeAsync(CurrentUserId));

    [HttpPatch("auth/me")]
    [Authorize]
    public async Task<IActionResult> UpdateMe([FromBody] CfUpdateMeRequest req) =>
        Ok(await _authService.UpdateMeAsync(CurrentUser, req));

    [HttpPost("auth/register")]
    [AllowAnonymous]
    public async Task<IActionResult> Register([FromBody] CfRegisterRequest req) =>
        StatusCode(201, await _authService.RegisterAsync(req, ClientIp));

    [HttpGet("users")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> ListUsers() =>
        Ok(await _authService.ListUsersAsync());

    [HttpPost("users")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> CreateUser([FromBody] CfCreateUserRequest req) =>
        StatusCode(201, await _authService.CreateUserAsync(CurrentUser, req));

    [HttpDelete("users/{id:int}")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> DeleteUser(int id)
    {
        await _authService.DeleteUserAsync(CurrentUser, id);
        return NoContent();
    }
}
