import SayfaIskeleti from "@/components/ui/SayfaIskeleti";
import IskeletGecisi from "@/components/ui/IskeletGecisi";

/* 54: içerik gelince iskelet yumuşakça siliniyor (IskeletGecisi) */
export default function Loading() {
  return <IskeletGecisi><SayfaIskeleti tur="liste" /></IskeletGecisi>;
}
