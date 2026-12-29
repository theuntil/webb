"use client";

import { useState } from "react";

/**
 * Konunun uzun açıklaması (76). Metnin tamamı sunucuda çizilir (arama motoru ve ekran okuyucu okur);
 * uzunsa görünüm kısaltılır ve "Devamını oku" ile açılır. Paragraflar boş satırdan ya da satır sonundan.
 */
const KISA = 600;

export default function KonuAciklama({ metin, devam, daha }: { metin: string; devam: string; daha: string }) {
  const [acik, setAcik] = useState(false);
  const paragraflar = metin.replace(/\r\n?/g, "\n").split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const uzun = metin.length > KISA || paragraflar.length > 3;
  return (
    <div className="kb-kb-aciklama" data-kisa={uzun && !acik ? "1" : undefined}>
      <div className="kb-kb-aciklama-metin" id="kb-kb-aciklama">
        {paragraflar.map((p, i) => <p key={i}>{p}</p>)}
      </div>
      {uzun && (
        <button type="button" className="kb-kb-devam" aria-expanded={acik} aria-controls="kb-kb-aciklama"
          onClick={() => setAcik((x) => !x)}>
          {acik ? daha : devam}
        </button>
      )}
    </div>
  );
}
