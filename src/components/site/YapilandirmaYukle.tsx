"use client";
import type { PublicConfig } from "@/lib/config";

/**
 * 36: tarayıcı yapılandırmasını alt bileşenler çizilmeden ÖNCE kurar.
 *
 * Normalde `<head>`teki betik `window.__KB_CONFIG`i yazar. 404 gibi yanıtlarda düzen istemcide yeniden
 * kuruluyor; React'in eklediği satır içi betik çalışmadığı için değer oluşmuyor, Supabase istemcisi
 * fırlatıyor ve okur 404 yerine hata ekranı görüyordu. Bu bileşen `<body>`nin ilk çocuğu: React ebeveyni
 * ve önceki kardeşi önce çizdiği için sonraki her bileşen değeri hazır bulur. Yalnız ANON anahtar taşınır.
 */
export default function YapilandirmaYukle({ deger }: { deger: PublicConfig }) {
  if (typeof window !== "undefined") {
    const w = window.__KB_CONFIG;
    if (!(w?.supabaseUrl && w.supabaseAnonKey) && deger?.supabaseUrl && deger.supabaseAnonKey) window.__KB_CONFIG = deger;
  }
  return null;
}
