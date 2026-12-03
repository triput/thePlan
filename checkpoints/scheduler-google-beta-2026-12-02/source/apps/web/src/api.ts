/** Empty = same-origin (Vite proxy / Compose nginx). Absolute URL only for special cases. */
const API_URL = import.meta.env.VITE_API_URL ?? "";

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface User {
  id: string;
  username: string | null;
  email: string;
  display_name: string | null;
  is_admin: boolean;
  must_change_password: boolean;
}

export interface AuthUserAdmin {
  id: string;
  username: string | null;
  email: string;
  display_name: string | null;
  is_admin: boolean;
  is_disabled: boolean;
  must_change_password: boolean;
}

export interface AuthRegisterBody {
  username: string;
  email: string;
  password: string;
  display_name?: string | null;
}

export interface AuthLoginBody {
  identifier: string;
  password: string;
}

export interface AuthUserCreateBody {
  username: string;
  email: string;
  password: string;
  display_name?: string | null;
  is_admin?: boolean;
}

export interface AuthUserUpdateBody {
  display_name?: string | null;
  email?: string;
  is_disabled?: boolean;
  password?: string;
  must_change_password?: boolean;
}

export interface AuthMeUpdateBody {
  password?: string;
  email?: string;
  display_name?: string | null;
}

export interface SourceRef {
  system: string;
  id: string;
  url?: string | null;
}

export interface Epic {
  id: string;
  title: string;
  description: string | null;
  color_hex: string;
  start_date: string | null;
  target_date: string | null;
  sort_order: number;
  is_archived: boolean;
  preferred_time_window_id: string | null;
  schedule_style: ScheduleStyle | null;
  source_refs?: SourceRef[] | null;
}

export interface Project {
  id: string;
  title: string;
  description: string | null;
  epic_id: string | null;
  color_hex: string;
  sort_order: number;
  is_archived: boolean;
  preferred_time_window_id: string | null;
  schedule_style: ScheduleStyle | null;
  source_refs?: SourceRef[] | null;
}

export interface Section {
  id: string;
  project_id: string;
  title: string;
  sort_order: number;
}

export type TaskPriority = "p1" | "p2" | "p3" | "p4";

export type TaskWorkflowState = "ready" | "in_progress" | "waiting";

export type TaskBoardColumnId = "ready" | "in_progress" | "waiting" | "done";

export interface Label {
  id: string;
  name: string;
  color_hex: string;
  task_count?: number;
}

export interface Recurrence {
  rrule: string;
  is_fixed: boolean;
  timezone: string;
  starts_on: string | null;
  ends_on: string | null;
  display: string;
}

export interface RecurrenceUpsert {
  rrule?: string;
  is_fixed?: boolean;
  timezone?: string;
  starts_on?: string | null;
  ends_on?: string | null;
  text?: string;
}

export type ReminderChannel = "in_app" | "browser";

export interface Reminder {
  id: string;
  task_id: string;
  fire_at: string;
  channel: ReminderChannel;
  is_fired: boolean;
  created_at: string;
}

export interface ReminderDue extends Reminder {
  task_title: string;
}

export interface ReminderCreate {
  fire_at: string;
  channel?: ReminderChannel;
}

export interface ReminderUpdate {
  fire_at?: string;
  channel?: ReminderChannel;
}

export interface Task {
  id: string;
  title: string;
  description: string | null;
  project_id: string | null;
  section_id: string | null;
  parent_task_id: string | null;
  nesting_level: number;
  priority: TaskPriority;
  due_at: string | null;
  deadline_at: string | null;
  start_no_earlier_at?: string | null;
  start_no_later_at?: string | null;
  soft_target_at: string | null;
  plan_id: string | null;
  plan_name?: string | null;
  schedule_style: ScheduleStyle | null;
  source_refs?: SourceRef[] | null;
  estimated_duration_minutes: number;
  preferred_time_window_id: string | null;
  is_completed: boolean;
  completed_at: string | null;
  deleted_at?: string | null;
  status: string;
  sort_order: number;
  label_ids: string[];
  open_subtask_count: number;
  workflow_state: TaskWorkflowState;
  board_column: TaskBoardColumnId;
  waiting_note: string | null;
  board_rank: number;
  board_revision: number;
  recurrence?: Recurrence | null;
  recurrence_advanced?: boolean;
  previous_due_at?: string | null;
}

export interface TaskWorkflowTransition {
  column: TaskBoardColumnId;
  expected_revision: number;
  waiting_note?: string | null;
  board_rank?: number;
  insert_before_id?: string;
  insert_after_id?: string;
  bulk_children?: boolean;
  force_parent_only?: boolean;
}

export interface ApiErrorBody {
  detail: string;
  code?: string;
  open_count?: number;
  conflicting_override_id?: string;
  conflicting_local_start_date?: string;
  conflicting_local_end_date?: string;
  band_index?: number;
  stale_categories?: StaleCategory[];
}

export function describeApiDetail(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (item && typeof item === "object" && "msg" in item) {
          const loc =
            "loc" in item && Array.isArray(item.loc) ? item.loc.filter(Boolean).join(".") : "";
          const msg = String((item as { msg: unknown }).msg);
          return loc ? `${loc}: ${msg}` : msg;
        }
        return String(item);
      })
      .join("; ");
  }
  if (detail && typeof detail === "object" && "message" in detail) {
    return String((detail as { message: unknown }).message);
  }
  if (detail == null || detail === "") return "Request failed";
  return typeof detail === "object" ? "Request failed" : String(detail);
}

export function describeApiError(err: unknown): string {
  if (err instanceof ApiError) {
    return describeApiDetail(err.body.detail);
  }
  if (err instanceof Error && err.message) {
    return err.message === "[object Object]" ? "Request failed" : err.message;
  }
  return "Request failed";
}

export class ApiError extends Error {
  status: number;
  code?: string;
  openCount?: number;
  body: ApiErrorBody;

  constructor(status: number, body: ApiErrorBody) {
    super(describeApiDetail(body.detail));
    this.name = "ApiError";
    this.status = status;
    this.code = body.code;
    this.openCount = body.open_count;
    this.body = body;
  }
}

export interface EpicCreate {
  title: string;
  description?: string | null;
  color_hex?: string;
  preferred_time_window_id?: string | null;
  schedule_style?: ScheduleStyle | null;
}

export interface EpicUpdate {
  title?: string;
  description?: string | null;
  color_hex?: string;
  preferred_time_window_id?: string | null;
  schedule_style?: ScheduleStyle | null;
}

export interface ProjectCreate {
  title: string;
  description?: string | null;
  epic_id?: string | null;
  color_hex?: string;
  preferred_time_window_id?: string | null;
  schedule_style?: ScheduleStyle | null;
}

export interface ProjectUpdate {
  title?: string;
  description?: string | null;
  epic_id?: string | null;
  color_hex?: string;
  preferred_time_window_id?: string | null;
  schedule_style?: ScheduleStyle | null;
}

export interface SectionCreate {
  project_id: string;
  title: string;
  sort_order?: number;
}

export interface SectionUpdate {
  title?: string;
  sort_order?: number;
}

export interface TaskCreate {
  title: string;
  description?: string | null;
  project_id?: string | null;
  section_id?: string | null;
  parent_task_id?: string | null;
  priority?: TaskPriority;
  due_at?: string | null;
  deadline_at?: string | null;
  soft_target_at?: string | null;
  plan_id?: string | null;
  schedule_style?: ScheduleStyle | null;
  estimated_duration_minutes?: number;
  preferred_time_window_id?: string | null;
  label_ids?: string[];
  recurrence?: RecurrenceUpsert | null;
}

export interface TaskUpdate {
  title?: string;
  description?: string | null;
  project_id?: string | null;
  section_id?: string | null;
  parent_task_id?: string | null;
  priority?: TaskPriority;
  due_at?: string | null;
  deadline_at?: string | null;
  start_no_earlier_at?: string | null;
  start_no_later_at?: string | null;
  soft_target_at?: string | null;
  plan_id?: string | null;
  schedule_style?: ScheduleStyle | null;
  estimated_duration_minutes?: number;
  preferred_time_window_id?: string | null;
  label_ids?: string[];
}

export interface Plan {
  id: string;
  name: string;
  soft_target_at: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface PlanCreate {
  name: string;
  soft_target_at?: string | null;
}

export interface PlanUpdate {
  name?: string;
  soft_target_at?: string | null;
}

export type ScheduleStyle = "standalone" | "time_block" | "bundle" | "manual";

export interface UserSettings {
  timezone: string;
  locale: string;
  workday_minutes: number;
  workday_start_local: string;
  workweek_days: number;
  inter_block_buffer_minutes: number;
  upcoming_horizon_days: number;
  default_estimated_duration_minutes: number;
  default_min_block_duration_minutes: number;
  default_schedule_style: ScheduleStyle;
  auto_defer_enabled: boolean;
  max_auto_schedule_minutes_per_project_per_day: number | null;
  /** Owner-scoped SoT for disposition expected_revision (not board_revision). */
  scheduling_revision: number;
  /** Dedicated agent/CLI Bearer channel (not Assist, not browser sessions). */
  allow_agent_cli_access: boolean;
  /** True when migration grandfathered this account on; owner may turn off anytime. */
  allow_agent_cli_access_grandfathered: boolean;
  ups_weights?: Record<string, unknown>;
  id?: string;
  owner_id?: string;
  created_at?: string;
  updated_at?: string;
}

export type UserSettingsUpdate = Partial<
  Pick<
    UserSettings,
    | "timezone"
    | "locale"
    | "workday_minutes"
    | "workday_start_local"
    | "workweek_days"
    | "inter_block_buffer_minutes"
    | "upcoming_horizon_days"
    | "default_estimated_duration_minutes"
    | "default_min_block_duration_minutes"
    | "default_schedule_style"
    | "auto_defer_enabled"
    | "max_auto_schedule_minutes_per_project_per_day"
    | "allow_agent_cli_access"
  >
>;

export type TimeMapBandTier = "green" | "yellow" | "red";

export interface TimeMapBand {
  id?: string;
  tier: TimeMapBandTier;
  start_time: string;
  end_time: string;
  days_of_week: number;
  sort_order: number;
}

export interface FocusWindow {
  id: string;
  name: string;
  strict_mode: boolean;
  bands: TimeMapBand[];
  created_at: string;
  updated_at: string;
}

export interface FocusWindowCreate {
  name: string;
  strict_mode?: boolean;
  bands: TimeMapBand[];
}

export interface FocusWindowUpdate {
  name?: string;
  strict_mode?: boolean;
  bands?: TimeMapBand[];
}

export interface TimeMapOverride {
  id: string;
  map_id: string;
  local_start_date: string;
  local_end_date: string;
  timezone: string;
  strict_mode: boolean;
  bands: TimeMapBand[];
  created_at: string;
  updated_at: string;
}

export interface TimeMapOverrideCreate {
  local_start_date: string;
  local_end_date: string;
  timezone: string;
  strict_mode: boolean;
  bands: TimeMapBand[];
}

export interface TimeMapOverrideUpdate {
  local_start_date?: string;
  local_end_date?: string;
  timezone?: string;
  strict_mode?: boolean;
  bands?: TimeMapBand[];
}

export interface TaskCompleteBody {
  bulk_children?: boolean;
  force_parent_only?: boolean;
}

export interface LabelCreate {
  name: string;
  color_hex?: string;
}

export interface LabelUpdate {
  name?: string;
  color_hex?: string;
}

export interface BundleMeta {
  kind: "bundle";
  member_task_ids: string[];
  source: "selection" | "parent_subtree";
}

export interface ScheduledBlock {
  id: string;
  task_id: string;
  start_time: string;
  end_time: string;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
  bundle_meta?: BundleMeta | null;
  bundle_inactive?: boolean;
}

export interface ScheduledBlockCreate {
  task_id: string;
  start_time: string;
  end_time: string;
  is_pinned?: boolean;
}

export interface ScheduledBlockBundleCreate {
  start_time: string;
  end_time?: string | null;
  is_pinned?: boolean;
  member_task_ids?: string[];
  parent_task_id?: string;
}

export interface ScheduledBlockUpdate {
  task_id?: string;
  start_time?: string;
  end_time?: string;
  is_pinned?: boolean;
}

export interface QuickAddParseResponse {
  title: string;
  priority: TaskPriority | null;
  estimated_duration_minutes: number | null;
  due_at: string | null;
  epic_id: string | null;
  project_id: string | null;
  section_id: string | null;
  preferred_time_window_id: string | null;
  unresolved: string[];
  recurrence: Recurrence | null;
}

type QueryParams = Record<string, string | number | boolean | undefined | null>;

function buildUrl(path: string, params?: QueryParams): string {
  const url = API_URL
    ? new URL(`${API_URL.replace(/\/$/, "")}${path}`)
    : new URL(path, typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1");
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }
  }
  if (!API_URL) {
    return `${url.pathname}${url.search}`;
  }
  return url.toString();
}

async function parseError(response: Response): Promise<ApiError> {
  let body: ApiErrorBody = { detail: response.statusText };
  try {
    body = (await response.json()) as ApiErrorBody;
  } catch {
    /* empty body */
  }
  return new ApiError(response.status, body);
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  if (init?.signal?.aborted) {
    throw new DOMException("The operation was aborted.", "AbortError");
  }
  if (!response.ok) {
    throw await parseError(response);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as T;
}

async function apiFetchUrl<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  if (!response.ok) {
    throw await parseError(response);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as T;
}

export function fetchHealth() {
  return apiFetch<{ status: string }>("/health");
}

export function fetchMe(signal?: AbortSignal) {
  return apiFetch<User>("/api/v1/auth/me", signal ? { signal } : undefined);
}

export function updateMe(body: AuthMeUpdateBody) {
  return apiFetch<User>("/api/v1/auth/me", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function register(body: AuthRegisterBody) {
  return apiFetch<User>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function login(body: AuthLoginBody) {
  return apiFetch<User>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function logout() {
  return apiFetch<void>("/api/v1/auth/logout", { method: "POST" });
}

export function fetchUsers() {
  return apiFetch<AuthUserAdmin[]>("/api/v1/auth/users");
}

export function createUser(body: AuthUserCreateBody) {
  return apiFetch<AuthUserAdmin>("/api/v1/auth/users", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateUser(userId: string, body: AuthUserUpdateBody) {
  return apiFetch<AuthUserAdmin>(`/api/v1/auth/users/${userId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function fetchEpics(params?: { archived?: boolean; limit?: number; offset?: number }) {
  return apiFetchUrl<PaginatedResponse<Epic>>(buildUrl("/api/v1/epics", params));
}

export function createEpic(body: EpicCreate) {
  return apiFetch<Epic>("/api/v1/epics", { method: "POST", body: JSON.stringify(body) });
}

export function updateEpic(epicId: string, body: EpicUpdate) {
  return apiFetch<Epic>(`/api/v1/epics/${epicId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function deleteEpic(epicId: string) {
  return apiFetch<void>(`/api/v1/epics/${epicId}`, { method: "DELETE" });
}

export function archiveEpic(epicId: string) {
  return apiFetch<Epic>(`/api/v1/epics/${epicId}/archive`, { method: "POST" });
}

export function unarchiveEpic(epicId: string) {
  return apiFetch<Epic>(`/api/v1/epics/${epicId}/unarchive`, { method: "POST" });
}

export interface EpicDemoteToProjectBody {
  target_epic_id?: string | null;
}

export interface EpicDemoteToProjectResult {
  project: Project;
  orphaned_project_ids: string[];
}

/** DEF-023: fold epic into a new project; former child projects become standalone. */
export function demoteEpicToProject(epicId: string, body?: EpicDemoteToProjectBody) {
  return apiFetch<EpicDemoteToProjectResult>(`/api/v1/epics/${epicId}/demote-to-project`, {
    method: "POST",
    body: JSON.stringify(body ?? {}),
  });
}

export function fetchProjects(params?: {
  epic_id?: string;
  archived?: boolean;
  limit?: number;
  offset?: number;
}) {
  return apiFetchUrl<PaginatedResponse<Project>>(buildUrl("/api/v1/projects", params));
}

export function createProject(body: ProjectCreate) {
  return apiFetch<Project>("/api/v1/projects", { method: "POST", body: JSON.stringify(body) });
}

export function updateProject(projectId: string, body: ProjectUpdate) {
  return apiFetch<Project>(`/api/v1/projects/${projectId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function deleteProject(projectId: string) {
  return apiFetch<void>(`/api/v1/projects/${projectId}`, { method: "DELETE" });
}

export function archiveProject(projectId: string) {
  return apiFetch<Project>(`/api/v1/projects/${projectId}/archive`, { method: "POST" });
}

export function unarchiveProject(projectId: string) {
  return apiFetch<Project>(`/api/v1/projects/${projectId}/unarchive`, { method: "POST" });
}

export interface ProjectPromoteToEpicResult {
  epic: Epic;
  project: Project;
}

/** DEF-023: create epic from project meta; keep project UUID under the new epic. */
export function promoteProjectToEpic(projectId: string) {
  return apiFetch<ProjectPromoteToEpicResult>(`/api/v1/projects/${projectId}/promote-to-epic`, {
    method: "POST",
  });
}

export interface TaskPromoteToProjectBody {
  include_descendants?: boolean;
  epic_id?: string | null;
}

export interface TaskPromoteToProjectResult {
  project: Project;
  task: Task;
}

/** DEF-023: create a project from a task; move task (+ descendants by default) into it. */
export function promoteTaskToProject(taskId: string, body?: TaskPromoteToProjectBody) {
  return apiFetch<TaskPromoteToProjectResult>(`/api/v1/tasks/${taskId}/promote-to-project`, {
    method: "POST",
    body: JSON.stringify(body ?? { include_descendants: true }),
  });
}

export function fetchSections(projectId: string) {
  return apiFetchUrl<PaginatedResponse<Section>>(
    buildUrl("/api/v1/sections", { project_id: projectId }),
  );
}

export function createSection(body: SectionCreate) {
  return apiFetch<Section>("/api/v1/sections", { method: "POST", body: JSON.stringify(body) });
}

export function updateSection(sectionId: string, body: SectionUpdate) {
  return apiFetch<Section>(`/api/v1/sections/${sectionId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function deleteSection(sectionId: string) {
  return apiFetch<void>(`/api/v1/sections/${sectionId}`, { method: "DELETE" });
}

export interface SearchTask extends Task {
  project_title: string | null;
  labels: { id: string; name: string; color_hex: string }[];
}

export function searchTasks(q: string, limit?: number) {
  return apiFetchUrl<PaginatedResponse<SearchTask>>(
    buildUrl("/api/v1/search", { q, limit }),
  );
}

export function fetchTask(taskId: string) {
  return apiFetch<Task>(`/api/v1/tasks/${taskId}`);
}

export function fetchTasks(params?: {
  project_id?: string;
  section_id?: string;
  parent_task_id?: string;
  label_id?: string;
  epic_id?: string;
  is_completed?: boolean;
  inbox?: boolean;
  trashed?: boolean;
  workflow?: TaskBoardColumnId;
  board_order?: boolean;
  due_from?: string;
  due_to?: string;
  ids?: string[];
  limit?: number;
  offset?: number;
}) {
  const { ids, ...rest } = params ?? {};
  const url = API_URL
    ? new URL(`${API_URL.replace(/\/$/, "")}/api/v1/tasks`)
    : new URL("/api/v1/tasks", typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1");
  for (const [key, value] of Object.entries(rest)) {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, String(value));
    }
  }
  if (ids) {
    for (const id of ids) {
      url.searchParams.append("ids", id);
    }
  }
  const path = API_URL ? url.toString() : `${url.pathname}${url.search}`;
  return apiFetchUrl<PaginatedResponse<Task>>(path);
}

export function fetchLabels(params?: { limit?: number; offset?: number }) {
  return apiFetchUrl<PaginatedResponse<Label>>(buildUrl("/api/v1/labels", params));
}

/** F7 saved views — predicate v1 dimension bag (runtime-validated on API). */
export type SavedViewCompletion = "open" | "done" | "any";

export type SavedViewLabelMatch = "any" | "all";

export type SavedViewScheduleStatus =
  | "unscheduled"
  | "scheduled"
  | "pinned"
  | "completed"
  | "cancelled"
  | "overbooked";

export type SavedViewDueRolling =
  | "today"
  | "next_7_days"
  | "this_calendar_week"
  | "within_days";

export type SavedViewDueDimension =
  | { kind: "none" }
  | { kind: "unbounded" }
  | { kind: "fixed"; from: string; to: string }
  | { kind: "rolling"; rolling: "today" }
  | { kind: "rolling"; rolling: "next_7_days" }
  | { kind: "rolling"; rolling: "this_calendar_week" }
  | { kind: "rolling"; rolling: "within_days"; days: number };

export interface SavedViewPredicateLabels {
  ids: string[];
  match: SavedViewLabelMatch;
}

export interface SavedViewPredicateDimensions {
  inbox?: true;
  project_ids?: string[];
  epic_ids?: string[];
  labels?: SavedViewPredicateLabels;
  priorities?: TaskPriority[];
  workflow_states?: TaskWorkflowState[];
  completion?: SavedViewCompletion;
  schedule_statuses?: SavedViewScheduleStatus[];
  schedule_styles?: ScheduleStyle[];
  due?: SavedViewDueDimension;
}

export interface SavedViewPredicateV1 {
  v: 1;
  dimensions: SavedViewPredicateDimensions;
}

export interface SavedViewPresentation {
  mode?: "list" | "board";
  sort?: string;
}

export interface SavedView {
  id: string;
  name: string;
  slug: string;
  predicate_json: SavedViewPredicateV1;
  presentation_json: SavedViewPresentation | Record<string, unknown>;
  is_system: boolean;
  sort_order: number;
}

export interface SavedViewCreate {
  name: string;
  slug?: string | null;
  predicate_json: SavedViewPredicateV1;
  presentation_json?: SavedViewPresentation | Record<string, unknown> | null;
  sort_order?: number | null;
}

export interface SavedViewUpdate {
  name?: string;
  slug?: string | null;
  predicate_json?: SavedViewPredicateV1;
  presentation_json?: SavedViewPresentation | Record<string, unknown> | null;
  sort_order?: number | null;
}

export interface SavedViewInvalidReference {
  kind: string;
  id: string;
}

export interface SavedViewTasksResponse extends PaginatedResponse<Task> {
  invalid_references?: SavedViewInvalidReference[] | null;
}

export interface SavedViewTasksQuery {
  limit?: number;
  offset?: number;
  board_order?: boolean;
  [key: string]: string | number | boolean | undefined;
}

export function listViews() {
  return apiFetch<SavedView[]>("/api/v1/views");
}

export function getView(viewId: string) {
  return apiFetch<SavedView>(`/api/v1/views/${viewId}`);
}

export function createView(body: SavedViewCreate) {
  return apiFetch<SavedView>("/api/v1/views", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function patchView(viewId: string, body: SavedViewUpdate) {
  return apiFetch<SavedView>(`/api/v1/views/${viewId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function deleteView(viewId: string) {
  return apiFetch<void>(`/api/v1/views/${viewId}`, { method: "DELETE" });
}

export function queryViewTasks(viewId: string, params?: SavedViewTasksQuery) {
  return apiFetchUrl<SavedViewTasksResponse>(
    buildUrl(`/api/v1/views/${viewId}/tasks`, params),
  );
}

export function queryViewTasksBySlug(slug: string, params?: SavedViewTasksQuery) {
  return apiFetchUrl<SavedViewTasksResponse>(
    buildUrl(`/api/v1/views/by-slug/${encodeURIComponent(slug)}/tasks`, params),
  );
}

export function createLabel(body: LabelCreate) {
  return apiFetch<Label>("/api/v1/labels", { method: "POST", body: JSON.stringify(body) });
}

export async function createLabelsBatch(bodies: LabelCreate[]): Promise<Label[]> {
  if (bodies.length === 0) return [];
  try {
    const response = await fetch(`${API_URL}/api/v1/labels/batch`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ labels: bodies }),
    });
    if (response.status === 404 || response.status === 405) {
      throw new Error("batch unavailable");
    }
    if (!response.ok) {
      throw await parseError(response);
    }
    const data = (await response.json()) as { items: Label[]; skipped?: unknown[] };
    return data.items ?? [];
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const results: Label[] = [];
    for (const body of bodies) {
      try {
        results.push(await createLabel(body));
      } catch {
        // skip duplicates when falling back to sequential create
      }
    }
    return results;
  }
}

export function updateLabel(labelId: string, body: LabelUpdate) {
  return apiFetch<Label>(`/api/v1/labels/${labelId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function deleteLabel(labelId: string, body?: { reassign_to?: string[] }) {
  return apiFetch<void>(`/api/v1/labels/${labelId}`, {
    method: "DELETE",
    body: JSON.stringify(body ?? {}),
  });
}

export function createTask(body: TaskCreate) {
  return apiFetch<Task>("/api/v1/tasks", { method: "POST", body: JSON.stringify(body) });
}

export function updateTask(taskId: string, body: TaskUpdate) {
  return apiFetch<Task>(`/api/v1/tasks/${taskId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export interface TaskBatchUpdateBody {
  task_ids: string[];
  patch?: TaskUpdate;
  add_label_ids?: string[];
}

export interface TaskBatchUpdateResponse {
  items: Task[];
}

export function batchUpdateTasks(body: TaskBatchUpdateBody) {
  return apiFetch<TaskBatchUpdateResponse>("/api/v1/tasks/batch", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function deleteTask(taskId: string) {
  return apiFetch<void>(`/api/v1/tasks/${taskId}`, { method: "DELETE" });
}

export function restoreTask(taskId: string) {
  return apiFetch<Task>(`/api/v1/tasks/${taskId}/restore`, { method: "POST" });
}

export function emptyTrash(params?: { older_than_days?: number }) {
  return apiFetchUrl<void>(buildUrl("/api/v1/tasks/trash", params), {
    method: "DELETE",
  });
}

export function hardPurgeTask(taskId: string) {
  return apiFetch<void>(`/api/v1/tasks/${taskId}?hard=true`, { method: "DELETE" });
}

export function transitionTaskWorkflow(taskId: string, body: TaskWorkflowTransition) {
  return apiFetch<Task>(`/api/v1/tasks/${taskId}/workflow`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function completeTask(taskId: string, body: TaskCompleteBody = {}) {
  return apiFetch<Task>(`/api/v1/tasks/${taskId}/complete`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function uncompleteTask(taskId: string) {
  return apiFetch<Task>(`/api/v1/tasks/${taskId}/uncomplete`, { method: "POST" });
}

export function putTaskRecurrence(taskId: string, body: RecurrenceUpsert) {
  return apiFetch<Recurrence>(`/api/v1/tasks/${taskId}/recurrence`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export function deleteTaskRecurrence(taskId: string) {
  return apiFetch<void>(`/api/v1/tasks/${taskId}/recurrence`, { method: "DELETE" });
}

export function fetchTaskReminders(taskId: string) {
  return apiFetch<Reminder[]>(`/api/v1/tasks/${taskId}/reminders`);
}

export function createTaskReminder(taskId: string, body: ReminderCreate) {
  return apiFetch<Reminder>(`/api/v1/tasks/${taskId}/reminders`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateReminder(reminderId: string, body: ReminderUpdate) {
  return apiFetch<Reminder>(`/api/v1/reminders/${reminderId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function deleteReminder(reminderId: string) {
  return apiFetch<void>(`/api/v1/reminders/${reminderId}`, { method: "DELETE" });
}

export function fetchDueReminders() {
  return apiFetch<ReminderDue[]>("/api/v1/reminders/due");
}

export function ackReminder(reminderId: string) {
  return apiFetch<Reminder>(`/api/v1/reminders/${reminderId}/ack`, { method: "POST" });
}

export function parseQuickAdd(text: string) {
  return apiFetch<QuickAddParseResponse>("/api/v1/quick-add/parse", {
    method: "POST",
    body: JSON.stringify({ text }),
  });
}

export type AssistActionType = "create_task" | "create_project";

export interface AssistCreateTaskAction {
  type: "create_task";
  title: string;
  description?: string | null;
  project_name?: string | null;
  section_name?: string | null;
  priority?: TaskPriority | null;
  due_at?: string | null;
  label_names?: string[];
  estimated_duration_minutes?: number | null;
}

export interface AssistCreateProjectAction {
  type: "create_project";
  title: string;
  description?: string | null;
  epic_name?: string | null;
  epic_id?: string | null;
  color_hex?: string | null;
}

export type AssistAction = AssistCreateTaskAction | AssistCreateProjectAction;

export interface AssistProposeResponse {
  actions: AssistAction[];
  model: string;
}

export interface AssistApplyResultItem {
  ok: boolean;
  action_type: string;
  title?: string | null;
  task_id?: string | null;
  project_id?: string | null;
  error?: string | null;
  created_labels: string[];
}

export interface AssistApplyResponse {
  results: AssistApplyResultItem[];
}

export interface AssistStatus {
  reachable: boolean;
  base_url: string;
  model: string;
  detail?: string | null;
  enabled: boolean;
}

export function fetchAssistStatus() {
  return apiFetch<AssistStatus>("/api/v1/assist/status");
}

export function proposeAssist(text: string) {
  return apiFetch<AssistProposeResponse>("/api/v1/assist/propose", {
    method: "POST",
    body: JSON.stringify({ text }),
  });
}

export function applyAssist(actions: AssistAction[]) {
  return apiFetch<AssistApplyResponse>("/api/v1/assist/apply", {
    method: "POST",
    body: JSON.stringify({ actions }),
  });
}

export type OutlineActionType =
  | "create_epic"
  | "create_project"
  | "create_section"
  | "create_task";

export interface OutlineCreateEpicAction {
  type: "create_epic";
  key: string;
  title: string;
  description?: string | null;
  sort_order: number;
}

export interface OutlineCreateProjectAction {
  type: "create_project";
  key: string;
  title: string;
  description?: string | null;
  sort_order: number;
  epic_key?: string | null;
  epic_id?: string | null;
}

export interface OutlineCreateSectionAction {
  type: "create_section";
  key: string;
  title: string;
  description?: string | null;
  sort_order: number;
  project_key?: string | null;
  project_id?: string | null;
}

export interface OutlineCreateTaskAction {
  type: "create_task";
  key: string;
  title: string;
  description?: string | null;
  sort_order: number;
  project_key?: string | null;
  project_id?: string | null;
  section_key?: string | null;
  section_id?: string | null;
  label_names: string[];
  estimated_duration_minutes?: number | null;
  optional: boolean;
  outline_id?: string | null;
}

export type OutlineAction =
  | OutlineCreateEpicAction
  | OutlineCreateProjectAction
  | OutlineCreateSectionAction
  | OutlineCreateTaskAction;

export interface OutlineProposeSummary {
  epic_count: number;
  project_count: number;
  section_count: number;
  task_count: number;
  optional_skipped: number;
}

export type OutlineTemplateId = "coursera_specialization" | "hierarchy_v1";

export type OutlineAttachKind = "epic" | "project" | "section";

export interface OutlineAttachUnder {
  kind: OutlineAttachKind;
  id: string;
}

export interface OutlineProposeResponse {
  actions: OutlineAction[];
  template_id: string;
  summary: OutlineProposeSummary;
}

export interface OutlineApplyResultItem {
  ok: boolean;
  action_type: string;
  title?: string | null;
  key?: string | null;
  entity_id?: string | null;
  error?: string | null;
  created_labels: string[];
}

export interface OutlineApplyResponse {
  results: OutlineApplyResultItem[];
}

export function proposeOutline(body: {
  template_id: string;
  outline: Record<string, unknown>;
  skip_optional?: boolean;
  attach_under?: OutlineAttachUnder | null;
}) {
  return apiFetch<OutlineProposeResponse>("/api/v1/outlines/propose", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function applyOutline(actions: OutlineAction[]) {
  return apiFetch<OutlineApplyResponse>("/api/v1/outlines/apply", {
    method: "POST",
    body: JSON.stringify({ actions }),
  });
}

/** F5 built-in Coursera templates (handoff graph propose/apply). */
export type BuiltinTemplateId =
  | "coursera_specialization"
  | "coursera_course"
  | "coursera_module";

export type TemplateAttachMode = "root" | "epic" | "project" | "section";

export interface TemplateListItem {
  id: BuiltinTemplateId;
  version: number;
  title: string;
  description: string;
  attach_modes: TemplateAttachMode[];
}

export interface TemplateDetail extends TemplateListItem {
  outline_pack: string;
  example_outline: Record<string, unknown>;
  is_scaffold: boolean;
}

export type HandoffEntityKind = "epic" | "project" | "section" | "task";

export interface HandoffEntity {
  key: string;
  kind: HandoffEntityKind;
  title: string;
  description?: string | null;
  parent_key?: string | null;
  sort_order?: number;
  label_names?: string[];
  estimated_duration_minutes?: number | null;
}

export interface HandoffGraphPayload {
  schema_version: number;
  source_refs?: SourceRef[];
  schedule_policy?: string | null;
  entities: HandoffEntity[];
  dependencies?: unknown[];
}

export interface HandoffResolvedDefault {
  entity_key: string;
  field: string;
  value: unknown;
  source?: string;
}

export interface TemplateProposeResponse {
  template_id: BuiltinTemplateId;
  template_version: number;
  payload: HandoffGraphPayload;
  summary: OutlineProposeSummary;
  resolved_defaults: HandoffResolvedDefault[];
  warnings: string[];
  is_scaffold: boolean;
}

export interface HandoffReceiptEntityRef {
  key: string;
  kind: HandoffEntityKind;
  id: string;
}

export interface TemplateApplyResult {
  receipt_id: string;
  idempotency_key: string;
  replayed: boolean;
  source_refs: SourceRef[];
  entities: HandoffReceiptEntityRef[];
  dependencies_created: number;
  created_counts: Record<string, number>;
  defaulted_fields: HandoffResolvedDefault[];
  warnings: string[];
  template_id: string | null;
  template_version: number | null;
}

export function fetchTemplates() {
  return apiFetch<TemplateListItem[]>("/api/v1/templates");
}

export function fetchTemplate(templateId: BuiltinTemplateId) {
  return apiFetch<TemplateDetail>(`/api/v1/templates/${templateId}`);
}

export function proposeTemplate(
  templateId: BuiltinTemplateId,
  body: {
    outline: Record<string, unknown>;
    skip_optional?: boolean;
    attach_under?: OutlineAttachUnder | null;
  },
) {
  return apiFetch<TemplateProposeResponse>(`/api/v1/templates/${templateId}/propose`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function applyTemplate(
  templateId: BuiltinTemplateId,
  body: HandoffGraphPayload & { idempotency_key: string },
) {
  return apiFetch<TemplateApplyResult>(`/api/v1/templates/${templateId}/apply`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function fetchTemplateReceiptByKey(idempotencyKey: string) {
  return apiFetch<TemplateApplyResult>(
    `/api/v1/templates/receipts/by-key/${encodeURIComponent(idempotencyKey)}`,
  );
}

export interface ReorderItem {
  id: string;
  sort_order: number;
}

export interface ReorderBody {
  items: ReorderItem[];
}

export function reorderProjects(body: ReorderBody) {
  return apiFetch<void>("/api/v1/projects/reorder", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function reorderSections(body: ReorderBody) {
  return apiFetch<void>("/api/v1/sections/reorder", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function reorderTasks(body: ReorderBody) {
  return apiFetch<void>("/api/v1/tasks/reorder", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function fetchScheduledBlocks(params: { start: string; end: string }) {
  return apiFetchUrl<PaginatedResponse<ScheduledBlock>>(
    buildUrl("/api/v1/scheduled-blocks", params),
  );
}

export function fetchScheduledBlock(blockId: string) {
  return apiFetch<ScheduledBlock>(`/api/v1/scheduled-blocks/${blockId}`);
}

export function createScheduledBlock(body: ScheduledBlockCreate) {
  return apiFetch<ScheduledBlock>("/api/v1/scheduled-blocks", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function createScheduledBlockBundle(body: ScheduledBlockBundleCreate) {
  return apiFetch<ScheduledBlock>("/api/v1/scheduled-blocks/bundle", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateScheduledBlock(blockId: string, body: ScheduledBlockUpdate) {
  return apiFetch<ScheduledBlock>(`/api/v1/scheduled-blocks/${blockId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function deleteScheduledBlock(blockId: string) {
  return apiFetch<void>(`/api/v1/scheduled-blocks/${blockId}`, { method: "DELETE" });
}

export interface ReleaseRemainderOut {
  block: ScheduledBlock | null;
  deleted: boolean;
}

export function releaseScheduledBlockRemainder(blockId: string, at?: string) {
  return apiFetch<ReleaseRemainderOut>(`/api/v1/scheduled-blocks/${blockId}/release-remainder`, {
    method: "POST",
    body: JSON.stringify(at ? { at } : {}),
  });
}

export interface ClearUnpinnedBlocksOut {
  deleted_count: number;
}

export function clearUnpinnedScheduledBlocks(body: { start: string; end: string }) {
  return apiFetch<ClearUnpinnedBlocksOut>("/api/v1/scheduled-blocks/clear-unpinned", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function fetchSettings() {
  return apiFetch<UserSettings>("/api/v1/settings");
}

export function updateSettings(patch: UserSettingsUpdate) {
  return apiFetch<UserSettings>("/api/v1/settings", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

/** Owner agent/CLI credential (secret never returned on list). */
export interface AgentCredential {
  id: string;
  label: string;
  created_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
}

/** Create response — plaintext secret returned once only. */
export interface AgentCredentialCreated extends AgentCredential {
  secret: string;
}

export function listAgentCredentials() {
  return apiFetch<AgentCredential[]>("/api/v1/agent-credentials");
}

export function createAgentCredential(body: { label: string }) {
  return apiFetch<AgentCredentialCreated>("/api/v1/agent-credentials", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function revokeAgentCredential(id: string) {
  return apiFetch<AgentCredential>(`/api/v1/agent-credentials/${id}/revoke`, {
    method: "POST",
  });
}

export function fetchFocusWindows() {
  return apiFetch<FocusWindow[]>("/api/v1/focus-windows");
}

export function createFocusWindow(body: FocusWindowCreate) {
  return apiFetch<FocusWindow>("/api/v1/focus-windows", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateFocusWindow(windowId: string, body: FocusWindowUpdate) {
  return apiFetch<FocusWindow>(`/api/v1/focus-windows/${windowId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function deleteFocusWindow(windowId: string) {
  return apiFetch<void>(`/api/v1/focus-windows/${windowId}`, { method: "DELETE" });
}

export function fetchTimeMapOverrides(windowId: string) {
  return apiFetch<TimeMapOverride[]>(`/api/v1/focus-windows/${windowId}/overrides`);
}

export function createTimeMapOverride(windowId: string, body: TimeMapOverrideCreate) {
  return apiFetch<TimeMapOverride>(`/api/v1/focus-windows/${windowId}/overrides`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateTimeMapOverride(
  windowId: string,
  overrideId: string,
  body: TimeMapOverrideUpdate,
) {
  return apiFetch<TimeMapOverride>(
    `/api/v1/focus-windows/${windowId}/overrides/${overrideId}`,
    {
      method: "PATCH",
      body: JSON.stringify(body),
    },
  );
}

export function deleteTimeMapOverride(windowId: string, overrideId: string) {
  return apiFetch<void>(`/api/v1/focus-windows/${windowId}/overrides/${overrideId}`, {
    method: "DELETE",
  });
}

export function fetchPlans() {
  return apiFetch<Plan[]>("/api/v1/plans");
}

export function createPlan(body: PlanCreate) {
  return apiFetch<Plan>("/api/v1/plans", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updatePlan(planId: string, body: PlanUpdate) {
  return apiFetch<Plan>(`/api/v1/plans/${planId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function deletePlan(planId: string) {
  return apiFetch<void>(`/api/v1/plans/${planId}`, { method: "DELETE" });
}

export interface CalendarAccount {
  id: string;
  provider: string;
  account_email: string | null;
  is_enabled: boolean;
  mirror_blocks: boolean;
  sync_cursor: string | null;
  last_synced_at: string | null;
  token_expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface GoogleCalendarListItem {
  id: string;
  summary: string | null;
  primary: boolean;
  access_role: string | null;
}

export type CalendarSubscriptionRole = "primary" | "informational";

export interface CalendarSubscription {
  id: string;
  calendar_account_id: string;
  external_calendar_id: string;
  summary: string | null;
  role: CalendarSubscriptionRole;
  is_enabled: boolean;
  sync_cursor: string | null;
}

export interface CalendarSubscriptionPutItem {
  external_calendar_id: string;
  summary?: string | null;
  role: CalendarSubscriptionRole;
  is_enabled: boolean;
}

export interface CalendarAccountUpdate {
  mirror_blocks?: boolean;
  is_enabled?: boolean;
}

export interface ExternalCalendarEvent {
  id: string;
  calendar_account_id: string;
  provider: string;
  external_event_id: string;
  calendar_id: string;
  title: string | null;
  start_time: string;
  end_time: string;
  is_all_day: boolean;
  last_synced_at: string;
}

export type CalendarConflictKind = "block_busy" | "block_block";

export interface CalendarConflict {
  kind: CalendarConflictKind;
  block_id: string;
  other_block_id: string | null;
  external_event_id: string | null;
  external_title: string | null;
  start_time: string;
  end_time: string;
  is_pinned: boolean;
}

export interface CalendarConflictsResult {
  items: CalendarConflict[];
  count: number;
}

export function fetchCalendarAccounts() {
  return apiFetchUrl<PaginatedResponse<CalendarAccount>>(buildUrl("/api/v1/calendar/accounts"));
}

export function updateCalendarAccount(accountId: string, body: CalendarAccountUpdate) {
  return apiFetch<CalendarAccount>(`/api/v1/calendar/accounts/${accountId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function fetchGoogleCalendars(accountId: string) {
  return apiFetchUrl<PaginatedResponse<GoogleCalendarListItem>>(
    buildUrl("/api/v1/calendar/calendars", { account_id: accountId }),
  );
}

export function fetchCalendarSubscriptions(accountId: string) {
  return apiFetchUrl<PaginatedResponse<CalendarSubscription>>(
    buildUrl(`/api/v1/calendar/accounts/${accountId}/subscriptions`),
  );
}

export function putCalendarSubscriptions(accountId: string, items: CalendarSubscriptionPutItem[]) {
  return apiFetchUrl<PaginatedResponse<CalendarSubscription>>(
    buildUrl(`/api/v1/calendar/accounts/${accountId}/subscriptions`),
    { method: "PUT", body: JSON.stringify({ items }) },
  );
}

export function disconnectCalendarAccount(accountId: string) {
  return apiFetch<void>(`/api/v1/calendar/accounts/${accountId}`, { method: "DELETE" });
}

export function syncCalendarAccount(
  accountId: string,
  params?: { start?: string; end?: string },
) {
  return apiFetchUrl<{ account_id: string; upserted: number }>(
    buildUrl(`/api/v1/calendar/accounts/${accountId}/sync`, params),
    { method: "POST", body: "{}" },
  );
}

/** POST /calendar/covering-refresh body (Google private beta refresh route). */
export interface CoveringRefreshRequest {
  subscription_ids: string[];
  window_start: string;
  window_end: string;
  scheduling_horizon_label?: string | null;
}

export interface CoveringWindow {
  start: string;
  end: string;
}

export interface CoveringRefreshResultRow {
  subscription_id: string;
  phase: "preflight" | "import";
  status: "preflight_rejected" | "ok" | "failed";
  preflight_code: string | null;
  preflight_effects: string[];
  cause: string | null;
  upserted: number;
}

export interface CoveringSchedulingReadiness {
  evaluated_at: string | null;
  scheduling_revision: number | null;
  horizon: CoveringWindow | null;
  horizon_label: string | null;
  scheduling_ready: boolean | null;
  blocking_summary: string[];
  assessment_error: string | null;
}

export interface CoveringRefreshResponse {
  window_requested: CoveringWindow;
  window_effective: CoveringWindow;
  window_widened: boolean;
  window_widen_reason: string;
  overall_outcome: "success" | "partial" | "failed" | "no_op";
  action_summary: {
    requested: number;
    preflight_rejected: number;
    import_attempted: number;
    import_ok: number;
    import_failed: number;
  };
  results: CoveringRefreshResultRow[];
  coverage_action: {
    window: CoveringWindow;
    all_requested_covering_ok: boolean;
    freshness_requested: Record<string, unknown>;
  };
  scheduling_readiness: CoveringSchedulingReadiness | null;
  scheduling_revision_at_start: number;
  scheduling_revision_at_end: number | null;
  scheduling_revision_bumped: boolean;
}

/**
 * Explicit covering refresh. Called once per deliberate operator action; the
 * caller must never replay it automatically (a 503 OUTCOME_UNKNOWN may have
 * changed provider or local state).
 */
export function coveringRefreshCalendar(body: CoveringRefreshRequest) {
  return apiFetchUrl<CoveringRefreshResponse>(
    buildUrl("/api/v1/calendar/covering-refresh"),
    { method: "POST", body: JSON.stringify(body) },
  );
}

export function fetchExternalCalendarEvents(params: { start: string; end: string }) {
  return apiFetchUrl<PaginatedResponse<ExternalCalendarEvent>>(
    buildUrl("/api/v1/calendar/events", params),
  );
}

export function fetchCalendarConflicts(params: { start: string; end: string }) {
  return apiFetchUrl<CalendarConflictsResult>(buildUrl("/api/v1/calendar/conflicts", params));
}

export type ScheduleRunStatus = "running" | "completed" | "failed";

export interface ScheduleRunOut {
  id: string;
  status: ScheduleRunStatus;
  started_at: string;
  finished_at: string | null;
  tasks_scheduled: number;
  blocks_created: number;
  overbooked_count: number;
  error_message: string | null;
  stats_json: Record<string, unknown> | null;
}

export function postScheduleReplan() {
  return apiFetch<ScheduleRunOut>("/api/v1/schedule/replan", {
    method: "POST",
    body: "{}",
  });
}

export type SchedulePreviewStatus =
  | "running"
  | "ready"
  | "stale"
  | "expired"
  | "failed"
  | "applied";

export interface SchedulePreviewDiffCounts {
  blocks_added: number;
  blocks_removed: number;
  blocks_moved: number;
  blocks_unchanged: number;
}

export interface SchedulePreviewBlockRow {
  task_id: string;
  start_time: string;
  end_time: string;
  is_pinned?: boolean;
}

export interface SchedulePreviewProposedBlock {
  task_id: string;
  start_time: string;
  end_time: string;
  slice_minutes: number;
  tier: string | null;
  preferred_window_id: string | null;
}

export interface SchedulePreviewOutcomeRow {
  task_id: string;
  requested_minutes: number;
  pinned_minutes: number;
  placed_minutes: number;
  remaining_minutes: number;
  reason_facts: ReasonFactOut[];
  placement_facts: Record<string, unknown> | null;
  primary_reason_code: string;
}

export interface SchedulePreviewProposal {
  v: number;
  horizon_start: string;
  horizon_end: string;
  before_blocks: SchedulePreviewBlockRow[];
  proposed_blocks: SchedulePreviewProposedBlock[];
  outcomes: SchedulePreviewOutcomeRow[];
  stats: Record<string, unknown>;
  tasks_scheduled: number;
  blocks_created: number;
  overbooked_count: number;
}

export interface SchedulePreviewOut {
  id: string;
  status: SchedulePreviewStatus;
  started_at: string;
  finished_at: string | null;
  expires_at: string | null;
  evaluated_at: string | null;
  algorithm_version: string | null;
  input_fingerprint: string | null;
  scheduling_revision: number;
  error_message: string | null;
  stats_json: Record<string, unknown> | null;
  diff_counts: SchedulePreviewDiffCounts;
  proposal: SchedulePreviewProposal | null;
}

export interface SchedulePreviewApplyReceipt {
  receipt_id: string;
  preview_id: string;
  schedule_run_id: string;
  applied_at: string;
  blocks_created: number;
  tasks_scheduled: number;
  overbooked_count: number;
  scheduling_revision: number;
}

export function postSchedulePreview() {
  return apiFetch<SchedulePreviewOut>("/api/v1/schedule/previews", {
    method: "POST",
    body: "{}",
  });
}

export function fetchSchedulePreview(id: string) {
  return apiFetch<SchedulePreviewOut>(`/api/v1/schedule/previews/${id}`);
}

export function postSchedulePreviewApply(id: string) {
  return apiFetch<SchedulePreviewApplyReceipt>(`/api/v1/schedule/previews/${id}/apply`, {
    method: "POST",
    body: "{}",
  });
}

export function fetchScheduleRun(id: string) {
  return apiFetch<ScheduleRunOut>(`/api/v1/schedule/runs/${id}`);
}

export function fetchScheduleRuns(params?: { limit?: number; offset?: number }) {
  return apiFetchUrl<PaginatedResponse<ScheduleRunOut>>(
    buildUrl("/api/v1/schedule/runs", params),
  );
}

export type StaleCategory =
  | "duration"
  | "deadline"
  | "map_style"
  | "deps"
  | "pins"
  | "project_daily_cap"
  | "timezone_horizon_workweek"
  | "lifecycle"
  | "busy_external"
  | "prerequisite_state"
  | "due_at_soft_target"
  | "time_map_overrides"
  | "availability"
  | "composition"
  | "occurrence_bounds"
  | "occurrence_disposition"
  | "priority_ups"
  | "scheduling_activation"
  | "provenance";
export type ScheduleEvaluationState = "evaluated" | "never_evaluated";

export interface ReasonFactOut {
  code: string;
  params: Record<string, unknown>;
}

export interface ScheduleExplanationOut {
  id: string;
  schedule_run_id: string;
  task_id: string;
  evaluated_at: string;
  outcome: string;
  primary_reason_code: string;
  requested_minutes: number;
  pinned_minutes: number;
  placed_minutes: number;
  remaining_minutes: number;
  reason_facts: ReasonFactOut[];
  summary_text: string;
  placement_facts: Record<string, unknown> | null;
  algorithm_version: string | null;
  input_fingerprint: string | null;
  input_snapshot: Record<string, unknown> | null;
  is_stale: boolean;
  stale_categories: StaleCategory[];
}

export interface TaskScheduleExplanationOut {
  task_id: string;
  evaluation_state: ScheduleEvaluationState;
  summary_text: string;
  is_stale: boolean;
  stale_categories: StaleCategory[];
  explanation: ScheduleExplanationOut | null;
}

export function fetchTaskScheduleExplanation(taskId: string) {
  return apiFetch<TaskScheduleExplanationOut>(`/api/v1/tasks/${taskId}/schedule-explanation`);
}

export type DispositionResolution =
  | "unresolved_held"
  | "released"
  | "skipped"
  | "recovered";

export type DispositionEventType =
  | "miss_detected"
  | "leave_held"
  | "duplicate_miss"
  | "released"
  | "skipped"
  | "recovered";

export interface DispositionEventOut {
  id: string;
  event_type: DispositionEventType;
  payload: Record<string, unknown> | null;
  preview_id: string | null;
  created_at: string;
}

export interface HeldDispositionOut {
  id: string;
  task_id: string;
  episode_key: string;
  resolution: DispositionResolution;
  bounds_snapshot: Record<string, unknown>;
  miss_reason_code: string | null;
  miss_reason_params: Record<string, unknown> | null;
  updated_at: string;
  events: DispositionEventOut[];
  catch_up_task_id?: string | null;
}

export interface LeaveHeldIn {
  expected_revision: number;
  note?: string | null;
}

export interface ReleaseHeldIn {
  disposition_id: string;
  expected_revision: number;
  note?: string | null;
  start_no_earlier_at?: string | null;
  start_no_later_at?: string | null;
  deadline_at?: string | null;
}

export interface SkipHeldIn {
  disposition_id: string;
  expected_revision: number;
  note?: string | null;
}

/** Shared successor + catch-up intent (review and authorize). Omit-vs-null for catch-up dates. */
export interface RecoverHeldIntentFields {
  accept_past_ack?: boolean;
  step_count?: number | null;
  abort?: boolean;
  catch_up_due_at?: string | null;
  catch_up_start_no_earlier_at?: string | null;
  catch_up_start_no_later_at?: string | null;
  catch_up_deadline_at?: string | null;
  catch_up_remaining_minutes?: number | null;
}

export interface RecoverHeldReviewIn extends RecoverHeldIntentFields {
  disposition_id: string;
  expected_revision: number;
}

export interface RecoverHeldIn extends RecoverHeldIntentFields {
  disposition_id: string;
  expected_revision: number;
  review_binding: string;
  /** Optional echo of server-issued review instant; must match binding when set. */
  authorize_instant?: string | null;
  note?: string | null;
}

export interface RecoverHeldCadenceOut {
  is_fixed: boolean;
  timezone: string;
  rrule_summary?: string | null;
}

export interface RecoverHeldEligibilityOut {
  recurring: boolean;
  one_off_use_release: boolean;
}

export interface RecoverHeldNextNormalOut {
  due_at: string | null;
  start_no_earlier_at: string | null;
  start_no_later_at: string | null;
  deadline_at: string | null;
  landing_is_past: boolean;
  accept_past_required: boolean;
}

export interface RecoverHeldEffortOut {
  worked_minutes: number;
  remaining_minutes: number;
}

export interface RecoverHeldCatchUpOut {
  remaining_minutes_default: number;
  remaining_minutes: number;
  due_at: string | null;
  start_no_earlier_at: string | null;
  start_no_later_at: string | null;
  deadline_at: string | null;
  usable_dates_ok: boolean;
  reject_code: string | null;
}

export interface RecoverHeldHistoricalWorkOut {
  worked_minutes: number;
  remaining_minutes: number | null;
  estimated_duration_minutes: number;
  ledger_retained_on_series: boolean;
  progress_entry_count: number;
}

export interface RecoverHeldC2Out {
  blocks_prevent_next_normal: boolean;
  code: "BLOCKS_PREVENT_NEXT_NORMAL" | null;
  detail: string | null;
}

export interface RecoverHeldSuccessorChoiceOut {
  status: string;
  accept_past_applied_if_authorized: boolean;
}

export interface RecoverHeldReviewOut {
  disposition_id: string;
  task_id: string;
  episode_key: string;
  expected_revision: number;
  authorize_instant: string;
  review_binding: string;
  contract_version: string;
  cadence: RecoverHeldCadenceOut;
  eligibility: RecoverHeldEligibilityOut;
  next_normal: RecoverHeldNextNormalOut;
  next_normal_effort: RecoverHeldEffortOut;
  catch_up: RecoverHeldCatchUpOut;
  historical_work: RecoverHeldHistoricalWorkOut;
  c2: RecoverHeldC2Out;
  successor_choice: RecoverHeldSuccessorChoiceOut;
  review_ok_for_authorize: boolean;
}

export interface RecoverHeldOut extends HeldDispositionOut {
  catch_up_task_id: string;
}

export function fetchHeldMisses() {
  return apiFetch<HeldDispositionOut[]>("/api/v1/schedule/held-misses");
}

export function postLeaveHeld(taskId: string, body: LeaveHeldIn) {
  return apiFetch<HeldDispositionOut>(`/api/v1/schedule/held-misses/${taskId}/leave-held`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function postReleaseHeld(taskId: string, body: ReleaseHeldIn) {
  return apiFetch<HeldDispositionOut>(`/api/v1/schedule/held-misses/${taskId}/release`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function postSkipHeld(taskId: string, body: SkipHeldIn) {
  return apiFetch<HeldDispositionOut>(`/api/v1/schedule/held-misses/${taskId}/skip`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** True read-only recovery review — server issues authorize_instant + review_binding. */
export function postRecoverHeldReview(taskId: string, body: RecoverHeldReviewIn) {
  return apiFetch<RecoverHeldReviewOut>(
    `/api/v1/schedule/held-misses/${taskId}/recover/review`,
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  );
}

/** Authorize reviewed recovery — requires review_binding; no 409 auto-retry. */
export function postRecoverHeld(taskId: string, body: RecoverHeldIn) {
  return apiFetch<RecoverHeldOut>(`/api/v1/schedule/held-misses/${taskId}/recover`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function fetchScheduleRunExplanations(
  runId: string,
  params?: { task_id?: string; limit?: number; offset?: number },
) {
  return apiFetchUrl<{
    items: ScheduleExplanationOut[];
    total: number;
    limit: number;
    offset: number;
  }>(buildUrl(`/api/v1/schedule/runs/${runId}/explanations`, params));
}

export interface ScheduleRunStaleSummary {
  stale_task_count: number;
  categories: StaleCategory[];
  total_explanations: number;
}

/** Whole-run stale aggregate. Not paginated; covers explanations past the list cap. */
export function fetchScheduleRunStaleSummary(runId: string) {
  return apiFetch<ScheduleRunStaleSummary>(
    `/api/v1/schedule/runs/${runId}/stale-summary`,
  );
}

/** Full-page navigation so session cookie rides the OAuth round-trip. */
export function googleCalendarConnectHref(): string {
  const base = API_URL.replace(/\/$/, "");
  return `${base}/api/v1/calendar/oauth/google/start`;
}

/** Full-page navigation so session cookie rides the OAuth round-trip. */
export function microsoftCalendarConnectHref(): string {
  const base = API_URL.replace(/\/$/, "");
  return `${base}/api/v1/calendar/oauth/microsoft/start`;
}

export { API_URL };
