import { and, desc, eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { Router, type IRouter, type Request } from "express";
import {
  CreateCompanyDocumentBody,
  CreateDocumentUploadUrlBody,
  CreateDocumentUploadUrlResponse,
  ListCompanyDocumentsQueryParams,
  ListCompanyDocumentsResponse,
  ListCompanyDocumentsResponseItem,
  ReviewCompanyDocumentBody,
  ReviewCompanyDocumentResponse,
} from "@workspace/api-zod";
import { alias } from "drizzle-orm/pg-core";
import { db, documentsTable } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { requireCompanyAccess } from "../middlewares/companyAccess";
import { logAudit } from "../lib/audit";
import {
  ObjectNotFoundError,
  ObjectStorageService,
} from "../lib/objectStorage";

const router: IRouter = Router();
const storage = new ObjectStorageService();
const MAX_FILE_SIZE = 15 * 1024 * 1024;
const ALLOWED_FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
};

function getCompanyId(req: Request): number {
  const raw = req.params.companyId;
  return Number(Array.isArray(raw) ? raw[0] : raw);
}

function getNumericParam(raw: string | string[] | undefined): number {
  return Number(Array.isArray(raw) ? raw[0] : raw);
}

function normalizeFileName(value: string): string {
  return value
    .replace(/[\\/]/g, "_")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 180);
}

function allowedMimeType(fileName: string, contentType: string): string | null {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  const expected = ALLOWED_FILE_TYPES[extension];
  const supplied = contentType.split(";")[0].trim().toLowerCase();
  if (!expected) return null;
  if (
    supplied === expected ||
    (extension === "csv" && supplied === "text/plain")
  ) {
    return expected;
  }
  return null;
}

function serializeDocument(
  document: typeof documentsTable.$inferSelect,
  authors: { uploadedByName: string | null; reviewedByName: string | null } = {
    uploadedByName: null,
    reviewedByName: null,
  },
) {
  return {
    ...document,
    ...authors,
    reviewedAt: document.reviewedAt?.toISOString() ?? null,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
  };
}

router.use(
  "/companies/:companyId/documents",
  requireAuth,
  requireCompanyAccess(),
);

router.post(
  "/companies/:companyId/documents/upload-url",
  requireRole("admin", "accountant", "client"),
  async (req, res): Promise<void> => {
    const parsed = CreateDocumentUploadUrlBody.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: "Confira o nome, tipo e tamanho do arquivo." });
      return;
    }

    const fileName = normalizeFileName(parsed.data.fileName);
    const contentType = allowedMimeType(fileName, parsed.data.contentType);
    if (!contentType || parsed.data.size > MAX_FILE_SIZE) {
      res
        .status(400)
        .json({ error: "Envie PDF, imagem, DOCX, XLSX ou CSV de até 15 MB." });
      return;
    }

    try {
      const companyId = getCompanyId(req);
      const uploadUrl = await storage.getObjectEntityUploadURL(
        `${companyId}/${req.user!.userId}`,
      );
      const objectPath = storage.normalizeObjectEntityPath(uploadUrl);
      res.json(
        CreateDocumentUploadUrlResponse.parse({ uploadUrl, objectPath }),
      );
    } catch (error) {
      req.log.error({ err: error }, "Could not create document upload URL");
      res
        .status(503)
        .json({
          error: "Não foi possível preparar o envio agora. Tente novamente.",
        });
    }
  },
);

router.get(
  "/companies/:companyId/documents",
  async (req, res): Promise<void> => {
    const query = ListCompanyDocumentsQueryParams.safeParse(req.query);
    if (!query.success) {
      res.status(400).json({ error: "Filtros de documentos inválidos." });
      return;
    }

    const companyId = getCompanyId(req);
    const filters = [eq(documentsTable.companyId, companyId)];
    if (query.data.category)
      filters.push(
        eq(
          documentsTable.category,
          query.data.category as typeof documentsTable.$inferSelect.category,
        ),
      );
    if (query.data.status)
      filters.push(
        eq(
          documentsTable.status,
          query.data.status as typeof documentsTable.$inferSelect.status,
        ),
      );
    if (query.data.referencePeriod)
      filters.push(
        eq(documentsTable.referencePeriod, query.data.referencePeriod),
      );

    const uploader = alias(usersTable, "document_uploader");
    const reviewer = alias(usersTable, "document_reviewer");
    const documents = await db
      .select({
        document: documentsTable,
        uploadedByName: uploader.name,
        reviewedByName: reviewer.name,
      })
      .from(documentsTable)
      .leftJoin(uploader, eq(documentsTable.uploadedById, uploader.id))
      .leftJoin(reviewer, eq(documentsTable.reviewedById, reviewer.id))
      .where(and(...filters))
      .orderBy(desc(documentsTable.createdAt));
    res.json(
      ListCompanyDocumentsResponse.parse(
        documents.map(({ document, ...authors }) =>
          serializeDocument(document, authors),
        ),
      ),
    );
  },
);

router.post(
  "/companies/:companyId/documents",
  requireRole("admin", "accountant", "client"),
  async (req, res): Promise<void> => {
    const parsed = CreateCompanyDocumentBody.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: "Revise os campos do documento e tente novamente." });
      return;
    }

    const companyId = getCompanyId(req);
    if (!parsed.data.title.trim()) {
      res.status(400).json({ error: "Informe um nome para o documento." });
      return;
    }
    const userId = req.user!.userId;
    const input = parsed.data;
    const fileName = normalizeFileName(input.fileName);
    const contentType = allowedMimeType(fileName, input.contentType);
    const ownerPrefix = `/objects/uploads/${companyId}/${userId}/`;

    if (
      !contentType ||
      input.size < 1 ||
      input.size > MAX_FILE_SIZE ||
      !input.objectPath.startsWith(ownerPrefix) ||
      !/^[0-9a-f-]{36}$/.test(input.objectPath.slice(ownerPrefix.length)) ||
      (input.referencePeriod &&
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.referencePeriod))
    ) {
      res
        .status(400)
        .json({ error: "O arquivo ou a competência informada não é válida." });
      return;
    }

    try {
      const file = await storage.getObjectEntityFile(input.objectPath);
      const [metadata] = await file.getMetadata();
      if (Number(metadata.size) !== input.size) {
        res
          .status(400)
          .json({ error: "O tamanho do arquivo enviado não confere." });
        return;
      }
      if (
        metadata.contentType &&
        allowedMimeType(fileName, String(metadata.contentType)) !== contentType
      ) {
        res
          .status(400)
          .json({
            error: "O tipo real do arquivo não confere com o informado.",
          });
        return;
      }

      // Upload URLs remain writable until expiry. Persist a generation-pinned,
      // server-only copy so a reused URL cannot change an approved version.
      const sealedFile = file.bucket.file(
        `${file.name}-sealed-${randomUUID()}`,
      );
      const source = file.bucket.file(file.name, {
        generation: metadata.generation,
      });
      await source.copy(sealedFile);
      const sealedPath = `${input.objectPath}-sealed-${sealedFile.name.split("-sealed-").pop()}`;
      const document = await db.transaction(async (tx) => {
        // Serialize replacements and reviews for this company to avoid forks.
        await tx.execute(
          sql`select pg_advisory_xact_lock(18477, ${companyId})`,
        );
        let version = 1;
        let previousVersionId: number | null = null;
        if (input.previousVersionId != null) {
          const [previous] = await tx
            .select()
            .from(documentsTable)
            .where(
              and(
                eq(documentsTable.id, input.previousVersionId),
                eq(documentsTable.companyId, companyId),
              ),
            );
          if (!previous) {
            res
              .status(404)
              .json({ error: "Documento anterior não encontrado." });
            return null;
          }
          const [newerVersion] = await tx
            .select({ id: documentsTable.id })
            .from(documentsTable)
            .where(eq(documentsTable.previousVersionId, previous.id))
            .limit(1);
          if (newerVersion) {
            res
              .status(409)
              .json({
                error: "Use a versão mais recente ao substituir um documento.",
              });
            return null;
          }
          version = previous.version + 1;
          previousVersionId = previous.id;
        }

        const [created] = await tx
          .insert(documentsTable)
          .values({
            companyId,
            title: input.title.trim(),
            category: input.category,
            referencePeriod: input.referencePeriod?.trim() || null,
            description: input.description?.trim() || null,
            fileName,
            objectPath: sealedPath,
            contentType,
            size: input.size,
            version,
            previousVersionId,
            status: "pending_review",
            uploadedById: userId,
          })
          .returning();
        return created!;
      });
      if (!document) {
        await sealedFile.delete({ ignoreNotFound: true });
        return;
      }

      await logAudit({
        userId,
        username: req.user!.username,
        role: req.user!.role,
        action: "upload",
        entity: "document",
        entityId: document!.id,
        entityName: document!.title,
        details: {
          companyId,
          category: document!.category,
          version: document.version,
        },
        ipAddress: req.ip ?? null,
      });

      const [uploader] = await db
        .select({ name: usersTable.name })
        .from(usersTable)
        .where(eq(usersTable.id, document!.uploadedById));
      res.status(201).json(
        ListCompanyDocumentsResponseItem.parse(
          serializeDocument(document!, {
            uploadedByName: uploader?.name ?? null,
            reviewedByName: null,
          }),
        ),
      );
    } catch (error) {
      if (error instanceof ObjectNotFoundError) {
        res
          .status(400)
          .json({
            error: "O arquivo ainda não está disponível. Envie-o novamente.",
          });
        return;
      }
      req.log.error({ err: error }, "Could not save uploaded document");
      res
        .status(500)
        .json({ error: "Não foi possível registrar o documento." });
    }
  },
);

router.patch(
  "/companies/:companyId/documents/:documentId/review",
  requireRole("admin", "accountant"),
  async (req, res): Promise<void> => {
    const documentId = getNumericParam(req.params.documentId);
    const parsed = ReviewCompanyDocumentBody.safeParse(req.body);
    if (
      !Number.isSafeInteger(documentId) ||
      documentId < 1 ||
      !parsed.success
    ) {
      res.status(400).json({ error: "Revisão inválida." });
      return;
    }

    const companyId = getCompanyId(req);
    if (
      parsed.data.status === "needs_changes" &&
      !parsed.data.reviewNote?.trim()
    ) {
      res.status(400).json({ error: "Informe o que precisa ser ajustado." });
      return;
    }
    const document = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(18477, ${companyId})`);
      const [currentDocument] = await tx
        .select({ id: documentsTable.id, status: documentsTable.status })
        .from(documentsTable)
        .where(
          and(
            eq(documentsTable.id, documentId),
            eq(documentsTable.companyId, companyId),
          ),
        );
      if (!currentDocument) {
        res.status(404).json({ error: "Documento não encontrado." });
        return null;
      }
      const [newerVersion] = await tx
        .select({ id: documentsTable.id })
        .from(documentsTable)
        .where(eq(documentsTable.previousVersionId, currentDocument.id))
        .limit(1);
      if (newerVersion || currentDocument.status !== "pending_review") {
        res
          .status(409)
          .json({
            error: "Somente a versão mais recente pendente pode ser revisada.",
          });
        return null;
      }
      const [reviewed] = await tx
        .update(documentsTable)
        .set({
          status: parsed.data.status,
          reviewNote: parsed.data.reviewNote?.trim() || null,
          reviewedById: req.user!.userId,
          reviewedAt: new Date(),
        })
        .where(
          and(
            eq(documentsTable.id, documentId),
            eq(documentsTable.companyId, companyId),
          ),
        )
        .returning();

      return reviewed;
    });
    if (!document) {
      if (res.headersSent) return;
      res.status(404).json({ error: "Documento não encontrado." });
      return;
    }
    const [uploader] = await db
      .select({ name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, document.uploadedById));
    const [reviewer] = await db
      .select({ name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, document.reviewedById!));

    await logAudit({
      userId: req.user!.userId,
      username: req.user!.username,
      role: req.user!.role,
      action: "review",
      entity: "document",
      entityId: document.id,
      entityName: document.title,
      details: { companyId, status: document.status },
      ipAddress: req.ip ?? null,
    });

    res.json(
      ReviewCompanyDocumentResponse.parse(
        serializeDocument(document, {
          uploadedByName: uploader?.name ?? null,
          reviewedByName: reviewer?.name ?? null,
        }),
      ),
    );
  },
);

function buildSeedPdf(doc: typeof documentsTable.$inferSelect): Buffer {
  const safe = (v: string) =>
    v
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[()\\]/g, " ")
      .slice(0, 90);
  const lines = [
    "ContaFacil - Documento do Portal",
    `Titulo: ${safe(doc.title)}`,
    `Categoria: ${safe(doc.category)}`,
    `Competencia: ${safe(doc.referencePeriod ?? "12/2026")}`,
    `Arquivo: ${safe(doc.fileName)}`,
    `Status: ${safe(doc.status)}`,
    doc.description ? `Descricao: ${safe(doc.description)}` : "",
    doc.reviewNote ? `Observacao da revisao: ${safe(doc.reviewNote)}` : "",
  ].filter(Boolean);

  const streamOps = [
    "BT",
    "/F1 13 Tf",
    "50 760 Td",
    "18 TL",
    ...lines.map((line, i) => (i === 0 ? `(${line}) Tj` : `T* (${line}) Tj`)),
    "ET",
  ].join("\n");

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamOps, "utf8")} >>\nstream\n${streamOps}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

router.get(
  "/companies/:companyId/documents/:documentId/download",
  async (req, res): Promise<void> => {
    const companyId = getCompanyId(req);
    const documentId = getNumericParam(req.params.documentId);
    if (!Number.isSafeInteger(documentId) || documentId < 1) {
      res.status(400).json({ error: "Documento inválido." });
      return;
    }
    const [document] = await db
      .select()
      .from(documentsTable)
      .where(
        and(
          eq(documentsTable.id, documentId),
          eq(documentsTable.companyId, companyId),
        ),
      );
    if (!document) {
      res.status(404).json({ error: "Documento não encontrado." });
      return;
    }

    if (document.objectPath.startsWith("seed:")) {
      const pdfBuffer = buildSeedPdf(document);
      res.status(200);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Length", String(pdfBuffer.length));
      res.setHeader(
        "Content-Disposition",
        `attachment; filename*=UTF-8''${encodeURIComponent(document.fileName)}`,
      );
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      res.send(pdfBuffer);
      return;
    }

    try {
      const file = await storage.getObjectEntityFile(document.objectPath);
      const response = await storage.downloadObject(file, 0);
      res.status(response.status);
      response.headers.forEach((value, key) => res.setHeader(key, value));
      res.setHeader(
        "Content-Disposition",
        `attachment; filename*=UTF-8''${encodeURIComponent(document.fileName)}`,
      );
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      if (response.body) {
        Readable.fromWeb(response.body as ReadableStream<Uint8Array>).pipe(res);
      } else {
        res.end();
      }
    } catch (error) {
      if (error instanceof ObjectNotFoundError) {
        res
          .status(404)
          .json({ error: "Arquivo não encontrado no armazenamento." });
        return;
      }
      req.log.error({ err: error }, "Could not download company document");
      res.status(500).json({ error: "Não foi possível baixar o documento." });
    }
  },
);

export default router;
