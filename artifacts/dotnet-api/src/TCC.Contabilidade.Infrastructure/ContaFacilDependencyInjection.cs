using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using TCC.Contabilidade.Application.ContaFacil.Interfaces;
using TCC.Contabilidade.Domain.Interfaces.ContaFacil;
using TCC.Contabilidade.Infrastructure.Repositories.ContaFacil;
using TCC.Contabilidade.Infrastructure.Services;

namespace TCC.Contabilidade.Infrastructure;

public static class ContaFacilDependencyInjection
{
    public static IServiceCollection AddContaFacilInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var authHelper = new ContaFacilAuthHelper(configuration);
        services.AddSingleton(authHelper);
        services.AddSingleton<ICfAuthTokenProvider>(authHelper);
        services.AddSingleton<ICfFileStorageService, ContaFacilLocalFileStorageService>();

        services.AddHttpClient<ContaFacilCnpjService>();
        services.AddScoped<ICfCnpjLookupGateway>(sp => sp.GetRequiredService<ContaFacilCnpjService>());

        services.AddScoped<IContaFacilUnitOfWork, ContaFacilUnitOfWork>();
        services.AddScoped<ICfUserRepository, CfUserRepository>();
        services.AddScoped<ICfCompanyRepository, CfCompanyRepository>();
        services.AddScoped<ICfEmployeeRepository, CfEmployeeRepository>();
        services.AddScoped<ICfVacationRepository, CfVacationRepository>();
        services.AddScoped<ICfInvoiceRepository, CfInvoiceRepository>();
        services.AddScoped<ICfFinancialRepository, CfFinancialRepository>();
        services.AddScoped<ICfObligationRepository, CfObligationRepository>();
        services.AddScoped<ICfFeeRepository, CfFeeRepository>();
        services.AddScoped<ICfInviteRepository, CfInviteRepository>();
        services.AddScoped<ICfDocumentRepository, CfDocumentRepository>();
        services.AddScoped<ICfMessageRepository, CfMessageRepository>();
        services.AddScoped<ICfAuditLogRepository, CfAuditLogRepository>();

        return services;
    }
}
