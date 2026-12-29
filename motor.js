/* =========================================================
   CALCULADORA DE IDADE GESTACIONAL — regras (sem tela)
   Linhares Soluções Digitais

   Fontes de datação, da mais para a menos confiável:
     1. Ultrassom (US) de 1º trimestre (CCN, até 13s6d) — ou a DUM, quando
        confiável e confirmada por ele (ACOG CO 700, 2017; ISUOG 2013).
     2. US de 2º trimestre (até 21s6d) — mesma regra, limites maiores.
     3. US de 3º trimestre ou DUM sem US — datação "subótima" (ACOG).
     4. DPP anotada na caderneta (reflete uma datação feita antes).
     5. IG anotada na última consulta.
     6. IG referida pela paciente.
   DUM x US: a DUM vale se for confiável e a diferença para o US não passar
   do limite da idade do US (ACOG, tabela 1):
     até 8s6d: 5 dias · 9s0d–13s6d: 7 · 14s0d–15s6d: 7 · 16s0d–21s6d: 10
     22s0d–27s6d: 14 · 28s0d ou mais: 21.
   Funciona no navegador (window.MotorIG) e no node (module.exports).
   ========================================================= */
(function (raiz) {
    "use strict";

    const DIA = 86400000;
    const GESTACAO = 280;

    /* ---------- datas (sempre em dias UTC, sem fuso) ---------- */
    function paraDia(iso) {
        if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
        const [a, m, d] = iso.split("-").map(Number);
        const t = Date.UTC(a, m - 1, d);
        const dt = new Date(t);
        if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
        return Math.round(t / DIA);
    }
    function paraIso(dia) {
        const d = new Date(dia * DIA);
        return d.toISOString().slice(0, 10);
    }
    function dataBR(dia) {
        const [a, m, d] = paraIso(dia).split("-");
        return `${d}/${m}/${a}`;
    }
    function semDias(dias) {
        const s = Math.floor(dias / 7), d = dias - 7 * s;
        return `${s} semana${s === 1 ? "" : "s"}${d ? ` e ${d} dia${d === 1 ? "" : "s"}` : ""}`;
    }
    const curto = dias => `${Math.floor(dias / 7)}s${dias - 7 * Math.floor(dias / 7)}d`;
    const numero = v => {
        if (v === undefined || v === null || String(v).trim() === "") return null;
        const x = Number(String(v).replace(",", "."));
        return isFinite(x) ? x : NaN;
    };

    /* CCN (mm) → IG em dias: Robinson & Fleming 1975 com a correção de 1,037 (versão usada pela FMF
       e pelo Fetalis: Morfo 1, Gestação Inicial, riscos). */
    function igPelaCcn(ccn) {
        return Math.round(8.052 * Math.sqrt(1.037 * ccn) + 23.73);
    }

    /* limite de diferença DUM x US (dias), pela IG do US (ACOG CO 700) */
    function limiteAcog(igUs) {
        if (igUs <= 8 * 7 + 6) return 5;
        if (igUs <= 15 * 7 + 6) return 7;
        if (igUs <= 21 * 7 + 6) return 10;
        if (igUs <= 27 * 7 + 6) return 14;
        return 21;
    }
    function trimestreUs(ig) {
        return ig <= 13 * 7 + 6 ? 1 : ig <= 27 * 7 + 6 ? 2 : 3;
    }

    const NOMES = {
        us: "Primeiro ultrassom",
        dum: "DUM",
        dpp: "DPP da caderneta",
        consulta: "Última consulta",
        referida: "Idade referida"
    };

    /* ---------- lê cada fonte: devolve { ig (no dia do exame), dpp } ou erro ---------- */
    function lerIg(sem, dias, rotulo, erros) {
        const s = numero(sem), d = numero(dias);
        if (s === null && d === null) return null;
        if (s === null || isNaN(s) || s < 0 || s > 44 || Math.floor(s) !== s) { erros.push(`${rotulo}: semanas inválidas (0 a 44).`); return undefined; }
        const dd = d === null ? 0 : d;
        if (isNaN(dd) || dd < 0 || dd > 6 || Math.floor(dd) !== dd) { erros.push(`${rotulo}: dias inválidos (0 a 6).`); return undefined; }
        return s * 7 + dd;
    }

    function calcular(entrada) {
        const erros = [], avisos = [], fontes = {};
        const exame = paraDia(entrada.exame);
        if (exame === null) return { erros: ["Informe a data do exame."], fontes: {}, avisos: [] };

        const add = (k, ig, extra) => {
            if (ig < 0) { erros.push(`${NOMES[k]}: a data é posterior ao exame.`); return; }
            if (ig > 44 * 7) { erros.push(`${NOMES[k]}: resulta em ${semDias(ig)} no exame — confira as datas.`); return; }
            fontes[k] = Object.assign({ chave: k, nome: NOMES[k], ig, dpp: exame - ig + GESTACAO }, extra || {});
        };

        // 1. idade referida (no dia do exame)
        const r = entrada.referida || {};
        const igRef = lerIg(r.sem, r.dias, NOMES.referida, erros);
        if (igRef != null) add("referida", igRef);

        // data de hoje (para barrar datas no futuro); entrada.hoje permite testar
        const hoje = paraDia(entrada.hoje) ?? (() => { const d = new Date(); return paraDia(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)); })();
        const FUT = " não pode ser depois de hoje (" + dataBR(hoje) + ").";

        // 2. última consulta
        const c = entrada.consulta || {};
        const dc = paraDia(c.data), igC = lerIg(c.sem, c.dias, NOMES.consulta, erros);
        if (c.data && dc === null) erros.push("Última consulta: data inválida.");
        else if (dc !== null && igC != null) {
            if (dc > hoje) erros.push("Última consulta: a data" + FUT);
            else if (dc > exame) erros.push("Última consulta: a data é posterior ao exame.");
            else add("consulta", igC + (exame - dc), { data: dc, igNaData: igC });
        } else if ((dc !== null) !== (igC != null) && igC !== undefined) erros.push("Última consulta: preencha a data e a idade gestacional daquele dia.");

        // 3. DUM
        const m = entrada.dum || {};
        const dd = paraDia(m.data);
        if (m.data && dd === null) erros.push("DUM: data inválida.");
        else if (dd !== null) {
            const motivos = [];
            if (m.certeza === false) motivos.push("a paciente não tem certeza da data");
            if (m.ciclos === false) motivos.push("ciclos irregulares");
            if (m.hormonio === true) motivos.push("uso de anticoncepcional hormonal nos 3 meses anteriores");
            if (m.amamentando === true) motivos.push("amamentação ou parto/aborto recente");
            if (dd > hoje) erros.push("DUM: a data" + FUT);
            else if (dd > exame) erros.push("DUM: a data é posterior ao exame.");
            else add("dum", exame - dd, { data: dd, confiavel: motivos.length === 0, motivos });
        }

        // 4. primeiro ultrassom
        const u = entrada.us || {};
        const du = paraDia(u.data);
        if (u.data && du === null) erros.push("Primeiro ultrassom: data inválida.");
        else if (du !== null) {
            let igU = lerIg(u.sem, u.dias, NOMES.us, erros), pelaCcn = false;
            const ccn = numero(u.ccn);
            if (igU == null && ccn !== null) {
                if (isNaN(ccn) || ccn < 2 || ccn > 84) erros.push("Primeiro ultrassom: CCN entre 2 e 84 mm (até cerca de 14 semanas).");
                else { igU = igPelaCcn(ccn); pelaCcn = true; }
            }
            if (igU == null) { if (igU === null && ccn === null) erros.push("Primeiro ultrassom: informe a idade gestacional do laudo ou o CCN."); }
            else if (du > hoje) erros.push("Primeiro ultrassom: a data" + FUT);
            else if (du > exame) erros.push("Primeiro ultrassom: a data é posterior ao exame.");
            else add("us", igU + (exame - du), { data: du, igNaData: igU, pelaCcn, ccn: pelaCcn ? ccn : null, trimestre: trimestreUs(igU), limite: limiteAcog(igU) });
        } else if (numero(u.sem) !== null || numero(u.ccn) !== null) erros.push("Primeiro ultrassom: informe a data em que foi feito.");

        // 5. DPP
        const p = entrada.dpp || {};
        const dp = paraDia(p.data);
        if (p.data && dp === null) erros.push("DPP: data inválida.");
        else if (dp !== null) add("dpp", GESTACAO - (dp - exame), { data: dp });

        const chaves = Object.keys(fontes);
        if (!chaves.length) return { erros, avisos, fontes, escolha: null, exame };

        /* ---------- escolha ---------- */
        const U = fontes.us, M = fontes.dum;
        let escolha, porque = [], datacao;
        if (U && M) {
            const igDumNoUs = U.data - M.data;              // IG pela DUM no dia do US
            const dif = Math.abs(igDumNoUs - U.igNaData);
            M.difUs = dif;
            const tri = ["", "1º", "2º", "3º"][U.trimestre];
            if (M.confiavel && dif <= U.limite) {
                escolha = "dum";
                datacao = "pela DUM (confirmada pelo US de " + tri + " trimestre)";
                porque.push(`A DUM é confiável e difere do primeiro ultrassom em ${dif} dia${dif === 1 ? "" : "s"}, dentro do limite de ${U.limite} dias para um US feito com ${curto(U.igNaData)}. Nesse caso a DUM é mantida e o US apenas a confirma (ACOG).`);
            } else {
                escolha = "us";
                datacao = "pelo US de " + tri + " trimestre";
                if (!M.confiavel) porque.push(`A DUM não é confiável (${M.motivos.join("; ")}). Quando há ultrassom, a DUM incerta não é usada.`);
                else porque.push(`A DUM difere do primeiro ultrassom em ${dif} dias, mais que o limite de ${U.limite} dias para um US feito com ${curto(U.igNaData)}. A idade gestacional é corrigida pelo US (ACOG).`);
            }
        } else if (U) {
            escolha = "us";
            datacao = "pelo US de " + ["", "1º", "2º", "3º"][U.trimestre] + " trimestre";
            porque.push("O primeiro ultrassom é a melhor informação disponível: sem DUM, a datação é feita por ele.");
        } else if (M) {
            escolha = "dum";
            datacao = "pela DUM";
            porque.push(M.confiavel
                ? "Não foi informado ultrassom anterior: a datação é pela DUM, que parece confiável."
                : `Não foi informado ultrassom anterior: a datação fica pela DUM, mas ela não é confiável (${M.motivos.join("; ")}).`);
        } else if (fontes.dpp) {
            escolha = "dpp"; datacao = "pela DPP da caderneta";
            porque.push("Sem DUM e sem o primeiro ultrassom, a DPP anotada na caderneta é a melhor referência: ela registra a datação feita no início do pré-natal.");
        } else if (fontes.consulta) {
            escolha = "consulta"; datacao = "pela IG da última consulta";
            porque.push("Sem DUM, ultrassom anterior ou DPP, usa-se a idade gestacional anotada na última consulta, que já reflete a datação feita pelo médico do pré-natal.");
        } else {
            escolha = "referida"; datacao = "pela idade referida pela paciente";
            porque.push("A única informação é a idade que a paciente refere, a menos confiável de todas: serve como aproximação.");
        }

        const E = fontes[escolha];

        /* ---------- concordância (com a escolhida e entre todas) ---------- */
        const tolerancia = (a, b) => {
            if (a.chave === "us" || b.chave === "us") return (a.chave === "us" ? a : b).limite;
            return 7;
        };
        chaves.forEach(k => {
            const f = fontes[k];
            if (k === escolha) return;
            f.dif = f.ig - E.ig;   // + = adiantada em relação à escolhida
            f.tol = tolerancia(f, E);
            f.concorda = Math.abs(f.dif) <= f.tol;
        });
        const pares = [];
        for (let i = 0; i < chaves.length; i++) for (let j = i + 1; j < chaves.length; j++) {
            const a = fontes[chaves[i]], b = fontes[chaves[j]];
            const dif = Math.abs(a.ig - b.ig), tol = tolerancia(a, b);
            pares.push({ a: a.chave, b: b.chave, dif, tol, concorda: dif <= tol });
        }

        /* ---------- avisos ---------- */
        if (escolha === "us" && U.trimestre === 3) avisos.push("Datação pelo US de 3º trimestre é imprecisa (± 3 semanas). A gestação deve ser considerada com datação subótima (ACOG).");
        if ((escolha === "us" || escolha === "dum") && !(U && U.igNaData <= 21 * 7 + 6))
            avisos.push("Não há ultrassom até 21 semanas e 6 dias confirmando a idade: a datação é considerada subótima (ACOG). Se o exame de hoje for o primeiro, compare a biometria com a DUM pela mesma regra.");
        if (escolha === "dum" && !M.confiavel && E.ig <= 21 * 7 + 6) avisos.push("Com DUM incerta, a biometria do exame de hoje deve definir a idade gestacional.");
        if (["dpp", "consulta", "referida"].includes(escolha)) avisos.push("Datação indireta: se possível, peça o primeiro ultrassom ou a caderneta com a DUM. Se o exame de hoje for até 21 semanas e 6 dias, a biometria dele pode datar a gestação.");
        const discord = chaves.filter(k => k !== escolha && !fontes[k].concorda);
        if (discord.length) avisos.push("Há informações que não concordam com a idade escolhida: confira datas e anotações (" + discord.map(k => NOMES[k]).join(", ") + ").");
        if (E.ig < 4 * 7) avisos.push("Idade gestacional abaixo de 4 semanas no exame: confira as datas.");
        if (E.ig > 42 * 7) avisos.push("Idade gestacional acima de 42 semanas no exame: confira as datas.");

        return {
            erros, avisos, fontes, pares, escolha, porque, exame,
            resultado: {
                ig: E.ig, igTexto: semDias(E.ig), igCurto: curto(E.ig),
                dpp: E.dpp, dppTexto: dataBR(E.dpp), datacao,
                trimestre: E.ig <= 13 * 7 + 6 ? 1 : E.ig <= 27 * 7 + 6 ? 2 : 3
            }
        };
    }

    /* ---------- janelas dos exames ----------
       [nome, início, fim, ideal] em dias de gestação.
       Morfológico 1º tri: 11s0d–13s6d (CCN 45–84 mm; FMF/ISUOG), ideal 13 semanas.
       Morfológico 2º tri: 20s0d–24s6d, ideal 22 semanas (prática brasileira).
       Ecocardiograma fetal: 24s0d–28s6d, ideal 26 semanas (prática brasileira).
       Ultrassom 3D: 26s0d–30s6d, ideal 28 semanas (prática dos serviços). */
    const EXAMES = [
        ["Morfológico de 1º trimestre", 77, 13 * 7 + 6, 91],
        ["Morfológico de 2º trimestre", 140, 24 * 7 + 6, 154],
        ["Ecocardiograma fetal", 168, 28 * 7 + 6, 182],
        ["Ultrassom 3D", 182, 30 * 7 + 6, 196]
    ];
    function janelas(ig, exame) {
        return EXAMES.map(([nome, ini, fim, ideal]) => {
            const dIni = exame + (ini - ig), dFim = exame + (fim - ig), dIdeal = ideal ? exame + (ideal - ig) : null;
            const situacao = ig < ini ? "futuro" : ig <= fim ? "agora" : "passou";
            let texto;
            texto = `de ${dataBR(dIni)} a ${dataBR(dFim)}` +
                (situacao === "agora" ? " — em janela agora" : situacao === "passou" ? " — após o período recomendado" : "") +
                (ideal && ig < ideal ? ` (ideal em ${dataBR(dIdeal)})` : "");
            return { nome, situacao, inicio: dIni, fim: dFim, ideal: dIdeal, texto, faixa: `${curto(ini)} a ${curto(fim)}` };
        });
    }

    /* texto para colar no WhatsApp (*negrito*) */
    function textoCopia(r) {
        if (!r || !r.escolha) return "";
        const R = r.resultado;
        return `*Idade gestacional em ${dataBR(r.exame)}:* ${R.igTexto}\n` +
            `*DPP:* ${R.dppTexto}\n` +
            `*Datação:* ${R.datacao}\n` +
            `*Por quê:* ${r.porque.join(" ")}`;
    }

    const api = { calcular, janelas, textoCopia, EXAMES, paraDia, paraIso, dataBR, semDias, curto, igPelaCcn, limiteAcog, NOMES };
    if (typeof module === "object" && module.exports) module.exports = api;
    else raiz.MotorIG = api;
})(typeof window !== "undefined" ? window : this);
