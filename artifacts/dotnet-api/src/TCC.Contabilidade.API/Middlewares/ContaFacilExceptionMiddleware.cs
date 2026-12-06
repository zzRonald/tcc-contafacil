using System.Text.Json;
using TCC.Contabilidade.Domain.Exceptions;

namespace TCC.Contabilidade.API.Middlewares;

public sealed class ContaFacilExceptionMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<ContaFacilExceptionMiddleware> _logger;

    public ContaFacilExceptionMiddleware(
        RequestDelegate next,
        ILogger<ContaFacilExceptionMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await _next(context);
        }
        catch (DomainException ex)
        {
            if (context.Response.HasStarted) throw;
            context.Response.StatusCode = ex.StatusCode;
            context.Response.ContentType = "application/json";
            await context.Response.WriteAsync(JsonSerializer.Serialize(new { error = ex.Message }));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unhandled exception on {Method} {Path}", context.Request.Method, context.Request.Path);
            if (context.Response.HasStarted) throw;
            context.Response.StatusCode = 500;
            context.Response.ContentType = "application/json";
            await context.Response.WriteAsync(JsonSerializer.Serialize(new { error = "Erro interno no servidor." }));
        }
    }
}
