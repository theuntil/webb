import { permanentRedirect } from "next/navigation";
import { href, assertLocale } from "@/i18n/config";

/* 30r: "Tüm şehirler" konum dizininde (Türkiye'nin illeri + ülkeler); eski adres kalıcı yönlenir */
export default async function SehirDizini({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  permanentRedirect(href(assertLocale(rawLocale), "konum"));
}
