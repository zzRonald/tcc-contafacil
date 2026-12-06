using TCC.Contabilidade.Application.ContaFacil.DTOs;
using TCC.Contabilidade.Application.ContaFacil.Interfaces;
using TCC.Contabilidade.Domain.Entities.ContaFacil;
using TCC.Contabilidade.Domain.Exceptions;
using TCC.Contabilidade.Domain.Interfaces.ContaFacil;

namespace TCC.Contabilidade.Application.ContaFacil.Services;

public sealed class CfDocumentAppService : ICfDocumentAppService
{
    private readonly ICfDocumentRepository _documents;
    private readonly ICfUserRepository _users;
    private readonly IContaFacilUnitOfWork _uow;
    private readonly ICfAccessControlService _access;
    private readonly ICfAuditAppService _audit;
    private readonly ICfFileStorageService _storage;

    public CfDocumentAppService(
        ICfDocumentRepository documents,
        ICfUserRepository users,
        IContaFacilUnitOfWork uow,
        ICfAccessControlService access,
        ICfAuditAppService audit,
        ICfFileStorageService storage)
    {
        _documents = documents;
        _users = users;
        _uow = uow;
        _access = access;
        _audit = audit;
        _storage = storage;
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

    public async Task<List<object>> ListAsync(CurrentUserContext actor, int companyId, string? category, string? status)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var docs = await _documents.ListByCompanyAsync(companyId, category, status);
        var userNames = await _users.GetUserNamesDictionaryAsync();
        return docs.Select(d => SerializeDoc(d, userNames)).ToList();
    }

    public async Task<object> CreateUploadUrlAsync(CurrentUserContext actor, int companyId, CfUploadUrlRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        if (req.Size <= 0 || req.Size > 15 * 1024 * 1024)
            throw new BadRequestException("Envie arquivos de até 15 MB.");

        var (uploadUrl, objectPath) = _storage.CreateUploadSlot(companyId, req.FileName);
        return new { uploadUrl, objectPath };
    }

    public Task UploadRawFileAsync(string key, Stream body, CancellationToken ct = default) =>
        _storage.SaveRawFileAsync(key, body, ct);

    public async Task<object> CreateAsync(CurrentUserContext actor, int companyId, CfCreateDocumentRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);

        var prevId = req.PreviousVersionId ?? req.ReplacesDocumentId;
        var version = 1;
        if (prevId.HasValue)
        {
            var prev = await _documents.GetByIdAsync(companyId, prevId.Value, asNoTracking: true);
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
            UploadedById = actor.UserId,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
        };
        await _documents.AddAsync(doc);
        await _uow.SaveChangesAsync();

        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "upload", "document", doc.Id, doc.Title,
            new { companyId, version }, actor.IpAddress);

        var userNames = await _users.GetUserNamesDictionaryAsync();
        return SerializeDoc(doc, userNames);
    }

    public async Task<object> ReviewAsync(CurrentUserContext actor, int companyId, int documentId, CfReviewDocumentRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var doc = await _documents.GetByIdAsync(companyId, documentId)
            ?? throw new NotFoundDomainException("Documento não encontrado.");

        doc.Status = req.Status;
        doc.ReviewNote = req.ReviewNote;
        doc.ReviewedById = actor.UserId;
        doc.ReviewedAt = DateTime.UtcNow;
        doc.UpdatedAt = DateTime.UtcNow;
        await _uow.SaveChangesAsync();

        await _audit.LogAsync(actor.UserId, actor.Username, actor.Role, "review", "document", doc.Id, doc.Title,
            new { companyId, status = doc.Status }, actor.IpAddress);

        var userNames = await _users.GetUserNamesDictionaryAsync();
        return SerializeDoc(doc, userNames);
    }

    public async Task<CfFileDownloadResult> DownloadAsync(CurrentUserContext actor, int companyId, int documentId, CancellationToken ct = default)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var doc = await _documents.GetByIdAsync(companyId, documentId, asNoTracking: true)
            ?? throw new NotFoundDomainException("Documento não encontrado.");

        if (doc.ObjectPath.StartsWith("seed:", StringComparison.OrdinalIgnoreCase))
        {
            var pdfBytes = _storage.BuildSeedPdf(doc);
            return new CfFileDownloadResult(pdfBytes, "application/pdf", doc.FileName);
        }

        if (doc.ObjectPath.StartsWith("local:", StringComparison.OrdinalIgnoreCase))
        {
            var bytes = await _storage.ReadLocalFileAsync(doc.ObjectPath, ct)
                ?? throw new NotFoundDomainException("Arquivo não encontrado no armazenamento.");
            return new CfFileDownloadResult(bytes, doc.ContentType, doc.FileName);
        }

        throw new NotFoundDomainException("Arquivo não encontrado.");
    }
}

public sealed class CfMessageAppService : ICfMessageAppService
{
    private readonly ICfMessageRepository _messages;
    private readonly ICfUserRepository _users;
    private readonly IContaFacilUnitOfWork _uow;
    private readonly ICfAccessControlService _access;

    public CfMessageAppService(
        ICfMessageRepository messages,
        ICfUserRepository users,
        IContaFacilUnitOfWork uow,
        ICfAccessControlService access)
    {
        _messages = messages;
        _users = users;
        _uow = uow;
        _access = access;
    }

    public async Task<List<object>> ListAsync(CurrentUserContext actor, int companyId)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        var msgs = await _messages.ListByCompanyAsync(companyId);
        return msgs.Select(m => (object)new
        {
            id = m.Id,
            companyId = m.CompanyId,
            documentId = m.DocumentId,
            senderId = m.SenderId,
            senderName = m.SenderName,
            senderRole = m.SenderRole,
            body = m.Body,
            createdAt = m.CreatedAt.ToString("O"),
        }).ToList();
    }

    public async Task<object> CreateAsync(CurrentUserContext actor, int companyId, CfCreateMessageRequest req)
    {
        await _access.EnsureCompanyAccessAsync(actor, companyId);
        if (string.IsNullOrWhiteSpace(req.Body))
            throw new BadRequestException("Digite uma mensagem.");

        var user = await _users.GetByIdAsync(actor.UserId, asNoTracking: true);
        var msg = new CfCompanyMessage
        {
            CompanyId = companyId,
            DocumentId = req.DocumentId,
            SenderId = actor.UserId,
            SenderName = user?.Name ?? actor.Username,
            SenderRole = actor.Role,
            Body = req.Body.Trim(),
            CreatedAt = DateTime.UtcNow,
        };
        await _messages.AddAsync(msg);
        await _uow.SaveChangesAsync();

        return new
        {
            id = msg.Id,
            companyId = msg.CompanyId,
            documentId = msg.DocumentId,
            senderId = msg.SenderId,
            senderName = msg.SenderName,
            senderRole = msg.SenderRole,
            body = msg.Body,
            createdAt = msg.CreatedAt.ToString("O"),
        };
    }
}
