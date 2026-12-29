/**
 * Hız sınırı kovası (32 · G-02/G-03): IPv6 /64 önekine, IPv4 tam adrese; IP olmayan anahtar dokunulmadan.
 *   npx tsx src/lib/test-ip-kova.ts
 */
import { ipKovasi, ipv6Gruplari } from "./ip-kova";

let gecti = 0;
let kaldi = 0;
function esit(ad: string, gelen: unknown, beklenen: unknown) {
  if (JSON.stringify(gelen) === JSON.stringify(beklenen)) { gecti++; console.log(`  ok   ${ad}`); }
  else { kaldi++; console.log(`  FAIL ${ad} — ${JSON.stringify(gelen)} ≠ ${JSON.stringify(beklenen)}`); }
}

esit("IPv4 olduğu gibi", ipKovasi("203.0.113.7"), "203.0.113.7");
esit("aynı /64'teki iki IPv6 aynı kova", ipKovasi("2001:db8:aa:1::1"), ipKovasi("2001:0db8:00aa:0001:ffff:1234:5678:9abc"));
esit("/64 kovası biçimi", ipKovasi("2001:db8:aa:1::1"), "2001:db8:aa:1::/64");
esit("farklı /64 farklı kova", ipKovasi("2001:db8:aa:2::1") === ipKovasi("2001:db8:aa:1::1"), false);
esit("büyük harf ve köşeli ayraç", ipKovasi("[2001:DB8:AA:1::1]"), "2001:db8:aa:1::/64");
esit("bölge eki (%eth0) atılır", ipKovasi("fe80::1%eth0"), "fe80:0:0:0::/64");
esit("IPv4'e eşlenmiş IPv6 → IPv4", ipKovasi("::ffff:198.51.100.9"), "198.51.100.9");
esit("IPv4'e eşlenmiş (onaltılık) → IPv4", ipKovasi("::ffff:c633:6409"), "198.51.100.9");
esit("döngü adresi", ipKovasi("::1"), "0:0:0:0::/64");
esit("e-posta anahtarı dokunulmaz", ipKovasi("e:okur@ornek.com"), "e:okur@ornek.com");
esit("kısa iki nokta anahtar dokunulmaz", ipKovasi("e:abc"), "e:abc");
esit("geçersiz IPv6 dokunulmaz", ipKovasi("2001:db8::1::2"), "2001:db8::1::2");
esit("fazla grup geçersiz", ipv6Gruplari("1:2:3:4:5:6:7:8:9"), null);
esit("tam 8 grup", ipv6Gruplari("1:2:3:4:5:6:7:8"), [1, 2, 3, 4, 5, 6, 7, 8]);
esit("sondaki IPv4 gösterimi", ipv6Gruplari("64:ff9b::192.0.2.33"), [0x64, 0xff9b, 0, 0, 0, 0, 0xc000, 0x0221]);
esit("bozuk IPv4 eki", ipv6Gruplari("::ffff:300.1.1.1"), null);

console.log(`\nGEÇTİ: ${gecti}  KALDI: ${kaldi}`);
if (kaldi) process.exit(1);
