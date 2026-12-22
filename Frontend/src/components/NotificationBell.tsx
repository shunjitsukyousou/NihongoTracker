import Spinner from './ui/Spinner';
import { useEffect, useMemo, useRef } from 'react';
import {
  getNotificationBody,
  getNotificationLabel,
} from '../utils/notificationText';
import { Link } from 'react-router-dom';
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import {
  Bell,
  Inbox,
  AlertCircle,
  ChevronRight,
  Trash2,
} from 'lucide-react';
import { useUserDataStore } from '../store/userData';
import {
  getNotificationListFn,
  markNotificationsAsReadFn,
} from '../api/notificationsApi';
import UserAvatar from './UserAvatar';
import {
  INotificationListItem,
  INotificationListResponse,
  INotificationSummaryResponse,
} from '../types';
import { useNotificationCount } from '../hooks/useNotificationCount';
import {
  formatBadgeCount,
  getNotificationAccent,
  getNotificationAvatar,
  getNotificationBadgeAccent,
  getNotificationIcon,
  getNotificationLink,
} from '../utils/notifications';
import { useDeleteNotification } from '../hooks/useDeleteNotification';

const DROPDOWN_PAGE_SIZE = 5;

function NotificationBell() {
  const { user } = useUserDataStore();
  const queryClient = useQueryClient();
  const isLoggedIn = Boolean(user);
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const listSentinelRef = useRef<HTMLDivElement | null>(null);
  const { requestDelete, modal: deleteModal } = useDeleteNotification();

  const dropdownQuery = useInfiniteQuery({
    queryKey: ['notifications', 'list', DROPDOWN_PAGE_SIZE],
    queryFn: ({ pageParam = 1 }: { pageParam?: number }) =>
      getNotificationListFn({ page: pageParam, limit: DROPDOWN_PAGE_SIZE }),
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? lastPage.page + 1 : undefined,
    enabled: isLoggedIn,
    staleTime: 1000 * 30,
    initialPageParam: 1,
  });

  const dropdownItems = useMemo(
    () => dropdownQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [dropdownQuery.data]
  );

  const markNotificationsAsReadMutation = useMutation({
    mutationFn: markNotificationsAsReadFn,
    onMutate: async () => {
      await Promise.all([
        queryClient.cancelQueries({
          queryKey: ['notifications', 'summary'],
        }),
        queryClient.cancelQueries({
          queryKey: ['notifications', 'list'],
          exact: false,
        }),
      ]);

      const previousSummary =
        queryClient.getQueryData<INotificationSummaryResponse>([
          'notifications',
          'summary',
        ]);
      const previousLists = queryClient.getQueriesData<
        InfiniteData<INotificationListResponse>
      >({ queryKey: ['notifications', 'list'], exact: false });

      queryClient.setQueryData<INotificationSummaryResponse>(
        ['notifications', 'summary'],
        (current) =>
          current
            ? {
                ...current,
                totalCount: 0,
                sections: [],
              }
            : current
      );
      queryClient.setQueriesData<InfiniteData<INotificationListResponse>>(
        { queryKey: ['notifications', 'list'], exact: false },
        (current) =>
          current
            ? {
                ...current,
                pages: current.pages.map((page) => ({
                  ...page,
                  items: page.items.map((item) => ({
                    ...item,
                    isRead: true,
                  })),
                })),
              }
            : current
      );

      return { previousLists, previousSummary };
    },
    onError: (_error, _variables, context) => {
      if (context?.previousSummary) {
        queryClient.setQueryData(
          ['notifications', 'summary'],
          context.previousSummary
        );
      }

      context?.previousLists.forEach(([queryKey, data]) => {
        queryClient.setQueryData(queryKey, data);
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: ['notifications', 'summary'],
      });
      queryClient.invalidateQueries({
        queryKey: ['notifications', 'list'],
        exact: false,
      });
    },
  });

  const totalCount = useNotificationCount();

  useEffect(() => {
    const scrollContainer = listScrollRef.current;
    const sentinel = listSentinelRef.current;

    const hasNext = dropdownQuery.hasNextPage;
    const isFetchingNext = dropdownQuery.isFetchingNextPage;
    const fetchNext = dropdownQuery.fetchNextPage;

    if (!scrollContainer || !sentinel) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasNext && !isFetchingNext) {
          fetchNext();
        }
      },
      { root: scrollContainer, rootMargin: '64px' }
    );

    observer.observe(sentinel);

    return () => observer.disconnect();
  }, [
    dropdownQuery.hasNextPage,
    dropdownQuery.isFetchingNextPage,
    dropdownQuery.fetchNextPage,
  ]);

  const renderNotificationItem = (item: INotificationListItem) => {
    const link = getNotificationLink(item);
    const actor = getNotificationAvatar(item);
    const Icon = getNotificationIcon(item.type);
    const accent = getNotificationAccent(item.type);
    const badgeAccent = getNotificationBadgeAccent(item.type);
    const isUnread = !item.isRead;

    return (
      <div key={item.id} className="group relative overflow-hidden rounded-lg">
        <button
          type="button"
          className="absolute inset-y-0 left-0 w-10 rounded-l-lg rounded-r-none bg-error text-error-content -translate-x-full transition-all duration-300 ease-out cursor-pointer hover:bg-error/90 group-hover:translate-x-0 group-hover:pointer-events-auto pointer-events-none flex items-center justify-center"
          title="Delete notification"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            requestDelete(item);
          }}
        >
          <Trash2 className="w-4 h-4" />
        </button>

        <Link
          to={link}
          className={`relative z-10 block w-full min-h-[4.25rem] rounded-lg border border-base-300/70 px-3 py-2 transition-all duration-300 ease-out group-hover:translate-x-10 group-hover:w-[calc(100%-2.5rem)] group-hover:rounded-l-none ${
            isUnread
              ? 'bg-base-100 border-l-4 border-l-primary'
              : 'bg-base-100/80 border-l-4 border-l-base-300'
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="relative shrink-0">
              {item.image ? (
                <img
                  src={item.image}
                  alt=""
                  className="w-9 h-9 rounded-lg object-cover"
                />
              ) : actor ? (
                <UserAvatar
                  username={actor.username}
                  avatar={actor.avatar}
                  loading="eager"
                  containerClassName="w-9 h-9 rounded-lg"
                  imageClassName="w-full h-full rounded-lg object-cover"
                  fallbackClassName="w-full h-full rounded-lg bg-base-300 flex items-center justify-center"
                  textClassName="text-xs font-semibold text-base-content/70"
                />
              ) : (
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center ${accent}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              )}

              {(item.image || actor) && (
                <span
                  className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center ring-2 ring-base-100 shadow-sm ${badgeAccent}`}
                >
                  <Icon className="w-2.5 h-2.5" strokeWidth={2.5} />
                </span>
              )}
            </div>

            <div className="flex-1 min-w-0 text-left">
              <div className="flex items-center gap-2 flex-wrap">
                <p
                  className={`text-sm leading-snug line-clamp-2 ${
                    isUnread
                      ? 'text-base-content font-medium'
                      : 'text-base-content/70'
                  }`}
                >
                  {getNotificationLabel(item)}
                </p>
                <span
                  className={`badge badge-sm ${
                    isUnread ? 'badge-primary' : 'badge-ghost'
                  }`}
                >
                  {isUnread ? 'Unread' : 'Read'}
                </span>
              </div>
              {getNotificationBody(item) && (
                <p className="mt-0.5 text-xs text-base-content/70 line-clamp-1">
                  {getNotificationBody(item)}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {item.count > 1 && (
                <span
                  className={`badge badge-sm ${
                    isUnread ? 'badge-warning' : 'badge-ghost'
                  }`}
                >
                  {formatBadgeCount(item.count)}
                </span>
              )}
              <ChevronRight className="w-4 h-4 text-base-content/70" />
            </div>
          </div>
        </Link>
      </div>
    );
  };

  return (
    <div className="dropdown dropdown-bottom dropdown-end">
      <button
        type="button"
        className="btn btn-ghost btn-sm sm:btn-md btn-circle relative"
        onClick={() => {
          if (totalCount > 0 && !markNotificationsAsReadMutation.isPending) {
            markNotificationsAsReadMutation.mutate();
          }
        }}
        aria-label={
          totalCount > 0
            ? `Notifications (${totalCount})`
            : 'Notifications'
        }
      >
        <Bell className="w-4 h-4" />
        {totalCount > 0 && (
          <span className="badge badge-primary absolute -top-1 -right-1 min-w-[1.1rem] h-[1.1rem] px-0 text-[0.65rem]">
            {formatBadgeCount(totalCount)}
          </span>
        )}
      </button>

      <div
        tabIndex={0}
        className="dropdown-content z-[50] w-80 surface-raised text-base-content mt-2"
      >
        <div className="border-b border-base-300/70 px-4 pt-4 pb-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Notifications</span>
          </div>
        </div>

        <div
          ref={listScrollRef}
          className="h-[14rem] overflow-y-auto overscroll-contain"
        >
          {!isLoggedIn ? (
            <div className="px-4 py-6 text-center">
              <p className="mb-3 text-sm text-base-content/70">
                Sign in to see your notifications.
              </p>
              <Link to="/login" className="btn btn-primary btn-sm">
                Log in
              </Link>
            </div>
          ) : dropdownQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 px-4 py-6 text-sm text-base-content/70">
              <Spinner size="xs" />
              Loading...
            </div>
          ) : dropdownQuery.isError ? (
            <div className="px-4 py-6 text-center">
              <AlertCircle className="mx-auto mb-2 h-8 w-8 text-error" />
              <p className="text-sm text-base-content/70">
                Unable to load notifications
              </p>
            </div>
          ) : dropdownItems.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-base-200">
                <Inbox className="h-7 w-7 text-base-content/70" />
              </div>
              <p className="text-sm text-base-content/70">No notifications yet</p>
            </div>
          ) : (
            <div className="space-y-2 px-2 py-2">
              {dropdownItems.map((item) => renderNotificationItem(item))}
              <div ref={listSentinelRef} className="h-6" />
              {dropdownQuery.isFetchingNextPage && (
                <div className="px-4 py-2 text-center text-xs text-base-content/70">
                  Loading more...
                </div>
              )}
            </div>
          )}
        </div>

        {isLoggedIn && (
          <div className="border-t border-base-300/70 px-3 py-2">
            <Link
              to="/notifications"
              className="btn btn-ghost btn-sm w-full text-primary"
            >
              Go to page
            </Link>
          </div>
        )}
      </div>

      {deleteModal}
    </div>
  );
}

export default NotificationBell;
