/* 31: piyasa sembol çözümü — döviz, parite (yeni), maden, kripto, desteksiz; parite değeri ve basamak */
import { cozumle, fiyatBasamak, pariteDegeri, seciliBirim, seciliSeriKodu } from "./piyasa/sembol";

let ok = 0, hata = 0;
const es = (ad: string, a: unknown, b: unknown) => {
  if (JSON.stringify(a) === JSON.stringify(b)) ok++;
  else { hata++; console.error("BAŞARISIZ:", ad, JSON.stringify(a), "≠", JSON.stringify(b)); }
};

es("döviz Yahoo", cozumle("USDTRY=X"), { tur: "doviz", kod: "USD" });
es("döviz eğik", cozumle("eur/try"), { tur: "doviz", kod: "EUR" });
es("döviz sade", cozumle("GBP"), { tur: "doviz", kod: "GBP" });
es("parite Yahoo", cozumle("EURUSD=X"), { tur: "parite", kod: "EUR", karsi: "USD" });
es("parite eğik", cozumle("USD/JPY"), { tur: "parite", kod: "USD", karsi: "JPY" });
es("aynı iki kod parite değil", cozumle("USDUSD").tur, "yok");
es("maden", cozumle("GRAMALTIN"), { tur: "maden", kod: "altin" });
es("maden ons", cozumle("XAUUSD=X"), { tur: "maden", kod: "altin" });
es("kripto", cozumle("BTC-USD"), { tur: "kripto", kod: "BTC" });
es("kripto sade", cozumle("eth"), { tur: "kripto", kod: "ETH" });
es("endeks yok", cozumle("XU100").tur, "yok");
es("brent yok", cozumle("BZ=F").tur, "yok");
es("boş", cozumle(" ").tur, "yok");

const p = pariteDegeri({ tl: 37.5, pct: 0.5 }, { tl: 34.6, pct: 0.2 })!;
es("parite değeri", Math.round(p.deger * 10000) / 10000, 1.0838);
es("parite değişimi", Math.round(p.pct * 1000) / 1000, 0.299);
es("TL'nin karşılığı 1", pariteDegeri({ tl: 1, pct: 0 }, { tl: 34.6, pct: 1 })!.deger < 0.03, true);
es("eksik kur", pariteDegeri({ tl: 0, pct: 0 }, { tl: 34.6, pct: 0 }), null);

es("basamak", [fiyatBasamak(3045.2), fiyatBasamak(34.56), fiyatBasamak(1.0838), fiyatBasamak(0.2214), fiyatBasamak(0.000364), fiyatBasamak(0.0000036)], [0, 2, 4, 4, 6, 8]);

/* 78: seçilen değerin seri kodu (kb_piyasa_kodu ile aynı) ve birimi */
es("seri kodu", [seciliSeriKodu("BIN:BTC-USDT"), seciliSeriKodu("XU100")], ["MCBINBTCUSDT", "MCXU100"]);
es("birim", [seciliBirim("EURUSD", "forex", null), seciliBirim("BTCUSDT", "crypto", null), seciliBirim("THYAO", "bist", null), seciliBirim("XU100", "index", "TRY"), seciliBirim("AAPL", "stock", null), seciliBirim("AAPL", "stock", "USD")],
  ["USD", "USD", "TRY", undefined, undefined, "USD"]);

console.log(`piyasa sembol: ${ok} ok, ${hata} hata`);
if (hata) process.exit(1);
