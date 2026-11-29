(() => {
  const BACKUP = "patrimonio_filha-pwa";
  const FILE = BACKUP + ".json";
  const KEY = BACKUP + "-data-v1";
  const LEGACY_FILE = "poupancas-pwa.json";
  const LEGACY_KEY = "poupancas-pwa-data-v1";
  const DRIVE = "https://www.googleapis.com/drive/v3/files";
  const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
  const FILE_FIELDS = "id,name,version";
  const empty = () => ({ kind: "savings", schemaVersion: 1, records: [] });
  let saved = { data: empty(), pending: false };
  let busy = false;

  function record(input) {
    const institution = typeof input?.institution === "string" ? input.institution.trim() : "";
    const product = typeof input?.product === "string" ? input.product.trim() : "";
    const date = input?.date;
    const amountCents = input?.amountCents;
    const note = typeof input?.note === "string" ? input.note.trim() : "";
    if (!institution || !product || institution.length > 120 || product.length > 120 || note.length > 240 ||
        !isIsoDate(date) ||
        !Number.isSafeInteger(amountCents) || amountCents < 0) {
      throw new Error("Verifique a instituição, o produto, a data e o valor.");
    }
    return { institution, product, date, amountCents, ...(note ? { note } : {}) };
  }

  function normalize(input) {
    if (input?.kind !== "savings" || input.schemaVersion !== 1 || !Array.isArray(input.records)) {
      throw new Error("O ficheiro não contém um histórico válido de Património Filha.");
    }
    return { ...empty(), records: input.records.map(record) };
  }

  const readStorage = () => localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY);
  let storedSource = readStorage();
  try {
    const stored = JSON.parse(storedSource);
    if (stored) saved = { ...stored, data: normalize(stored.data) };
  } catch {
    // An unreadable local copy does not prevent use of the other sections.
  }

  function ensureCurrentCopy() {
    if (readStorage() !== storedSource) {
      throw new Error("A cópia local mudou noutro separador. Recarregue a página e tente novamente.");
    }
  }

  function persist(next) {
    ensureCurrentCopy();
    const contents = JSON.stringify(next);
    localStorage.setItem(KEY, contents);
    localStorage.removeItem(LEGACY_KEY);
    storedSource = contents;
    saved = next;
  }

  function latestMonth() {
    return saved.data.records.reduce(
      (latest, entry) => entry.date.slice(0, 7) > latest ? entry.date.slice(0, 7) : latest, ""
    ) || currentMonth();
  }

  let selectedMonth = latestMonth();

  function monthlyRows() {
    return saved.data.records
      .filter((entry) => entry.date.startsWith(selectedMonth))
      .sort((a, b) => a.institution.localeCompare(b.institution, "pt-PT") ||
        a.product.localeCompare(b.product, "pt-PT"));
  }

  function variation(entry) {
    const prior = saved.data.records.reduce((latest, item) =>
      item.date < entry.date && matchesProduct(item, entry) && (!latest || item.date > latest.date)
        ? item : latest, null);
    return window.patrimonyVariation(entry.amountCents / 100, prior ? prior.amountCents / 100 : null);
  }

  function page() {
    const rows = monthlyRows();
    const total = rows.reduce((sum, entry) => sum + entry.amountCents, 0);
    const disabled = busy ? " disabled" : "";
    return `<header class="page-header patrimony-head">
      <div><p class="eyebrow">Poupanças · <span class="build-version">${buildVersion()}</span></p><h1>Património Filha</h1></div>
      <div class="top-actions">
        <button class="button patrimony-button" data-s-new${disabled}>+ Registo</button>
        <button class="icon-button patrimony-sync" data-s-sync${disabled} aria-label="Sincronizar Património Filha">↻</button>
      </div>
    </header>
    ${saved.pending ? '<p class="help patrimony-warning">Alterações locais por sincronizar.</p>' : ""}
    <div class="month-picker patrimony-picker">
      <button class="icon-button" data-s-month="-1" aria-label="Mês anterior">‹</button>
      <strong>${monthLabel(selectedMonth)}</strong>
      <button class="icon-button" data-s-month="1" aria-label="Mês seguinte">›</button>
    </div>
    <section class="summary patrimony-summary">
      <small>Total registado no mês</small><div class="summary-value">${money(total)}</div>
    </section>
    <div class="section-title"><h2>Saldos</h2></div>
    ${rows.length ? rows.map((entry) => `<div class="list-row patrimony-row" data-s-history>
      <div><strong>${escapeHtml(entry.institution)} · ${escapeHtml(entry.product)}</strong><span>${entry.date} · ${variation(entry)}</span>
        ${entry.note ? `<span>${escapeHtml(entry.note)}</span>` : ""}
      </div>
      <strong>${money(entry.amountCents)}</strong>
    </div>`).join("") : '<div class="empty-card">Sem registos neste mês.</div>'}
    ${nav()}`;
  }

  function matchesProduct(a, b) {
    return a.institution.localeCompare(b.institution, "pt-PT", { sensitivity: "accent" }) === 0 &&
      a.product.localeCompare(b.product, "pt-PT", { sensitivity: "accent" }) === 0;
  }

  function newRecord() {
    if (busy) return;
    window.openPatrimonyRecordForm({
      selectedMonth,
      products: saved.data.records,
      history: saved.data.records,
      matchesProduct,
      formatBalance: (entry) => money(entry.amountCents),
      labelMonth: monthLabel,
      fieldLimit: 120,
      onSave({ institution, product, date, value, note }) {
        const entry = record({ institution, product, date, amountCents: Math.round(value * 100), note });
        const month = entry.date.slice(0, 7);
        const records = [...saved.data.records];
        const index = records.findIndex((item) => item.date.startsWith(month) && matchesProduct(item, entry));
        if (index >= 0) {
          if (!confirm(`Já existe um registo de ${institution} · ${product} neste mês. Pretende substituí-lo?`)) return false;
          if (!entry.note && records[index].note) entry.note = records[index].note;
          records[index] = entry;
        } else {
          records.push(entry);
        }
        persist({ ...saved, data: { ...empty(), records }, pending: true });
        selectedMonth = month;
        render();
        toast(index >= 0 ? "Registo substituído." : "Registo guardado.");
      },
    });
  }


  async function driveJson(url, token, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: { ...options.headers, Authorization: "Bearer " + token },
    });
    if (!response.ok) throw new Error("O Google Drive não concluiu a operação.");
    return response.json();
  }

  async function findFile(token, name) {
    const query = new URLSearchParams({
      q: "name = '" + name + "' and trashed = false and 'me' in owners",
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

  function saveNamedFile(token, fileId) {
    const boundary = "savings-" + crypto.randomUUID();
    const metadata = JSON.stringify({ name: FILE, mimeType: "application/json" });
    const body = new Blob([
      "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + metadata + "\r\n",
      "--" + boundary + "\r\nContent-Type: application/json\r\n\r\n",
      JSON.stringify(saved.data), "\r\n--" + boundary + "--\r\n",
    ]);
    const path = fileId ? UPLOAD + "/" + encodeURIComponent(fileId) : UPLOAD;
    return driveJson(path + "?uploadType=multipart&fields=" + FILE_FIELDS, token, {
      method: fileId ? "PATCH" : "POST",
      headers: { "Content-Type": "multipart/related; boundary=" + boundary }, body,
    });
  }

  async function withDrive(action, access) {
    if (busy) return "operação em curso";
    busy = true;
    render();
    try {
      const token = access || await googleToken();
      const file = await findFile(token, FILE) || await findFile(token, LEGACY_FILE);
      ensureCurrentCopy();
      return await action(file, token);
    } catch (error) {
      if (access) throw error;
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

  function load(access) {
    return withDrive(async (file, token) => {
      if (!file) return "sem cópia";
      const data = await readFile(file, token);
      keepDriveCopy(data, file);
      return "carregado";
    }, access);
  }

  async function syncExistingFile(file, token) {
    if (file.id !== saved.drive?.id || file.version !== saved.drive?.version) {
      const remote = await readFile(file, token);
      if (JSON.stringify(remote) !== JSON.stringify(saved.data)) {
        throw new Error("Existe outra versão no Drive. Use Dados → Ligar ao Drive antes de sincronizar.");
      }
      if (file.name === FILE) return file;
    }

    const latest = await driveJson(DRIVE + "/" + encodeURIComponent(file.id) +
      "?fields=" + FILE_FIELDS, token);
    if (latest.version !== file.version) {
      throw new Error("A cópia do Drive mudou. Use Dados → Ligar ao Drive antes de sincronizar.");
    }
    ensureCurrentCopy();
    if (file.name === LEGACY_FILE) return saveNamedFile(token, file.id);
    return driveJson(UPLOAD + "/" + encodeURIComponent(file.id) +
      "?uploadType=media&fields=" + FILE_FIELDS, token, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(saved.data),
      });
  }

  function sync() {
    const renameLegacy = saved.drive && saved.drive.name !== FILE;
    if (!saved.pending && !renameLegacy) {
      toast("Sem alterações locais. Use Dados → Ligar ao Drive para carregar a cópia existente.");
      return;
    }
    return withDrive(async (file, token) => {
      if (!file && saved.drive) throw new Error("A cópia anterior não foi encontrada nesta conta do Google Drive.");
      const metadata = file ? await syncExistingFile(file, token) : await saveNamedFile(token);
      keepDriveCopy(saved.data, metadata);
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
  window.connectSavings = load;
  window.hasLocalSavings = () => readStorage() !== null;
  window.bindSavings = () => {
    const rows = monthlyRows();
    document.querySelectorAll("[data-s-history]").forEach((card, index) => {
      const entry = rows[index];
      window.bindProductCard(card, entry.institution, entry.product, () => {
        const history = saved.data.records.filter(item => matchesProduct(item, entry))
          .map(item => ({ data: item.date, valor: item.amountCents / 100 }));
        window.openProductHistory(entry.institution, entry.product, selectedMonth, history, entry.note);
      });
    });
    document.querySelector("[data-s-new]")?.addEventListener("click", newRecord);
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
