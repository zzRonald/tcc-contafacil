using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TCC.Contabilidade.Domain.Entities.ContaFacil;
using TCC.Contabilidade.Infrastructure.Data;
using TCC.Contabilidade.Infrastructure.Services;

namespace TCC.Contabilidade.API.Controllers.ContaFacil;

[ApiController]
[Route("api")]
public class HealthAndAuthController : CfControllerBase
{
    private readonly ContaFacilDbContext _db;
    private readonly ContaFacilAuthHelper _auth;
    private readonly ContaFacilAuditService _audit;

    public HealthAndAuthController(
        ContaFacilDbContext db,
        ContaFacilAuthHelper auth,
        ContaFacilAuditService audit)
    {
        _db = db;
        _auth = auth;
        _audit = audit;
    }

    private static object SerializeUser(CfUser u) => new
    {
        id = u.Id,
        username = u.Username,
        role = u.Role,
        name = u.Name,
        email = u.Email,
        companyId = u.CompanyId,
    };

    [HttpGet("healthz")]
    [AllowAnonymous]
    public IActionResult Health() => Ok(new { status = "ok", runtime = ".NET 8 / ASP.NET Core" });

    public record LoginRequest(string Username, string Password);

    [HttpPost("auth/login")]
    [AllowAnonymous]
    public async Task<IActionResult> Login([FromBody] LoginRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Username) || string.IsNullOrWhiteSpace(req.Password))
            return BadRequest(new { error = "Usuário e senha são obrigatórios." });

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Username == req.Username.Trim());
        if (user == null || !ContaFacilAuthHelper.VerifyPassword(req.Password, user.PasswordHash))
            return Unauthorized(new { error = "Usuário ou senha inválidos." });

        var token = _auth.GenerateToken(user);
        await _audit.LogAsync(user.Id, user.Username, user.Role, "login", "user", user.Id, user.Name, null, ClientIp);

        return Ok(new { token, user = SerializeUser(user) });
    }

    [HttpGet("auth/me")]
    [Authorize]
    public async Task<IActionResult> GetMe()
    {
        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == CurrentUserId);
        if (user == null) return NotFound(new { error = "Usuário não encontrado." });
        return Ok(SerializeUser(user));
    }

    public record UpdateMeRequest(string? Name, string? Email, string? CurrentPassword, string? NewPassword);

    [HttpPatch("auth/me")]
    [Authorize]
    public async Task<IActionResult> UpdateMe([FromBody] UpdateMeRequest req)
    {
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == CurrentUserId);
        if (user == null) return NotFound(new { error = "Usuário não encontrado." });

        if (req.Name != null)
        {
            if (req.Name.Trim().Length < 2)
                return BadRequest(new { error = "Informe um nome com ao menos 2 caracteres." });
            user.Name = req.Name.Trim();
        }

        if (req.Email != null)
        {
            user.Email = string.IsNullOrWhiteSpace(req.Email) ? null : req.Email.Trim();
        }

        var passwordChanged = false;
        if (!string.IsNullOrEmpty(req.NewPassword))
        {
            if (string.IsNullOrEmpty(req.CurrentPassword) ||
                !ContaFacilAuthHelper.VerifyPassword(req.CurrentPassword, user.PasswordHash))
            {
                return BadRequest(new { error = "Senha atual incorreta." });
            }
            if (req.NewPassword.Length < 3)
                return BadRequest(new { error = "A nova senha deve ter ao menos 3 caracteres." });

            user.PasswordHash = ContaFacilAuthHelper.HashPassword(req.NewPassword);
            passwordChanged = true;
        }

        await _db.SaveChangesAsync();
        await _audit.LogAsync(user.Id, user.Username, user.Role, "update", "user", user.Id, user.Name,
            new { passwordChanged }, ClientIp);

        return Ok(SerializeUser(user));
    }

    public record RegisterRequest(string Name, string Username, string Password, string InviteCode);

    [HttpPost("auth/register")]
    [AllowAnonymous]
    public async Task<IActionResult> Register([FromBody] RegisterRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Name) || string.IsNullOrWhiteSpace(req.Username) ||
            string.IsNullOrWhiteSpace(req.Password) || string.IsNullOrWhiteSpace(req.InviteCode))
            return BadRequest(new { error = "Preencha todos os campos obrigatórios." });

        if (!Regex.IsMatch(req.Username.Trim(), @"^[a-zA-Z0-9._-]{3,50}$"))
            return BadRequest(new { error = "Usuário inválido. Use letras, números, ponto ou traço." });

        var code = req.InviteCode.Trim().ToUpperInvariant();
        var invite = await _db.Invites.FirstOrDefaultAsync(i => i.Code == code);
        if (invite == null)
            return NotFound(new { error = "Código de convite inválido ou não encontrado." });
        if (invite.Used)
            return BadRequest(new { error = "Este convite já foi utilizado." });
        if (invite.ExpiresAt.HasValue && invite.ExpiresAt.Value < DateTime.UtcNow)
            return BadRequest(new { error = "Este convite expirou." });

        var username = req.Username.Trim();
        if (await _db.Users.AnyAsync(u => u.Username == username))
            return Conflict(new { error = "Este nome de usuário já está em uso." });

        var user = new CfUser
        {
            Name = req.Name.Trim(),
            Username = username,
            PasswordHash = ContaFacilAuthHelper.HashPassword(req.Password),
            Role = "client",
            CompanyId = invite.CompanyId,
            CreatedAt = DateTime.UtcNow,
        };
        _db.Users.Add(user);
        await _db.SaveChangesAsync();

        invite.Used = true;
        invite.UsedBy = user.Id;
        var company = await _db.Companies.FirstOrDefaultAsync(c => c.Id == invite.CompanyId);
        if (company != null && company.ClientUserId == null)
        {
            company.ClientUserId = user.Id;
            company.UpdatedAt = DateTime.UtcNow;
        }
        await _db.SaveChangesAsync();

        await _audit.LogAsync(user.Id, user.Username, user.Role, "register", "user", user.Id, user.Name,
            new { inviteCode = code, companyId = invite.CompanyId }, ClientIp);

        var token = _auth.GenerateToken(user);
        return StatusCode(201, new { token, user = SerializeUser(user) });
    }

    [HttpGet("users")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> ListUsers()
    {
        var users = await _db.Users.AsNoTracking().OrderBy(u => u.Id).ToListAsync();
        return Ok(users.Select(u => new
        {
            id = u.Id,
            username = u.Username,
            role = u.Role,
            name = u.Name,
            email = u.Email,
            companyId = u.CompanyId,
            createdAt = u.CreatedAt.ToString("O"),
        }));
    }

    public record CreateUserRequest(string Name, string Username, string Password, string Role, string? Email, int? CompanyId);

    [HttpPost("users")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> CreateUser([FromBody] CreateUserRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Name) || string.IsNullOrWhiteSpace(req.Username) || string.IsNullOrWhiteSpace(req.Password))
            return BadRequest(new { error = "Nome, usuário e senha são obrigatórios." });

        var role = req.Role?.Trim().ToLowerInvariant();
        if (role is not ("admin" or "accountant" or "client"))
            return BadRequest(new { error = "Perfil inválido." });

        var username = req.Username.Trim();
        if (await _db.Users.AnyAsync(u => u.Username == username))
            return Conflict(new { error = "Nome de usuário já existe." });

        var user = new CfUser
        {
            Name = req.Name.Trim(),
            Username = username,
            PasswordHash = ContaFacilAuthHelper.HashPassword(req.Password),
            Role = role,
            Email = string.IsNullOrWhiteSpace(req.Email) ? null : req.Email.Trim(),
            CompanyId = req.CompanyId,
            CreatedAt = DateTime.UtcNow,
        };
        _db.Users.Add(user);
        await _db.SaveChangesAsync();

        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "create", "user", user.Id, user.Name,
            new { role }, ClientIp);

        return StatusCode(201, SerializeUser(user));
    }

    [HttpDelete("users/{id:int}")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> DeleteUser(int id)
    {
        if (id == CurrentUserId)
            return BadRequest(new { error = "Você não pode remover sua própria conta." });

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == id);
        if (user == null) return NotFound(new { error = "Usuário não encontrado." });

        _db.Users.Remove(user);
        await _db.SaveChangesAsync();

        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "delete", "user", id, user.Name, null, ClientIp);
        return NoContent();
    }
}
