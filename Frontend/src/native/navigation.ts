import type { ParseKeys } from "i18next";

export type NativeTab = "home" | "records" | "profile";
export interface NativeRoute {
  title: ParseKeys<"nav">;
  parent: string | null;
  tab: NativeTab | null;
  screen: string;
  primary: boolean;
}

const settingTitles: Record<string, ParseKeys<"nav">> = {
  profile: "native.settingsProfile",
  customization: "native.customization",
  account: "native.account",
  preferences: "native.preferences",
  privacy: "native.privacy",
  advanced: "native.advanced",
};
const sectionTitles: Record<string, ParseKeys<"nav">> = {
  stats: "titles.sections.stats",
  activity: "titles.sections.activity",
  goals: "titles.goals",
  achievements: "native.achievements",
  list: "titles.sections.immersionList",
  lists: "titles.lists",
};

export function nativeRoute(
  path: string,
  search: string,
  username?: string,
): NativeRoute {
  const parts = path.split("/").filter(Boolean);
  const ownProfile = username
    ? `/user/${encodeURIComponent(username)}`
    : "/";
  const base = {
    parent: "/",
    tab: null,
    primary: false,
    screen: "general",
  } as const;
  if (path === "/")
    return {
      ...base,
      title: "native.home",
      parent: null,
      tab: "home",
      primary: true,
      screen: "home",
    };
  if (path === "/records")
    return {
      ...base,
      title: "native.records",
      parent: null,
      tab: "records",
      primary: true,
      screen: "records",
    };
  if (parts[0] === "user") {
    const profile = `/user/${parts[1]}`;
    const own = profile.toLowerCase() === ownProfile.toLowerCase();
    return {
      ...base,
      title: parts[2]
        ? (sectionTitles[parts[2]] ?? "native.profile")
        : "native.profile",
      // Without history, a foreign profile opened from a link returns to Home.
      parent: parts[2] ? profile : own ? null : "/",
      tab: own ? "profile" : null,
      primary: own && !parts[2],
      screen: "profile",
    };
  }
  if (parts[0] === "connect")
    return { ...base, title: "titles.connect", parent: "/settings", tab: "profile" };
  if (parts[0] === "settings") {
    const tab = new URLSearchParams(search).get("tab");
    return {
      ...base,
      title: tab && settingTitles[tab] ? settingTitles[tab] : "titles.settings",
      parent: tab ? "/settings" : ownProfile,
      tab: "profile",
      screen: "settings",
    };
  }
  const titles: Record<string, ParseKeys<"nav">> = {
    log: "titles.createLog",
    matchmedia: "titles.matchMedia",
    notifications: "titles.notifications",
    recommendations: "titles.recommendations",
    browse: "titles.browse",
    lists: "titles.lists",
    calculator: "titles.calculator",
    achievements: "native.achievements",
    privacy: "titles.privacy",
    terms: "titles.terms",
    changelog: "titles.changelog",
    features: "native.help",
    texthooker: "native.texthooker",
    "shared-log": "native.sharedLog",
  };
  if (parts[0] === "log")
    return {
      ...base,
      title: "titles.createLog",
      parent: "/records",
      tab: "records",
      screen: "log",
    };
  if (parts[0] === "session")
    return {
      ...base,
      title: "titles.sessionTimer",
      parent: "/",
      tab: "home",
      screen: "session",
    };
  if (titles[parts[0]])
    return {
      ...base,
      title: titles[parts[0]],
      parent: parts[0] === "lists" && parts[1] ? "/lists" : ownProfile,
    };
  // Media pages use /:mediaType/:mediaId. Any other path has no screen of its own.
  if (parts.length < 2 || parts[0] === "404")
    return { ...base, title: "titles.notFound", screen: "notFound" };
  return {
    ...base,
    title: "native.mediaDetails",
    parent: parts.length > 2 ? `/${parts[0]}/${parts[1]}` : "/records",
    screen: "media",
  };
}
