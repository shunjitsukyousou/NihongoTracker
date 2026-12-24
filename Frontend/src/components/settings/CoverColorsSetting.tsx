import { useCoverColorsStore } from '../../store/coverColors';

export default function CoverColorsSetting() {
  const { isOn, setOn } = useCoverColorsStore();
  return (
    <label className="flex w-full cursor-pointer items-center justify-between gap-4">
      <span className="font-medium">Colors from the cover of your current title</span>
      <input
        type="checkbox"
        className="toggle toggle-accent shrink-0"
        checked={isOn}
        onChange={(event) => setOn(event.target.checked)}
      />
    </label>
  );
}
