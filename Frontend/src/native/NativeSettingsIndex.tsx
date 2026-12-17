import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ChevronRight,
  UserRound,
  Palette,
  ShieldCheck,
  Settings2,
  Lock,
  Heart,
  CloudDownload,
  Monitor,
} from "lucide-react";
import { useUserDataStore } from "../store/userData";

const categories = [
  { id: "profile", key: "native.settingsProfile", icon: UserRound },
  { id: "customization", key: "native.customization", icon: Palette },
  { id: "account", key: "native.account", icon: ShieldCheck },
  { id: "preferences", key: "native.preferences", icon: Settings2 },
  { id: "privacy", key: "native.privacy", icon: Lock },
  { id: "patreon", key: "native.subscription", icon: Heart },
  { id: "advanced", key: "native.advanced", icon: CloudDownload },
] as const;
const tools = [
  { path: "/browse", key: "titles.browse" },
  { path: "/duels", key: "titles.duels" },
  { path: "/recommendations", key: "titles.recommendations" },
  { path: "/lists", key: "titles.lists" },
  { path: "/calculator", key: "titles.calculator" },
  { path: "/texthooker", key: "native.texthooker" },
] as const;
const help = [
  { path: "/support", key: "titles.support" },
  { path: "/guidelines", key: "titles.guidelines" },
  { path: "/changelog", key: "titles.changelog" },
] as const;
const legal = [
  { path: "/terms", key: "titles.terms" },
  { path: "/privacy", key: "titles.privacy" },
  { path: "/refund-policy", key: "native.refunds" },
] as const;

export default function NativeSettingsIndex() {
  const { t } = useTranslation("nav");
  const user = useUserDataStore((store) => store.user);
  return (
    <section className="native-page space-y-6">
      <nav
        className="surface divide-y divide-base-300"
        aria-label={t("titles.settings")}
      >
        {categories.map(({ id, key, icon: Icon }) => (
          <Link
            key={id}
            to={`/settings?tab=${id}`}
            className="flex min-h-16 items-center gap-3 px-4 py-3"
          >
            <Icon className="h-5 w-5 text-base-content/70" />
            <span className="flex-1">{t(key)}</span>
            <ChevronRight className="h-4 w-4 text-base-content/70" />
          </Link>
        ))}
        <Link to="/connect" className="flex min-h-16 items-center gap-3 px-4 py-3">
          <Monitor className="h-5 w-5 text-base-content/70" />
          <span className="flex-1">{t("titles.connect")}</span>
          <ChevronRight className="h-4 w-4 text-base-content/70" />
        </Link>
      </nav>
      {[
        { title: "native.tools", items: tools },
        { title: "native.help", items: help },
        { title: "native.legal", items: legal },
      ].map(({ title, items }) => (
        <section key={title} className="space-y-2">
          <h2 className="text-sm font-semibold text-base-content/70">
            {t(title as "native.help")}
          </h2>
          <nav className="surface divide-y divide-base-300">
            {items.map(({ path, key }) => (
              <Link
                key={path}
                to={path}
                className="flex min-h-12 items-center justify-between gap-3 px-4 py-3"
              >
                <span>{t(key)}</span>
                <ChevronRight className="h-4 w-4 text-base-content/70" />
              </Link>
            ))}
          </nav>
        </section>
      ))}
      {user?.roles?.includes("admin") && (
        <Link to="/admin" className="btn w-full">
          {t("titles.admin")}
        </Link>
      )}
    </section>
  );
}
