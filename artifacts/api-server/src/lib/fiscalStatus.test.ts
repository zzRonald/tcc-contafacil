import assert from "node:assert/strict";
import test from "node:test";
import { getFiscalIntegrationStatus } from "./fiscalStatus.ts";

test("fiscal integrations stay disabled until authorized setup exists", () => {
  const status = getFiscalIntegrationStatus(17, new Date("2026-11-28T10:00:00.000Z"));
  assert.equal(status.esocial.state, "preparation_only");
  assert.equal(status.esocial.onlineTransmissionEnabled, false);
  assert.equal(status.nfse.state, "not_configured");
  assert.equal(status.nfse.environment, "not_configured");
  assert.equal(status.nfse.onlineTransmissionEnabled, false);
  assert.match(status.esocial.requirements.join(" "), /certificado digital/i);
  assert.match(status.esocial.requirements.join(" "), /procuração/i);
  assert.match(status.nfse.requirements.join(" "), /homologação/i);
});
