import { noteColor } from '../../constants/noteColors';
import { useUserDataStore } from '../../store/userData';
import { textLang } from '../../utils/mediaTitle';

interface Pictured {
  name: string;
  image?: string | null;
  isAdultImage?: boolean;
  category: { color: string } | null;
}

/** The picture of a character, or the first letter of the page in the color of its category. */
export default function NotePicture({ page, className, language }: { page: Pictured; className: string; language?: string | null }) {
  const blurAdult = useUserDataStore((state) => state.user?.settings?.blurAdultContent ?? true);
  if (page.image)
    return (
      <span className={`shrink-0 overflow-hidden rounded-field bg-base-300 ${className}`}>
        <img src={page.image} alt="" loading="lazy" className={page.isAdultImage && blurAdult ? 'size-full scale-110 object-cover blur-sm' : 'size-full object-cover object-top'} />
      </span>
    );
  const [letter] = page.name;
  return (
    <span aria-hidden="true" lang={textLang(letter, language)} className={`flex shrink-0 items-center justify-center rounded-field font-bold ${noteColor(page.category?.color).mention} ${className}`}>
      {letter}
    </span>
  );
}
