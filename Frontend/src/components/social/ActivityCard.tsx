import {
  Award,
  BookOpen,
  Film,
  Flame,
  Gamepad2,
  Headphones,
  Pin,
  Tv,
  Video,
  Star,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import LogCard from "../LogCard";
import { ISocialActivity } from "../../types";
import { formatRelativeDateInTimezone } from "../../utils/timezone";
import { getMediaTypeClasses } from "../../constants/mediaColors";
import { getLogTypeLabelKey } from "../../utils/logTypes";
import UserAvatar from "../UserAvatar";
import ActivityComments from "./ActivityComments";
import FeedCard from "./FeedCard";
import SocialActions from "./SocialActions";
import { useUserDataStore } from "../../store/userData";
import { useDateFormatting } from "../../hooks/useDateFormatting";
import { displayNameOf } from '../../utils/displayName';

interface ActivityCardProps {
  activity: ISocialActivity;
  highlighted?: boolean;
  surface?: 'muted' | 'default';
  /** The activity is pinned to the top of its author's profile. */
  pinned?: boolean;
}

interface ExpandableActivityTextProps {
  text: string;
  readMoreLabel: string;
  showLessLabel: string;
  onExpandedChange?: (expanded: boolean) => void;
}

const ACTIVITY_TEXT_PREVIEW_HEIGHT = 96;

function ExpandableActivityText({
  text,
  readMoreLabel,
  showLessLabel,
  onExpandedChange,
}: ExpandableActivityTextProps) {
  const contentRef = useRef<HTMLParagraphElement | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(false);

  useEffect(() => {
    setIsExpanded(false);
    onExpandedChange?.(false);
    const content = contentRef.current;
    if (!content) return;

    const updateCanExpand = () => {
      setCanExpand(content.scrollHeight > ACTIVITY_TEXT_PREVIEW_HEIGHT + 1);
    };

    updateCanExpand();
    if (typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(updateCanExpand);
    observer.observe(content);
    return () => observer.disconnect();
  }, [onExpandedChange, text]);

  const isCollapsed = canExpand && !isExpanded;

  return (
    <div className="mt-2">
      <div className="relative">
        <p
          ref={contentRef}
          className={
            isCollapsed
              ? "max-h-24 overflow-hidden whitespace-pre-wrap text-sm text-base-content/80"
              : "whitespace-pre-wrap text-sm text-base-content/80"
          }
        >
          {text}
        </p>
        {isCollapsed && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-base-200 to-transparent" />
        )}
      </div>
      {canExpand && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            className="btn btn-link btn-sm h-auto min-h-0 px-0 text-primary"
            aria-expanded={isExpanded}
            onClick={() =>
              setIsExpanded((expanded) => {
                const nextExpanded = !expanded;
                onExpandedChange?.(nextExpanded);
                return nextExpanded;
              })
            }
          >
            {isExpanded ? showLessLabel : readMoreLabel}
          </button>
        </div>
      )}
    </div>
  );
}

function metadataString(activity: ISocialActivity, key: string): string {
  const value = activity.metadata?.[key];
  return typeof value === "string" ? value : "";
}

function metadataNumber(activity: ISocialActivity, key: string): number {
  const value = activity.metadata?.[key];
  return typeof value === "number" ? value : 0;
}

const LOG_TYPE_ICONS: Record<string, typeof BookOpen> = {
  anime: Tv,
  audio: Headphones,
  book: BookOpen,
  game: Gamepad2,
  manga: BookOpen,
  movie: Film,
  reading: BookOpen,
  "light-novel": BookOpen,
  "tv show": Tv,
  video: Video,
  vn: Gamepad2,
};

function mediaPath(activity: ISocialActivity): string | null {
  const mediaType =
    metadataString(activity, "mediaType") || activity.targetType;
  const mediaId = metadataString(activity, "mediaId") || activity.targetId;
  const supportedMediaTypes = new Set([
    "anime",
    "manga",
    "light-novel",
    "vn",
    "video",
    "movie",
    "tv show",
    "game",
    "book",
  ]);
  if (!supportedMediaTypes.has(mediaType)) return null;
  return mediaType && mediaId
    ? `/${encodeURIComponent(mediaType)}/${encodeURIComponent(mediaId)}`
    : null;
}

export default function ActivityCard({
  activity,
  highlighted = false,
  surface = 'muted',
  pinned = false,
}: ActivityCardProps) {
  const { t } = useTranslation("social");
  const { t: tCommon } = useTranslation("common");
  const { formatDateTime } = useDateFormatting();
  const { user: currentUser } = useUserDataStore();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const handleDescriptionExpandedChange = useCallback(
    (expanded: boolean) => setDescriptionExpanded(expanded),
    [],
  );
  const mediaTitle = metadataString(activity, "mediaTitle");
  const summary = metadataString(activity, "summary");
  const description = metadataString(activity, "description");
  const achievementName = metadataString(activity, "name");
  const mediaImage = metadataString(activity, "mediaImage");
  const mediaType =
    metadataString(activity, "mediaType") || activity.targetType;
  const linkedMediaPath = mediaPath(activity);
  const isImmersionActivity =
    activity.type === "immersion_log" ||
    activity.type === "notable_immersion_session";
  const descriptionAsSubject =
    isImmersionActivity && !linkedMediaPath ? description : "";
  const logType = metadataString(activity, "logType").toLowerCase();
  const activityType = (logType || mediaType).toLowerCase() || "other";
  const typeClasses = getMediaTypeClasses(activityType);
  const typeLabelKey = getLogTypeLabelKey(activityType);
  const typeLabel = typeLabelKey ? tCommon(typeLabelKey) : "";
  const hasLogType = isImmersionActivity && Boolean(typeLabel);
  const consumptionAction = logType.includes("audio")
    ? t("activity.listened")
    : ["anime", "video", "movie", "tv show"].includes(logType)
      ? t("activity.watched")
      : activityType === "game"
        ? t("activity.played")
        : t("activity.read");
  const metricParts = [
    metadataNumber(activity, "time")
      ? t("metrics.minutes", { count: metadataNumber(activity, "time") })
      : "",
    metadataNumber(activity, "chars")
      ? t("metrics.characters", { count: metadataNumber(activity, "chars") })
      : "",
    metadataNumber(activity, "pages")
      ? t("metrics.pages", { count: metadataNumber(activity, "pages") })
      : "",
    metadataNumber(activity, "episodes")
      ? t("metrics.episodes", { count: metadataNumber(activity, "episodes") })
      : "",
  ].filter(Boolean);

  const activityCopy = (() => {
    switch (activity.type) {
      case "immersion_log":
      case "notable_immersion_session":
        return {
          Icon:
            activity.type === "notable_immersion_session"
              ? Flame
              : (LOG_TYPE_ICONS[logType] ?? BookOpen),
          action:
            activity.type === "notable_immersion_session"
              ? t("activity.notableSession")
              : consumptionAction,
          subject: linkedMediaPath
            ? mediaTitle
            : descriptionAsSubject || mediaTitle,
        };
      case "achievement_unlocked":
        return {
          Icon: Award,
          action: t("activity.achievement"),
          subject: achievementName,
        };
      case "media_review":
        return { Icon: Star, action: t("activity.review"), subject: summary };
      default:
        return { Icon: BookOpen, action: t("activity.generic"), subject: "" };
    }
  })();
  const { Icon } = activityCopy;
  const shouldBlurMedia =
    Boolean(currentUser?.settings?.blurAdultContent ?? true) &&
    (mediaType === "vn"
      ? Boolean(activity.metadata?.isAdultImage)
      : Boolean(activity.metadata?.isAdult));
  const hasMediaCover = Boolean(mediaImage && linkedMediaPath);
  const commentsId = `activity-${activity._id}-comments`;

  // Log activities show the same card as the profile log list, built from the current log.
  if (isImmersionActivity && activity.log) {
    return (
      <LogCard
        log={activity.log}
        user={activity.actor.deleted ? undefined : activity.actor.username}
        actor={activity.actor}
        social={{
          activityId: activity._id,
          likes: activity.reactionCounts.like ?? 0,
          commentCount: activity.commentCount,
          currentReaction: activity.currentReaction,
          canComment: activity.canComment !== false,
        }}
        pinned={pinned}
        domId={`activity-${activity._id}`}
        highlighted={highlighted}
        surface={surface}
      />
    );
  }

  return (
    <div className="space-y-3">
      <FeedCard
        id={`activity-${activity._id}`}
        surface={surface}
        highlighted={highlighted}
        expanded={descriptionExpanded}
        cover={
          hasMediaCover && linkedMediaPath
            ? {
                src: mediaImage,
                href: linkedMediaPath,
                alt: mediaTitle || activityCopy.subject,
                blur: shouldBlurMedia,
              }
            : null
        }
      >
            <header className="flex min-w-0 items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                {!hasMediaCover &&
                  (activity.actor.deleted ? (
                    <span className="shrink-0">
                      <div className="avatar">
                      <UserAvatar
                        username={activity.actor.username}
                        avatar={activity.actor.avatar}
                        containerClassName="h-8 w-8 overflow-hidden rounded-full"
                        imageClassName="h-full w-full object-cover"
                        fallbackClassName="flex h-full w-full items-center justify-center bg-base-300"
                        textClassName="text-xs font-semibold"
                      />
                    </div>
                    </span>
                  ) : (
                    <Link
                      to={`/user/${encodeURIComponent(activity.actor.username)}`}
                      className="shrink-0"
                    >
                      <div className="avatar">
                      <UserAvatar
                        username={activity.actor.username}
                        avatar={activity.actor.avatar}
                        containerClassName="h-8 w-8 overflow-hidden rounded-full"
                        imageClassName="h-full w-full object-cover"
                        fallbackClassName="flex h-full w-full items-center justify-center bg-base-300"
                        textClassName="text-xs font-semibold"
                      />
                    </div>
                    </Link>
                  ))}
                {activity.actor.deleted ? (
                  <span className="min-w-0 truncate text-sm font-semibold text-base-content/70">
                    {displayNameOf(activity.actor)}
                  </span>
                ) : (
                  <Link
                    to={`/user/${encodeURIComponent(activity.actor.username)}`}
                    className="link link-hover min-w-0 truncate text-sm font-semibold text-primary"
                  >
                    {displayNameOf(activity.actor)}
                  </Link>
                )}
              </div>
              <div
                className="tooltip tooltip-left md:tooltip-top shrink-0"
                data-tip={formatDateTime(activity.occurredAt)}
              >
                <time
                  dateTime={activity.occurredAt}
                  className="cursor-help text-xs text-base-content/70"
                >
                  {formatRelativeDateInTimezone(activity.occurredAt)}
                </time>
              </div>
            </header>

            <div className="mt-2 flex min-w-0 items-start gap-2 text-sm leading-relaxed">
              {!hasMediaCover && (
                <Icon
                  className={`mt-0.5 h-4 w-4 shrink-0 ${hasLogType ? typeClasses.color : "text-primary"}`}
                />
              )}
              <p className="min-w-0 break-words">
                <span className="text-base-content/70">
                  {activityCopy.action}
                </span>
                {activityCopy.subject && (
                  <>
                    {" "}
                    {linkedMediaPath ? (
                      <Link
                        to={linkedMediaPath}
                        className="link link-hover font-medium text-primary"
                      >
                        {activityCopy.subject}
                      </Link>
                    ) : (
                      <span className="font-medium">
                        {activityCopy.subject}
                      </span>
                    )}
                  </>
                )}
              </p>
            </div>

            {description && description !== activityCopy.subject && (
              <ExpandableActivityText
                text={description}
                readMoreLabel={t("activity.readMore")}
                showLessLabel={t("activity.showLess")}
                onExpandedChange={handleDescriptionExpandedChange}
              />
            )}

            <div className="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-2 pt-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                {hasLogType && (
                  <span
                    className={`badge badge-soft badge-sm gap-1 ${typeClasses.bgColor} ${typeClasses.color}`}
                  >
                    {typeLabel}
                  </span>
                )}
                {pinned && (
                  <span className="badge badge-soft badge-primary badge-sm gap-1">
                    <Pin className="h-3 w-3" />
                    {t("posts.pinned")}
                  </span>
                )}
                {activity.importance === "important" && (
                  <span className="badge badge-soft badge-warning badge-sm gap-1">
                    <Star className="h-3 w-3" />
                    {t("activity.notable")}
                  </span>
                )}
                {metricParts.length > 0 && (
                  <span className="text-xs text-base-content/70">
                    {metricParts.join(" · ")}
                  </span>
                )}
              </div>

              <div className="card-actions ml-auto items-center gap-0">
                <SocialActions
                  activityId={activity._id}
                  likes={activity.reactionCounts.like ?? 0}
                  commentCount={activity.commentCount}
                  currentReaction={activity.currentReaction}
                  canComment={activity.canComment !== false}
                  commentsOpen={commentsOpen}
                  commentsId={commentsId}
                  onToggleComments={() => setCommentsOpen((open) => !open)}
                />
              </div>
            </div>
      </FeedCard>

      {commentsOpen && (
        <div id={commentsId} className="pl-3 sm:pl-6">
          <ActivityComments activityId={activity._id} />
        </div>
      )}

    </div>
  );
}
