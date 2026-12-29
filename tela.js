/* Tela da calculadora: lê os campos, chama MotorIG.calcular e mostra o resultado. */
(function () {
    "use strict";
    const $ = id => document.getElementById(id);
    const M = window.MotorIG;
    const ABAS = ["referida", "consulta", "dum", "us", "dpp"];
    const CAMPOS = {
        referida: ["ref-sem", "ref-dias"],
        consulta: ["con-data", "con-sem", "con-dias"],
        dum: ["dum-data"],
        us: ["us-data", "us-sem", "us-dias", "us-ccn"],
        dpp: ["dpp-data"]
    };
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const hoje = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

    /* ---------- abas ---------- */
    function abrir(k, foco) {
        ABAS.forEach(a => {
            const t = $("t-" + a), sel = a === k;
            t.setAttribute("aria-selected", sel);
            t.tabIndex = sel ? 0 : -1;
            $("p-" + a).hidden = !sel;
        });
        if (foco) $("t-" + k).focus();
    }
    ABAS.forEach((a, i) => {
        const t = $("t-" + a);
        t.addEventListener("click", () => abrir(a));
        t.addEventListener("keydown", e => {
            const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (d) { e.preventDefault(); abrir(ABAS[(i + d + ABAS.length) % ABAS.length], true); }
        });
    });

    /* ---------- leitura ---------- */
    const v = id => $(id).value.trim();
    function entrada() {
        return {
            exame: v("exame"),
            referida: { sem: v("ref-sem"), dias: v("ref-dias") },
            consulta: { data: v("con-data"), sem: v("con-sem"), dias: v("con-dias") },
            dum: { data: v("dum-data"), certeza: $("dum-certeza").checked, ciclos: $("dum-ciclos").checked, hormonio: !$("dum-hormonio").checked, amamentando: !$("dum-amament").checked },
            us: { data: v("us-data"), sem: v("us-sem"), dias: v("us-dias"), ccn: v("us-ccn") },
            dpp: { data: v("dpp-data") }
        };
    }

    /* ---------- resultado ---------- */
    const SIGLA = { us: "US", dum: "DUM", dpp: "DPP", consulta: "Consulta", referida: "Referida" };
    function detalhe(f) {
        switch (f.chave) {
            case "us": return `US de ${M.dataBR(f.data)} com ${M.curto(f.igNaData)}${f.pelaCcn ? ` (CCN ${String(f.ccn).replace(".", ",")} mm)` : ""}`;
            case "dum": return `DUM ${M.dataBR(f.data)}${f.confiavel ? "" : " — incerta"}`;
            case "consulta": return `${M.curto(f.igNaData)} em ${M.dataBR(f.data)}`;
            case "dpp": return `DPP ${M.dataBR(f.data)}`;
            default: return "informada pela paciente";
        }
    }
    function difTxt(d) {
        if (!d) return "mesma idade";
        const a = Math.abs(d);
        return `${a} dia${a === 1 ? "" : "s"} ${d > 0 ? "a mais" : "a menos"}`;
    }

    function mostrar() {
        const ent = entrada();
        const r = M.calcular(ent);
        // abas preenchidas
        ABAS.forEach(a => $("t-" + a).classList.toggle("preenchida", CAMPOS[a].some(id => v(id))));
        // dica do CCN
        const ccn = Number(v("us-ccn").replace(",", "."));
        $("us-ccn-ig").textContent = v("us-ccn") && !v("us-sem") && ccn >= 2 && ccn <= 84 ? `CCN de ${v("us-ccn")} mm = ${M.curto(M.igPelaCcn(ccn))} no dia do ultrassom (Robinson).` : "";

        const out = $("resultado");
        const erros = (r.erros || []).map(e => `<div class="erro">${esc(e)}</div>`).join("");
        ultimo = r;
        $("copiar").disabled = !r.escolha;
        // coluna "Datas" da tabela das janelas
        const celulas = document.querySelectorAll(".datas-exame");
        const jan = r.escolha ? M.janelas(r.resultado.ig, r.exame) : null;
        celulas.forEach((c, i) => {
            c.classList.remove("agora", "passou", "futuro");
            if (jan) c.classList.add(jan[i].situacao);
            c.closest("tr").classList.toggle("agora", !!jan && jan[i].situacao === "agora");
            c.textContent = jan ? `de ${M.dataBR(jan[i].inicio)} a ${M.dataBR(jan[i].fim)}` + (jan[i].situacao === "passou" ? " (após o período recomendado)" : jan[i].situacao === "agora" ? " (em janela agora)" : "") : "—";
        });
        if (!r.escolha) {
            out.innerHTML = erros + `<p class="vazio">Preencha pelo menos uma das abas para ver a idade gestacional.</p>`;
            return;
        }
        const R = r.resultado, F = r.fontes;
        const ordem = ["us", "dum", "dpp", "consulta", "referida"].filter(k => F[k]);
        const linhas = ordem.map(k => {
            const f = F[k];
            const tag = k === r.escolha ? `<span class="tag usada">usada</span>`
                : f.concorda ? `<span class="tag ok">concorda</span>` : `<span class="tag no">não concorda</span>`;
            const dif = k === r.escolha ? "" : `<br><span class="mut">${difTxt(f.dif)} (tolerância ${f.tol} dias)</span>`;
            return `<tr><td><strong>${esc(f.nome)}</strong><br><span class="mut">${esc(detalhe(f))}</span></td><td>${M.curto(f.ig)}<br><span class="mut">DPP ${M.dataBR(f.dpp)}</span></td><td>${tag}${dif}</td></tr>`;
        }).join("");

        // matriz: quem concorda com quem
        let matriz = "";
        if (ordem.length > 2) {
            const par = (a, b) => r.pares.find(p => (p.a === a && p.b === b) || (p.a === b && p.b === a));
            matriz = `<details><summary>Quem concorda com quem</summary><table class="matriz"><thead><tr><th></th>${ordem.map(k => `<th>${SIGLA[k]}</th>`).join("")}</tr></thead><tbody>` +
                ordem.map(a => `<tr><th>${SIGLA[a]}</th>${ordem.map(b => {
                    if (a === b) return "<td>—</td>";
                    const p = par(a, b);
                    return `<td title="diferença de ${p.dif} dias; tolerância ${p.tol}"><span class="tag ${p.concorda ? "ok" : "no"}">${p.dif} d</span></td>`;
                }).join("")}</tr>`).join("") +
                `</tbody></table><p class="mut" style="margin-top:6px">Diferença em dias entre as fontes; verde = dentro da tolerância.</p></details>`;
        }

        const exames = M.janelas(R.ig, r.exame);
        const ROT = { agora: "agora", futuro: "próximo", passou: "após o período" };
        const blocoExames = `<div class="exames"><h3>Exames</h3><ul>${exames.map(x => `<li class="${x.situacao}"><span class="st ${x.situacao}">${ROT[x.situacao]}</span><strong>${esc(x.nome)}</strong> <span class="mut">(${x.faixa})</span><br>${esc(x.texto)}</li>`).join("")}</ul></div>`;

        out.innerHTML = erros + blocoExames +
            `<p class="mut" style="margin:0">Idade gestacional no exame de ${M.dataBR(r.exame)}</p>` +
            `<div class="ig-grande">${esc(R.igTexto)}</div>` +
            `<div class="dpp">DPP: ${R.dppTexto} · ${R.trimestre}º trimestre</div>` +
            `<span class="datacao">Datação ${esc(R.datacao)}</span>` +
            `<div class="porque"><strong>Por quê:</strong> ${r.porque.map(esc).join(" ")}</div>` +
            r.avisos.map(a => `<div class="aviso">${esc(a)}</div>`).join("") +
            `<h3>Comparação das informações</h3><table><thead><tr><th>Fonte</th><th>IG no exame</th><th>Com a usada</th></tr></thead><tbody>${linhas}</tbody></table>` +
            matriz;
    }

    /* ---------- eventos ---------- */
    $("exame").value = hoje();
    // datas que já aconteceram não podem ser no futuro (a DPP fica livre)
    ["con-data", "dum-data", "us-data"].forEach(id => $(id).max = hoje());
    document.addEventListener("input", mostrar);
    document.addEventListener("change", mostrar);
    $("limpar").addEventListener("click", () => {
        document.querySelectorAll("#entradas input[type=text], #entradas input[type=date]").forEach(i => { if (i.id !== "exame") i.value = ""; });
        document.querySelectorAll("#entradas input[type=checkbox]").forEach(c => { c.checked = true; });
        $("exame").value = hoje();
        abrir("referida");
        mostrar();
    });
    let ultimo = null;
    function copiarTexto(t) {
        if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t);
        const a = document.createElement("textarea");
        a.value = t; a.setAttribute("readonly", ""); a.style.position = "fixed"; a.style.opacity = "0";
        document.body.appendChild(a); a.select();
        const ok = document.execCommand("copy"); a.remove();
        return ok ? Promise.resolve() : Promise.reject();
    }
    $("copiar").addEventListener("click", () => {
        const t = M.textoCopia(ultimo);
        if (!t) return;
        copiarTexto(t).then(() => { $("copiado").textContent = "Copiado. É só colar no WhatsApp."; },
            () => { $("copiado").textContent = "Não foi possível copiar."; });
        clearTimeout(copiarTexto.t);
        copiarTexto.t = setTimeout(() => { $("copiado").textContent = ""; }, 4000);
    });
    abrir("referida");
    mostrar();
})();
