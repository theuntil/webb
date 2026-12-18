import type { ScoreBoard, Match, StandingRow } from "@/lib/sports";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { Locale } from "@/i18n/config";
import Icon from "@/components/ui/Icon";
import Link from "next/link";

/* ══════════════════════════════════════════════════════════════
   FUTBOL SKORLARI — HİZMET SAYFASI PARÇALARI

   44: öbür hizmetlerle aynı kartlar (`.kb-hz-kart`) ve aynı ızgara:
   üstte haftanın maçları ile gol krallığı eşit sütunlarda, altta
   puan durumu tam genişlik. Satır içi stiller sınıflara taşındı
   (globals.css › .kb-skor-*). Veri ve bağlantılar değişmedi.
   ══════════════════════════════════════════════════════════════ */

function TakimLogo({ t, boyut }: { t: Match["home"]; boyut: number }) {
  if (t.logo) {
    /* ⚠ ölçü stilde de: sitenin genel `img { width: 100% }` kuralı genişlik özniteliğini eziyor */
    return <img className="kb-skor-logo" src={t.logo} alt="" loading="lazy" decoding="async" width={boyut} height={boyut} style={{ width: boyut, height: boyut }} />;
  }
  return (
    <span className="kb-skor-logo kb-skor-logo--harf" aria-hidden style={{ width: boyut, height: boyut }}>
      {t.name.slice(0, 2).toLocaleUpperCase("tr")}
    </span>
  );
}

export function Fixtures({
  board, week, dict,
}: {
  board: ScoreBoard;
  week: number;
  dict: Dictionary;
}) {
  const list = board.matches.filter((m) => m.week === week);

  return (
    <section className="kb-hz-kart kb-skor-maclar">
      <div className="kb-hz-kart-bas">
        <h2 className="kb-hz-baslik">{dict.srv.fixtures}</h2>
        <span className="kb-hz-not">{week}. {dict.srv.week}</span>
      </div>

      {/* hafta seçici — her hafta kendi adresinde (?week=) */}
      <nav data-hide-sb className="kb-skor-haftalar" aria-label={dict.srv.week}>
        {board.weeks.map((w) => (
          <Link key={w} href={`?week=${w}`} aria-current={w === week ? "page" : undefined} className="kb-skor-hafta" scroll={false}>
            {w}
          </Link>
        ))}
      </nav>

      {list.length === 0 ? (
        <p className="kb-hz-not">{dict.search.noResults}</p>
      ) : (
        <ul className="kb-skor-liste">
          {list.map((m) => <MatchCard key={m.id} m={m} dict={dict} />)}
        </ul>
      )}
    </section>
  );
}

export function MatchCard({ m, dict }: { m: Match; dict: Dictionary }) {
  return (
    <li className="kb-skor-mac">
      <span className="kb-skor-takim">
        <TakimLogo t={m.home} boyut={28} />
        <span className="kb-skor-takim-ad">{m.home.name}</span>
      </span>
      <span className="kb-skor-sonuc" data-oynandi={m.played ? "" : undefined}>
        <strong>{m.played ? `${m.homeScore} – ${m.awayScore}` : "–"}</strong>
        <span>{m.played ? dict.srv.finished : `${m.week}. ${dict.srv.week}`}</span>
      </span>
      <span className="kb-skor-takim kb-skor-takim--sag">
        <span className="kb-skor-takim-ad">{m.away.name}</span>
        <TakimLogo t={m.away} boyut={28} />
      </span>
    </li>
  );
}

export function Standings({
  rows, dict,
}: {
  rows: StandingRow[];
  dict: Dictionary;
}) {
  /* Avrupa (ilk 4), Konferans (5–6) ve düşme hattı (son 3) için ince renk çubuğu */
  const bant = (pos: number, total: number) =>
    pos <= 4 ? "avrupa" : pos <= 6 ? "konferans" : pos > total - 3 ? "dusme" : undefined;

  return (
    <section className="kb-hz-kart kb-hz-tam kb-skor-puan">
      <div className="kb-hz-kart-bas"><h2 className="kb-hz-baslik">{dict.srv.standings}</h2></div>
      <div data-hide-sb className="kb-skor-tablo-kap">
        <table className="kb-skor-tablo">
          <thead>
            <tr>
              <th scope="col" className="kb-skor-sira"><span className="sr-only">#</span></th>
              <th scope="col" className="kb-skor-ad">{dict.srv.team}</th>
              <th scope="col">{dict.srv.played}</th>
              {/* 44: G/B/M ve son beş dar ekranda gizli (puan sütunu ekranda kalsın) */}
              <th scope="col" className="kb-skor-ek">{dict.srv.won}</th>
              <th scope="col" className="kb-skor-ek">{dict.srv.drawn}</th>
              <th scope="col" className="kb-skor-ek">{dict.srv.lost}</th>
              <th scope="col">{dict.srv.goalDiff}</th>
              {/* "FORM" tek başına ne anlama geldiği belli değildi: son beş maçın sonucu */}
              <th scope="col" className="kb-skor-form-bas">{dict.srv.last5}</th>
              <th scope="col">{dict.srv.points}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.team.id}>
                <td className="kb-skor-sira">
                  <span className="kb-skor-bant" data-bant={bant(r.position, rows.length)} aria-hidden />
                  {r.position}
                </td>
                <td className="kb-skor-ad">
                  <span className="kb-skor-takim">
                    <TakimLogo t={r.team} boyut={24} />
                    <span className="kb-skor-takim-ad">{r.team.name}</span>
                  </span>
                </td>
                <td>{r.played}</td>
                <td className="kb-skor-ek">{r.won}</td>
                <td className="kb-skor-ek">{r.drawn}</td>
                <td className="kb-skor-ek">{r.lost}</td>
                <td>{r.goalDiff > 0 ? `+${r.goalDiff}` : r.goalDiff}</td>
                <td className="kb-skor-form-bas">
                  <span className="kb-skor-form">
                    {r.form.slice(0, 5).map((f, i) => (
                      <span key={i} data-f={f} title={f === "w" ? dict.srv.won : f === "l" ? dict.srv.lost : dict.srv.drawn} />
                    ))}
                  </span>
                </td>
                <td><strong>{r.points}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function TopScorers({
  board, dict, limit = 10,
}: {
  board: ScoreBoard;
  dict: Dictionary;
  limit?: number;
}) {
  const list = board.scorers.slice(0, limit);
  if (!list.length) return null;

  return (
    <section className="kb-hz-kart kb-skor-gol">
      <div className="kb-hz-kart-bas"><h2 className="kb-hz-baslik">{dict.srv.topScorers}</h2></div>
      <ol className="kb-skor-gol-liste">
        {list.map((p, i) => (
          <li key={`${p.name}-${i}`}>
            <span className="kb-skor-gol-sira">{i + 1}</span>
            <TakimLogo t={p.team} boyut={28} />
            <span className="kb-skor-gol-ad">
              <strong>{p.name}</strong>
              <span>{p.team.name}</span>
            </span>
            <strong className="kb-skor-gol-sayi">{p.goals}</strong>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function ScoreFooter({ board, dict }: { board: ScoreBoard; dict: Dictionary }) {
  if (!board.updatedAt) return null;
  return (
    <p className="kb-hz-dipnot kb-hz-tam kb-skor-dipnot">
      <Icon name="clock" size={14} />
      {dict.srv.lastUpdate}: {board.updatedAt} · TFF
    </p>
  );
}

export type { Locale };
