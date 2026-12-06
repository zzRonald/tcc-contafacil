using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using TCC.Contabilidade.API.Middlewares;
using TCC.Contabilidade.Application.ContaFacil;
using TCC.Contabilidade.Application.Interfaces;
using TCC.Contabilidade.Application.Services;
using TCC.Contabilidade.Infrastructure;
using TCC.Contabilidade.Infrastructure.Cache;
using TCC.Contabilidade.Infrastructure.Data;
using TCC.Contabilidade.Infrastructure.Integrations;
using TCC.Contabilidade.Infrastructure.Repositories;
using TCC.Contabilidade.Infrastructure.Services;

var builder = WebApplication.CreateBuilder(args);

var port = Environment.GetEnvironmentVariable("PORT") ?? "8080";
builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

// QuestPDF License
QuestPDF.Settings.License = QuestPDF.Infrastructure.LicenseType.Community;

// =============================
// JWT CONFIG (ContaFácil + TCC)
// =============================
var authHelper = new ContaFacilAuthHelper(builder.Configuration);
var key = Encoding.UTF8.GetBytes(authHelper.JwtSecret);

builder.Services.AddSingleton(authHelper);
builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.RequireHttpsMetadata = false;
    options.SaveToken = true;
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = new SymmetricSecurityKey(key),
        ValidateIssuer = false,
        ValidateAudience = false,
        RoleClaimType = ClaimTypes.Role,
        NameClaimType = ClaimTypes.Name,
    };

    options.Events = new JwtBearerEvents
    {
        OnForbidden = async context =>
        {
            context.Response.StatusCode = 403;
            context.Response.ContentType = "application/json";
            var result = System.Text.Json.JsonSerializer.Serialize(new
            {
                error = "Seu nível de acesso não permite esta operação."
            });
            await context.Response.WriteAsync(result);
        }
    };
});

builder.Services.AddAuthorization();

// =============================
// DATABASE — DUAL PROVIDER EF CORE
// (PostgreSQL no Replit via DATABASE_URL | SQL Server local via DefaultConnection)
// =============================
var dbProvider = builder.Configuration["Database:Provider"];
var databaseUrl = Environment.GetEnvironmentVariable("DATABASE_URL");
var sqlServerConn = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? "Server=(localdb)\\mssqllocaldb;Database=ContaFacilDb;Trusted_Connection=True;TrustServerCertificate=True;";

var usePostgres = DatabaseProviderHelper.IsPostgreSql(dbProvider, databaseUrl);

if (usePostgres && !string.IsNullOrWhiteSpace(databaseUrl))
{
    var pgConn = DatabaseProviderHelper.BuildPostgresConnectionString(databaseUrl);
    builder.Services.AddDbContext<ContaFacilDbContext>(options => options.UseNpgsql(pgConn));
    builder.Services.AddDbContext<AppDbContext>(options => options.UseNpgsql(pgConn));
}
else
{
    builder.Services.AddDbContext<ContaFacilDbContext>(options => options.UseSqlServer(sqlServerConn));
    builder.Services.AddDbContext<AppDbContext>(options =>
        options.UseSqlServer(sqlServerConn, b => b.MigrationsAssembly("TCC.Contabilidade.Infrastructure")));
}

// =============================
// DEPENDENCY INJECTION — CONTAFÁCIL + CLEAN ARCHITECTURE
// =============================
builder.Services.AddContaFacilApplication();
builder.Services.AddContaFacilInfrastructure(builder.Configuration);

builder.Services.AddScoped<IUsuarioRepository, UsuarioRepository>();
builder.Services.AddScoped<IConviteRepository, ConviteRepository>();
builder.Services.AddScoped<ICompanyConfigRepository, CompanyConfigRepository>();
builder.Services.AddScoped<IRefreshTokenRepository, RefreshTokenRepository>();
builder.Services.AddScoped<IAuditRepository, AuditRepository>();
builder.Services.AddScoped<INotificationRepository, NotificationRepository>();
builder.Services.AddScoped<IComentarioRepository, ComentarioRepository>();

builder.Services.AddScoped<ITokenService, TokenService>();
builder.Services.AddScoped<UserService>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<ConviteService>();
builder.Services.AddScoped<CompanyConfigService>();
builder.Services.AddScoped<AuditService>();
builder.Services.AddScoped<IDashboardService, DashboardService>();
builder.Services.AddScoped<INotificationService, NotificationService>();
builder.Services.AddScoped<IEmailService, EmailService>();

builder.Services.AddScoped<IEmpresaRepository, EmpresaRepository>();
builder.Services.AddScoped<EmpresaService>();
builder.Services.AddScoped<ICompetenciaRepository, CompetenciaRepository>();
builder.Services.AddScoped<CompetenciaService>();
builder.Services.AddScoped<ISolicitacaoDocumentoRepository, SolicitacaoDocumentoRepository>();
builder.Services.AddScoped<SolicitacaoDocumentoService>();
builder.Services.AddScoped<IDocumentoRepository, DocumentoRepository>();
builder.Services.AddScoped<IObrigacaoRepository, ObrigacaoRepository>();
builder.Services.AddScoped<ObrigacaoService>();
builder.Services.AddScoped<IGuiaPagamentoRepository, GuiaPagamentoRepository>();
builder.Services.AddScoped<GuiaPagamentoService>();
builder.Services.AddScoped<DocumentoService>();
builder.Services.AddScoped<ComentarioService>();
builder.Services.AddScoped<IRelatorioService, RelatorioService>();
builder.Services.AddScoped<IPdfService, PdfService>();
builder.Services.AddScoped<IStorageService, LocalStorageService>();

builder.Services.AddHttpClient<CnpjIntegrationService>();
builder.Services.AddScoped<ICnpjApiClient>(sp => sp.GetRequiredService<CnpjIntegrationService>());
builder.Services.AddScoped<IExternalIntegration>(sp => sp.GetRequiredService<CnpjIntegrationService>());
builder.Services.AddScoped<CnpjService>();
builder.Services.AddScoped<IntegrationService>();

builder.Services.AddScoped<ITenantContext, TenantContextService>();
builder.Services.AddSingleton<ICacheService, MemoryCacheProvider>();
builder.Services.AddSingleton<CacheService>();
builder.Services.AddSingleton<IRateLimitService, RateLimitService>();

// =============================
// CONTROLLERS + CORS
// =============================
builder.Services.AddControllers();
builder.Services.AddHttpContextAccessor();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddMemoryCache();

builder.Services.AddCors(options =>
{
    options.AddPolicy("DefaultPolicy", policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyHeader()
              .AllowAnyMethod();
    });
});

// =============================
// SWAGGER / OPENAPI + JWT
// =============================
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "ContaFácil — TCC Contabilidade API (.NET 8)",
        Version = "v1",
        Description = "API REST em ASP.NET Core 8 + Entity Framework Core (SQL Server / PostgreSQL) + JWT + OpenAPI."
    });

    options.CustomSchemaIds(t => t.FullName?.Replace("+", ".") ?? t.Name);

    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Informe o token JWT gerado em POST /api/auth/login"
    });

    options.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference
                {
                    Type = ReferenceType.SecurityScheme,
                    Id = "Bearer"
                }
            },
            Array.Empty<string>()
        }
    });
});

var app = builder.Build();

// Garante criação automática do schema ao rodar em SQL Server local
if (!usePostgres)
{
    using var scope = app.Services.CreateScope();
    var cfDb = scope.ServiceProvider.GetRequiredService<ContaFacilDbContext>();
    cfDb.Database.EnsureCreated();
}

// =============================
// MIDDLEWARE PIPELINE
// =============================
app.UseMiddleware<ContaFacilExceptionMiddleware>();
app.UseMiddleware<SecurityHeadersMiddleware>();
app.UseCors("DefaultPolicy");

app.UseSwagger(c =>
{
    c.RouteTemplate = "api/swagger/{documentName}/swagger.json";
});
app.UseSwaggerUI(c =>
{
    c.RoutePrefix = "api/swagger";
    c.SwaggerEndpoint("/api/swagger/v1/swagger.json", "ContaFácil API v1 (.NET 8)");
});

app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

app.Logger.LogInformation("ContaFácil ASP.NET Core 8 API listening on port {Port} (Provider: {Provider})",
    port, usePostgres ? "PostgreSQL (EF Core Npgsql)" : "SQL Server (EF Core SqlServer)");

app.Run();

public partial class Program { }
