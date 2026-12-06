using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TCC.Contabilidade.Domain.Entities.ContaFacil;
using TCC.Contabilidade.Infrastructure.Data;
using TCC.Contabilidade.Infrastructure.Services;

namespace TCC.Contabilidade.API.Controllers.ContaFacil;

[ApiController]
[Route("api")]
public class DocumentsAndMessagesController : CfControllerBase
{
    private readonly ContaFacilDbContext _db;
    private readonly ContaFacilAuditService _audit;
    private static readonly string UploadsRoot = Path.Combine(AppContext.BaseDirectory, "uploads");

    public DocumentsAndMessagesController(ContaFacilDbContext db, ContaFacilAuditService audit)
    {
        _db = db;
        _audit = audit;
        Directory.CreateDirectory(UploadsRoot);
    }

    private static object SerializeDoc(CfDocument d, Dictionary<int, string> userNames) => new
    {
        id = d.Id,
        companyId = d.CompanyId,
        title = d.Title,
        category = d.Category,
        referencePeriod = d.ReferencePeriod,
        description = d.Description,
        fileName = d.FileName,
        objectPath = d.ObjectPath,
        contentType = d.ContentType,
        size = d.Size,
        version = d.Version,
        previousVersionId = d.PreviousVersionId,
        status = d.Status,
        reviewNote = d.ReviewNote,
        uploadedById = d.UploadedById,
        reviewedById = d.ReviewedById,
        uploadedByName = userNames.GetValueOrDefault(d.UploadedById),
        reviewedByName = d.ReviewedById.HasValue ? userNames.GetValueOrDefault(d.ReviewedById.Value) : null,
        reviewedAt = d.ReviewedAt?.ToString("O"),
        createdAt = d.CreatedAt.ToString("O"),
        updatedAt = d.UpdatedAt.ToString("O"),
    };

    [HttpGet("companies/{companyId:int}/documents")]
    [Authorize]
    public async Task<IActionResult> ListDocuments(int companyId, [FromQuery] string? category, [FromQuery] string? status)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var query = _db.Documents.AsNoTracking().Where(d => d.CompanyId == companyId);
        if (!string.IsNullOrWhiteSpace(category)) query = query.Where(d => d.Category == category);
        if (!string.IsNullOrWhiteSpace(status)) query = query.Where(d => d.Status == status);

        var docs = await query.OrderByDescending(d => d.CreatedAt).ToListAsync();
        var userNames = await _db.Users.AsNoTracking().ToDictionaryAsync(u => u.Id, u => u.Name);
        return Ok(docs.Select(d => SerializeDoc(d, userNames)));
    }

    public record UploadUrlRequest(string FileName, string ContentType, int Size);

    [HttpPost("companies/{companyId:int}/documents/upload-url")]
    [Authorize]
    public async Task<IActionResult> CreateUploadUrl(int companyId, [FromBody] UploadUrlRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        if (req.Size <= 0 || req.Size > 15 * 1024 * 1024)
            return BadRequest(new { error = "Envie arquivos de até 15 MB." });

        var key = $"{companyId}_{Guid.NewGuid():N}_{Path.GetFileName(req.FileName)}";
        var objectPath = $"local:{key}";
        var uploadUrl = $"/api/documents/upload/{Uri.EscapeDataString(key)}";
        return Ok(new { uploadUrl, objectPath });
    }

    [HttpPut("documents/upload/{key}")]
    [AllowAnonymous]
    [RequestSizeLimit(16 * 1024 * 1024)]
    public async Task<IActionResult> UploadRawFile(string key)
    {
        var safeKey = Path.GetFileName(Uri.UnescapeDataString(key));
        var fullPath = Path.Combine(UploadsRoot, safeKey);
        await using var fs = System.IO.File.Create(fullPath);
        await Request.Body.CopyToAsync(fs);
        return Ok(new { ok = true });
    }

    public record CreateDocRequest(
        string Title, string Category, string? ReferencePeriod, string? Description,
        string FileName, string ObjectPath, string ContentType, int Size, int? PreviousVersionId, int? ReplacesDocumentId);

    [HttpPost("companies/{companyId:int}/documents")]
    [Authorize]
    public async Task<IActionResult> CreateDocument(int companyId, [FromBody] CreateDocRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();

        var prevId = req.PreviousVersionId ?? req.ReplacesDocumentId;
        var version = 1;
        if (prevId.HasValue)
        {
            var prev = await _db.Documents.AsNoTracking()
                .FirstOrDefaultAsync(d => d.Id == prevId.Value && d.CompanyId == companyId);
            if (prev != null) version = prev.Version + 1;
        }

        var doc = new CfDocument
        {
            CompanyId = companyId,
            Title = req.Title.Trim(),
            Category = req.Category,
            ReferencePeriod = req.ReferencePeriod,
            Description = req.Description,
            FileName = req.FileName,
            ObjectPath = req.ObjectPath,
            ContentType = req.ContentType,
            Size = req.Size,
            Version = version,
            PreviousVersionId = prevId,
            Status = "pending_review",
            UploadedById = CurrentUserId,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
        };
        _db.Documents.Add(doc);
        await _db.SaveChangesAsync();

        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "upload", "document", doc.Id, doc.Title,
            new { companyId, version }, ClientIp);

        var userNames = await _db.Users.AsNoTracking().ToDictionaryAsync(u => u.Id, u => u.Name);
        return StatusCode(201, SerializeDoc(doc, userNames));
    }

    public record ReviewDocRequest(string Status, string? ReviewNote);

    [HttpPatch("companies/{companyId:int}/documents/{documentId:int}/review")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> ReviewDocument(int companyId, int documentId, [FromBody] ReviewDocRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var doc = await _db.Documents.FirstOrDefaultAsync(d => d.Id == documentId && d.CompanyId == companyId);
        if (doc == null) return NotFound(new { error = "Documento não encontrado." });

        doc.Status = req.Status;
        doc.ReviewNote = req.ReviewNote;
        doc.ReviewedById = CurrentUserId;
        doc.ReviewedAt = DateTime.UtcNow;
        doc.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        await _audit.LogAsync(CurrentUserId, CurrentUsername, CurrentRole, "review", "document", doc.Id, doc.Title,
            new { companyId, status = doc.Status }, ClientIp);

        var userNames = await _db.Users.AsNoTracking().ToDictionaryAsync(u => u.Id, u => u.Name);
        return Ok(SerializeDoc(doc, userNames));
    }

    [HttpGet("companies/{companyId:int}/documents/{documentId:int}/download")]
    [Authorize]
    public async Task<IActionResult> DownloadDocument(int companyId, int documentId)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var doc = await _db.Documents.AsNoTracking().FirstOrDefaultAsync(d => d.Id == documentId && d.CompanyId == companyId);
        if (doc == null) return NotFound(new { error = "Documento não encontrado." });

        if (doc.ObjectPath.StartsWith("seed:", StringComparison.OrdinalIgnoreCase))
        {
            var bytes = ContaFacilPdfHelper.BuildSeedPdf(doc);
            return File(bytes, "application/pdf", doc.FileName);
        }

        if (doc.ObjectPath.StartsWith("local:", StringComparison.OrdinalIgnoreCase))
        {
            var key = Path.GetFileName(doc.ObjectPath["local:".Length..]);
            var fullPath = Path.Combine(UploadsRoot, key);
            if (!System.IO.File.Exists(fullPath))
                return NotFound(new { error = "Arquivo não encontrado no armazenamento." });
            var bytes = await System.IO.File.ReadAllBytesAsync(fullPath);
            return File(bytes, doc.ContentType, doc.FileName);
        }

        return NotFound(new { error = "Arquivo não encontrado." });
    }

    // ===================== MESSAGES =====================

    [HttpGet("companies/{companyId:int}/messages")]
    [Authorize]
    public async Task<IActionResult> ListMessages(int companyId)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        var msgs = await _db.CompanyMessages.AsNoTracking()
            .Where(m => m.CompanyId == companyId)
            .OrderBy(m => m.CreatedAt)
            .ToListAsync();

        return Ok(msgs.Select(m => new
        {
            id = m.Id,
            companyId = m.CompanyId,
            documentId = m.DocumentId,
            senderId = m.SenderId,
            senderName = m.SenderName,
            senderRole = m.SenderRole,
            body = m.Body,
            createdAt = m.CreatedAt.ToString("O"),
        }));
    }

    public record CreateMessageRequest(string Body, int? DocumentId);

    [HttpPost("companies/{companyId:int}/messages")]
    [Authorize]
    public async Task<IActionResult> CreateMessage(int companyId, [FromBody] CreateMessageRequest req)
    {
        if (!await CanAccessCompanyAsync(_db, companyId)) return Forbid();
        if (string.IsNullOrWhiteSpace(req.Body))
            return BadRequest(new { error = "Digite uma mensagem." });

        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == CurrentUserId);
        var msg = new CfCompanyMessage
        {
            CompanyId = companyId,
            DocumentId = req.DocumentId,
            SenderId = CurrentUserId,
            SenderName = user?.Name ?? CurrentUsername,
            SenderRole = CurrentRole,
            Body = req.Body.Trim(),
            CreatedAt = DateTime.UtcNow,
        };
        _db.CompanyMessages.Add(msg);
        await _db.SaveChangesAsync();

        return StatusCode(201, new
        {
            id = msg.Id,
            companyId = msg.CompanyId,
            documentId = msg.DocumentId,
            senderId = msg.SenderId,
            senderName = msg.SenderName,
            senderRole = msg.SenderRole,
            body = msg.Body,
            createdAt = msg.CreatedAt.ToString("O"),
        });
    }
}
