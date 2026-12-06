/**
 * Real API/storage smoke test against the academic demo fixture.
 * Run: pnpm --filter @workspace/scripts exec tsx src/test-document-portal.ts
 * Uses only documented demo accounts and creates uniquely named test records.
 * No tokens, signed URLs, or document contents are printed.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const base = "http://localhost:80/api";
const suffix = randomUUID();
const title = `Teste do portal ${suffix}`;
type Doc = { id: number; version: number; previousVersionId: number | null; status: string; uploadedByName: string; reviewedByName: string | null; reviewNote: string | null };

async function request(path: string, token?: string, method = "GET", body?: unknown) {
  return fetch(`${base}${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
async function json<T>(response: Response, status: number): Promise<T> {
  assert.equal(response.status, status, `Unexpected status from ${new URL(response.url).pathname}`);
  return response.json() as Promise<T>;
}
async function login(username: string) {
  return json<{ token: string }>(await request("/auth/login", undefined, "POST", { username, password: "123" }), 200);
}
const client = await login("cliente");
const accountant = await login("contador");
const outsider = await login("contador2");
const otherClient = await login("cliente2");
const companies = await json<{ id: number }[]>(await request("/companies", client.token), 200);
assert.ok(companies.length > 0);
const companyId = companies[0]!.id;
const path = `/companies/${companyId}`;
const firstBytes = "conta;valor\ncaixa;100\n";
const secondBytes = "conta;valor\ncaixa;200\n";

async function prepare(bytes: string) {
  const fileName = `portal-${suffix}.csv`;
  const size = Buffer.byteLength(bytes);
  const upload = await json<{ uploadUrl: string; objectPath: string }>(
    await request(`${path}/documents/upload-url`, client.token, "POST", { fileName, size, contentType: "text/csv" }), 200,
  );
  const put = await fetch(upload.uploadUrl, { method: "PUT", headers: { "Content-Type": "text/csv" }, body: bytes });
  assert.ok(put.ok, `Storage upload failed with ${put.status}`);
  return {
    upload,
    input: { title, category: "financeiro", referencePeriod: "2026-12", fileName, contentType: "text/csv", size, objectPath: upload.objectPath },
  };
}
const first = await prepare(firstBytes);
const v1 = await json<Doc>(await request(`${path}/documents`, client.token, "POST", first.input), 201);
assert.equal(v1.version, 1);
assert.ok(v1.uploadedByName);
assert.equal(v1.status, "pending_review");
const download = await request(`${path}/documents/${v1.id}/download`, accountant.token);
assert.equal(download.status, 200);
assert.equal(await download.text(), firstBytes);
assert.match(download.headers.get("cache-control") ?? "", /no-store/);
assert.match(download.headers.get("content-disposition") ?? "", /attachment/);

// A still-valid upload URL cannot alter already-registered document bytes.
const overwrite = await fetch(first.upload.uploadUrl, { method: "PUT", headers: { "Content-Type": "text/csv" }, body: "overwritten" });
assert.ok(overwrite.ok);
assert.equal(await (await request(`${path}/documents/${v1.id}/download`, client.token)).text(), firstBytes);

for (const actor of [outsider, otherClient]) {
  for (const endpoint of [`${path}/documents`, `${path}/messages`, `${path}/documents/${v1.id}/download`]) {
    assert.equal((await request(endpoint, actor.token)).status, 403);
  }
  assert.equal((await request(`${path}/documents/${v1.id}/review`, actor.token, "PATCH", { status: "approved" })).status, 403);
  assert.equal((await request(`${path}/messages`, actor.token, "POST", { body: "Acesso indevido" })).status, 403);
}
assert.equal((await request(`${path}/documents`)).status, 401);
assert.equal((await request(`${path}/documents/${v1.id}/review`, client.token, "PATCH", { status: "approved" })).status, 403);
assert.equal((await request(`${path}/documents/${v1.id}/review`, accountant.token, "PATCH", { status: "needs_changes" })).status, 400);
const reviewed = await json<Doc>(await request(`${path}/documents/${v1.id}/review`, accountant.token, "PATCH", { status: "needs_changes", reviewNote: "Conferir o valor do caixa." }), 200);
assert.equal(reviewed.status, "needs_changes");
assert.ok(reviewed.reviewedByName);

const second = await prepare(secondBytes);
const v2 = await json<Doc>(await request(`${path}/documents`, client.token, "POST", { ...second.input, previousVersionId: v1.id }), 201);
assert.equal(v2.version, 2);
assert.equal(v2.previousVersionId, v1.id);
assert.equal(v2.status, "pending_review");
assert.equal((await request(`${path}/documents`, client.token, "POST", { ...second.input, previousVersionId: v1.id })).status, 409);
assert.equal((await request(`${path}/documents/${v1.id}/review`, accountant.token, "PATCH", { status: "approved" })).status, 409);
const approved = await json<Doc>(await request(`${path}/documents/${v2.id}/review`, accountant.token, "PATCH", { status: "approved" }), 200);
assert.equal(approved.status, "approved");
assert.ok(approved.reviewedByName);
assert.equal(await (await request(`${path}/documents/${v2.id}/download`, client.token)).text(), secondBytes);
assert.equal(await (await request(`${path}/documents/${v1.id}/download`, client.token)).text(), firstBytes);
const listed = await json<Doc[]>(await request(`${path}/documents?category=financeiro&referencePeriod=2026-12`, client.token), 200);
assert.ok(listed.some(d => d.id === v1.id && d.reviewNote === reviewed.reviewNote));
assert.ok(listed.some(d => d.id === v2.id && d.status === "approved"));
const approvedList = await json<Doc[]>(await request(`${path}/documents?status=approved`, accountant.token), 200);
assert.ok(approvedList.some(d => d.id === v2.id));

const companyMessage = `Conversa da empresa ${suffix}`;
const documentMessage = `Conversa do documento ${suffix}`;
for (const [actor, body, documentId] of [[client, companyMessage, null], [accountant, documentMessage, v2.id]] as const) {
  const sent = await json<{ senderName: string; createdAt: string }>(await request(`${path}/messages`, actor.token, "POST", { body, documentId }), 201);
  assert.ok(sent.senderName && sent.createdAt);
}
const messages = await json<{ body: string; documentId: number | null }[]>(await request(`${path}/messages`, client.token), 200);
assert.ok(messages.some(m => m.body === companyMessage && m.documentId === null));
assert.ok(messages.some(m => m.body === documentMessage && m.documentId === v2.id));
assert.equal((await request(`${path}/messages`, client.token, "POST", { body: " " })).status, 400);
assert.equal((await request(`${path}/messages`, client.token, "POST", { body: "Documento inexistente", documentId: 2147483647 })).status, 404);
for (const data of [
  { fileName: "payload.exe", size: 20, contentType: "application/octet-stream" },
  { fileName: "big.pdf", size: 15728641, contentType: "application/pdf" },
  { fileName: "empty.pdf", size: 0, contentType: "application/pdf" },
]) assert.equal((await request(`${path}/documents/upload-url`, client.token, "POST", data)).status, 400);
assert.equal((await request(`${path}/documents`, client.token, "POST", { ...first.input, objectPath: `${first.upload.objectPath}/../../other` })).status, 400);
console.log("PASS: upload, immutable storage, original/version downloads, filters, review, conversations, invalid inputs, and client/accountant company isolation.");
console.log("Two uniquely named academic test documents and their messages remain available in the demo portal for inspection.");
