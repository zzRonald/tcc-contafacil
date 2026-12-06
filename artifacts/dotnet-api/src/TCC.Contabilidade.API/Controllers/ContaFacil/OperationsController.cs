using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TCC.Contabilidade.Application.ContaFacil.DTOs;
using TCC.Contabilidade.Application.ContaFacil.Interfaces;

namespace TCC.Contabilidade.API.Controllers.ContaFacil;

[ApiController]
[Route("api")]
public sealed class OperationsController : CfControllerBase
{
    private readonly ICfOperationsAppService _ops;
    private readonly ICfTaxCalculatorService _tax;
    private readonly ICfAuditAppService _audit;

    public OperationsController(
        ICfOperationsAppService ops,
        ICfTaxCalculatorService tax,
        ICfAuditAppService audit)
    {
        _ops = ops;
        _tax = tax;
        _audit = audit;
    }

    // ===================== OBLIGATIONS =====================

    [HttpGet("obligations")]
    [Authorize]
    public async Task<IActionResult> ListAllObligations() =>
        Ok(await _ops.ListAllObligationsAsync(CurrentUser));

    [HttpGet("companies/{companyId:int}/obligations")]
    [Authorize]
    public async Task<IActionResult> ListCompanyObligations(int companyId) =>
        Ok(await _ops.ListCompanyObligationsAsync(CurrentUser, companyId));

    [HttpPost("companies/{companyId:int}/obligations")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> CreateObligation(int companyId, [FromBody] CfObligationRequest req) =>
        StatusCode(201, await _ops.CreateObligationAsync(CurrentUser, companyId, req));

    [HttpPatch("companies/{companyId:int}/obligations/{id:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> PatchObligation(int companyId, int id, [FromBody] CfObligationRequest req) =>
        Ok(await _ops.PatchObligationAsync(CurrentUser, companyId, id, req));

    [HttpDelete("companies/{companyId:int}/obligations/{id:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> DeleteObligation(int companyId, int id)
    {
        await _ops.DeleteObligationAsync(CurrentUser, companyId, id);
        return NoContent();
    }

    // ===================== FEES =====================

    [HttpGet("fees")]
    [Authorize]
    public async Task<IActionResult> ListAllFees() =>
        Ok(await _ops.ListAllFeesAsync(CurrentUser));

    [HttpGet("companies/{companyId:int}/fees")]
    [Authorize]
    public async Task<IActionResult> ListCompanyFees(int companyId) =>
        Ok(await _ops.ListCompanyFeesAsync(CurrentUser, companyId));

    [HttpPost("companies/{companyId:int}/fees")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> CreateFee(int companyId, [FromBody] CfFeeRequest req) =>
        StatusCode(201, await _ops.CreateFeeAsync(CurrentUser, companyId, req));

    [HttpPatch("companies/{companyId:int}/fees/{id:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> PatchFee(int companyId, int id, [FromBody] CfFeeRequest req) =>
        Ok(await _ops.PatchFeeAsync(CurrentUser, companyId, id, req));

    [HttpDelete("companies/{companyId:int}/fees/{id:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> DeleteFee(int companyId, int id)
    {
        await _ops.DeleteFeeAsync(CurrentUser, companyId, id);
        return NoContent();
    }

    // ===================== INVITES =====================

    [HttpGet("invites")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> ListInvites() =>
        Ok(await _ops.ListInvitesAsync(CurrentUser));

    [HttpPost("invites")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> CreateInvite([FromBody] CfCreateInviteRequest req) =>
        StatusCode(201, await _ops.CreateInviteAsync(CurrentUser, req));

    [HttpGet("invites/{code}")]
    [AllowAnonymous]
    public async Task<IActionResult> ValidateInvite(string code) =>
        Ok(await _ops.ValidateInviteAsync(code));

    [HttpDelete("invites/{id:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> DeleteInvite(int id)
    {
        await _ops.DeleteInviteAsync(id);
        return NoContent();
    }

    // ===================== AUDIT =====================

    [HttpGet("audit")]
    [Authorize(Roles = "admin")]
    public async Task<IActionResult> ListAudit([FromQuery] int limit = 200) =>
        Ok(await _audit.ListRecentAsync(limit));

    // ===================== CNPJ (BRASILAPI) =====================

    [HttpGet("cnpj/{cnpj}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> LookupCnpj(string cnpj)
    {
        var (_, statusCode, payload) = await _ops.LookupCnpjAsync(cnpj);
        return StatusCode(statusCode, payload);
    }

    // ===================== IR CALCULATOR =====================

    [HttpPost("ir/calculate")]
    [Authorize]
    public IActionResult CalculateIr([FromBody] CfIrCalcRequest req) =>
        Ok(_tax.CalculateIr(req));
}
