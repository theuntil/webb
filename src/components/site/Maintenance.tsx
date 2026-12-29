import type { SiteSettings } from "@/lib/types";
import { assetUrl } from "@/lib/media";

/**
 * Bakım modu. Panelden tek UPDATE ile açılır:
 *   update site_settings set maintenance_mode = true where id;
 *
 * Deploy gerekmez; ISR önbelleği 60 saniyede yenilendiği için
 * en geç bir dakika içinde tüm sayfalarda görünür.
 */
/* yama 316: panelde başlık ya da metin boş bırakılırsa veritabanının öntanımı görünür (panelin bakım
   önizlemesi ve yer tutucusu da bunu gösterir); boş başlıklı bir bakım ekranı çıkmaz. */
const ONTANIM_BASLIK = "Kısa bir ara";
const ONTANIM_METIN = "Siteyi güncelliyoruz. Birazdan buradayız.";

export default function Maintenance({ settings }: { settings: SiteSettings }) {
  const logo = assetUrl(settings.logo_dark_key ?? settings.logo_light_key);
  const baslik = settings.maintenance_title?.trim() || ONTANIM_BASLIK;
  const metin = settings.maintenance_message?.trim() || ONTANIM_METIN;

  return (
    <div
      style={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        padding: "40px 24px",
        textAlign: "center",
      }}
    >
      <div style={{ maxWidth: 460 }}>
        {logo && (
          <img
            src={logo}
            alt={settings.site_name}
            style={{ height: 30, width: "auto", margin: "0 auto 28px" }}
          />
        )}
        <div
          className="badge"
          style={{ background: "var(--s2)", color: "var(--mu)", marginBottom: 18 }}
        >
          {settings.site_name}
        </div>
        <h1 style={{ fontSize: 34, fontWeight: 800, marginBottom: 12 }}>
          {baslik}
        </h1>
        <p style={{ color: "var(--mu)", fontSize: 16, lineHeight: 1.6, margin: 0 }}>
          {metin}
        </p>
        {settings.maintenance_until && (
          <p style={{ color: "var(--mu)", fontSize: 13, marginTop: 20 }}>
            {new Date(settings.maintenance_until).toLocaleString("tr-TR", {
              dateStyle: "long",
              timeStyle: "short",
              hour12: settings.saat_bicimi === 12,
              timeZone: settings.saat_dilimi || "Europe/Istanbul",
            })}
          </p>
        )}
        {/* yama 312: panel › Bakım modu › "İletişim e-postasını göster" */}
        {settings.bakim_eposta_goster && settings.contact_email && (
          <p style={{ color: "var(--mu)", fontSize: 14, marginTop: 16 }}>
            <a href={`mailto:${settings.contact_email}`} style={{ color: "var(--ac-yazi)", fontWeight: 600 }}>
              {settings.contact_email}
            </a>
          </p>
        )}
      </div>
    </div>
  );
}
