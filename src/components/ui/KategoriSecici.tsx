"use client";
import { useEffect, useMemo, useState } from "react";
import Icon from "./Icon";
import Tabaka from "./Tabaka";

export interface KategoriSecenek { id: string; slug: string; ad: string }

/**
 * KATEGORİ SEÇİCİ
 *
 * Şehir seçicinin kardeşi: aynı `Tabaka` kabuğu, aynı arama,
 * aynı mobil/masaüstü davranışı. Tek farkı ÇOKLU seçim olması —
 * okur birkaç kategori birden isteyebiliyor.
 *
 * ⚠ "TÜM KATEGORİLER" SATIRI YOK.
 *   Hiç seçmemek zaten "hepsi" demek. Şehirde olduğu gibi burada
 *   da iki ayrı yoldan aynı şeyi anlatmak okuru duraklatıyordu.
 *   Seçimi boşaltmak için seçili satırlara yeniden basılıyor;
 *   alt şeritte de tek dokunuşluk "Temizle" var.
 */
export default function KategoriSecici({
  acik, kapat, kategoriler, secili, degistir, baslik, aramaIpucu, bosMetin,
  temizleEtiketi, bitirEtiketi,
}: {
  acik: boolean;
  kapat: () => void;
  kategoriler: KategoriSecenek[];
  /** Seçili kategori kimlikleri */
  secili: string[];
  degistir: (idler: string[]) => void;
  baslik: string;
  aramaIpucu: string;
  bosMetin: string;
  temizleEtiketi: string;
  bitirEtiketi: string;
}) {
  const [q, setQ] = useState("");

  useEffect(() => { if (acik) setQ(""); }, [acik]);

  const liste = useMemo(() => {
    const terim = q.trim().toLocaleLowerCase("tr");
    if (!terim) return kategoriler;
    return kategoriler.filter((k) => k.ad.toLocaleLowerCase("tr").includes(terim));
  }, [q, kategoriler]);

  function cevir(id: string) {
    degistir(secili.includes(id) ? secili.filter((x) => x !== id) : [...secili, id]);
  }

  return (
    <Tabaka
      acik={acik}
      kapat={kapat}
      baslik={baslik}
      rozet={secili.length > 0 ? (
        <span style={{
          fontSize: 12.5, fontWeight: 700, color: "var(--mu)",
          background: "var(--s2)", borderRadius: 999, padding: "3px 9px",
        }}>
          {secili.length}
        </span>
      ) : undefined}
      altlik={
        <div style={{ display: "flex", gap: 10 }}>
          {/*
            ⚠ "TEMİZLE" SADECE SEÇİM VARKEN ÇİZİLİYOR.
              Boşken basılamayan gri bir düğme, çalışmıyor gibi
              okunuyordu.
          */}
          {secili.length > 0 && (
            <button
              type="button"
              onClick={() => degistir([])}
              style={{
                height: 48, padding: "0 18px", borderRadius: 999,
                background: "var(--s2)", color: "var(--tx)",
                fontSize: 14.5, fontWeight: 600, flexShrink: 0,
              }}
            >
              {temizleEtiketi}
            </button>
          )}
          <button
            type="button"
            onClick={kapat}
            className="btn-pill"
            style={{ flex: 1, height: 48 }}
          >
            {bitirEtiketi}
          </button>
        </div>
      }
    >
      <div style={{ padding: "12px 20px" }}>
        <div style={{ position: "relative" }}>
          <span style={{
            position: "absolute", insetInlineStart: 12, top: "50%",
            transform: "translateY(-50%)", color: "var(--mu)", display: "flex",
          }}>
            <Icon name="searchAlt" size={16} />
          </span>
          <input
            className="field"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={aramaIpucu}
            style={{ paddingInlineStart: 38, height: 46, fontSize: 16, borderRadius: 14 }}
          />
        </div>
      </div>

      <div style={{ padding: "0 12px 16px" }}>
        {liste.length === 0 ? (
          <p style={{ padding: 20, color: "var(--mu)", fontSize: 14, textAlign: "center" }}>
            {bosMetin}
          </p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {liste.map((k) => {
              const on = secili.includes(k.id);
              return (
                <li key={k.id}>
                  <button
                    type="button"
                    onClick={() => cevir(k.id)}
                    style={{
                      display: "flex", alignItems: "center", gap: 12, width: "100%",
                      padding: "12px 14px", borderRadius: 14,
                      background: on ? "var(--s3)" : "transparent",
                      fontSize: 15, fontWeight: on ? 700 : 500, color: "var(--tx)",
                    }}
                  >
                    {/*
                      Kutucuk: çoklu seçimde "bu liste açılıp kapanan
                      satırlardan oluşuyor" demenin en kısa yolu.
                    */}
                    <span style={{
                      width: 20, height: 20, borderRadius: 7, flexShrink: 0,
                      border: on ? "none" : "1.5px solid var(--bd)",
                      background: on ? "var(--tx)" : "transparent",
                      color: "var(--s1)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                      {on && <Icon name="check" size={13} strokeWidth={2.6} />}
                    </span>
                    <span style={{ flex: 1, textAlign: "start" }}>{k.ad}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Tabaka>
  );
}
