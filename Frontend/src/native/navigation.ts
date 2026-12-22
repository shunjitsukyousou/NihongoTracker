
type NativeTab = "home" | "records" | "profile";
interface NativeRoute {
  title: string;
  parent: string | null;
  tab: NativeTab | null;
  screen: string;
  primary: boolean;
}

const settingTitles: Record<string, string> = {
  profile: "Edit profile",
  customization: "Customization",
  account: "Account",
  preferences: "Preferences",
  advanced: "Advanced",
};
const sectionTitles: Record<string, string> = {
  stats: "stats",
  activity: "Activity",
  goals: "Goals",
  achievements: "Achievements",
  list: "immersion list",
  lists: "Lists",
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
      title: "Home",
      parent: null,
      tab: "home",
      primary: true,
      screen: "home",
    };
  if (path === "/records")
    return {
      ...base,
      title: "Logs",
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
        ? (sectionTitles[parts[2]] ?? "Profile")
        : "Profile",
      // Without history, a foreign profile opened from a link returns to Home.
      parent: parts[2] ? profile : own ? null : "/",
      tab: own ? "profile" : null,
      primary: own && !parts[2],
      screen: "profile",
    };
  }
  if (parts[0] === "connect")
    return { ...base, title: "Computer connection", parent: "/settings", tab: "profile" };
  if (parts[0] === "settings") {
    const tab = new URLSearchParams(search).get("tab");
    return {
      ...base,
      title: tab && settingTitles[tab] ? settingTitles[tab] : "Settings",
      parent: tab ? "/settings" : ownProfile,
      tab: "profile",
      screen: "settings",
    };
  }
  const titles: Record<string, string> = {
    log: "Create Log",
    notifications: "Notifications",
    recommendations: "Recommendations",
    browse: "Browse",
    lists: "Lists",
    anki: "Anki",
    achievements: "Achievements",
    "shared-log": "Shared log",
  };
  if (parts[0] === "log")
    return {
      ...base,
      title: "Create Log",
      parent: "/records",
      tab: "records",
      screen: "log",
    };
  if (parts[0] === "session")
    return {
      ...base,
      title: "Session timer",
      parent: "/",
      tab: "home",
      screen: "session",
    };
  if (parts[0] === "stem") {
    if ((parts[1] === "log" && !parts[2]) || (parts[1] === "logs" && parts[2]))
      return {
        ...base,
        title: parts[2] ? "Edit STEM log" : "New STEM log",
        parent: "/records",
        tab: "records",
        screen: "stemForm",
      };
    if (parts[1] === "session" && !parts[2] && search.includes("log=1"))
      return { ...base, title: "New STEM log", parent: "/stem/session", tab: "home", screen: "stemForm" };
    if (parts[1] === "session" && !parts[2])
      return {
        ...base,
        title: "Problem timer",
        parent: "/",
        tab: "home",
        screen: "stemSession",
      };
    if (parts[1] === "exercises" && parts[2])
      return {
        ...base,
        title: "Exercise",
        parent: "/stem/logs",
        tab: "home",
        screen: "stem",
      };
    const lists: Record<string, string> = { reviews: "Reviews", resources: "Resources", topics: "Topics", logs: "Logs", stats: "Statistics" };
    const title = lists[parts[1]];
    if (parts[1] && (!title || (["reviews", "stats"].includes(parts[1]) && parts[2])))
      return { ...base, title: "Page not found", screen: "notFound" };
    return {
      ...base,
      title: title ?? "STEM",
      parent: parts[2] ? `/stem/${parts[1]}` : parts[1] ? "/stem" : "/",
      tab: "home",
      screen: "stem",
    };
  }
  if (titles[parts[0]])
    return {
      ...base,
      title: titles[parts[0]],
      parent: parts[0] === "lists" && parts[1] ? "/lists" : ownProfile,
    };
  // Media pages use /:mediaType/:mediaId. Any other path has no screen of its own.
  if (parts.length < 2 || parts[0] === "404")
    return { ...base, title: "Page not found", screen: "notFound" };
  return {
    ...base,
    title: "Media",
    parent: parts.length > 2 ? `/${parts[0]}/${parts[1]}` : "/records",
    screen: "media",
  };
}
