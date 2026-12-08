import assert from "node:assert/strict";
import test from "node:test";
import {
  assertValidProcessAssignees,
  processPjeRequesterCustomerKey,
  uniqueProcessAssigneeIds,
} from "./process-assignees";

test("normalizes responsible IDs without duplicating a relationship", () => {
  assert.deepEqual(uniqueProcessAssigneeIds(["lawyer-a", "lawyer-a", " lawyer-b ", ""]), [
    "lawyer-a",
    "lawyer-b",
  ]);
});

test("requires at least one responsible and rejects IDs outside the office", () => {
  assert.throws(
    () => assertValidProcessAssignees([], ["lawyer-a"]),
    /Selecione ao menos um advogado responsável/,
  );
  assert.throws(
    () => assertValidProcessAssignees(["lawyer-a", "lawyer-other-office"], ["lawyer-a"]),
    /não pertencem a este escritório/,
  );
  assert.doesNotThrow(() => assertValidProcessAssignees(["lawyer-a"], ["lawyer-a"]));
});

test("accepts only the authenticated requester's configured credential in the same office", () => {
  const requester = {
    id: "logged-in-user",
    companyId: "office-a",
    role: "USER",
    pjeCredential: {
      companyId: "office-a",
      customerKey: "requester-key",
      status: "CONFIGURED",
    },
  };

  assert.equal(processPjeRequesterCustomerKey(requester, "office-a"), "requester-key");
  assert.equal(processPjeRequesterCustomerKey(requester, "office-b"), null);
  assert.equal(
    processPjeRequesterCustomerKey({ ...requester, pjeCredential: null }, "office-a"),
    null,
  );
  assert.equal(
    processPjeRequesterCustomerKey({
      ...requester,
      pjeCredential: { ...requester.pjeCredential, status: "PENDING" },
    }, "office-a"),
    null,
  );
  assert.equal(
    processPjeRequesterCustomerKey({ ...requester, role: "CLIENT" }, "office-a"),
    null,
  );
});
