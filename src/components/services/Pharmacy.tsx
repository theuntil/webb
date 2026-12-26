"use client";
import { useEffect, useState, useCallback } from "react";
import Icon from "@/components/ui/Icon";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { Pharmacy, DutyResult } from "@/lib/pharmacy";

/**
 * NÖBETÇİ ECZANE LİSTESİ
 *
 * İki mod: il/ilçe seçimi (sunucudan gelir) ve "yakınımdakiler"
 * (tarayıcı konumu → kendi API ucumuz → sağlayıcı).
 *
 * Konum izni İSTENMEDEN sorulmaz; düğmeye basılınca sorulur.
 * Reddedilirse liste il/ilçe modunda kalır, hata gösterilmez —
 * izin vermemek bir hata değil.
 */
export default function PharmacyList({
  initial, dict, canLocate,
}: {
  initial: DutyResult | null;
  dict: Dictionary;
  canLocate: boolean;
}) {
  const [data, setData] = useState<DutyResult | null>(initial);
  const [mode, setMode] = useState<"city" | "near">("city");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (mode === "city") setData(initial);
  }, [initial, mode]);

  const locate = useCallback(() => {
    if (!navigator.geolocation) {
      setMsg(dict.srv.noGeo);
      return;
    }
    setLoading(true);
    setMsg(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch(
            `/api/eczane?lat=${pos.coords.latitude}&lng=${pos.coords.longitude}&radius=8000`,
            { cache: "no-store" },
          );
          if (res.status === 429) throw new Error("rate");
          if (!res.ok) throw new Error("down");
          const json = (await res.json()) as DutyResult;
          setData(json);
          setMode("near");
          if (json.pharmacies.length === 0) setMsg(dict.srv.noNearby);
        } catch (e) {
          setMsg(e instanceof Error && e.message === "rate" ? dict.comments.rateLimit : dict.common.error);
        } finally {
          setLoading(false);
        }
      },
      () => {
        // İzin verilmedi: sessizce il/ilçe moduna dön
        setLoading(false);
        setMsg(dict.srv.geoDenied);
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  }, [dict]);

  const list = data?.pharmacies ?? [];

  /* 44: öbür hizmetlerle aynı kartlar; üstte araç kartı (tarih, yakınımdakiler), altta eşit eczane kartları */
  return (
    <div className="kb-hz-dizi">
      <section className="kb-hz-kart kb-eczane-arac">
        <div className="kb-eczane-arac-metin">
          <h2 className="kb-hz-baslik">{mode === "near" ? dict.srv.nearMe : dict.srv.pharmacy}</h2>
          {data?.date ? (
            <p className="kb-hz-not">
              {/*
                43: saat dilimi sabit. Liste tarihi takvim günü ("2026-12-17" = UTC gece yarısı); dilimsiz
                    biçimlemede sunucu (UTC) ile batıdaki okurun tarayıcısı farklı gün yazıyor, React
                    hidrasyonu bozuluyordu (#418). Takvim günü UTC'de, saatli değer Türkiye saatinde.
              */}
              {new Date(data.date).toLocaleDateString("tr-TR", {
                day: "numeric", month: "long", year: "numeric", weekday: "long",
                timeZone: /^\d{4}-\d{2}-\d{2}$/.test(data.date) ? "UTC" : "Europe/Istanbul",
              })}
            </p>
          ) : null}
        </div>
        {canLocate ? (
          <div className="kb-eczane-arac-dugmeler">
            {mode === "near" ? (
              <button type="button" className="kb-hz-dugme" onClick={() => { setMode("city"); setData(initial); setMsg(null); }}>
                {dict.common.back}
              </button>
            ) : null}
            <button type="button" className="kb-hz-dugme kb-hz-dugme--ana" onClick={locate} disabled={loading} aria-busy={loading || undefined}>
              {loading ? <span className="kb-akis-donen" aria-hidden /> : <Icon name="pin" size={16} />}
              {loading ? dict.common.loading : dict.srv.nearMe}
            </button>
          </div>
        ) : null}
        {msg ? <p role="status" className="kb-eczane-mesaj">{msg}</p> : null}
      </section>

      {list.length === 0 ? (
        <div className="kb-hz-kart kb-hz-bos">
          <span className="kb-hz-bos-simge" aria-hidden><Icon name="pharmacy" size={22} /></span>
          <p>{dict.srv.noPharmacy}</p>
        </div>
      ) : (
        <ul className="kb-eczane-izgara">
          {list.map((p, i) => (
            <li key={p.id} className="kb-eczane-oge" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
              <Card p={p} dict={dict} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Card({ p, dict }: { p: Pharmacy; dict: Dictionary }) {
  const maps = p.konum
    ? `https://www.google.com/maps/dir/?api=1&destination=${p.konum.lat},${p.konum.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.ad} ${p.ilce} ${p.il}`)}`;

  return (
    <article className="kb-eczane-kart">
      <div className="kb-eczane-ust">
        <span className="kb-eczane-simge" aria-hidden><Icon name="cross" size={18} strokeWidth={1.9} /></span>
        <span className="kb-eczane-yer">{[p.ilce, p.il].filter(Boolean).join(" · ")}</span>
        {typeof p.mesafe === "number" ? (
          <span className="kb-eczane-mesafe">
            <Icon name="pin" size={12} />
            {p.mesafe < 1000 ? `${p.mesafe} m` : `${(p.mesafe / 1000).toFixed(1)} km`}
          </span>
        ) : null}
      </div>

      <h3 className="kb-eczane-ad">{p.ad}</h3>
      <p className="kb-eczane-adres">{p.adres}</p>

      <div className="kb-eczane-eylemler">
        {p.telefon ? (
          <a href={`tel:${p.telefon.replace(/\s/g, "")}`} className="kb-hz-dugme kb-hz-dugme--ana">
            <Icon name="phone" size={15} />
            {dict.srv.call}
          </a>
        ) : null}
        <a href={maps} target="_blank" rel="noopener noreferrer" className="kb-hz-dugme">
          <Icon name="route" size={15} />
          {dict.srv.directions}
        </a>
      </div>
    </article>
  );
}
