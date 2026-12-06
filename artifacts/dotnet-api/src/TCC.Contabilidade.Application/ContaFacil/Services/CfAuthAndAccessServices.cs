using System.Text.Json;
using System.Text.RegularExpressions;
using TCC.Contabilidade.Application.ContaFacil.DTOs;
using TCC.Contabilidade.Application.ContaFacil.Interfaces;
using TCC.Contabilidade.Domain.Entities.ContaFacil;
using TCC.Contabilidade.Domain.Exceptions;
using TCC.Contabilidade.Domain.Interfaces.ContaFacil;

namespace TCC.Contabilidade.Application.ContaFacil.Services;

public sealed class CfAccessControlService : ICfAccessControlService
{
    private readonly ICfCompanyRepository _companies;

    public CfAccessControlService(ICfCompanyRepository companies)
    {
        _companies = companies;
    }

    public async Task<bool> CanAccessCompanyAsync(CurrentUserContext user, int companyId)
    {
        if (user.IsAdmin) return true;
        var company = await _companies.GetByIdAsync(companyId, asNoTracking: true);
        if (company == null) return false;
        if (user.IsAccountant) return company.AccountantId == user.UserId;
        if (user.IsClient) return company.ClientUserId == user.UserId || user.CompanyId == companyId;
        return false;
    }

    public async Task EnsureCompanyAccessAsync(CurrentUserContext user, int companyId)
    {
        if (!await CanAccessCompanyAsync(user, companyId))
            throw new ForbiddenDomainException();
    }

    public async Task<List<int>> GetAccessibleCompanyIdsAsync(CurrentUserContext user)
    {
        if (user.IsAdmin)
            return await _companies.ListAllIdsAsync();
        if (user.IsAccountant)
            return await _companies.ListIdsByAccountantAsync(user.UserId);
        return await _companies.ListIdsByClientAsync(user.UserId, user.CompanyId);
    }
}

public sealed class CfAuditAppService : ICfAuditAppService
{
    private readonly ICfAuditLogRepository _auditLogs;
    private readonly IContaFacilUnitOfWork _uow;

    public CfAuditAppService(ICfAuditLogRepository auditLogs, IContaFacilUnitOfWork uow)
    {
        _auditLogs = auditLogs;
        _uow = uow;
    }

    public async Task LogAsync(
        int? userId,
        string username,
        string role,
        string action,
        string entity,
        int? entityId = null,
        string? entityName = null,
        object? details = null,
        string? ipAddress = null)
    {
        try
        {
            await _auditLogs.AddAsync(new CfAuditLog
            {
                UserId = userId,
                Username = username,
                Role = role,
                Action = action,
                Entity = entity,
                EntityId = entityId,
                EntityName = entityName,
                Details = details != null ? JsonSerializer.Serialize(details) : null,
                IpAddress = ipAddress,
                CreatedAt = DateTime.UtcNow,
            });
            await _uow.SaveChangesAsync();
        }
        catch
        {
            // Falhas de auditoria não devem interromper operações de negócio
        }
    }

    public async Task<List<object>> ListRecentAsync(int limit)
    {
        var logs = await _auditLogs.ListRecentAsync(Math.Clamp(limit, 1, 500));
        return logs.Select(a => (object)new
        {
            id = a.Id,
            userId = a.UserId,
            username = a.Username,
            role = a.Role,
            action = a.Action,
            entity = a.Entity,
            entityId = a.EntityId,
            entityName = a.EntityName,
            details = a.Details,
            ipAddress = a.IpAddress,
            createdAt = a.CreatedAt.ToString("O"),
        }).ToList();
    }
}

public sealed class CfAuthAppService : ICfAuthAppService
{
    private readonly ICfUserRepository _users;
    private readonly ICfInviteRepository _invites;
    private readonly ICfCompanyRepository _companies;
    private readonly IContaFacilUnitOfWork _uow;
    private readonly ICfAuthTokenProvider _tokenProvider;
    private readonly ICfAuditAppService _audit;

    public CfAuthAppService(
        ICfUserRepository users,
        ICfInviteRepository invites,
        ICfCompanyRepository companies,
        IContaFacilUnitOfWork uow,
        ICfAuthTokenProvider tokenProvider,
        ICfAuditAppService audit)
    {
        _users = users;
        _invites = invites;
        _companies = companies;
        _uow = uow;
        _tokenProvider = tokenProvider;
        _audit = audit;
    }

    private static CfUserDto MapUser(CfUser u) =>
        new(u.Id, u.Username, u.Role, u.Name, u.Email, u.CompanyId);

    public async Task<CfAuthResponseDto> LoginAsync(CfLoginRequest req, string? ipAddress)
    {
        if (string.IsNullOrWhiteSpace(req.Username) || string.IsNullOrWhiteSpace(req.Password))
            throw new BadRequestException("Usuário e senha são obrigatórios.");

        var user = await _users.GetByUsernameAsync(req.Username.Trim());
        if (user == null || !_tokenProvider.VerifyPassword(req.Password, user.PasswordHash))
            throw new UnauthorizedDomainException("Usuário ou senha inválidos.");

        var token = _tokenProvider.GenerateToken(user);
        await _audit.LogAsync(user.Id, user.Username, user.Role, "login", "user", user.Id, user.Name, null, ipAddress);

        return new CfAuthResponseDto(token, MapUser(user));
    }

    public async Task<CfUserDto> GetMeAsync(int userId)
    {
        var user = await _users.GetByIdAsync(userId, asNoTracking: true)
            ?? throw new NotFoundDomainException("Usuário não encontrado.");
        return MapUser(user);
    }

    public async Task<CfUserDto> UpdateMeAsync(CurrentUserContext actor, CfUpdateMeRequest req)
    {
        var user = await _users.GetByIdAsync(actor.UserId)
            ?? throw new NotFoundDomainException("Usuário não encontrado.");

        if (req.Name != null)
        {
            if (req.Name.Trim().Length < 2)
                throw new BadRequestException("Informe um nome com ao menos 2 caracteres.");
            user.Name = req.Name.Trim();
        }

        if (req.Email != null)
            user.Email = string.IsNullOrWhiteSpace(req.Email) ? null : req.Email.Trim();

        var passwordChanged = false;
        if (!string.IsNullOrEmpty(req.NewPassword))
        {
            if (string.IsNullOrEmpty(req.CurrentPassword) ||
                !_tokenProvider.VerifyPassword(req.CurrentPassword, user.PasswordHash))
                throw new BadRequestException("Senha atual incorreta.");

            if (req.NewPassword.Length < 3)
                throw new BadRequestException("A nova senha deve ter ao menos 3 caracteres.");

            user.PasswordHash = _tokenProvider.HashPassword(req.NewPassword);
            passwordChanged = true;
        }

        await _uow.SaveChangesAsync();
        await _audit.LogAsync(user.Id, user.Username, user.Role, "update", "user", user.Id, user.Name,
            new { passwordChanged }, actor.IpAddress);

        return MapUser(user);
    }

    public async Task<CfAuthResponseDto> RegisterAsync(CfRegisterRequest req, string? ipAddress)
    {
        if (string.IsNullOrWhiteSpace(req.Name) || string.IsNullOrWhiteSpace(req.Username) ||
            string.IsNullOrWhiteSpace(req.Password) || string.IsNullOrWhiteSpace(req.InviteCode))
            throw new BadRequestException("Preencha todos os campos obrigatórios.");

        var username = req.Username.Trim();
        if (!Regex.IsMatch(username, @"^[a-zA-Z0-9._-]{3,50}$"))
            throw new BadRequestException("Usuário inválido. Use letras, números, ponto ou traço.");

        var code = req.InviteCode.Trim().ToUpperInvariant();
        var invite = await _invites.GetByCodeAsync(code)
            ?? throw new NotFoundDomainException("Código de convite inválido ou não encontrado.");

        if (invite.Used)
            throw new BadRequestException("Este convite já foi utilizado.");
        if (invite.ExpiresAt.HasValue && invite.ExpiresAt.Value < DateTime.UtcNow)
            throw new BadRequestException("Este convite expirou.");

        if (await _users.ExistsByUsernameAsync(username))
            throw new ConflictDomainException("Este nome de usuário já está em uso.");

        var user = new CfUser
        {
            Name = req.Name.Trim(),
            Username = username,
            PasswordHash = _tokenProvider.HashPassword(req.Password),
            Role = "client",
            CompanyId = invite.CompanyId,
            CreatedAt = DateTime.UtcNow,
        };
        await _users.AddAsync(user);
        await _uow.SaveChangesAsync();

        invite.Used = true;
        invite.UsedBy = user.Id;
        var company = await _companies.GetByIdAsync(invite.CompanyId);
        if (company != null && company.ClientUserId == null)
        {
            company.ClientUserId = user.Id;
            company.UpdatedAt = DateTime.UtcNow;
        }
        await _uow.SaveChangesAsync();

        await _audit.LogAsync(user.Id, user.Username, user.Role, "register", "user", user.Id, user.Name,
            new { inviteCode = code, companyId = invite.CompanyId }, ipAddress);

        var token = _tokenProvider.GenerateToken(user);
        return new CfAuthResponseDto(token, MapUser(user));
    }

    public async Task<List<object>> ListUsersAsync()
    {
        var users = await _users.ListAllAsync();
        return users.Select(u => (object)new
        {
            id = u.Id,
            username = u.Username,
            role = u.Role,
            name = u.Name,
            email = u.Email,
            companyId = u.CompanyId,
            createdAt = u.CreatedAt.ToString("O"),
        }).ToList();
    }

    public async Task<CfUserDto> CreateUserAsync(CurrentUserContext actor, CfCreateUserRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Name) || string.IsNullOrWhiteSpace(req.Username) || string.IsNullOrWhiteSpace(req.Password))
            throw new BadRequestException("Nome, usuário e senha são obrigatórios.");

        var role = req.Role?.Trim().ToLowerInvariant();
        if (role is not ("admin" or "accountant" or "client"))
            throw new BadRequestException("Perfil inválido.");

        var username = req.Username.Trim();
        if (await _users.ExistsByUsernameAsync(username))
            throw new ConflictDomainException("Nome de usuário já existe.");

        var user = new CfUser
        {
            Name = req.Name.Trim(),
            Username = username,
            PasswordHash = _tokenProvider.HashPassword(req.Password),
            Role = role,
            Email = string.IsNullOrWhiteSpace(req.Email) ? null : req.Email.Trim(),
            CompanyId = req.CompanyId,
            CreatedAt = DateTime.UtcNow,
        };
        await _users.AddAsync(user);
        await _uow.SaveChangesAsync();

        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "create", "user", user.Id, user.Name,
            new { role }, actor.IpAddress);

        return MapUser(user);
    }

    public async Task DeleteUserAsync(CurrentUserContext actor, int targetUserId)
    {
        if (targetUserId == actor.UserId)
            throw new BadRequestException("Você não pode remover sua própria conta.");

        var user = await _users.GetByIdAsync(targetUserId)
            ?? throw new NotFoundDomainException("Usuário não encontrado.");

        _users.Remove(user);
        await _uow.SaveChangesAsync();

        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "delete", "user", targetUserId, user.Name,
            null, actor.IpAddress);
    }
}
