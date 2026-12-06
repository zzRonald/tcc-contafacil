using System.Security.Cryptography;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TCC.Contabilidade.Domain.Entities.ContaFacil;
using TCC.Contabilidade.Infrastructure.Data;
using TCC.Contabilidade.Infrastructure.Services;

namespace TCC.Contabilidade.API.Controllers.ContaFacil;

[ApiController]
[Route("api")]
public class OperationsController : CfControllerBase
{
    private readonly ContaFacilDbContext _db;
    private readonly ContaFacilAuditService _audit;
    private readonly ContaFacilCnpjService _cnpj;

    public OperationsController(
        ContaFacilDbContext db,
        ContaFacilAuditService audit,
        ContaFacilCnpjService cnpj)
    {
        _db = db;
        _audit = audit;
        _cnpj = cnpj;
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

    // ===================== OBLIGATIONS =====================

    [HttpGet("obligations")]
    [Authorize]
    public async Task<IActionResult> ListAllObligations()
    {
        var ids = await GetAccessibleCompanyIdsAsync(_db);
        var items = await _db.Obligations.AsNoTracking().Where(o => ids.Contains(o.CompanyId)).ToListAsync();
        return Ok(items.Select(SerializeObligation));
    }

    [HttpGet("companies/{companyId:int}/obligations")]
    [Authorize]
    public async Task<IActionResult> ListCompanyObligations(int companyId)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var items = await _db.Obligations.AsNoTracking().Where(o => o.CompanyId == companyId).ToListAsync();
        return Ok(items.Select(SerializeObligation));
    }

    public record ObligationRequest(string? Name, string? Description, string? Type, string? DueDate,
        int? ReferenceMonth, int? ReferenceYear, string? Status, string? Notes);

    [HttpPost("companies/{companyId:int}/obligations")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> CreateObligation(int companyId, [FromBody] ObligationRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        if (string.IsNullOrWhiteSpace(req.Name) || string.IsNullOrWhiteSpace(req.DueDate))
            return BadRequest(new { error = "Informe nome e prazo válidos para a obrigação." });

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
        _db.Obligations.Add(rec);
        await _db.SaveChangesAsync();
        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "create", "obligation", rec.Id, rec.Name,
            new { companyId }, ClientIp);
        return StatusCode(201, SerializeObligation(rec));
    }

    [HttpPatch("companies/{companyId:int}/obligations/{id:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> PatchObligation(int companyId, int id, [FromBody] ObligationRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var rec = await _db.Obligations.FirstOrDefaultAsync(o => o.CompanyId == companyId && o.Id == id);
        if (rec == null) return NotFound(new { error = "Not found" });

        if (!string.IsNullOrWhiteSpace(req.Name)) rec.Name = req.Name.Trim();
        if (req.Description != null) rec.Description = req.Description;
        if (!string.IsNullOrWhiteSpace(req.Type)) rec.Type = req.Type;
        if (!string.IsNullOrWhiteSpace(req.DueDate)) rec.DueDate = req.DueDate;
        if (req.ReferenceMonth.HasValue) rec.ReferenceMonth = req.ReferenceMonth;
        if (req.ReferenceYear.HasValue) rec.ReferenceYear = req.ReferenceYear;
        if (!string.IsNullOrWhiteSpace(req.Status)) rec.Status = req.Status;
        if (req.Notes != null) rec.Notes = req.Notes;
        rec.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "update", "obligation", rec.Id, rec.Name,
            new { companyId, status = rec.Status }, ClientIp);
        return Ok(SerializeObligation(rec));
    }

    [HttpDelete("companies/{companyId:int}/obligations/{id:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> DeleteObligation(int companyId, int id)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var rec = await _db.Obligations.FirstOrDefaultAsync(o => o.CompanyId == companyId && o.Id == id);
        if (rec != null)
        {
            _db.Obligations.Remove(rec);
            await _db.SaveChangesAsync();
        }
        return NoContent();
    }

    // ===================== FEES =====================

    [HttpGet("fees")]
    [Authorize]
    public async Task<IActionResult> ListAllFees()
    {
        var ids = await GetAccessibleCompanyIdsAsync(_db);
        var items = await _db.Fees.AsNoTracking().Where(f => ids.Contains(f.CompanyId)).ToListAsync();
        return Ok(items.Select(SerializeFee));
    }

    [HttpGet("companies/{companyId:int}/fees")]
    [Authorize]
    public async Task<IActionResult> ListCompanyFees(int companyId)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var items = await _db.Fees.AsNoTracking().Where(f => f.CompanyId == companyId).ToListAsync();
        return Ok(items.Select(SerializeFee));
    }

    public record FeeRequest(int? Month, int? Year, decimal? Amount, string? Status, string? PaidAt, string? Notes);

    [HttpPost("companies/{companyId:int}/fees")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> CreateFee(int companyId, [FromBody] FeeRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        if (!req.Month.HasValue || !req.Year.HasValue || !req.Amount.HasValue)
            return BadRequest(new { error = "month, year and amount are required" });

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
        _db.Fees.Add(rec);
        await _db.SaveChangesAsync();
        return StatusCode(201, SerializeFee(rec));
    }

    [HttpPatch("companies/{companyId:int}/fees/{id:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> PatchFee(int companyId, int id, [FromBody] FeeRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var rec = await _db.Fees.FirstOrDefaultAsync(f => f.CompanyId == companyId && f.Id == id);
        if (rec == null) return NotFound();

        if (req.Month.HasValue) rec.Month = req.Month.Value;
        if (req.Year.HasValue) rec.Year = req.Year.Value;
        if (req.Amount.HasValue) rec.Amount = req.Amount.Value;
        if (!string.IsNullOrWhiteSpace(req.Status)) rec.Status = req.Status;
        if (req.PaidAt != null) rec.PaidAt = req.PaidAt;
        if (req.Notes != null) rec.Notes = req.Notes;
        rec.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return Ok(SerializeFee(rec));
    }

    [HttpDelete("companies/{companyId:int}/fees/{id:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> DeleteFee(int companyId, int id)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var rec = await _db.Fees.FirstOrDefaultAsync(f => f.CompanyId == companyId && f.Id == id);
        if (rec != null)
        {
            _db.Fees.Remove(rec);
            await _db.SaveChangesAsync();
        }
        return NoContent();
    }

    // ===================== INVITES =====================

    [HttpGet("invites")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> ListInvites()
    {
        var invites = CurrentRole == "admin"
            ? await _db.Invites.AsNoTracking().ToListAsync()
            : await _db.Invites.AsNoTracking().Where(i => i.AccountantId == CurrentUserId).ToListAsync();

        var companies = await _db.Companies.AsNoTracking().ToDictionaryAsync(c => c.Id, c => c.Name);
        return Ok(invites.Select(i => new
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
        }));
    }

    public record CreateInviteRequest(int CompanyId, DateTime? ExpiresAt);

    [HttpPost("invites")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> CreateInvite([FromBody] CreateInviteRequest req)
    {
        var company = await _db.Companies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == req.CompanyId);
        if (company == null) return NotFound(new { error = "Empresa não encontrada." });
        if (CurrentRole == "accountant" && company.AccountantId != CurrentUserId)
            return Forbid();

        var code = Convert.ToHexString(RandomNumberGenerator.GetBytes(3));
        var inv = new CfInvite
        {
            Code = code,
            CompanyId = req.CompanyId,
            AccountantId = CurrentUserId,
            Used = false,
            ExpiresAt = req.ExpiresAt,
            CreatedAt = DateTime.UtcNow,
        };
        _db.Invites.Add(inv);
        await _db.SaveChangesAsync();
        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "generate_invite", "invite", inv.Id,
            $"{code} → {company.Name}", new { companyId = req.CompanyId, code }, ClientIp);

        return StatusCode(201, new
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
        });
    }

    [HttpGet("invites/{code}")]
    [AllowAnonymous]
    public async Task<IActionResult> ValidateInvite(string code)
    {
        var upper = code.Trim().ToUpperInvariant();
        var inv = await _db.Invites.AsNoTracking().FirstOrDefaultAsync(i => i.Code == upper);
        if (inv == null) return NotFound(new { error = "Código de convite inválido ou não encontrado." });
        if (inv.Used) return BadRequest(new { error = "Este convite já foi utilizado." });
        if (inv.ExpiresAt.HasValue && inv.ExpiresAt.Value < DateTime.UtcNow)
            return BadRequest(new { error = "Este convite expirou." });

        var company = await _db.Companies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == inv.CompanyId);
        var acc = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == inv.AccountantId);
        return Ok(new
        {
            code = inv.Code,
            companyId = inv.CompanyId,
            companyName = company?.Name ?? "—",
            accountantName = acc?.Name ?? "—",
            used = inv.Used,
            expiresAt = inv.ExpiresAt?.ToString("O"),
        });
    }

    [HttpDelete("invites/{id:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> DeleteInvite(int id)
    {
        var inv = await _db.Invites.FirstOrDefaultAsync(i => i.Id == id);
        if (inv != null)
        {
            _db.Invites.Remove(inv);
            await _db.SaveChangesAsync();
        }
        return NoContent();
    }

    // ===================== AUDIT =====================

    [HttpGet("audit")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> ListAudit([FromQuery] int limit = 200)
    {
        var logs = await _db.AuditLogs.AsNoTracking()
            .OrderByDescending(a => a.CreatedAt)
            .Take(Math.Clamp(limit, 1, 500))
            .ToListAsync();
        return Ok(logs.Select(a => new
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
        }));
    }

    // ===================== CNPJ (BRASILAPI) =====================

    [HttpGet("cnpj/{cnpj}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> LookupCnpj(string cnpj)
    {
        var (_, statusCode, payload) = await _cnpj.LookupAsync(cnpj);
        return StatusCode(statusCode, payload);
    }

    // ===================== IR CALCULATOR =====================

    public record IrCalcRequest(double? AnnualRevenue, double? AnnualExpenses, string? Regime, string? Anexo, string? Tipo);

    [HttpPost("ir/calculate")]
    [Authorize]
    public IActionResult CalculateIr([FromBody] IrCalcRequest req)
    {
        if (!req.AnnualRevenue.HasValue || !req.AnnualExpenses.HasValue || string.IsNullOrWhiteSpace(req.Regime))
            return BadRequest(new { error = "Informe receita anual, despesas anuais e regime tributário." });

        var revenue = req.AnnualRevenue.Value;
        var expenses = req.AnnualExpenses.Value;
        if (revenue < 0 || expenses < 0)
            return BadRequest(new { error = "Receita e despesas anuais devem ser não negativas." });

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

            return Ok(new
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
            });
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

            return Ok(new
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
            });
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

            return Ok(new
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
            });
        }

        return BadRequest(new { error = "Regime tributário inválido." });
    }
}
