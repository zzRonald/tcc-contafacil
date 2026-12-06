using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;
using TCC.Contabilidade.Domain.Entities.ContaFacil;
using TCC.Contabilidade.Infrastructure.Data;

namespace TCC.Contabilidade.Infrastructure.Services;

public class ContaFacilAuthHelper
{
    private readonly string _jwtSecret;

    public ContaFacilAuthHelper(IConfiguration configuration)
    {
        _jwtSecret = Environment.GetEnvironmentVariable("SESSION_SECRET")
            ?? configuration["Jwt:Key"]
            ?? "contafacil_dev_secret_key_change_in_production_2026";
        if (_jwtSecret.Length < 32)
        {
            _jwtSecret = _jwtSecret.PadRight(32, '_');
        }
    }

    public string JwtSecret => _jwtSecret;

    public static string HashPassword(string password)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(password + "contafacil_salt"));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    public static bool VerifyPassword(string password, string storedHash)
    {
        return string.Equals(HashPassword(password), storedHash, StringComparison.OrdinalIgnoreCase);
    }

    public string GenerateToken(CfUser user)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_jwtSecret));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new List<Claim>
        {
            new("userId", user.Id.ToString()),
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new("username", user.Username),
            new(ClaimTypes.Name, user.Name),
            new("role", user.Role),
            new(ClaimTypes.Role, user.Role),
        };

        if (user.CompanyId.HasValue)
        {
            claims.Add(new Claim("companyId", user.CompanyId.Value.ToString()));
        }

        var token = new JwtSecurityToken(
            claims: claims,
            expires: DateTime.UtcNow.AddDays(7),
            signingCredentials: creds
        );

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}

public class ContaFacilAuditService
{
    private readonly ContaFacilDbContext _db;

    public ContaFacilAuditService(ContaFacilDbContext db)
    {
        _db = db;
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
            _db.AuditLogs.Add(new CfAuditLog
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
            await _db.SaveChangesAsync();
        }
        catch
        {
            // Audit log failures should never break business operations
        }
    }
}

public class ContaFacilCnpjService
{
    public const string Source = "BrasilAPI (agregador público; não é a Receita Federal)";
    public const string SourceUrl = "https://brasilapi.com.br/docs";

    private readonly HttpClient _http;

    public ContaFacilCnpjService(HttpClient http)
    {
        _http = http;
        _http.Timeout = TimeSpan.FromSeconds(8);
    }

    public static string Normalize(string input)
    {
        return Regex.Replace(input, @"[.\-/\s]", "").ToUpperInvariant();
    }

    public static bool IsValid(string? input)
    {
        if (string.IsNullOrWhiteSpace(input)) return false;
        if (Regex.IsMatch(input, @"[^\da-z./\-\s]", RegexOptions.IgnoreCase)) return false;
        var cnpj = Normalize(input);
        if (!Regex.IsMatch(cnpj, @"^[A-Z0-9]{12}\d{2}$")) return false;
        if (Regex.IsMatch(cnpj, @"^(\d)\1{13}$")) return false;

        int CalcDigit(string val)
        {
            int sum = 0, weight = 2;
            for (int i = val.Length - 1; i >= 0; i--)
            {
                sum += (val[i] - '0') * weight;
                weight = weight == 9 ? 2 : weight + 1;
            }
            var rem = sum % 11;
            return rem < 2 ? 0 : 11 - rem;
        }

        var d1 = CalcDigit(cnpj[..12]);
        var d2 = CalcDigit(cnpj[..12] + d1);
        return cnpj.EndsWith($"{d1}{d2}");
    }

    public async Task<(bool Ok, int StatusCode, object Payload)> LookupAsync(string rawCnpj)
    {
        if (!IsValid(rawCnpj))
        {
            return (false, 400, new { error = "CNPJ inválido." });
        }

        var normalized = Normalize(rawCnpj);
        try
        {
            using var res = await _http.GetAsync($"https://brasilapi.com.br/api/cnpj/v1/{normalized}");
            if (res.StatusCode == System.Net.HttpStatusCode.NotFound)
            {
                return (false, 404, new { error = "CNPJ não encontrado na BrasilAPI." });
            }
            if (!res.IsSuccessStatusCode)
            {
                return (false, 502, new { error = "Serviço BrasilAPI indisponível no momento." });
            }

            var json = await res.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;

            string? Str(string prop) =>
                root.TryGetProperty(prop, out var el) && el.ValueKind == JsonValueKind.String
                    ? el.GetString()
                    : null;

            var parts = new[]
            {
                Str("descricao_tipo_de_logradouro"),
                Str("logradouro"),
                Str("numero"),
                Str("bairro"),
                Str("municipio"),
                Str("uf")
            }.Where(s => !string.IsNullOrWhiteSpace(s));

            return (true, 200, new
            {
                cnpj = normalized,
                legalName = Str("razao_social") ?? "",
                tradeName = Str("nome_fantasia"),
                address = string.Join(", ", parts),
                phone = Str("ddd_telefone_1"),
                email = Str("email"),
                sector = Str("cnae_fiscal_descricao"),
                registrationStatus = Str("descricao_situacao_cadastral"),
                source = Source,
                sourceUrl = SourceUrl,
            });
        }
        catch
        {
            return (false, 502, new { error = "Não foi possível consultar a BrasilAPI no momento." });
        }
    }
}

public static class ContaFacilPdfHelper
{
    public static byte[] BuildSeedPdf(CfDocument doc)
    {
        static string Safe(string? value)
        {
            if (string.IsNullOrWhiteSpace(value)) return "";
            var normalized = value.Normalize(NormalizationForm.FormD);
            var sb = new StringBuilder();
            foreach (var ch in normalized)
            {
                var cat = System.Globalization.CharUnicodeInfo.GetUnicodeCategory(ch);
                if (cat != System.Globalization.UnicodeCategory.NonSpacingMark && ch < 128)
                {
                    sb.Append(ch is '(' or ')' or '\\' ? ' ' : ch);
                }
            }
            var res = sb.ToString();
            return res.Length > 90 ? res[..90] : res;
        }

        var lines = new List<string>
        {
            "ContaFacil - Documento do Portal (.NET 8 / ASP.NET Core)",
            $"Titulo: {Safe(doc.Title)}",
            $"Categoria: {Safe(doc.Category)}",
            $"Competencia: {Safe(doc.ReferencePeriod ?? "12/2026")}",
            $"Arquivo: {Safe(doc.FileName)}",
            $"Status: {Safe(doc.Status)}",
        };

        if (!string.IsNullOrWhiteSpace(doc.Description))
            lines.Add($"Descricao: {Safe(doc.Description)}");
        if (!string.IsNullOrWhiteSpace(doc.ReviewNote))
            lines.Add($"Observacao da revisao: {Safe(doc.ReviewNote)}");

        var streamBuilder = new StringBuilder();
        streamBuilder.AppendLine("BT");
        streamBuilder.AppendLine("/F1 13 Tf");
        streamBuilder.AppendLine("50 760 Td");
        streamBuilder.AppendLine("18 TL");
        for (int i = 0; i < lines.Count; i++)
        {
            streamBuilder.AppendLine(i == 0 ? $"({lines[i]}) Tj" : $"T* ({lines[i]}) Tj");
        }
        streamBuilder.AppendLine("ET");

        var streamOps = streamBuilder.ToString();
        var objects = new[]
        {
            "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
            "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
            "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
            $"4 0 obj\n<< /Length {Encoding.UTF8.GetByteCount(streamOps)} >>\nstream\n{streamOps}\nendstream\nendobj\n",
            "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        };

        var pdf = new StringBuilder("%PDF-1.4\n");
        var offsets = new List<int> { 0 };
        foreach (var obj in objects)
        {
            offsets.Add(Encoding.UTF8.GetByteCount(pdf.ToString()));
            pdf.Append(obj);
        }
        var xrefPos = Encoding.UTF8.GetByteCount(pdf.ToString());
        pdf.Append($"xref\n0 {objects.Length + 1}\n0000000000 65535 f \n");
        for (int i = 1; i <= objects.Length; i++)
        {
            pdf.Append($"{offsets[i]:D10} 00000 n \n");
        }
        pdf.Append($"trailer\n<< /Size {objects.Length + 1} /Root 1 0 R >>\nstartxref\n{xrefPos}\n%%EOF\n");
        return Encoding.UTF8.GetBytes(pdf.ToString());
    }
}
