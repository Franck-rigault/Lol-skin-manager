import { useEffect, useMemo, useState } from 'react';
import { Btn, Card, Empty, ErrorBox, RarityBadge, SafeImg, Spinner } from '../components/Ui';
import { availabilityLabel, fetchAllSkins, fmtDate, useAsync, validDate } from '../lib';
import { downloadText } from '../exportCsv';

const SEEN_KEY = 'lsm-seen-skins';
const monthOf = (d: string) => new Date(d).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

/** Il n'existe pas de calendrier officiel et fiable des sorties : on montre les dernières sorties du catalogue,
    ce qui est annoncé « à venir », et ce qui est nouveau depuis ta dernière visite (le catalogue se met à jour chaque semaine). */
export function NewsPage({ accountId, version }: { accountId: number; version: number }) {
  const { data, error, reload } = useAsync(() => fetchAllSkins(accountId), [accountId, version]);
  const [fresh, setFresh] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!data) return;
    try {
      const prev: number[] | null = JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null');
      if (prev) { const known = new Set(prev); setFresh(new Set(data.filter((s) => !known.has(s.id)).map((s) => s.id))); }
      localStorage.setItem(SEEN_KEY, JSON.stringify(data.map((s) => s.id)));
    } catch { /* stockage indisponible : pas de « nouveautés » */ }
  }, [data]);

  const view = useMemo(() => {
    const all = data ?? [];
    const today = new Date().toISOString().slice(0, 10);
    const dated = all.filter((s) => validDate(s.releaseDate)).sort((a, b) => b.releaseDate!.localeCompare(a.releaseDate!) || b.id - a.id);
    const byMonth = new Map<string, typeof dated>();
    for (const s of dated.slice(0, 40)) (byMonth.get(monthOf(s.releaseDate!)) ?? byMonth.set(monthOf(s.releaseDate!), []).get(monthOf(s.releaseDate!))!).push(s);
    return {
      upcoming: all.filter((s) => s.availability === 'Upcoming' || (validDate(s.releaseDate) && s.releaseDate > today)),
      news: all.filter((s) => fresh.has(s.id)),
      undated: all.filter((s) => !validDate(s.releaseDate) && s.availability !== 'Upcoming').sort((a, b) => a.championName.localeCompare(b.championName, 'fr') || a.id - b.id),
      byMonth: [...byMonth], newest: dated[0]?.releaseDate ?? null,
    };
  }, [data, fresh]);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Spinner />;

  const ics = () => {
    const rows = view.upcoming.filter((s) => validDate(s.releaseDate) && s.releaseDate >= new Date().toISOString().slice(0, 10)).map((s) => {
      const d = s.releaseDate!.replace(/-/g, '');
      return ['BEGIN:VEVENT', `UID:skin-${s.id}@lol-skin-manager`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${d}`, `SUMMARY:Sortie : ${s.name}`, 'END:VEVENT'].join('\r\n');
    });
    downloadText('sorties-skins.ics', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LoL Skin Manager//FR', ...rows, 'END:VCALENDAR'].join('\r\n'), 'text/calendar;charset=utf-8');
  };
  const datedUpcoming = view.upcoming.some((s) => validDate(s.releaseDate) && s.releaseDate >= new Date().toISOString().slice(0, 10));

  const row = (s: (typeof data)[number]) => (
    <li key={s.id} className="flex items-center gap-3 text-sm">
      <SafeImg src={s.tileUrl} alt="" className="h-10 w-16 rounded object-cover" />
      <span className="min-w-0 flex-1"><span className="block truncate">{s.name}{fresh.has(s.id) && <span className="ml-2 rounded bg-hex-500/20 px-1.5 text-[10px] font-bold uppercase text-hex-500">nouveau</span>}</span><span className="text-xs text-gold-500">{s.championName} · {availabilityLabel(s.availability)}{validDate(s.releaseDate) ? ` · ${fmtDate(s.releaseDate)}` : ''}</span></span>
      <RarityBadge rarity={s.rarity} />
    </li>
  );

  return (
    <div className="space-y-4">
      <Card icon="sparkle" title="Nouveautés depuis ta dernière visite">
        {view.news.length === 0 ? <p className="text-sm text-gold-500">Rien de nouveau dans le catalogue depuis ta dernière visite (il est mis à jour chaque semaine).</p> : <ul className="space-y-2">{view.news.map(row)}</ul>}
      </Card>
      <Card icon="history" title="À venir">
        {view.upcoming.length === 0 ? <p className="text-sm text-gold-500">Aucun skin annoncé comme « à venir » dans le catalogue pour le moment.</p> : <ul className="space-y-2">{view.upcoming.map(row)}</ul>}
        {datedUpcoming && <div className="mt-3"><Btn onClick={ics}>Ajouter les sorties à mon agenda (.ics)</Btn></div>}
      </Card>
      {view.undated.length > 0 && (
        <Card title={`Ajouts récents · date inconnue · ${view.undated.length}`}>
          <p className="mb-3 text-sm text-gold-500">Skins sortis après la dernière mise à jour de la base de prix et de dates : ils sont bien là (nom, image, rareté), mais leur prix et leur date de sortie ne sont pas connus.</p>
          <details>
            <summary className="cursor-pointer text-sm text-gold-400">Afficher la liste</summary>
            <ul className="mt-3 space-y-2">{view.undated.map(row)}</ul>
          </details>
        </Card>
      )}
      {view.byMonth.length === 0 ? <Empty>Aucune date de sortie dans le catalogue.</Empty> : view.byMonth.map(([month, list]) => (
        <Card key={month} title={`Sorties · ${month}`}><ul className="space-y-2">{list.map(row)}</ul></Card>
      ))}
      <p className="text-center text-xs text-gold-500/70">Il n'existe pas de calendrier officiel des sorties : cette page se base sur le catalogue communautaire{view.newest ? ` (dernière date de sortie connue : ${fmtDate(view.newest)})` : ''}.</p>
    </div>
  );
}
