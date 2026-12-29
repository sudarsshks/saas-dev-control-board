import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useConvex, useMutation, useQuery } from 'convex/react';
import { anyApi } from 'convex/server';
import { useAuth } from '@/contexts/AuthContext';
import { validateAttachmentFile } from '@/lib/utils';
import type {
  ActivityLog,
  AppNotification,
  Issue,
  IssueAttachment,
  IssueCategory,
  IssueComment,
  IssueFilters,
  IssuePriority,
  IssueStatus,
  Profile,
  Project,
  ProjectVisibility,
  TeamInvitation,
  UserRole,
} from '@/types/database';

const ACTIVE_PROJECT_KEY = 'sdcb_active_project_id';

export type RealtimeConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

export const DEFAULT_FILTERS: IssueFilters = {
  search: '',
  categories: [],
  statuses: [],
  priorities: [],
  assignedTo: null,
  createdBy: null,
  sortBy: 'priority_desc',
  includeDeleted: false,
};

interface CreateIssueInput {
  title: string;
  description?: string;
  category: IssueCategory;
  status?: IssueStatus;
  priority?: IssuePriority;
  assigned_to?: string | null;
}

interface BoardContextValue {
  projects: Project[];
  activeProjectId: string | null;
  activeProject: Project | null;
  selectProject: (projectId: string) => void;
  clearActiveProject: () => void;
  createProject: (input: {
    name: string;
    description?: string;
    color?: string;
    visibility: ProjectVisibility;
    memberIds?: string[];
  }) => Promise<string>;
  updateProject: (
    projectId: string,
    patch: {
      name?: string;
      description?: string;
      color?: string;
      visibility?: ProjectVisibility;
      memberIds?: string[];
    }
  ) => Promise<void>;
  issues: Issue[];
  profiles: Profile[];
  activityLogs: ActivityLog[];
  invitations: TeamInvitation[];
  notifications: AppNotification[];
  filters: IssueFilters;
  setFilters: React.Dispatch<React.SetStateAction<IssueFilters>>;
  resetFilters: () => void;
  loading: boolean;
  error: string | null;
  realtimeStatus: RealtimeConnectionStatus;
  createIssue: (input: CreateIssueInput) => Promise<Issue>;
  updateIssue: (id: string, patch: Partial<Issue>) => Promise<Issue>;
  softDeleteIssue: (id: string) => Promise<void>;
  restoreIssue: (id: string) => Promise<void>;
  fetchComments: (issueId: string) => Promise<IssueComment[]>;
  addComment: (issueId: string, comment: string, parentId?: string) => Promise<IssueComment>;
  fetchAttachments: (issueId: string) => Promise<IssueAttachment[]>;
  uploadAttachment: (issueId: string, file: File) => Promise<IssueAttachment>;
  removeAttachment: (attachment: IssueAttachment) => Promise<void>;
  getAttachmentUrl: (filePath: string) => Promise<string | null>;
  updateMemberRole: (memberId: string, role: UserRole) => Promise<void>;
  toggleMemberActive: (memberId: string, isActive: boolean) => Promise<void>;
  permanentlyDeleteMember: (memberId: string) => Promise<void>;
  inviteMember: (email: string, role: UserRole) => Promise<TeamInvitation>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  bulkUpdateIssues: (
    issueIds: string[],
    patch: { status?: IssueStatus; priority?: IssuePriority; assignedTo?: string | null }
  ) => Promise<void>;
  getProfileById: (id: string | null) => Profile | undefined;
}

const BoardContext = createContext<BoardContextValue | undefined>(undefined);

export function BoardProvider({ children }: { children: React.ReactNode }) {
  const { sessionToken, profile } = useAuth();
  const convex = useConvex();
  const [filters, setFilters] = useState<IssueFilters>(DEFAULT_FILTERS);
  const [error] = useState<string | null>(null);
  const [optimisticPatches, setOptimisticPatches] = useState<Record<string, Partial<Issue>>>({});
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() =>
    sessionStorage.getItem(ACTIVE_PROJECT_KEY)
  );
  const ensuredDefaultRef = useRef(false);

  const projectsQuery = useQuery(
    anyApi.projects.listProjects,
    sessionToken && profile ? { sessionToken } : 'skip'
  ) as Project[] | undefined;
  const projects = projectsQuery ?? [];

  const mEnsureDefaultProject = useMutation(anyApi.projects.ensureDefaultProject);
  const mCreateProject = useMutation(anyApi.projects.createProject);
  const mUpdateProject = useMutation(anyApi.projects.updateProject);

  useEffect(() => {
    if (!sessionToken || !profile) {
      ensuredDefaultRef.current = false;
      setActiveProjectId(null);
      sessionStorage.removeItem(ACTIVE_PROJECT_KEY);
      return;
    }
    if (projectsQuery !== undefined && projectsQuery.length === 0 && !ensuredDefaultRef.current) {
      ensuredDefaultRef.current = true;
      mEnsureDefaultProject({ sessionToken }).catch(() => {
        ensuredDefaultRef.current = false;
      });
    }
  }, [sessionToken, profile, projectsQuery, mEnsureDefaultProject]);

  useEffect(() => {
    if (
      activeProjectId &&
      projectsQuery !== undefined &&
      !projectsQuery.some((p) => p.id === activeProjectId)
    ) {
      setActiveProjectId(null);
      sessionStorage.removeItem(ACTIVE_PROJECT_KEY);
    }
  }, [activeProjectId, projectsQuery]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId]
  );

  const selectProject = useCallback((projectId: string) => {
    setActiveProjectId(projectId);
    sessionStorage.setItem(ACTIVE_PROJECT_KEY, projectId);
    setFilters(DEFAULT_FILTERS);
  }, []);

  const clearActiveProject = useCallback(() => {
    setActiveProjectId(null);
    sessionStorage.removeItem(ACTIVE_PROJECT_KEY);
  }, []);

  const createProject = useCallback(
    async (input: {
      name: string;
      description?: string;
      color?: string;
      visibility: ProjectVisibility;
      memberIds?: string[];
    }) => {
      if (!sessionToken) throw new Error('Not authenticated');
      return (await mCreateProject({
        sessionToken,
        name: input.name,
        description: input.description,
        color: input.color,
        visibility: input.visibility,
        ...(input.memberIds ? { memberIds: input.memberIds } : {}),
      })) as string;
    },
    [mCreateProject, sessionToken]
  );

  const updateProject = useCallback(
    async (
      projectId: string,
      patch: {
        name?: string;
        description?: string;
        color?: string;
        visibility?: ProjectVisibility;
        memberIds?: string[];
      }
    ) => {
      if (!sessionToken) throw new Error('Not authenticated');
      await mUpdateProject({
        sessionToken,
        projectId,
        ...patch,
      });
    },
    [mUpdateProject, sessionToken]
  );

  const boardData = useQuery(
    anyApi.board.getBoardData,
    sessionToken && profile
      ? {
          sessionToken,
          ...(activeProjectId ? { projectId: activeProjectId } : {}),
        }
      : 'skip'
  ) as
    | {
        issues: Issue[];
        profiles: Profile[];
        activityLogs: ActivityLog[];
        invitations: TeamInvitation[];
        notifications?: AppNotification[];
      }
    | undefined;

  const loading = Boolean(sessionToken && profile) && boardData === undefined;
  const realtimeStatus: RealtimeConnectionStatus =
    boardData !== undefined ? 'connected' : 'connecting';

  const rawIssues = boardData?.issues ?? [];
  const issues = useMemo(
    () =>
      rawIssues.map((item) =>
        optimisticPatches[item.id] ? { ...item, ...optimisticPatches[item.id] } : item
      ),
    [rawIssues, optimisticPatches]
  );
  const profiles = boardData?.profiles ?? [];
  const activityLogs = boardData?.activityLogs ?? [];
  const invitations = boardData?.invitations ?? [];
  const notifications = boardData?.notifications ?? [];

  const mCreateIssue = useMutation(anyApi.board.createIssue);
  const mUpdateIssue = useMutation(anyApi.board.updateIssue);
  const mSoftDelete = useMutation(anyApi.board.softDeleteIssue);
  const mRestore = useMutation(anyApi.board.restoreIssue);
  const mAddComment = useMutation(anyApi.board.addComment);
  const mGenerateUploadUrl = useMutation(anyApi.board.generateUploadUrl);
  const mSaveAttachment = useMutation(anyApi.board.saveAttachment);
  const mRemoveAttachment = useMutation(anyApi.board.removeAttachment);
  const mUpdateMemberRole = useMutation(anyApi.board.updateMemberRole);
  const mToggleMemberActive = useMutation(anyApi.board.toggleMemberActive);
  const mPermanentlyDeleteMember = useMutation(anyApi.board.permanentlyDeleteMember);
  const mInviteMember = useMutation(anyApi.board.inviteMember);
  const mMarkNotificationRead = useMutation(anyApi.board.markNotificationRead);
  const mMarkAllNotificationsRead = useMutation(anyApi.board.markAllNotificationsRead);
  const mBulkUpdateIssues = useMutation(anyApi.board.bulkUpdateIssues);

  const profileMap = useMemo(() => {
    const map = new Map<string, Profile>();
    for (const p of profiles) {
      map.set(p.id, p);
    }
    return map;
  }, [profiles]);

  const getProfileById = useCallback(
    (id: string | null) => {
      if (!id) return undefined;
      return profileMap.get(id);
    },
    [profileMap]
  );

  const resetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
  }, []);

  const createIssue = useCallback(
    async (input: CreateIssueInput): Promise<Issue> => {
      if (!sessionToken) throw new Error('Not authenticated');
      return (await mCreateIssue({
        sessionToken,
        ...(activeProjectId ? { projectId: activeProjectId } : {}),
        title: input.title,
        description: input.description,
        category: input.category,
        status: input.status,
        priority: input.priority,
        assignedTo: input.assigned_to ?? undefined,
      })) as Issue;
    },
    [mCreateIssue, sessionToken, activeProjectId]
  );

  const updateIssue = useCallback(
    async (id: string, patch: Partial<Issue>): Promise<Issue> => {
      if (!sessionToken) throw new Error('Not authenticated');
      setOptimisticPatches((prev) => ({
        ...prev,
        [id]: { ...(prev[id] ?? {}), ...patch, updated_at: new Date().toISOString() },
      }));
      try {
        return (await mUpdateIssue({
          sessionToken,
          issueId: id,
          title: patch.title,
          description: patch.description,
          category: patch.category,
          status: patch.status,
          priority: patch.priority,
          assignedTo: patch.assigned_to,
        })) as Issue;
      } finally {
        setOptimisticPatches((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
    },
    [mUpdateIssue, sessionToken]
  );

  const softDeleteIssue = useCallback(
    async (id: string) => {
      if (!sessionToken) throw new Error('Not authenticated');
      await mSoftDelete({ sessionToken, issueId: id });
    },
    [mSoftDelete, sessionToken]
  );

  const restoreIssue = useCallback(
    async (id: string) => {
      if (!sessionToken) throw new Error('Not authenticated');
      await mRestore({ sessionToken, issueId: id });
    },
    [mRestore, sessionToken]
  );

  const fetchComments = useCallback(
    async (issueId: string): Promise<IssueComment[]> => {
      if (!sessionToken) return [];
      const details = (await convex.query(anyApi.board.getIssueDetails, {
        sessionToken,
        issueId,
      })) as { comments: IssueComment[]; attachments: IssueAttachment[] };
      return details.comments;
    },
    [convex, sessionToken]
  );

  const addComment = useCallback(
    async (issueId: string, comment: string, parentId?: string): Promise<IssueComment> => {
      if (!sessionToken) throw new Error('Not authenticated');
      return (await mAddComment({
        sessionToken,
        issueId,
        comment,
        ...(parentId ? { parentId } : {}),
      })) as IssueComment;
    },
    [mAddComment, sessionToken]
  );

  const fetchAttachments = useCallback(
    async (issueId: string): Promise<IssueAttachment[]> => {
      if (!sessionToken) return [];
      const details = (await convex.query(anyApi.board.getIssueDetails, {
        sessionToken,
        issueId,
      })) as { comments: IssueComment[]; attachments: IssueAttachment[] };
      return details.attachments;
    },
    [convex, sessionToken]
  );

  const uploadAttachment = useCallback(
    async (issueId: string, file: File): Promise<IssueAttachment> => {
      if (!sessionToken) throw new Error('Not authenticated');
      const validationError = validateAttachmentFile(file);
      if (validationError) throw new Error(validationError);

      const postUrl = (await mGenerateUploadUrl({ sessionToken })) as string;
      const result = await fetch(postUrl, {
        method: 'POST',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });

      if (!result.ok) {
        throw new Error('Failed to upload file to Convex storage.');
      }

      const { storageId } = (await result.json()) as { storageId: string };
      return (await mSaveAttachment({
        sessionToken,
        issueId,
        storageId,
        fileName: file.name,
        fileType: file.type || 'application/octet-stream',
        fileSize: file.size,
      })) as IssueAttachment;
    },
    [mGenerateUploadUrl, mSaveAttachment, sessionToken]
  );

  const removeAttachment = useCallback(
    async (attachment: IssueAttachment) => {
      if (!sessionToken) throw new Error('Not authenticated');
      await mRemoveAttachment({ sessionToken, attachmentId: attachment.id });
    },
    [mRemoveAttachment, sessionToken]
  );

  const getAttachmentUrl = useCallback(async (_filePath: string): Promise<string | null> => {
    // Convex returns signed/public storage URLs directly inside attachment.url
    return null;
  }, []);

  const updateMemberRole = useCallback(
    async (memberId: string, role: UserRole) => {
      if (!sessionToken) throw new Error('Not authenticated');
      await mUpdateMemberRole({ sessionToken, memberId, role });
    },
    [mUpdateMemberRole, sessionToken]
  );

  const toggleMemberActive = useCallback(
    async (memberId: string, isActive: boolean) => {
      if (!sessionToken) throw new Error('Not authenticated');
      await mToggleMemberActive({ sessionToken, memberId, isActive });
    },
    [mToggleMemberActive, sessionToken]
  );

  const permanentlyDeleteMember = useCallback(
    async (memberId: string) => {
      if (!sessionToken) throw new Error('Not authenticated');
      await mPermanentlyDeleteMember({ sessionToken, memberId });
    },
    [mPermanentlyDeleteMember, sessionToken]
  );

  const inviteMember = useCallback(
    async (email: string, role: UserRole): Promise<TeamInvitation> => {
      if (!sessionToken) throw new Error('Not authenticated');
      return (await mInviteMember({ sessionToken, email, role })) as TeamInvitation;
    },
    [mInviteMember, sessionToken]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      if (!sessionToken) return;
      await mMarkNotificationRead({ sessionToken, notificationId });
    },
    [mMarkNotificationRead, sessionToken]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!sessionToken) return;
    await mMarkAllNotificationsRead({ sessionToken });
  }, [mMarkAllNotificationsRead, sessionToken]);

  const bulkUpdateIssues = useCallback(
    async (
      issueIds: string[],
      patch: { status?: IssueStatus; priority?: IssuePriority; assignedTo?: string | null }
    ) => {
      if (!sessionToken) throw new Error('Not authenticated');
      await mBulkUpdateIssues({
        sessionToken,
        issueIds,
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
        ...(patch.assignedTo !== undefined ? { assignedTo: patch.assignedTo } : {}),
      });
    },
    [mBulkUpdateIssues, sessionToken]
  );

  return (
    <BoardContext.Provider
      value={{
        projects,
        activeProjectId,
        activeProject,
        selectProject,
        clearActiveProject,
        createProject,
        updateProject,
        issues,
        profiles,
        activityLogs,
        invitations,
        notifications,
        filters,
        setFilters,
        resetFilters,
        loading,
        error,
        realtimeStatus,
        createIssue,
        updateIssue,
        softDeleteIssue,
        restoreIssue,
        fetchComments,
        addComment,
        fetchAttachments,
        uploadAttachment,
        removeAttachment,
        getAttachmentUrl,
        updateMemberRole,
        toggleMemberActive,
        permanentlyDeleteMember,
        inviteMember,
        markNotificationRead,
        markAllNotificationsRead,
        bulkUpdateIssues,
        getProfileById,
      }}
    >
      {children}
    </BoardContext.Provider>
  );
}

export function useBoard(): BoardContextValue {
  const ctx = useContext(BoardContext);
  if (!ctx) {
    throw new Error('useBoard must be used within a BoardProvider');
  }
  return ctx;
}
