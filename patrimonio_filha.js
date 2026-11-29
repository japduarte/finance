(() => {
  const KEY = "poupancas-pwa-data-v1";
  const BACKUP = "poupancas-pwa";
  const FILE = BACKUP + ".json";
  const DRIVE = "https://www.googleapis.com/drive/v3/files";
  const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
  const FILE_FIELDS = "id,version";
  const empty = () => ({ kind: "savings", schemaVersion: 1, records: [] });
  let saved = { data: empty(), pending: false };
  let busy = false;

  function record(input) {
    const institution = typeof input?.institution === "string" ? input.institution.trim() : "";
    const product = typeof input?.product === "string" ? input.product.trim() : "";
    const date = input?.date;
    const amountCents = input?.amountCents;
    if (!institution || !product || institution.length > 120 || product.length > 120 ||
        !isIsoDate(date) ||
        !Number.isSafeInteger(amountCents) || amountCents < 0) {
      throw new Error("Verifique a instituição, o produto, a data e o valor.");
    }
    return { institution, product, date, amountCents };
  }

  function normalize(input) {
    if (input?.kind !== "savings" || input.schemaVersion !== 1 || !Array.isArray(input.records)) {
      throw new Error("O ficheiro não contém um histórico válido de Património Filha.");
    }
    return { ...empty(), records: input.records.map(record) };
  }

  let storedSource = localStorage.getItem(KEY);
  try {
    const stored = JSON.parse(storedSource);
    if (stored) saved = { ...stored, data: normalize(stored.data) };
  } catch {
    // An unreadable local copy does not prevent use of the other sections.
  }

  function ensureCurrentCopy() {
    if (localStorage.getItem(KEY) !== storedSource) {
      throw new Error("A cópia local mudou noutro separador. Recarregue a página e tente novamente.");
    }
  }

  function persist(next) {
    ensureCurrentCopy();
    const contents = JSON.stringify(next);
    localStorage.setItem(KEY, contents);
    storedSource = contents;
    saved = next;
  }

  function latestMonth() {
    return saved.data.records.reduce(
      (latest, entry) => entry.date.slice(0, 7) > latest ? entry.date.slice(0, 7) : latest, ""
    ) || currentMonth();
  }

  let selectedMonth = latestMonth();

  function page() {
    const rows = saved.data.records
      .filter((entry) => entry.date.startsWith(selectedMonth))
      .sort((a, b) => a.institution.localeCompare(b.institution, "pt-PT") ||
        a.product.localeCompare(b.product, "pt-PT"));
    const total = rows.reduce((sum, entry) => sum + entry.amountCents, 0);
    const disabled = busy ? " disabled" : "";
    return `<header class="page-header patrimony-head">
      <div><p class="eyebrow">Poupanças · <span class="build-version">${buildVersion()}</span></p><h1>Património Filha</h1></div>
      <button class="button patrimony-button" data-s-new${disabled}>+ Registo</button>
    </header>
    <div class="month-picker patrimony-picker">
      <button class="icon-button" data-s-month="-1" aria-label="Mês anterior">‹</button>
      <strong>${monthLabel(selectedMonth)}</strong>
      <button class="icon-button" data-s-month="1" aria-label="Mês seguinte">›</button>
    </div>
    <section class="summary patrimony-summary">
      <small>Total registado no mês</small><div class="summary-value">${money(total)}</div>
    </section>
    <div class="section-title"><h2>Saldos</h2></div>
    ${rows.length ? rows.map((entry) => `<div class="list-row patrimony-row">
      <div><strong>${escapeHtml(entry.institution)} · ${escapeHtml(entry.product)}</strong><span>${entry.date}</span></div>
      <strong>${money(entry.amountCents)}</strong>
    </div>`).join("") : '<div class="empty-card">Sem registos neste mês.</div>'}
    <div class="section-title"><h2>Google Drive</h2></div>
    <div class="list-row">
      <div><strong>Cópia de Património Filha</strong><span>${saved.pending ? "Alterações locais por sincronizar" : "Ficheiro próprio no Google Drive"}</span></div>
      <div class="row-actions">
        <button class="small-button" data-s-load${disabled}>Carregar do Drive</button>
        <button class="small-button" data-s-sync${disabled}>Sincronizar</button>
      </div>
    </div>${nav()}`;
  }

  function newRecord() {
    if (busy) return;
    const today = localDate();
    const dialog = document.createElement("dialog");
    dialog.innerHTML = `<form class="modal" method="dialog">
      <div class="modal-head"><h2>Novo saldo</h2></div>
      <div class="form-grid">
        <label class="full">Instituição<input name="institution" required maxlength="120" autocomplete="off"></label>
        <label class="full">Produto<input name="product" required maxlength="120" autocomplete="off"></label>
        <label>Valor (€)<input name="value" type="number" min="0" step="0.01" required></label>
        <label>Data<input name="date" type="date" value="${today.startsWith(selectedMonth) ? today : selectedMonth + "-01"}" required></label>
      </div>
      <div class="modal-actions">
        <button class="button secondary" value="cancel" formnovalidate>Cancelar</button>
        <button class="button patrimony-button" value="save">Guardar</button>
      </div>
    </form>`;
    dialog.addEventListener("close", () => dialog.remove());
    dialog.querySelector("form").addEventListener("submit", (event) => {
      if (event.submitter?.value === "cancel") return;
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      try {
        const entry = record({
          institution: fields.get("institution"),
          product: fields.get("product"),
          date: fields.get("date"),
          amountCents: Math.round(Number(fields.get("value")) * 100),
        });
        const month = entry.date.slice(0, 7);
        const existing = saved.data.records.findIndex((item) => item.date.startsWith(month) &&
          item.institution.localeCompare(entry.institution, "pt-PT", { sensitivity: "accent" }) === 0 &&
          item.product.localeCompare(entry.product, "pt-PT", { sensitivity: "accent" }) === 0);
        if (existing >= 0 && !confirm("Já existe um saldo para este produto neste mês. Pretende substituí-lo?")) return;
        const records = [...saved.data.records];
        if (existing >= 0) records[existing] = entry;
        else records.push(entry);
        persist({ ...saved, data: { ...empty(), records }, pending: true });
        selectedMonth = month;
        dialog.close();
        render();
        toast("Saldo guardado neste dispositivo.");
      } catch (error) {
        toast(error.message);
      }
    });
    document.body.append(dialog);
    dialog.showModal();
  }

  async function driveJson(url, token, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: { ...options.headers, Authorization: "Bearer " + token },
    });
    if (!response.ok) throw new Error("O Google Drive não concluiu a operação.");
    return response.json();
  }

  async function findFile(token) {
    const query = new URLSearchParams({
      q: "name = '" + FILE + "' and trashed = false and 'me' in owners",
      spaces: "drive",
      pageSize: "2",
      fields: "nextPageToken,files(" + FILE_FIELDS + ")",
    });
    let found;
    while (true) {
      const result = await driveJson(DRIVE + "?" + query, token);
      for (const item of result.files || []) {
        if (found) throw new Error("Há mais de uma cópia com o mesmo nome no Drive.");
        found = item;
      }
      if (!result.nextPageToken) return found;
      query.set("pageToken", result.nextPageToken);
    }
  }

  async function readFile(file, token) {
    const url = DRIVE + "/" + encodeURIComponent(file.id);
    const data = normalize(await driveJson(url + "?alt=media", token));
    const latest = await driveJson(url + "?fields=" + FILE_FIELDS, token);
    if (latest.version !== file.version) throw new Error("A cópia do Drive mudou durante a leitura. Tente novamente.");
    return data;
  }

  function createFile(token) {
    const boundary = "savings-" + crypto.randomUUID();
    const metadata = JSON.stringify({ name: FILE, mimeType: "application/json" });
    const body = new Blob([
      "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + metadata + "\r\n",
      "--" + boundary + "\r\nContent-Type: application/json\r\n\r\n",
      JSON.stringify(saved.data), "\r\n--" + boundary + "--\r\n",
    ]);
    return driveJson(UPLOAD + "?uploadType=multipart&fields=" + FILE_FIELDS, token, {
      method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + boundary }, body,
    });
  }

  async function withDrive(action) {
    if (busy) return;
    busy = true;
    render();
    try {
      const token = await googleToken();
      const file = await findFile(token);
      ensureCurrentCopy();
      await action(file, token);
    } catch (error) {
      toast(error.message || "Não foi possível aceder ao Google Drive.");
    } finally {
      busy = false;
      render();
    }
  }

  function keepDriveCopy(data, drive) {
    persist({ data, pending: false, drive });
    selectedMonth = latestMonth();
  }

  function load() {
    return withDrive(async (file, token) => {
      if (!file) throw new Error("Ainda não existe uma cópia de Património Filha nesta conta.");
      const data = await readFile(file, token);
      if (saved.pending && !confirm("Substituir as alterações locais pela cópia do Drive?")) return;
      keepDriveCopy(data, file);
      toast("Património Filha carregado do Drive.");
    });
  }

  function sync() {
    if (!saved.pending) {
      toast("Sem alterações locais. Use Carregar do Drive para obter a cópia existente.");
      return;
    }
    return withDrive(async (file, token) => {
      if (!file) {
        if (saved.drive) throw new Error("A cópia anterior não foi encontrada nesta conta do Google Drive.");
        keepDriveCopy(saved.data, await createFile(token));
      } else if (file.id !== saved.drive?.id || file.version !== saved.drive?.version) {
        const remote = await readFile(file, token);
        if (JSON.stringify(remote) !== JSON.stringify(saved.data)) {
          throw new Error("Existe outra versão no Drive. Use Carregar do Drive antes de sincronizar.");
        }
        keepDriveCopy(remote, file);
      } else {
        const latest = await driveJson(DRIVE + "/" + encodeURIComponent(file.id) +
          "?fields=" + FILE_FIELDS, token);
        if (latest.version !== file.version) {
          throw new Error("A cópia do Drive mudou. Use Carregar do Drive antes de sincronizar.");
        }
        ensureCurrentCopy();
        const updated = await driveJson(UPLOAD + "/" + encodeURIComponent(file.id) +
          "?uploadType=media&fields=" + FILE_FIELDS, token, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(saved.data),
        });
        keepDriveCopy(saved.data, updated);
      }
      toast("Património Filha sincronizado.");
    });
  }

  function importBackup(input) {
    if (busy) throw new Error("Aguarde pelo fim da sincronização.");
    const data = normalize(input);
    if (saved.data.records.length && !confirm("Substituir a cópia local de Património Filha pelo ficheiro escolhido?")) return;
    persist({ ...saved, data, pending: true });
    selectedMonth = latestMonth();
    render();
    toast("Património Filha importado neste dispositivo.");
  }

  window.savingsPage = page;
  window.bindSavings = () => {
    document.querySelector("[data-s-new]")?.addEventListener("click", newRecord);
    document.querySelector("[data-s-load]")?.addEventListener("click", load);
    document.querySelector("[data-s-sync]")?.addEventListener("click", sync);
    document.querySelectorAll("[data-s-month]").forEach((button) => {
      button.onclick = () => {
        selectedMonth = shiftMonth(selectedMonth, Number(button.dataset.sMonth));
        render();
      };
    });
  };
  window.bindSavingsBackups = () => bindBackupControls("savings",
    () => exportJsonBackup(BACKUP, saved.data), importBackup);
})();
