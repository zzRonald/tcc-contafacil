using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TCC.Contabilidade.Application.ContaFacil.DTOs;
using TCC.Contabilidade.Application.ContaFacil.Interfaces;

namespace TCC.Contabilidade.API.Controllers.ContaFacil;

[ApiController]
[Route("api")]
public sealed class DocumentsAndMessagesController : CfControllerBase
{
    private readonly ICfDocumentAppService _documents;
    private readonly ICfMessageAppService _messages;

    public DocumentsAndMessagesController(
        ICfDocumentAppService documents,
        ICfMessageAppService messages)
    {
        _documents = documents;
        _messages = messages;
    }

    [HttpGet("companies/{companyId:int}/documents")]
    [Authorize]
    public async Task<IActionResult> ListDocuments(int companyId, [FromQuery] string? category, [FromQuery] string? status) =>
        Ok(await _documents.ListAsync(CurrentUser, companyId, category, status));

    [HttpPost("companies/{companyId:int}/documents/upload-url")]
    [Authorize]
    public async Task<IActionResult> CreateUploadUrl(int companyId, [FromBody] CfUploadUrlRequest req) =>
        Ok(await _documents.CreateUploadUrlAsync(CurrentUser, companyId, req));

    [HttpPut("documents/upload/{key}")]
    [AllowAnonymous]
    [RequestSizeLimit(16 * 1024 * 1024)]
    public async Task<IActionResult> UploadRawFile(string key)
    {
        await _documents.UploadRawFileAsync(key, Request.Body, HttpContext.RequestAborted);
        return Ok(new { ok = true });
    }

    [HttpPost("companies/{companyId:int}/documents")]
    [Authorize]
    public async Task<IActionResult> CreateDocument(int companyId, [FromBody] CfCreateDocumentRequest req) =>
        StatusCode(201, await _documents.CreateAsync(CurrentUser, companyId, req));

    [HttpPatch("companies/{companyId:int}/documents/{documentId:int}/review")]
    [Authorize(Roles = "admin,accountant")]
    public async Task<IActionResult> ReviewDocument(int companyId, int documentId, [FromBody] CfReviewDocumentRequest req) =>
        Ok(await _documents.ReviewAsync(CurrentUser, companyId, documentId, req));

    [HttpGet("companies/{companyId:int}/documents/{documentId:int}/download")]
    [Authorize]
    public async Task<IActionResult> DownloadDocument(int companyId, int documentId)
    {
        var file = await _documents.DownloadAsync(CurrentUser, companyId, documentId, HttpContext.RequestAborted);
        return File(file.Content, file.ContentType, file.FileName);
    }

    // ===================== MESSAGES =====================

    [HttpGet("companies/{companyId:int}/messages")]
    [Authorize]
    public async Task<IActionResult> ListMessages(int companyId) =>
        Ok(await _messages.ListAsync(CurrentUser, companyId));

    [HttpPost("companies/{companyId:int}/messages")]
    [Authorize]
    public async Task<IActionResult> CreateMessage(int companyId, [FromBody] CfCreateMessageRequest req) =>
        StatusCode(201, await _messages.CreateAsync(CurrentUser, companyId, req));
}
