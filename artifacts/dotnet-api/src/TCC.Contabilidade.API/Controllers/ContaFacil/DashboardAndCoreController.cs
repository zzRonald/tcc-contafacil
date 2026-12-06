using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TCC.Contabilidade.Application.ContaFacil.DTOs;
using TCC.Contabilidade.Application.ContaFacil.Interfaces;

namespace TCC.Contabilidade.API.Controllers.ContaFacil;

[ApiController]
[Route("api")]
[Authorize]
public sealed class DashboardAndCoreController : CfControllerBase
{
    private readonly ICfDashboardAppService _dashboard;
    private readonly ICfCompanyAppService _companies;
    private readonly ICfWorkforceAppService _workforce;
    private readonly ICfAccountingAppService _accounting;

    public DashboardAndCoreController(
        ICfDashboardAppService dashboard,
        ICfCompanyAppService companies,
        ICfWorkforceAppService workforce,
        ICfAccountingAppService accounting)
    {
        _dashboard = dashboard;
        _companies = companies;
        _workforce = workforce;
        _accounting = accounting;
    }

    // ===================== DASHBOARDS =====================

    [HttpGet("dashboard/client")]
    [Authorize(Roles = "client,admin")]
    public async Task<IActionResult> ClientDashboard() =>
        Ok(await _dashboard.GetClientDashboardAsync(CurrentUser));

    [HttpGet("dashboard/accountant")]
    [Authorize(Roles = "accountant,admin")]
    public async Task<IActionResult> AccountantDashboard() =>
        Ok(await _dashboard.GetAccountantDashboardAsync(CurrentUser));

    // ===================== COMPANIES =====================

    [HttpGet("companies")]
    public async Task<IActionResult> ListCompanies() =>
        Ok(await _companies.ListAsync(CurrentUser));

    [HttpGet("companies/{id:int}")]
    public async Task<IActionResult> GetCompany(int id) =>
        Ok(await _companies.GetByIdAsync(CurrentUser, id));

    [HttpPost("companies")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> CreateCompany([FromBody] CfCompanyRequest req) =>
        StatusCode(201, await _companies.CreateAsync(CurrentUser, req));

    [HttpPut("companies/{id:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> UpdateCompany(int id, [FromBody] CfCompanyRequest req) =>
        Ok(await _companies.UpdateAsync(CurrentUser, id, req));

    [HttpDelete("companies/{id:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> DeleteCompany(int id)
    {
        await _companies.DeleteAsync(CurrentUser, id);
        return NoContent();
    }

    // ===================== EMPLOYEES =====================

    [HttpGet("companies/{companyId:int}/employees")]
    public async Task<IActionResult> ListEmployees(int companyId) =>
        Ok(await _workforce.ListEmployeesAsync(CurrentUser, companyId));

    [HttpPost("companies/{companyId:int}/employees")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> CreateEmployee(int companyId, [FromBody] CfEmployeeRequest req) =>
        StatusCode(201, await _workforce.CreateEmployeeAsync(CurrentUser, companyId, req));

    [HttpPut("companies/{companyId:int}/employees/{employeeId:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> UpdateEmployee(int companyId, int employeeId, [FromBody] CfEmployeeRequest req) =>
        Ok(await _workforce.UpdateEmployeeAsync(CurrentUser, companyId, employeeId, req));

    [HttpDelete("companies/{companyId:int}/employees/{employeeId:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> DeleteEmployee(int companyId, int employeeId)
    {
        await _workforce.DeleteEmployeeAsync(CurrentUser, companyId, employeeId);
        return NoContent();
    }

    // ===================== VACATIONS =====================

    [HttpGet("companies/{companyId:int}/vacations")]
    public async Task<IActionResult> ListVacations(int companyId) =>
        Ok(await _workforce.ListVacationsAsync(CurrentUser, companyId));

    [HttpPost("companies/{companyId:int}/vacations")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> CreateVacation(int companyId, [FromBody] CfVacationRequest req) =>
        StatusCode(201, await _workforce.CreateVacationAsync(CurrentUser, companyId, req));

    [HttpPut("companies/{companyId:int}/vacations/{vacationId:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> UpdateVacation(int companyId, int vacationId, [FromBody] CfVacationRequest req) =>
        Ok(await _workforce.UpdateVacationAsync(CurrentUser, companyId, vacationId, req));

    [HttpDelete("companies/{companyId:int}/vacations/{vacationId:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> DeleteVacation(int companyId, int vacationId)
    {
        await _workforce.DeleteVacationAsync(CurrentUser, companyId, vacationId);
        return NoContent();
    }

    // ===================== INVOICES =====================

    [HttpGet("companies/{companyId:int}/invoices")]
    public async Task<IActionResult> ListInvoices(int companyId) =>
        Ok(await _accounting.ListInvoicesAsync(CurrentUser, companyId));

    [HttpPost("companies/{companyId:int}/invoices")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> CreateInvoice(int companyId, [FromBody] CfInvoiceRequest req) =>
        StatusCode(201, await _accounting.CreateInvoiceAsync(CurrentUser, companyId, req));

    [HttpPut("companies/{companyId:int}/invoices/{invoiceId:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> UpdateInvoice(int companyId, int invoiceId, [FromBody] CfInvoiceRequest req) =>
        Ok(await _accounting.UpdateInvoiceAsync(CurrentUser, companyId, invoiceId, req));

    [HttpDelete("companies/{companyId:int}/invoices/{invoiceId:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> DeleteInvoice(int companyId, int invoiceId)
    {
        await _accounting.DeleteInvoiceAsync(CurrentUser, companyId, invoiceId);
        return NoContent();
    }

    // ===================== FINANCIALS =====================

    [HttpGet("companies/{companyId:int}/financials")]
    public async Task<IActionResult> ListFinancials(int companyId) =>
        Ok(await _accounting.ListFinancialsAsync(CurrentUser, companyId));

    [HttpPost("companies/{companyId:int}/financials")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> CreateFinancial(int companyId, [FromBody] CfFinancialRequest req) =>
        StatusCode(201, await _accounting.CreateFinancialAsync(CurrentUser, companyId, req));

    [HttpPut("companies/{companyId:int}/financials/{financialId:int}")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> UpdateFinancial(int companyId, int financialId, [FromBody] CfFinancialRequest req) =>
        Ok(await _accounting.UpdateFinancialAsync(CurrentUser, companyId, financialId, req));
}
