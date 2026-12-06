using System.Security.Cryptography;
using TCC.Contabilidade.Application.ContaFacil.DTOs;
using TCC.Contabilidade.Application.ContaFacil.Interfaces;
using TCC.Contabilidade.Domain.Entities.ContaFacil;
using TCC.Contabilidade.Domain.Exceptions;
using TCC.Contabilidade.Domain.Interfaces.ContaFacil;

namespace TCC.Contabilidade.Application.ContaFacil.Services;

public sealed class CfOperationsAppService : ICfOperationsAppService
{
    private readonly ICfObligationRepository _obligations;
    private readonly ICfFeeRepository _fees;
    private readonly ICfInviteRepository _invites;
    private readonly ICfCompanyRepository _companies;
    private readonly ICfUserRepository _users;
    private readonly IContaFacilUnitOfWork _uow;
    private readonly ICfAccessControlService _access;
    private readonly ICfAuditAppService _audit;
    private readonly ICfCnpjLookupGateway _cnpjGateway;

    public CfOperationsAppService(
        ICfObligationRepository obligations,
        ICfFeeRepository fees,
        ICfInviteRepository invites,
        ICfCompanyRepository companies,
        ICfUserRepository users,
        IContaFacilUnitOfWork uow,
        ICfAccessControlService access,
        ICfAuditAppService audit,
        ICfCnpjLookupGateway cnpjGateway)
    {
        _obligations = obligations;
        _fees = fees;
        _invites = invites;
        _companies = companies;
        _users = users;
        _uow = uow;
        _access = access;
        _audit = audit;
        _cnpjGateway = cnpjGateway;
    }

    private static object SerializeObligation(CfObligation o) => new
    {
        id = o.Id, companyId = o.CompanyId, name = o.Name, description = o.Description,
        type = o.Type, dueDate = o.DueDate, referenceMonth = o.ReferenceMonth,
        referenceYear = o.ReferenceYear, status = o.Status, notes = o.Notes,
        createdAt = o.CreatedAt.ToString("O"), updatedAt = o.UpdatedAt.ToString("O"),
    };

    private static object SerializeFee(CfFee f) => new
    {
        id = f.Id, companyId = f.CompanyId, month = f.Month, year = f.Year,
        amount = (double)f.Amount, status = f.Status, paidAt = f.PaidAt, notes = f.Notes,
        createdAt = f.CreatedAt.ToString("O"), updatedAt = f.UpdatedAt.ToString("O"),
    };

    public async Task<List<object>> ListAllObligationsAsync(CurrentUserContext actor)
    {
        var ids = await _access.GetAccessibleCompanyIdsAsync(actor);
        var items = await _obligations.ListByCompaniesAsync(ids);
        return items.Select(SerializeObligation).ToList();
    }

    public async Task<List<object>> ListCompanyObligationsAsync(CurrentUserContext actor, int companyId)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var items = await _obligations.ListByCompanyAsync(companyId);
        return items.Select(SerializeObligation).ToList();
    }

    public async Task<object> CreateObligationAsync(CurrentUserContext actor, int companyId, CfObligationRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        if (string.IsNullOrWhiteSpace(req.Name) || string.IsNullOrWhiteSpace(req.DueDate))
            throw new BadRequestException("Informe nome e prazo válidos para a obrigação.");

        var rec = new CfObligation
        {
            CompanyId = companyId,
            Name = req.Name.Trim(),
            Description = req.Description,
            Type = string.IsNullOrWhiteSpace(req.Type) ? "declaracao" : req.Type,
            DueDate = req.DueDate,
            ReferenceMonth = req.ReferenceMonth,
            ReferenceYear = req.ReferenceYear,
            Status = string.IsNullOrWhiteSpace(req.Status) ? "pending" : req.Status,
            Notes = req.Notes,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
        };
        await _obligations.AddAsync(rec);
        await _uow.SaveChangesAsync();
        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "create", "obligation", rec.Id, rec.Name,
            new { companyId }, actor.IpAddress);
        return SerializeObligation(rec);
    }

    public async Task<object> PatchObligationAsync(CurrentUserContext actor, int companyId, int id, CfObligationRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var rec = await _obligations.GetByIdAsync(companyId, id)
            ?? throw new NotFoundDomainException("Obrigação fiscal não encontrada.");

        if (!string.IsNullOrWhiteSpace(req.Name)) rec.Name = req.Name.Trim();
        if (req.Description != null) rec.Description = req.Description;
        if (!string.IsNullOrWhiteSpace(req.Type)) rec.Type = req.Type;
        if (!string.IsNullOrWhiteSpace(req.DueDate)) rec.DueDate = req.DueDate;
        if (req.ReferenceMonth.HasValue) rec.ReferenceMonth = req.ReferenceMonth;
        if (req.ReferenceYear.HasValue) rec.ReferenceYear = req.ReferenceYear;
        if (!string.IsNullOrWhiteSpace(req.Status)) rec.Status = req.Status;
        if (req.Notes != null) rec.Notes = req.Notes;
        rec.UpdatedAt = DateTime.UtcNow;

        await _uow.SaveChangesAsync();
        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "update", "obligation", rec.Id, rec.Name,
            new { companyId, status = rec.Status }, actor.IpAddress);
        return SerializeObligation(rec);
    }

    public async Task DeleteObligationAsync(CurrentUserContext actor, int companyId, int id)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var rec = await _obligations.GetByIdAsync(companyId, id);
        if (rec != null)
        {
            _obligations.Remove(rec);
            await _uow.SaveChangesAsync();
        }
    }

    public async Task<List<object>> ListAllFeesAsync(CurrentUserContext actor)
    {
        var ids = await _access.GetAccessibleCompanyIdsAsync(actor);
        var items = await _fees.ListByCompaniesAsync(ids);
        return items.Select(SerializeFee).ToList();
    }

    public async Task<List<object>> ListCompanyFeesAsync(CurrentUserContext actor, int companyId)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var items = await _fees.ListByCompanyAsync(companyId);
        return items.Select(SerializeFee).ToList();
    }

    public async Task<object> CreateFeeAsync(CurrentUserContext actor, int companyId, CfFeeRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        if (!req.Month.HasValue || !req.Year.HasValue || !req.Amount.HasValue)
            throw new BadRequestException("month, year and amount are required");

        var rec = new CfFee
        {
            CompanyId = companyId,
            Month = req.Month.Value,
            Year = req.Year.Value,
            Amount = req.Amount.Value,
            Status = string.IsNullOrWhiteSpace(req.Status) ? "pending" : req.Status,
            PaidAt = req.PaidAt,
            Notes = req.Notes,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
        };
        await _fees.AddAsync(rec);
        await _uow.SaveChangesAsync();
        return SerializeFee(rec);
    }

    public async Task<object> PatchFeeAsync(CurrentUserContext actor, int companyId, int id, CfFeeRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var rec = await _fees.GetByIdAsync(companyId, id)
            ?? throw new NotFoundDomainException("Honorário não encontrado.");

        if (req.Month.HasValue) rec.Month = req.Month.Value;
        if (req.Year.HasValue) rec.Year = req.Year.Value;
        if (req.Amount.HasValue) rec.Amount = req.Amount.Value;
        if (!string.IsNullOrWhiteSpace(req.Status)) rec.Status = req.Status;
        if (req.PaidAt != null) rec.PaidAt = req.PaidAt;
        if (req.Notes != null) rec.Notes = req.Notes;
        rec.UpdatedAt = DateTime.UtcNow;

        await _uow.SaveChangesAsync();
        return SerializeFee(rec);
    }

    public async Task DeleteFeeAsync(CurrentUserContext actor, int companyId, int id)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var rec = await _fees.GetByIdAsync(companyId, id);
        if (rec != null)
        {
            _fees.Remove(rec);
            await _uow.SaveChangesAsync();
        }
    }

    public async Task<List<object>> ListInvitesAsync(CurrentUserContext actor)
    {
        var invites = actor.IsAdmin
            ? await _invites.ListAllAsync()
            : await _invites.ListByAccountantAsync(actor.UserId);

        var companies = await _companies.GetNamesDictionaryAsync();
        return invites.Select(i => (object)new
        {
            id = i.Id,
            code = i.Code,
            companyId = i.CompanyId,
            accountantId = i.AccountantId,
            used = i.Used,
            usedBy = i.UsedBy,
            companyName = companies.GetValueOrDefault(i.CompanyId),
            createdAt = i.CreatedAt.ToString("O"),
            expiresAt = i.ExpiresAt?.ToString("O"),
        }).ToList();
    }

    public async Task<object> CreateInviteAsync(CurrentUserContext actor, CfCreateInviteRequest req)
    {
        var company = await _companies.GetByIdAsync(req.CompanyId, asNoTracking: true)
            ?? throw new NotFoundDomainException("Empresa não encontrada.");

        if (actor.IsAccountant && company.AccountantId != actor.UserId)
            throw new ForbiddenDomainException();

        var code = Convert.ToHexString(RandomNumberGenerator.GetBytes(3));
        var inv = new CfInvite
        {
            Code = code,
            CompanyId = req.CompanyId,
            AccountantId = actor.UserId,
            Used = false,
            ExpiresAt = req.ExpiresAt,
            CreatedAt = DateTime.UtcNow,
        };
        await _invites.AddAsync(inv);
        await _uow.SaveChangesAsync();

        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "generate_invite", "invite", inv.Id,
            $"{code} → {company.Name}", new { companyId = req.CompanyId, code }, actor.IpAddress);

        return new
        {
            id = inv.Id,
            code = inv.Code,
            companyId = inv.CompanyId,
            accountantId = inv.AccountantId,
            used = inv.Used,
            usedBy = inv.UsedBy,
            companyName = company.Name,
            createdAt = inv.CreatedAt.ToString("O"),
            expiresAt = inv.ExpiresAt?.ToString("O"),
        };
    }

    public async Task<object> ValidateInviteAsync(string code)
    {
        var upper = code.Trim().ToUpperInvariant();
        var inv = await _invites.GetByCodeAsync(upper, asNoTracking: true)
            ?? throw new NotFoundDomainException("Código de convite inválido ou não encontrado.");

        if (inv.Used)
            throw new BadRequestException("Este convite já foi utilizado.");
        if (inv.ExpiresAt.HasValue && inv.ExpiresAt.Value < DateTime.UtcNow)
            throw new BadRequestException("Este convite expirou.");

        var company = await _companies.GetByIdAsync(inv.CompanyId, asNoTracking: true);
        var acc = await _users.GetByIdAsync(inv.AccountantId, asNoTracking: true);
        return new
        {
            code = inv.Code,
            companyId = inv.CompanyId,
            companyName = company?.Name ?? "—",
            accountantName = acc?.Name ?? "—",
            used = inv.Used,
            expiresAt = inv.ExpiresAt?.ToString("O"),
        };
    }

    public async Task DeleteInviteAsync(int id)
    {
        var inv = await _invites.GetByIdAsync(id);
        if (inv != null)
        {
            _invites.Remove(inv);
            await _uow.SaveChangesAsync();
        }
    }

    public Task<(bool Ok, int StatusCode, object Payload)> LookupCnpjAsync(string cnpj) =>
        _cnpjGateway.LookupAsync(cnpj);
}

public sealed class CfTaxCalculatorService : ICfTaxCalculatorService
{
    public object CalculateIr(CfIrCalcRequest req)
    {
        if (!req.AnnualRevenue.HasValue || !req.AnnualExpenses.HasValue || string.IsNullOrWhiteSpace(req.Regime))
            throw new BadRequestException("Informe receita anual, despesas anuais e regime tributário.");

        var revenue = req.AnnualRevenue.Value;
        var expenses = req.AnnualExpenses.Value;
        if (revenue < 0 || expenses < 0)
            throw new BadRequestException("Receita e despesas anuais devem ser não negativas.");

        if (req.Regime == "simples_nacional")
        {
            var bands = req.Anexo is "I" or "comercio"
                ? new[] { (180000d, 0.04, 0d), (360000d, 0.073, 5940d), (720000d, 0.095, 13860d), (1800000d, 0.107, 22500d), (3600000d, 0.143, 87300d), (4800000d, 0.19, 378000d) }
                : new[] { (180000d, 0.06, 0d), (360000d, 0.112, 9360d), (720000d, 0.135, 17640d), (1800000d, 0.16, 35640d), (3600000d, 0.21, 125640d), (4800000d, 0.33, 648000d) };

            var band = bands.FirstOrDefault(b => revenue <= b.Item1);
            if (band.Item1 == 0) band = bands[^1];

            var totalTax = revenue <= 0 ? 0 : Math.Max(0, revenue * band.Item2 - band.Item3);
            var profit = revenue - expenses;
            var effectiveRate = revenue > 0 ? (totalTax / revenue) * 100 : 0;

            return new
            {
                regime = "Simples Nacional",
                annualRevenue = revenue,
                annualExpenses = expenses,
                annualProfit = profit,
                totalTax,
                effectiveRate,
                lucroLiquido = profit - totalTax,
                irpj = totalTax * 0.345,
                csll = totalTax * 0.09,
                pis = totalTax * 0.035,
                cofins = totalTax * 0.13,
                details = new
                {
                    aliquotaNominal = band.Item2 * 100,
                    aliquotaEfetiva = effectiveRate,
                    anexo = req.Anexo ?? "III (Serviços)",
                    faixa = revenue <= 180000 ? "1ª Faixa" : revenue <= 360000 ? "2ª Faixa" : revenue <= 720000 ? "3ª Faixa" : revenue <= 1800000 ? "4ª Faixa" : revenue <= 3600000 ? "5ª Faixa" : "6ª Faixa",
                    limiteSimples = "R$ 4.800.000/ano",
                },
            };
        }

        if (req.Regime == "lucro_presumido")
        {
            var tipo = req.Tipo ?? "servicos";
            var lucroPresumido = revenue * (tipo == "servicos" ? 0.32 : 0.08);
            var irpj = lucroPresumido * 0.15;
            var adicionalIrpj = Math.Max(0, lucroPresumido - 240000) * 0.10;
            var csll = revenue * (tipo == "servicos" ? 0.32 : 0.12) * 0.09;
            var pis = revenue * 0.0065;
            var cofins = revenue * 0.03;
            var totalTax = irpj + adicionalIrpj + csll + pis + cofins;
            var effectiveRate = revenue > 0 ? (totalTax / revenue) * 100 : 0;

            return new
            {
                regime = "Lucro Presumido",
                annualRevenue = revenue,
                annualExpenses = expenses,
                annualProfit = revenue - expenses,
                totalTax,
                effectiveRate,
                lucroLiquido = revenue - expenses - totalTax,
                irpj = irpj + adicionalIrpj,
                csll,
                pis,
                cofins,
                details = new
                {
                    lucroPresumido,
                    percentualPresuncao = tipo == "servicos" ? "32% (Serviços)" : "8% (Comércio/Indústria)",
                    adicionalIRPJ = adicionalIrpj,
                    aliquotaEfetiva = effectiveRate,
                    irpjBase = lucroPresumido,
                },
            };
        }

        if (req.Regime == "lucro_real")
        {
            var profit = revenue - expenses;
            var irpjBase = Math.Max(0, profit);
            var irpj = irpjBase * 0.15;
            var adicionalIrpj = Math.Max(0, irpjBase - 240000) * 0.10;
            var csll = irpjBase * 0.09;
            var pis = revenue * 0.0165;
            var cofins = revenue * 0.076;
            var totalTax = irpj + adicionalIrpj + csll + pis + cofins;
            var effectiveRate = revenue > 0 ? (totalTax / revenue) * 100 : 0;

            return new
            {
                regime = "Lucro Real",
                annualRevenue = revenue,
                annualExpenses = expenses,
                annualProfit = profit,
                totalTax,
                effectiveRate,
                lucroLiquido = profit - totalTax,
                irpj = irpj + adicionalIrpj,
                csll,
                pis,
                cofins,
                details = new
                {
                    lucroAntesTributos = profit,
                    adicionalIRPJ = adicionalIrpj,
                    aliquotaEfetiva = effectiveRate,
                    pisCofinsNaoCumulativos = true,
                },
            };
        }

        throw new BadRequestException("Regime tributário inválido.");
    }
}
