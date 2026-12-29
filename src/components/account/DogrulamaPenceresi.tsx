"use client";
import Tabaka from "@/components/ui/Tabaka";
import type { Dictionary } from "@/i18n/get-dictionary";
import DogrulamaAkisi from "./DogrulamaAkisi";

/**
 * Doğrulama akışı ayrı pencerede (43): takip düğmesi ve yorumlar
 * gibi kendi penceresi olmayan işlemler için. Doğrulanınca pencere
 * kayarak kapanıyor ve işlem kendiliğinden yeniden deneniyor.
 * 44: öbür pencerelerle aynı kabuk — başlık üst şeritte, kapat
 * düğmesi kabuğun, iç boşluk ortak (`.kb-pencere-govde`).
 */
export default function DogrulamaPenceresi({
  acik, kapat, dict, onDogrulandi,
}: {
  acik: boolean;
  kapat: () => void;
  dict: Dictionary;
  onDogrulandi: () => void;
}) {
  return (
    <Tabaka acik={acik} kapat={kapat} baslik={dict.dogrulama.baslik} yukseklik="oto">
      {(kapan) => (
        <div className="kb-pencere-govde">
          <DogrulamaAkisi dict={dict} baslikGizle onDogrulandi={() => { kapan(); onDogrulandi(); }} />
        </div>
      )}
    </Tabaka>
  );
}
