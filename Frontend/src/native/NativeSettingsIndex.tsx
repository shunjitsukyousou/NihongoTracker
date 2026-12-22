import { Link } from "react-router-dom";
import {
  ChevronRight,
  UserRound,
  Palette,
  ShieldCheck,
  Settings2,
  CloudDownload,
  Monitor,
} from "lucide-react";

const categories = [
  { id: "profile", key: "Edit profile", icon: UserRound },
  { id: "customization", key: "Customization", icon: Palette },
  { id: "account", key: "Account", icon: ShieldCheck },
  { id: "preferences", key: "Preferences", icon: Settings2 },
  { id: "advanced", key: "Advanced", icon: CloudDownload },
] as const;
const tools = [
  { path: "/stem", key: "STEM" },
  { path: "/browse", key: "Browse" },
  { path: "/recommendations", key: "Recommendations" },
  { path: "/lists", key: "Lists" },
  { path: "/anki", key: "Anki" },
] as const;

export default function NativeSettingsIndex() {
  return (
    <section className="native-page space-y-6">
      <nav
        className="surface divide-y divide-base-300"
        aria-label="Settings"
      >
        {categories.map(({ id, key, icon: Icon }) => (
          <Link
            key={id}
            to={`/settings?tab=${id}`}
            className="flex min-h-16 items-center gap-3 px-4 py-3"
          >
            <Icon className="h-5 w-5 text-base-content/70" />
            <span className="flex-1">{key}</span>
            <ChevronRight className="h-4 w-4 text-base-content/70" />
          </Link>
        ))}
        <Link to="/connect" className="flex min-h-16 items-center gap-3 px-4 py-3">
          <Monitor className="h-5 w-5 text-base-content/70" />
          <span className="flex-1">Computer connection</span>
          <ChevronRight className="h-4 w-4 text-base-content/70" />
        </Link>
      </nav>
      {[
        { title: "Tools", items: tools },
      ].map(({ title, items }) => (
        <section key={title} className="space-y-2">
          <h2 className="text-sm font-semibold text-base-content/70">
            {title}
          </h2>
          <nav className="surface divide-y divide-base-300">
            {items.map(({ path, key }) => (
              <Link
                key={path}
                to={path}
                className="flex min-h-12 items-center justify-between gap-3 px-4 py-3"
              >
                <span>{key}</span>
                <ChevronRight className="h-4 w-4 text-base-content/70" />
              </Link>
            ))}
          </nav>
        </section>
      ))}
    </section>
  );
}
