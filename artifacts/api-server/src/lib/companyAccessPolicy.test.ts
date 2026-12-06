import assert from "node:assert/strict";
import test from "node:test";
import { canAccessCompany } from "./companyAccessPolicy.ts";

const company = { accountantId: 12, clientUserId: 42 };

test("company access is restricted to its assigned accountant or client", () => {
  assert.equal(canAccessCompany({ role: "accountant", userId: 12 }, company), true);
  assert.equal(canAccessCompany({ role: "accountant", userId: 13 }, company), false);
  assert.equal(canAccessCompany({ role: "client", userId: 42 }, company), true);
  assert.equal(canAccessCompany({ role: "client", userId: 43 }, company), false);
  assert.equal(canAccessCompany({ role: "admin", userId: 5 }, company), true);
  assert.equal(canAccessCompany(undefined, company), false);
});
