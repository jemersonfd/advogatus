---
name: Audiências importadas
description: Regra de produto para audiências lidas dos metadados de processos judiciais.
---

Audiências extraídas dos CSVs judiciais devem manter a data/hora local BRT e a descrição original. A importação não cria automaticamente eventos na agenda.

**Why:** Audiências são dados de origem do processo; criar compromissos de agenda é uma ação separada e não deve ocorrer sem uma etapa explícita.

**How to apply:** Em futuras etapas de prévia, persistência ou UI de importação, exiba ou preserve a audiência sem convertê-la em evento de calendário.
