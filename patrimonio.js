(() => {
  const KEY = "patrimonio-pwa-data-v1", FILE = "patrimonio-pwa.json";
  const euro = new Intl.NumberFormat("pt-PT", { style:"currency", currency:"EUR" });
  let selectedMonth = "";
  let loadedFromDrive = false;
  let portfolio;
  try { portfolio = JSON.parse(localStorage.getItem(KEY)); } catch { portfolio = null; }
  const empty = () => ({ schemaVersion:1, updatedAt:new Date().toISOString(), registos:[], dividas:[], catalog:{products:[],notesByProduct:{}}, drive:{fileName:FILE,fileId:"",syncStatus:"local"} });
  const p = () => portfolio || empty();
  const month = (date) => date.slice(0,7);
  const key = (institution, product) => `${institution}|${product}`.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/(^-|-$)/g,"");
  const noteFor = (record, selected=current()) => p().catalog.notesByProduct?.[key(record.instituicao,record.produto)]?.[selected] || "";
  const save = () => { p().updatedAt=new Date().toISOString(); localStorage.setItem(KEY,JSON.stringify(p())); };
  const months = () => [...new Set(p().registos.map(r=>month(r.data)).concat(p().dividas.map(d=>month(d.data))))].sort().reverse();
  const current = () => selectedMonth || months()[0] || new Date().toISOString().slice(0,7);
  const label = (m) => new Intl.DateTimeFormat("pt-PT",{month:"long",year:"numeric"}).format(new Date(`${m}-02T12:00:00`));
  function metricVariation(value,prior){if(prior===undefined||prior===null||!Number(prior))return "Sem histórico anterior";const delta=Number(value)-Number(prior),sign=delta>0?"+":delta<0?"−":"",percent=(delta/Number(prior))*100;return `<span class="variation ${delta<0?"negative":delta>0?"positive":""}">${sign}${euro.format(Math.abs(delta))} · ${sign}${Math.abs(percent).toFixed(1)}%</span>`;}
  function debtVariation(record){const prior=p().dividas.filter(d=>(d.tipo||"divida")===(record.tipo||"divida")&&d.data<record.data).sort((a,b)=>b.data.localeCompare(a.data))[0];return metricVariation(record.valor,prior?.valor);}
  function variation(record){const prior=p().registos.filter(r=>r.instituicao===record.instituicao&&r.produto===record.produto&&r.data<record.data).sort((a,b)=>b.data.localeCompare(a.data))[0];if(!prior||!Number(prior.valor))return "Sem histórico anterior";const delta=Number(record.valor)-Number(prior.valor),sign=delta>0?"+":delta<0?"−":"",percent=(delta/Number(prior.valor))*100;return `<span class="variation ${delta<0?"negative":delta>0?"positive":""}">${sign}${euro.format(Math.abs(delta))} · ${sign}${Math.abs(percent).toFixed(1)}%</span>`;}
  function page(){
    if(!portfolio) return `<header class="page-header patrimony-head"><div><p class="eyebrow">Património</p><h1>Começar histórico</h1></div><span class="build-version" title="Versão publicada">${window.APP_VERSION||"local"}</span></header><div class="empty-card"><p>Importe o seu ficheiro histórico <strong>bens.json</strong> ou <strong>patrimonio-pwa.json</strong>. Os dados ficam locais até os sincronizar com o Drive.</p><br><button class="button patrimony-button" data-backup-import="patrimony">Importar histórico</button><input id="backup-patrimony" type="file" accept=".json,application/json" hidden></div>${nav()}`;
    const m=current(), rows=p().registos.filter(r=>month(r.data)===m).sort((a,b)=>a.instituicao.localeCompare(b.instituicao,"pt-PT",{sensitivity:"base"})||a.produto.localeCompare(b.produto,"pt-PT",{sensitivity:"base"})), debts=p().dividas.filter(d=>month(d.data)===m), assets=rows.reduce((sum,r)=>sum+Number(r.valor||0),0), debt=debts.reduce((sum,d)=>sum+Number(d.valor||0),0), loadWarning=loadedFromDrive?"":`<p class="help patrimony-warning">Esta cópia ainda não foi carregada do Drive nesta sessão. Use <strong>Dados → Ligar</strong> antes de alterar ou sincronizar.</p>`,syncNote=p().drive.lastSyncedAt?`<p class="help sync-note patrimony-sync-note">Última sincro: <strong>${new Date(p().drive.lastSyncedAt).toLocaleString("pt-PT")}</strong></p>`:"";
    return `<header class="page-header patrimony-head"><div><p class="eyebrow">Património</p><h1>${label(m)}</h1></div><div class="top-actions"><span class="build-version" title="Versão publicada">${window.APP_VERSION||"local"}</span><button class="button patrimony-button" data-p-new>+ Registo</button><button class="icon-button patrimony-sync" data-p-sync aria-label="Sincronizar património">↻</button></div></header>${loadWarning}${syncNote}<div class="month-picker patrimony-picker"><button class="icon-button" data-p-month="-1">‹</button><strong>${label(m)}</strong><button class="icon-button" data-p-month="1">›</button></div><section class="summary patrimony-summary"><div class="summary-heading"><div><small>Património líquido</small><div class="summary-value">${euro.format(assets-debt)}</div><small>Ativos menos dívidas</small></div><button class="summary-edit" data-p-note>+ Nota</button></div><div class="summary-grid"><div><small>Ativos</small><div class="summary-value">${euro.format(assets)}</div></div><div><small>Dívidas</small><div class="summary-value">${euro.format(debt)}</div></div></div></section><div class="section-title"><h2>Ativos</h2><span class="muted">${rows.length}</span></div>${rows.length?rows.map(r=>{const note=noteFor(r,m);return `<div class="list-row patrimony-row"><div><strong>${escapeHtml(r.instituicao)} · ${escapeHtml(r.produto)}${note?` <span class="product-note-icon" title="Tem uma nota neste mês" aria-label="Tem uma nota neste mês">✎</span>`:""}</strong><span>${escapeHtml(r.data)} · ${variation(r)}</span></div><strong>${euro.format(r.valor)}</strong></div>`;}).join(""):`<div class="empty-card">Sem registos neste mês.</div>`}<div class="section-title"><h2>Dívidas</h2><button class="small-button patrimony-debt" data-p-debt>+ Dívida</button></div>${debts.length?debts.map(d=>`<div class="list-row patrimony-row"><div><strong>${escapeHtml(d.tipo||"Dívida")}</strong><span>${escapeHtml(d.data)}</span></div><strong>${euro.format(d.valor)}</strong></div>`).join(""):`<div class="empty-card">Sem dívidas neste mês.</div>`}${nav()}`;
  }
  function chooseMonth(offset){const all=months().sort();const i=all.indexOf(current());selectedMonth=all[Math.max(0,Math.min(all.length-1,i+offset))]||current();render();}
  function render() {
    window.render();
    const version = document.querySelector(".patrimony-head .top-actions .build-version");
    const eyebrow = document.querySelector(".patrimony-head .eyebrow");
    if (version && eyebrow) eyebrow.append(" · ", version);
  }
  function normalize(input){const raw=input.registos?input:empty();const out={...empty(),...raw,catalog:{products:raw.catalog?.products||[],notesByProduct:raw.catalog?.notesByProduct||{}},drive:{...empty().drive,...raw.drive,fileName:FILE}};for(const r of out.registos){if(!out.catalog.products.some(x=>x.id===key(r.instituicao,r.produto)))out.catalog.products.push({id:key(r.instituicao,r.produto),institution:r.instituicao,product:r.produto});}return out;}
  function validPatrimonyBackup(input) {
    const validValue = (entry) => entry && isIsoDate(entry.data) &&
      (typeof entry.valor === "number" || typeof entry.valor === "string") && Number.isFinite(Number(entry.valor));
    if (input?.transfers || !Array.isArray(input?.registos) ||
        !input.registos.every(r => validValue(r) && typeof r.instituicao === "string" && typeof r.produto === "string")) return false;
    if (input.dividas != null && (!Array.isArray(input.dividas) ||
        !input.dividas.every(d => validValue(d) && (d.tipo == null || typeof d.tipo === "string")))) return false;

    const catalog = input.catalog ?? {};
    const products = catalog.products ?? [];
    const notes = catalog.notesByProduct ?? {};
    return isRecord(catalog) && Array.isArray(products) &&
      products.every(product => typeof product?.id === "string" &&
        typeof product.institution === "string" && typeof product.product === "string") && isRecord(notes) &&
      Object.values(notes).every(entry => isRecord(entry) && Object.values(entry).every(note => typeof note === "string"));
  }

  function importBackup(input) {
    if (!validPatrimonyBackup(input)) {
      throw new Error("O ficheiro não contém uma cópia válida de Património.");
    }
    const next = normalize({ ...input, dividas: input.dividas ?? [], drive: portfolio?.drive });
    if (portfolio && !confirm("Substituir a cópia local de Património pelo ficheiro escolhido?")) return;
    next.updatedAt = new Date().toISOString();
    delete next.drive.lastSyncedAt;
    localStorage.setItem(KEY, JSON.stringify(next));
    portfolio = next;
    selectedMonth = "";
    window.render();
    toast("Património importado neste dispositivo.");
  }

  function exportBackup() {
    if (!portfolio) {
      toast("Ainda não existe um histórico de Património neste dispositivo.");
      return;
    }
    exportJsonBackup("patrimonio-pwa", { ...portfolio, drive: undefined });
  }

  window.bindPatrimonyBackups = () => bindBackupControls("patrimony", exportBackup, importBackup);
  function monthEnd(selected = current()) {
    const lastDay = new Date(selected + "-01T12:00:00");
    lastDay.setMonth(lastDay.getMonth() + 1, 0);
    return selected + "-" + String(lastDay.getDate()).padStart(2, "0");
  }

  let recordFormSequence = 0;

  function openRecordForm({ selectedMonth, products, history, matchesProduct, formatBalance, labelMonth, fieldLimit, onSave }) {
    const listNumber = ++recordFormSequence;
    const options = (values) => [...new Set(values)].sort()
      .map((value) => `<option value="${escapeHtml(value)}"></option>`).join("");
    const referenceMonth = history.reduce((latest, entry) => {
      const entryMonth = month(entry.date);
      return entryMonth < selectedMonth && entryMonth > latest ? entryMonth : latest;
    }, "");
    const existing = history.filter((entry) => month(entry.date) === selectedMonth);
    const missing = [];
    for (const entry of history) {
      if (month(entry.date) !== referenceMonth) continue;
      if (!existing.some((item) => matchesProduct(item, entry)) &&
          !missing.some((item) => matchesProduct(item, entry))) missing.push(entry);
    }
    const missingHelp = missing.length ? `<p class="help patrimony-missing">
      <strong>Ainda sem registo em ${labelMonth(selectedMonth)} (face a ${labelMonth(referenceMonth)})</strong><br>
      ${missing.map((entry) => `${escapeHtml(entry.institution)} · ${escapeHtml(entry.product)}`).join("<br>")}
    </p>` : "";
    const maxLength = fieldLimit ? ` maxlength="${fieldLimit}"` : "";
    const dlg = document.createElement("dialog");
    dlg.innerHTML = `<form class="modal" method="dialog" autocomplete="off">
      <div class="modal-head">
        <h2>Novo registo</h2>
        <button class="icon-button patrimony-close" value="cancel" aria-label="Fechar" formnovalidate>×</button>
      </div>
      ${missingHelp}
      <p class="help patrimony-prior">Escolha instituição e produto para ver o último saldo.</p>
      <div class="form-grid">
        <label>Instituição<input required name="institution" list="p-institutions-${listNumber}"${maxLength} autocomplete="off"></label>
        <label>Produto<input required name="product" list="p-products-${listNumber}"${maxLength} autocomplete="off"></label>
        <label>Valor (€)<input required min="0" step="0.01" type="number" name="value"></label>
        <label>Data<input required type="date" name="date" value="${monthEnd(selectedMonth)}"></label>
        <label class="full">Observação<input name="note" maxlength="240" autocomplete="off"></label>
      </div>
      <datalist id="p-institutions-${listNumber}">${options(products.map((entry) => entry.institution))}</datalist>
      <datalist id="p-products-${listNumber}">${options(products.map((entry) => entry.product))}</datalist>
      <div class="modal-actions">
        <button class="button secondary" value="cancel" formnovalidate>Cancelar</button>
        <button class="button patrimony-button" value="default">Guardar</button>
      </div>
    </form>`;
    const form = dlg.querySelector("form");
    const { institution, product, date } = form.elements;
    function updatePrior() {
      const selection = { institution: institution.value.trim(), product: product.value.trim() };
      const entry = history.reduce((latest, item) =>
        item.date < date.value && matchesProduct(item, selection) && (!latest || item.date > latest.date)
          ? item : latest, null);
      dlg.querySelector(".patrimony-prior").textContent = entry
        ? `Último saldo (${entry.date}): ${formatBalance(entry)}`
        : "Sem saldo anterior para este par.";
    }
    [institution, product, date].forEach((input) => input.addEventListener("input", updatePrior));
    form.addEventListener("submit", (event) => {
      if (event.submitter?.value === "cancel") return;
      event.preventDefault();
      try {
        const fields = new FormData(form);
        const result = onSave({
          institution: fields.get("institution").trim(),
          product: fields.get("product").trim(),
          date: fields.get("date"),
          value: Number(fields.get("value")),
          note: fields.get("note").trim(),
        });
        if (result !== false) dlg.close();
      } catch (error) {
        toast(error.message);
      }
    });
    dlg.addEventListener("close", () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
  }

  function newRecord() {
    openRecordForm({
      selectedMonth: current(),
      products: p().catalog.products,
      history: p().registos.map((entry) => ({
        institution: entry.instituicao, product: entry.produto, date: entry.data, value: entry.valor,
      })),
      matchesProduct: (a, b) => a.institution === b.institution && a.product === b.product,
      formatBalance: (entry) => euro.format(entry.value),
      labelMonth: label,
      onSave({ institution, product, date, value, note }) {
        const id = key(institution, product);
        const record = { data: date, instituicao: institution, produto: product, valor: value };
        const index = p().registos.findIndex((entry) => month(entry.data) === month(date) &&
          entry.instituicao === institution && entry.produto === product);
        if (index >= 0 && !confirm(`Já existe um registo de ${institution} · ${product} neste mês. Pretende substituí-lo?`)) return false;
        if (index >= 0) p().registos[index] = record;
        else p().registos.push(record);
        if (!p().catalog.products.some((entry) => entry.id === id)) {
          p().catalog.products.push({ id, institution, product });
        }
        if (note) (p().catalog.notesByProduct[id] ||= {})[month(date)] = note;
        save();
        selectedMonth = month(date);
        render();
        toast(index >= 0 ? "Registo substituído." : "Registo guardado.");
      },
    });
  }

  function dialog(title,fields,onSave){const dlg=document.createElement("dialog");dlg.innerHTML=`<form class="modal" method="dialog" id="portfolio-form"><div class="modal-head"><h2>${title}</h2><button class="icon-button patrimony-close" value="cancel" formnovalidate>×</button></div><div class="form-grid">${fields}</div><div class="modal-actions"><button class="button secondary" value="cancel" formnovalidate>Cancelar</button><button class="button patrimony-button" value="default">Guardar</button></div></form>`;document.body.append(dlg);dlg.showModal();dlg.addEventListener("close",()=>dlg.remove());dlg.querySelector("#portfolio-form").addEventListener("submit",e=>{if(e.submitter?.value!=="cancel")onSave(new FormData(e.currentTarget));});}
  function newDebt(){dialog("Nova dívida",`<label>Tipo<select name="type"><option value="casa">Casa</option><option value="carro">Carro</option><option value="outra">Outra</option></select></label><label>Valor em dívida (€)<input required min="0" step="0.01" type="number" name="value"></label><label class="full">Data<input required type="date" name="date" value="${monthEnd()}"></label>`,f=>{const date=f.get("date"),type=f.get("type"),record={data:date,tipo:type,valor:Number(f.get("value"))},index=p().dividas.findIndex(d=>month(d.data)===month(date)&&(d.tipo||"divida")===type);if(index>-1&&!confirm(`Já existe uma dívida de ${type} neste mês. Pretende substituí-la?`))return;if(index>-1)p().dividas[index]=record;else p().dividas.push(record);save();selectedMonth=month(date);render();toast(index>-1?"Dívida substituída.":"Dívida guardada.");});}
  function newNote(){const options=p().catalog.products.map(x=>`<option value="${escapeHtml(x.id)}">${escapeHtml(x.institution)} · ${escapeHtml(x.product)}</option>`).join("");dialog("Nova nota",`<label class="full">Produto<select required name="product">${options}</select></label><label>Data<input required type="date" name="date" value="${monthEnd()}"></label><label class="full">Observação<textarea required name="note" maxlength="240"></textarea></label>`,f=>{(p().catalog.notesByProduct[f.get("product")]||={})[month(f.get("date"))]=f.get("note").trim();save();render();toast("Nota guardada.");});}
  function productHistory(record){const endYear=Number(current().slice(0,4)),years=[endYear-2,endYear-1,endYear],history=p().registos.filter(r=>r.instituicao===record.instituicao&&r.produto===record.produto&&Number(r.data.slice(0,4))>=years[0]&&Number(r.data.slice(0,4))<=endYear),values=history.map(r=>Number(r.valor)).filter(Number.isFinite);if(!values.length)return;const min=Math.min(...values),max=Math.max(...values),spread=max-min||1,width=640,height=260,pad={top:24,right:18,bottom:40,left:70},x=i=>pad.left+i*(width-pad.left-pad.right)/11,y=value=>pad.top+(max-value)*(height-pad.top-pad.bottom)/spread,monthNames=["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"],colors=["#8db9df","#4d89bb","#173e62"],grid=[0,.5,1].map(t=>{const value=max-spread*t,py=pad.top+t*(height-pad.top-pad.bottom);return `<g><line x1="${pad.left}" x2="${width-pad.right}" y1="${py}" y2="${py}" class="chart-grid"/><text x="${pad.left-9}" y="${py+4}" text-anchor="end" class="chart-label">${euro.format(value)}</text></g>`;}).join(""),months=monthNames.map((name,i)=>`<text x="${x(i)}" y="${height-13}" text-anchor="middle" class="chart-label">${name}</text>`).join(""),series=years.map((year,index)=>{const byMonth=new Map(history.filter(r=>Number(r.data.slice(0,4))===year).map(r=>[Number(r.data.slice(5,7))-1,Number(r.valor)]));let path="",active=false,points="";for(let i=0;i<12;i++){const value=byMonth.get(i);if(!Number.isFinite(value)){active=false;continue;}const px=x(i),py=y(value);path+=`${active?"L":"M"}${px} ${py} `;points+=`<circle cx="${px}" cy="${py}" r="4" fill="${colors[index]}"/>`;active=true;}return `<path d="${path}" fill="none" stroke="${colors[index]}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${points}`;}).join(""),legend=years.map((year,index)=>`<span><i style="background:${colors[index]}"></i>${year}</span>`).join(""),dlg=document.createElement("dialog");dlg.className="history-dialog";dlg.innerHTML=`<section class="history-modal"><div class="modal-head"><div><p class="eyebrow">Evolução do produto</p><h2>${escapeHtml(record.instituicao)} · ${escapeHtml(record.produto)}</h2></div><button class="icon-button patrimony-close" aria-label="Fechar">×</button></div><div class="chart-legend">${legend}</div><svg class="history-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Evolução entre ${years[0]} e ${endYear}">${grid}${months}${series}</svg><p class="chart-help">Os intervalos na linha representam meses sem registo.</p></section>`;document.body.append(dlg);dlg.showModal();dlg.querySelector("button").addEventListener("click",()=>dlg.close());dlg.addEventListener("close",()=>dlg.remove());}
  async function token(){return window.googleTokenForPortfolio();}
  async function find(access){const q=encodeURIComponent(`name = '${FILE}' and trashed = false`),r=await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&orderBy=modifiedTime desc&pageSize=1&fields=files(id)`,{headers:{Authorization:`Bearer ${access}`}});if(!r.ok)throw Error("Não foi possível procurar o ficheiro no Drive.");return (await r.json()).files?.[0];}
  async function connect(access) {
    access ||= await token();
    const file = await find(access);
    if (!file) return "sem cópia";
    const response = await fetch(`https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`, {
      headers: { Authorization: `Bearer ${access}` },
    });
    if (!response.ok) throw new Error("Não foi possível carregar o património.");
    portfolio = normalize(await response.json());
    p().drive.fileId = file.id;
    loadedFromDrive = true;
    save();
    selectedMonth = "";
    render();
    return "carregado";
  }
  async function sync(){if(!portfolio){toast("Importe primeiro o histórico.");return;}try{const access=await token();let id=p().drive.fileId;if(!id){const found=await find(access);if(found){toast("Já existe uma cópia no Drive. Use Dados → Ligar para a carregar.");return;}const created=await fetch("https://www.googleapis.com/drive/v3/files",{method:"POST",headers:{Authorization:`Bearer ${access}`,"Content-Type":"application/json"},body:JSON.stringify({name:FILE,mimeType:"application/json"})});if(!created.ok)throw Error("O Drive recusou a criação do ficheiro.");id=(await created.json()).id;p().drive.fileId=id;}const body=JSON.stringify(p(),null,2),headers={Authorization:`Bearer ${access}`,"Content-Type":"application/json"};const r=await fetch(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`,{method:"PATCH",headers,body});if(!r.ok)throw Error("O Drive recusou a gravação.");p().drive.lastSyncedAt=new Date().toISOString();save();render();toast(`Última sincro: ${new Date(p().drive.lastSyncedAt).toLocaleString("pt-PT")}`);}catch(e){toast(e.message||"Não foi possível sincronizar.");}}
  function addSummaryVariations(){const m=current(),previous=[...new Set(p().registos.map(r=>month(r.data)).concat(p().dividas.map(d=>month(d.data))).filter(x=>x<m))].sort().pop();if(!previous)return;const assets=p().registos.filter(r=>month(r.data)===m).reduce((sum,r)=>sum+Number(r.valor),0),debts=p().dividas.filter(d=>month(d.data)===m).reduce((sum,d)=>sum+Number(d.valor),0),priorAssets=p().registos.filter(r=>month(r.data)===previous).reduce((sum,r)=>sum+Number(r.valor),0),priorDebts=p().dividas.filter(d=>month(d.data)===previous).reduce((sum,d)=>sum+Number(d.valor),0),values=document.querySelectorAll(".patrimony-summary .summary-value");[metricVariation(assets-debts,priorAssets-priorDebts),metricVariation(assets,priorAssets),metricVariation(debts,priorDebts)].forEach((text,i)=>values[i]?.insertAdjacentHTML("afterend",`<small class="summary-variation">${text}</small>`));const debtCards=[...document.querySelectorAll(".patrimony-row")].slice(p().registos.filter(r=>month(r.data)===m).length);p().dividas.filter(d=>month(d.data)===m).forEach((d,i)=>debtCards[i]?.querySelector("span")?.insertAdjacentHTML("beforeend",` · ${debtVariation(d)}`));}
  window.openPatrimonyRecordForm = openRecordForm;
  window.hasLocalPatrimony = () => localStorage.getItem(KEY) !== null;
  window.patrimonyPage=page;window.connectPatrimony=connect;window.bindPatrimony=()=>{addSummaryVariations();const rows=p().registos.filter(r=>month(r.data)===current()).sort((a,b)=>a.instituicao.localeCompare(b.instituicao,"pt-PT",{sensitivity:"base"})||a.produto.localeCompare(b.produto,"pt-PT",{sensitivity:"base"}));document.querySelectorAll(".patrimony-row").forEach((element,index)=>{const record=rows[index];if(!record)return;element.classList.add("patrimony-row-action");element.tabIndex=0;element.setAttribute("role","button");element.setAttribute("aria-label",`Ver evolução de ${escapeHtml(record.instituicao)} · ${escapeHtml(record.produto)}`);const open=()=>productHistory(record);element.addEventListener("click",open);element.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();open();}});});window.bindPatrimonyBackups();document.querySelector("[data-p-new]")?.addEventListener("click",newRecord);document.querySelector("[data-p-note]")?.addEventListener("click",newNote);document.querySelector("[data-p-debt]")?.addEventListener("click",newDebt);document.querySelectorAll("[data-p-month]").forEach(b=>b.onclick=()=>chooseMonth(Number(b.dataset.pMonth)));document.querySelector("[data-p-sync]")?.addEventListener("click",sync);};
  function showOpenProductNote(row){const cards=[...document.querySelectorAll(".patrimony-row-action")],index=cards.indexOf(row),records=p().registos.filter(r=>month(r.data)===current()).sort((a,b)=>a.instituicao.localeCompare(b.instituicao,"pt-PT",{sensitivity:"base"})||a.produto.localeCompare(b.produto,"pt-PT",{sensitivity:"base"})),note=noteFor(records[index]);if(!note)return;queueMicrotask(()=>{const modal=document.querySelector("dialog.history-dialog .history-modal");if(!modal||modal.querySelector(".product-note"))return;const section=document.createElement("aside");section.className="product-note";section.innerHTML=`<strong>Nota de ${label(current())}</strong><p>${escapeHtml(note)}</p>`;modal.querySelector(".chart-legend").before(section);});}
  document.addEventListener("click",event=>{const row=event.target.closest(".patrimony-row-action");if(row)showOpenProductNote(row);});
})();
