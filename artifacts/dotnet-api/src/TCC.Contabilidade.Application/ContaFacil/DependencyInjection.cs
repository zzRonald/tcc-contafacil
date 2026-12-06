using Microsoft.Extensions.DependencyInjection;
using TCC.Contabilidade.Application.ContaFacil.Interfaces;
using TCC.Contabilidade.Application.ContaFacil.Services;

namespace TCC.Contabilidade.Application.ContaFacil;

public static class DependencyInjection
{
    public static IServiceCollection AddContaFacilApplication(this IServiceCollection services)
    {
        services.AddScoped<ICfAccessControlService, CfAccessControlService>();
        services.AddScoped<ICfAuditAppService, CfAuditAppService>();
        services.AddScoped<ICfAuthAppService, CfAuthAppService>();
        services.AddScoped<ICfDashboardAppService, CfDashboardAppService>();
        services.AddScoped<ICfCompanyAppService, CfCompanyAppService>();
        services.AddScoped<ICfWorkforceAppService, CfWorkforceAppService>();
        services.AddScoped<ICfAccountingAppService, CfAccountingAppService>();
        services.AddScoped<ICfOperationsAppService, CfOperationsAppService>();
        services.AddScoped<ICfTaxCalculatorService, CfTaxCalculatorService>();
        services.AddScoped<ICfDocumentAppService, CfDocumentAppService>();
        services.AddScoped<ICfMessageAppService, CfMessageAppService>();
        return services;
    }
}
