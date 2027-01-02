import { useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BROWSE_TYPES, type BrowseType } from '../api/browseApi';
import AnimeBrowse from '../components/browse/AnimeBrowse';
import MangaBrowse from '../components/browse/MangaBrowse';
import VnBrowse from '../components/browse/VnBrowse';
import StatsLanguageSwitcher from '../components/StatsLanguageSwitcher';
import StatsTabs from '../components/stats/StatsTabs';
import PageContainer from '../components/ui/PageContainer';

const TAB_LABELS: Record<BrowseType, string> = {
  vn: 'Visual Novels',
  anime: 'Anime',
  manga: 'Manga',
  'light-novel': 'Light Novels',
};
const TABS = BROWSE_TYPES.map((id) => ({ id, label: TAB_LABELS[id] }));

export default function BrowseScreen() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = BROWSE_TYPES.find((type) => type === searchParams.get('types')) ?? BROWSE_TYPES[0];
  /** The address of each tab that the owner left, so its filters come back with it. */
  const left = useRef(new Map<BrowseType, string>());

  const openTab = (next: BrowseType) => {
    if (next === tab) return;
    left.current.set(tab, searchParams.toString());
    setSearchParams(left.current.get(next) ?? { types: next });
  };

  return (
    <PageContainer className="space-y-6">
      <h1 className="sr-only">Browse</h1>
      <StatsLanguageSwitcher />
      <StatsTabs tabs={TABS} tab={tab} label="Type" onChange={openTab} />
      {tab === 'vn' && <VnBrowse />}
      {tab === 'anime' && <AnimeBrowse />}
      {(tab === 'manga' || tab === 'light-novel') && <MangaBrowse key={tab} type={tab} />}
    </PageContainer>
  );
}
