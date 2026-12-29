/**
 * CSP İHLAL RAPORU (32 · G-01; panelin lib/csp-rapor.ts ile AYNI) — tarayıcının iki biçimi tek biçime:
 *   report-uri  application/csp-report    {"csp-report": {document-uri, effective-directive, blocked-uri, …}}
 *   report-to   application/reports+json  [{type: "csp-violation", body: {documentURL, effectiveDirective, …}}]
 * Adresin sorgu ve parça kısmı atılır (oturum/jeton taşıyabilir); alanlar kısaltılır.
 */
export interface CspRaporu {
  yonerge: string | null;
  engellenen: string | null;
  belge: string | null;
  ornek: string | null;
  kip: "rapor" | "zorla";
}

const kisa = (v: unknown, n: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, n) : null;
};

/** Adres: yalnız köken + yol (sorgu ve parça gizli bilgi taşıyabilir); "inline", "eval" gibi anahtar sözcükler aynen */
export function adresKisalt(v: unknown): string | null {
  const t = kisa(v, 500);
  if (!t) return null;
  if (/^[a-z-]+$/i.test(t)) return t.slice(0, 40);
  try {
    const u = new URL(t);
    return `${u.protocol}//${u.host}${u.pathname}`.slice(0, 300);
  } catch {
    return t.replace(/[?#].*$/, "").slice(0, 300);
  }
}

function tek(o: Record<string, unknown>, kip: unknown): CspRaporu {
  return {
    yonerge: kisa(o["effective-directive"] ?? o.effectiveDirective ?? o["violated-directive"] ?? o.violatedDirective, 120),
    engellenen: adresKisalt(o["blocked-uri"] ?? o.blockedURL ?? o.blockedUri),
    belge: adresKisalt(o["document-uri"] ?? o.documentURL ?? o.documentUri),
    ornek: kisa(o["script-sample"] ?? o.sample, 120),
    kip: kip === "report" || kip === "rapor" ? "rapor" : "zorla",
  };
}

/** Gövdeyi çözer: en çok 10 rapor; tanınmayan biçim boş liste */
export function cspRaporlariniOku(govde: unknown): CspRaporu[] {
  if (Array.isArray(govde)) {
    return govde
      .filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && (x as { type?: unknown }).type === "csp-violation")
      .slice(0, 10)
      .map((x) => {
        const b = (x.body && typeof x.body === "object" ? x.body : {}) as Record<string, unknown>;
        return tek(b, b.disposition);
      });
  }
  if (govde && typeof govde === "object") {
    const r = (govde as Record<string, unknown>)["csp-report"];
    if (r && typeof r === "object") {
      const o = r as Record<string, unknown>;
      return [tek(o, o.disposition)];
    }
  }
  return [];
}
