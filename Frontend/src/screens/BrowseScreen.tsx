import { useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BROWSE_MEDIA_TYPES, type BrowseMediaType } from '../api/browseApi';
import AnimeBrowse from '../components/browse/AnimeBrowse';
import MangaBrowse from '../components/browse/MangaBrowse';
import TypeBrowse from '../components/browse/TypeBrowse';
import VnBrowse from '../components/browse/VnBrowse';
import StatsLanguageSwitcher from '../components/StatsLanguageSwitcher';
import StatsTabs from '../components/stats/StatsTabs';
import PageContainer from '../components/ui/PageContainer';

const EVERYTHING = '';

const TABS: { id: BrowseMediaType | typeof EVERYTHING; label: string }[] = [
  { id: EVERYTHING, label: 'Everything' },
  { id: 'vn', label: 'Visual Novels' },
  { id: 'anime', label: 'Anime' },
  { id: 'manga', label: 'Manga' },
  { id: 'light-novel', label: 'Light Novels' },
  { id: 'movie', label: 'Movies' },
  { id: 'tv show', label: 'TV Shows' },
  { id: 'game', label: 'Video Games' },
  { id: 'book', label: 'Books' },
];

/** The types with a search of their own. */
const OWN_PAGES: string[] = ['vn', 'anime', 'manga', 'light-novel'];

export default function BrowseScreen() {
  const [searchParams, setSearchParams] = useSearchParams();
  const types = (searchParams.get('types') ?? '').split(',').filter((type) => BROWSE_MEDIA_TYPES.includes(type as BrowseMediaType));
  const tab = types.join(',') as BrowseMediaType | typeof EVERYTHING;
  /** The address of each tab that the owner left, so its filters come back with it. */
  const left = useRef(new Map<string, string>());

  const openTab = (next: string) => {
    if (next === tab) return;
    left.current.set(tab, searchParams.toString());
    const fresh = new URLSearchParams(next ? { types: next } : {});
    const text = searchParams.get('q');
    // A text in all types goes on in the type that the owner opens.
    if (text && tab === EVERYTHING) fresh.set('q', text);
    setSearchParams(left.current.get(next) && !fresh.has('q') ? left.current.get(next)! : fresh);
  };

  return (
    <PageContainer className="space-y-6">
      <h1 className="sr-only">Browse</h1>
      <StatsLanguageSwitcher />
      <StatsTabs tabs={TABS} tab={tab} label="Type" onChange={openTab} />
      {tab === 'vn' && <VnBrowse />}
      {tab === 'anime' && <AnimeBrowse />}
      {(tab === 'manga' || tab === 'light-novel') && <MangaBrowse key={tab} type={tab} />}
      {!OWN_PAGES.includes(tab) && <div className="space-y-10"><TypeBrowse key={tab} /></div>}
    </PageContainer>
  );
}
