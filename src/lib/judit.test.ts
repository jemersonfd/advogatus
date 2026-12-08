import assert from "node:assert/strict";
import test from "node:test";
import {
  deleteJuditVaultCredential,
  fetchJuditByCnj,
  pollJuditHotQuery,
  saveJuditVaultCredential,
  startJuditHotQuery,
} from "./judit";

const originalFetch = globalThis.fetch;

test("normaliza metadados e movimentações retornados pela Judit", async () => {
  let request: Request | undefined;
  globalThis.fetch = async (input, init) => {
    request = new Request(input, init);
    return new Response(
      JSON.stringify({
        response_data: {
          tribunal_acronym: "TJSP",
          classifications: ["Apelação"],
          subjects: ["Consumidor"],
          courts: "5ª Câmara",
          county: "Foro Central",
          distribution_date: "2026-01-02T12:00:00.000Z",
          instance: "1ª instância",
        },
        steps: [
          {
            step_id: "step-123",
            step_type: "JUNTADA",
            content: "Juntada de petição",
            step_date: "2026-02-03T10:00:00.000Z",
            private: false,
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };
  try {
    const result = await fetchJuditByCnj({
      formattedCnj: "0000000-00.2026.8.26.0000",
      apiKey: "token-de-teste",
    });
    assert.equal(request?.method, "GET");
    assert.equal(request?.url, "https://lawsuits.production.judit.io/lawsuits/0000000-00.2026.8.26.0000");
    assert.equal(request?.headers.get("api-key"), "token-de-teste");
    assert.equal(result?.tribunal, "TJSP");
    assert.equal(result?.metadata.Classe, "Apelação");
    assert.equal(result?.metadata["Órgão julgador"], "5ª Câmara");
    assert.equal(result?.metadata.Assuntos, "Consumidor");
    assert.deepEqual(result?.movements, [
      {
        code: null,
        externalId: "step-123",
        title: "JUNTADA",
        description: null,
        occurredAt: new Date("2026-02-03T10:00:00.000Z"),
        visibleToClient: true,
      },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("andamento Judit usa título, cai para subtítulo e não preenche descrição", async () => {
  const { normalizeJuditLawsuit } = await import("./judit");
  const result = normalizeJuditLawsuit({}, [
    {
      step_id: "step-title",
      title: "Título principal",
      subtitle: "Subtítulo alternativo",
      description: "Descrição não deve ser copiada",
      step_date: "2026-02-03T10:00:00.000Z",
    },
    {
      step_id: "step-subtitle",
      subtitle: "Subtítulo usado como título",
      content: "Conteúdo não deve ser copiado",
      step_date: "2026-02-03T11:00:00.000Z",
    },
  ]);

  assert.deepEqual(
    result.movements.map(({ title, description }) => ({ title, description })),
    [
      { title: "Título principal", description: null },
      { title: "Subtítulo usado como título", description: null },
    ]
  );
});

test("normaliza anexos por aliases documentados e associa ao andamento", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    response_data: {
      tribunal_acronym: "TJSP",
      steps: [{ step_id: "mov-9", step_type: "JUNTADA", step_date: "2026-02-03T10:00:00.000Z" }],
      attachments: [{ attachment_id: "att-1", file_name: "peticao.pdf", mime_type: "application/pdf", step_id: "mov-9", instance: 1 }],
    },
  }), { status: 200 });
  try {
    const result = await fetchJuditByCnj({ formattedCnj: "0000000-00.2026.8.26.0000", apiKey: "token-de-teste" });
    assert.deepEqual(result?.attachments, [{
      id: "att-1", name: "peticao.pdf", mimeType: "application/pdf", extension: null, stepId: "mov-9", instance: 1,
      occurredAt: null,
    }]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("normaliza o formato oficial de anexo sem step_id", async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    response_data: {
      tribunal_acronym: "TJSP",
      steps: [],
      attachments: [{
        attachment_id: "60153051-1-1",
        attachment_date: "2019-02-15T16:00:41.000Z",
        attachment_name: "Petição (Outras)",
        extension: "pdf",
        status: "pending",
      }],
    },
  }), { status: 200 });
  try {
    const result = await fetchJuditByCnj({ formattedCnj: "0000000-00.2026.8.26.0000", apiKey: "token-de-teste" });
    assert.equal(result?.attachments[0]?.id, "60153051-1-1");
    assert.equal(result?.attachments[0]?.name, "Petição (Outras)");
    assert.equal(result?.attachments[0]?.stepId, null);
    assert.equal(result?.attachments[0]?.occurredAt?.toISOString(), "2019-02-15T16:00:41.000Z");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("converte credencial Judit recusada em mensagem segura", async () => {
  globalThis.fetch = async () => new Response("unauthorized", { status: 401 });
  try {
    await assert.rejects(
      () =>
        fetchJuditByCnj({
          formattedCnj: "0000000-00.2026.8.26.0000",
          apiKey: "token-de-teste",
        }),
      /Configurações → Provedores de Dados/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("inicia consulta quente por CNJ com anexos", async () => {
  let request: Request | undefined;
  globalThis.fetch = async (input, init) => {
    request = new Request(input, init);
    return new Response(
      JSON.stringify({
        request_id: "request-123",
        status: "pending",
      }),
      { status: 201, headers: { "Content-Type": "application/json" } }
    );
  };
  try {
    const requestId = await startJuditHotQuery({
      formattedCnj: "0000000-00.2026.8.26.0000",
      apiKey: "token-de-teste",
      customerKey: "credential-do-solicitante",
    });
    assert.equal(requestId, "request-123");
    assert.equal(request?.method, "POST");
    assert.equal(request?.url, "https://requests.production.judit.io/requests/");
    assert.deepEqual(await request?.json(), {
      search: {
        search_type: "lawsuit_cnj",
        search_key: "0000000-00.2026.8.26.0000",
        search_params: {
          credential: { customer_key: "credential-do-solicitante" },
        },
      },
      with_attachments: true,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("envia a referência da credencial do advogado na consulta quente", async () => {
  let body: unknown;
  globalThis.fetch = async (input, init) => {
    body = await new Request(input, init).json();
    return new Response(JSON.stringify({ request_id: "request-auth" }), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    await startJuditHotQuery({
      formattedCnj: "0000000-00.2026.8.26.0000",
      apiKey: "token-de-teste",
      customerKey: "advogado-123",
    });
    assert.deepEqual(body, {
      search: {
        search_type: "lawsuit_cnj",
        search_key: "0000000-00.2026.8.26.0000",
        search_params: {
          credential: { customer_key: "advogado-123" },
        },
      },
      with_attachments: true,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("não devolve o corpo remoto quando o Cofre rejeita uma senha", async () => {
  const password = "segredo-que-nao-pode-vazar";
  globalThis.fetch = async () => new Response(`senha recebida: ${password}`, { status: 400 });
  try {
    await assert.rejects(
      () => saveJuditVaultCredential({
        apiKey: "token-de-teste",
        customerKey: "advogado-123",
        username: "12345678900",
        password,
      }),
      (error: unknown) => error instanceof Error && !error.message.includes(password)
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("trata exclusão ausente no Cofre como idempotente", async () => {
  globalThis.fetch = async () => new Response("not found", { status: 404 });
  try {
    await deleteJuditVaultCredential({
      apiKey: "token-de-teste",
      customerKey: "advogado-123",
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("mantém consulta quente pendente sem buscar respostas", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify({ request_id: "request-123", status: "pending" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    const result = await pollJuditHotQuery({
      requestId: "request-123",
      apiKey: "token-de-teste",
    });
    assert.deepEqual(result, { status: "pending" });
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("prefere o resultado quente concluído e normaliza seus andamentos", async () => {
  const requests: Request[] = [];
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    requests.push(request);
    if (request.url.includes("/requests/")) {
      return new Response(JSON.stringify({ request_id: "request-123", status: "completed" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(
      JSON.stringify({
        request_status: "completed",
        page_data: [
          {
            response_type: "lawsuit",
            cached_response: true,
            response_data: {
              tribunal_acronym: "TJSP",
              steps: [],
            },
          },
          {
            response_type: "lawsuit",
            cached_response: false,
            response_data: {
              tribunal_acronym: "TJSP",
              classifications: [{ code: "7", name: "Procedimento Comum" }],
              steps: [
                {
                  step_id: "hot-step",
                  step_date: "2026-09-16T10:00:00.000Z",
                  subtitle: "Resultado atualizado no tribunal",
                  private: true,
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };
  try {
    const result = await pollJuditHotQuery({
      requestId: "request-123",
      apiKey: "token-de-teste",
    });
    assert.equal(result.status, "completed");
    assert.equal(result.status === "completed" ? result.hit?.metadata.Classe : null, "Procedimento Comum");
    assert.equal(result.status === "completed" ? result.hit?.movements[0]?.externalId : null, "hot-step");
    assert.equal(result.status === "completed" ? result.hit?.movements[0]?.visibleToClient : null, false);
    assert.equal(requests.length, 2);
    assert.match(requests[1].url, /request_id=request-123/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("não mascara erro da captura quente com fotografia antiga do cache", async () => {
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes("/requests/")) {
      return new Response(JSON.stringify({ status: "completed" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(
      JSON.stringify({
        page_data: [
          {
            response_type: "lawsuit",
            cached_response: true,
            response_data: { tribunal_acronym: "TJSP", steps: [] },
          },
          {
            response_type: "application_error",
            response_data: {
              code: "COURT_UNAVAILABLE",
              message: "Tribunal indisponível",
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };
  try {
    const result = await pollJuditHotQuery({
      requestId: "request-123",
      apiKey: "token-de-teste",
    });
    assert.deepEqual(result, {
      status: "failed",
      error: "Tribunal indisponível",
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("falha explicitamente quando a Judit retorna estado desconhecido", async () => {
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ status: "mystery_state" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  try {
    const result = await pollJuditHotQuery({
      requestId: "request-123",
      apiKey: "token-de-teste",
    });
    assert.equal(result.status, "failed");
    assert.match(result.status === "failed" ? result.error : "", /estado desconhecido/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});