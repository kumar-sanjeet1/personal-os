/**
 * Demo mode — lets the whole app run with seeded, in-session data and NO backend.
 * Enabled with VITE_DEMO=1. Every data/*.ts module short-circuits to these functions,
 * auth is faked, and Realtime is skipped. Mutations update the in-memory stores so the
 * UI feels live within a session (nothing persists across reloads).
 */
import type { Session } from "@supabase/supabase-js";

import type {
  Goal,
  Habit,
  Note,
  Person,
  Project,
  Proposal,
  ProposalChange,
  Review,
  Stream,
  Task,
  TaskEvent,
  Exercise,
  WorkoutSession,
  WorkoutSet,
  ExercisePerformance,
} from "@/types/domain";
import type { HabitLogRow } from "@/types/database";
import type { TaskUpdate } from "@/types/database";
import type { CapturePayload, ProposalDecision, WorkoutPayload } from "@/types/forms";
import { formatDue, formatTime, formatEffort, isOverdue, isToday } from "@/lib/dateUtils";
import { DB_STATUS_TO_UI } from "@/data/mapper";
import type { TaskFilters } from "@/data/tasks";

export const DEMO = import.meta.env.VITE_DEMO === "1";

export const DEMO_SESSION = {
  user: { id: "demo-owner", email: "demo@orbit.os" },
} as unknown as Session;

// --- date helpers (runtime, browser) ----------------------------------------
function at(daysFromNow: number, hour = 17): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}
function ymd(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

let idSeq = 1000;
const nextId = () => `demo-${idSeq++}`;

// --- seed: streams / projects / goals ----------------------------------------
const streams: Stream[] = [
  { id: "s-tech", name: "Tech", color: "#0B6BCB", areaId: "a-work", areaKind: "work" },
  { id: "s-marketing", name: "Marketing", color: "#c026d3", areaId: "a-work", areaKind: "work" },
  { id: "s-business", name: "Business", color: "#059669", areaId: "a-work", areaKind: "work" },
  { id: "s-operations", name: "Operations", color: "#b45309", areaId: "a-work", areaKind: "work" },
];

const projects: Project[] = [
  { id: "p-trip", name: "Trip Mini", objective: "Ship the v1 booking flow", currentFocus: "Payments", health: "on_track", targetDate: at(30), streamId: "s-tech" },
  { id: "p-site", name: "Marketing site", objective: "Relaunch the landing page", health: "at_risk", currentFocus: "Hero + copy", targetDate: at(14), streamId: "s-marketing" },
  { id: "p-fund", name: "Fundraise", objective: "Close the seed round", health: "on_track", currentFocus: "Investor updates", targetDate: at(60), streamId: "s-business" },
  { id: "p-hiring", name: "Q3 Hiring", objective: "Two senior engineers", health: "attention", currentFocus: "Pipeline", targetDate: at(45), streamId: "s-operations" },
];

const emptyGoalRollup = { included: 0, completed: 0, blocked: 0, skipped: 0, excluded: 0, health: "empty" as const };
const goals: Goal[] = [
  { id: "g-launch", publicId: "GL-1", title: "Launch Trip Mini", area: "Work", metric: "% complete", currentValue: 65, targetValue: 100, targetDate: at(30), tags: ["product"], progress: 65, status: "active", progressMode: "metric", completedAt: null, completedByUserId: null, rollup: emptyGoalRollup, streamId: null, projectId: null },
  { id: "g-rev", publicId: "GL-2", title: "Reach ₹5L MRR", area: "Work", metric: "₹ (lakh)", currentValue: 2, targetValue: 5, targetDate: at(90), tags: ["revenue"], progress: 40, status: "active", progressMode: "metric", completedAt: null, completedByUserId: null, rollup: emptyGoalRollup, streamId: null, projectId: null },
  { id: "g-fit", publicId: "GL-3", title: "Gym 4× / week", area: "Personal", metric: "sessions", currentValue: 3, targetValue: 4, targetDate: at(7), tags: ["health"], progress: 75, status: "active", progressMode: "metric", completedAt: null, completedByUserId: null, rollup: emptyGoalRollup, streamId: null, projectId: null },
  { id: "g-read", publicId: "GL-4", title: "Read 12 books", area: "Personal", metric: "books", currentValue: 6, targetValue: 12, targetDate: at(200), tags: ["learning"], progress: 50, status: "active", progressMode: "metric", completedAt: null, completedByUserId: null, rollup: emptyGoalRollup, streamId: null, projectId: null },
];

// --- mutable stores ----------------------------------------------------------
type Seed = Partial<Task> & { id: string; title: string; status: Task["status"] };
let taskPublicSeq = 1;
function mkTask(s: Seed): Task {
  const dueAt = s.dueAt ?? null;
  return {
    id: s.id,
    publicId: s.publicId ?? `TS-${taskPublicSeq++}`,
    title: s.title,
    description: s.description ?? null,
    area: s.streamId ? "Work" : "Personal",
    stream: s.stream ?? "",
    project: s.project ?? "",
    priority: s.priority ?? "Medium",
    owner: s.owner ?? "You",
    due: formatDue(dueAt),
    time: dueAt ? formatTime(dueAt) : "",
    effort: s.effort ?? "",
    status: s.status,
    tag: s.tag,
    goal: s.goal,
    blocker: s.blocker,
    dueAt,
    streamId: s.streamId ?? null,
    projectId: s.projectId ?? null,
    goalId: s.goalId ?? null,
    goalPublicId: s.goalPublicId ?? goals.find((goal) => goal.id === s.goalId)?.publicId ?? null,
    assigneeId: s.assigneeId ?? null,
  };
}

let tasks: Task[] = [
  mkTask({ id: "t1", title: "Ship payment retry flow", description: "Add exponential backoff (cap 3) with stable idempotency keys so failed payment captures retry without double-charging.", streamId: "s-tech", stream: "Tech", projectId: "p-trip", project: "Trip Mini", priority: "High", status: "progress", dueAt: at(0, 11), effort: "2h", goal: "Launch Trip Mini", goalId: "g-launch" }),
  mkTask({ id: "t2", title: "Investor update email", streamId: "s-business", stream: "Business", projectId: "p-fund", project: "Fundraise", priority: "High", status: "todo", dueAt: at(0, 15), effort: "45m", goal: "Reach ₹5L MRR", goalId: "g-rev" }),
  mkTask({ id: "t3", title: "Gym — push day", status: "todo", priority: "Medium", dueAt: at(0, 7), effort: "1h", goal: "Gym 4× / week", goalId: "g-fit" }),
  mkTask({ id: "t4", title: "Read 30 pages", status: "todo", priority: "Low", dueAt: at(0, 21), effort: "30m", goal: "Read 12 books", goalId: "g-read" }),
  mkTask({ id: "t5", title: "Fix onboarding 500 error", description: "First login throws a 500 on the staging environment — suspect missing API keys in the staging config.", streamId: "s-tech", stream: "Tech", projectId: "p-trip", project: "Trip Mini", priority: "High", status: "blocked", dueAt: at(-1, 10), effort: "3h", blocker: "Waiting on staging API keys" }),
  mkTask({ id: "t6", title: "Call accountant about GST", streamId: "s-operations", stream: "Operations", priority: "Medium", status: "todo", dueAt: at(-2, 12), effort: "30m" }),
  mkTask({ id: "t7", title: "Plan Q3 hiring pipeline", streamId: "s-operations", stream: "Operations", projectId: "p-hiring", project: "Q3 Hiring", priority: "Medium", status: "todo", dueAt: at(1, 14), effort: "1h", owner: "Meera", assigneeId: "pe-meera" }),
  mkTask({ id: "t8", title: "Design new landing hero", streamId: "s-marketing", stream: "Marketing", projectId: "p-site", project: "Marketing site", priority: "Medium", status: "progress", dueAt: at(1, 16), effort: "4h", owner: "Rohan", assigneeId: "pe-rohan" }),
  mkTask({ id: "t9", title: "Refactor auth module", streamId: "s-tech", stream: "Tech", projectId: "p-trip", project: "Trip Mini", priority: "Low", status: "todo" }),
  mkTask({ id: "t10", title: "Research competitor pricing", streamId: "s-business", stream: "Business", priority: "Low", status: "todo" }),
  mkTask({ id: "t11", title: "Weekly review prep", status: "done", priority: "Low", dueAt: at(-1, 9), effort: "20m" }),
  mkTask({ id: "t12", title: "Renew domain", streamId: "s-operations", stream: "Operations", priority: "Low", status: "done", dueAt: at(-3, 9) }),
];

let events: TaskEvent[] = [
  { id: "e1", taskId: "t1", eventType: "created", note: null, source: "pwa_chat", createdAt: at(-2, 9) },
  { id: "e2", taskId: "t1", eventType: "note_added", note: "Retry uses exponential backoff; cap at 3 tries.", source: "pwa", createdAt: at(-1, 14) },
  { id: "e3", taskId: "t5", eventType: "blocked", note: "Need staging keys from infra.", source: "pwa", createdAt: at(-1, 10) },
  { id: "e4", taskId: "t11", eventType: "completed", note: "Prepped highlights + blockers.", source: "pwa", createdAt: at(-1, 18) },
];

let proposals: Proposal[] = [
  {
    id: "pr1",
    title: "Reschedule: Gym — push day",
    reason: "You flagged shoulder discomfort. Protecting recovery before the upper-body session.",
    changes: ["Move push day to Thursday", "Keep tomorrow as a recovery day", "Shorten Saturday session to 45m"],
    status: "pending",
  },
  {
    id: "pr2",
    title: "Defer: Refactor auth module",
    reason: "Trip Mini payments are higher priority this week; auth refactor has no deadline.",
    changes: ["Move to next sprint", "Re-evaluate after payment retry ships"],
    status: "approved",
  },
];

const habits: Habit[] = [
  { id: "h-gym", title: "Gym", category: "Fitness", targetFrequency: 4, tags: ["health"] },
  { id: "h-read", title: "Read", category: "Learning", targetFrequency: 5, tags: ["growth"] },
  { id: "h-medi", title: "Meditate", category: "Wellness", targetFrequency: 7, tags: ["calm"] },
];

const habitLogs: Record<string, HabitLogRow[]> = {
  "h-gym": [0, 2, 3, 5].map((d, i) => mkLog(`hl-g${i}`, "h-gym", ymd(d), d === 0 ? "skipped" : "done")),
  "h-read": [0, 1, 2, 4, 6].map((d, i) => mkLog(`hl-r${i}`, "h-read", ymd(d), "done")),
  "h-medi": [1, 3].map((d, i) => mkLog(`hl-m${i}`, "h-medi", ymd(d), "done")),
};

function mkLog(id: string, habitId: string, log_date: string, status: string): HabitLogRow {
  return { id, owner_id: "demo-owner", habit_id: habitId, log_date, status, reason: null, notes: null, created_at: log_date };
}

const people: Person[] = [
  { id: "pe-meera", name: "Meera Iyer", role: "Operations lead", notes: "Owns hiring + finance ops.", followUpAt: at(1), kind: "human", agentKey: null, status: "idle", capabilities: [], lastSeenAt: null },
  { id: "pe-rohan", name: "Rohan Das", role: "Product designer", notes: "Landing page + brand.", followUpAt: at(3), kind: "human", agentKey: null, status: "idle", capabilities: [], lastSeenAt: null },
  { id: "pe-aanya", name: "Aanya Sharma", role: "Senior engineer", notes: "Payments + infra.", followUpAt: null, kind: "human", agentKey: null, status: "idle", capabilities: [], lastSeenAt: null },
  { id: "pe-agent-main", name: "OpenClaw Main Agent", role: "General AI operator", notes: "Can triage tasks, write code, and report progress via MCP.", followUpAt: null, kind: "agent", agentKey: "openclaw-main", status: "idle", capabilities: ["code", "triage", "planning"], lastSeenAt: at(0) },
];

const notes: Note[] = [
  { id: "n1", kind: "learning", title: "Stripe retry semantics", content: "Idempotency keys must be stable across retries or you double-charge. Store the key with the order.", tags: ["payments"], projectId: "p-trip", createdAt: at(-3) },
  { id: "n2", kind: "progress", title: "Landing rewrite", content: "New hero converts better in tests — lead with the outcome, not the feature list.", tags: ["marketing"], projectId: "p-site", createdAt: at(-5) },
];

const reviews: Review[] = [
  { id: "rv1", kind: "daily", periodStart: ymd(0), content: { summary: "Three priorities today: payment retry, the investor email, and push day at the gym." }, approvedAt: null, createdAt: at(0, 7) },
  { id: "rv2", kind: "weekly", periodStart: ymd(6), content: { summary: "Strong week — onboarding shipped and the seed round advanced. Watch the marketing site (at risk) and the blocked onboarding fix." }, approvedAt: at(-6, 18), createdAt: at(-6, 18) },
];

// --- seed: gym / strength tracking (Phase 6B) --------------------------------
const exercises: Exercise[] = [
  { id: "ex-bench", name: "Bench Press", muscleGroup: "Chest" },
  { id: "ex-incline", name: "Incline DB Press", muscleGroup: "Chest" },
  { id: "ex-ohp", name: "Overhead Press", muscleGroup: "Shoulders" },
  { id: "ex-squat", name: "Squat", muscleGroup: "Legs" },
  { id: "ex-deadlift", name: "Deadlift", muscleGroup: "Back" },
  { id: "ex-row", name: "Barbell Row", muscleGroup: "Back" },
];
const exerciseById = new Map(exercises.map((e) => [e.id, e]));

let setSeq = 0;
function mkSets(exId: string, weightKg: number, reps: number[]): WorkoutSet[] {
  const ex = exerciseById.get(exId);
  return reps.map((r, i) => ({
    id: `ws-${setSeq++}`,
    exerciseId: exId,
    exerciseName: ex?.name ?? "",
    muscleGroup: ex?.muscleGroup ?? null,
    setIndex: i + 1,
    weightKg,
    reps: r,
    rpe: null,
  }));
}

// Bench/incline/OHP trend up (progression visible); squat/deadlift held last time.
let workoutSessions: WorkoutSession[] = [
  {
    id: "wo-1", date: ymd(21), category: "Push", notes: null,
    sets: [...mkSets("ex-bench", 30, [8, 8, 7]), ...mkSets("ex-incline", 16, [10, 10, 9]), ...mkSets("ex-ohp", 30, [8, 7, 6])],
  },
  {
    id: "wo-2", date: ymd(18), category: "Legs", notes: null,
    sets: [...mkSets("ex-squat", 60, [8, 8, 7]), ...mkSets("ex-deadlift", 90, [5, 5, 5]), ...mkSets("ex-row", 50, [8, 8, 7])],
  },
  {
    id: "wo-3", date: ymd(14), category: "Push", notes: null,
    sets: [...mkSets("ex-bench", 32.5, [8, 8, 8]), ...mkSets("ex-incline", 18, [10, 9, 8]), ...mkSets("ex-ohp", 30, [8, 8, 7])],
  },
  {
    id: "wo-4", date: ymd(11), category: "Legs", notes: null,
    sets: [...mkSets("ex-squat", 65, [8, 8, 8]), ...mkSets("ex-deadlift", 100, [5, 5, 5]), ...mkSets("ex-row", 52.5, [8, 8, 8])],
  },
  {
    id: "wo-5", date: ymd(7), category: "Push", notes: "Felt strong on bench.",
    sets: [...mkSets("ex-bench", 35, [8, 8, 8]), ...mkSets("ex-incline", 20, [10, 9, 8]), ...mkSets("ex-ohp", 32.5, [8, 7, 6])],
  },
  {
    id: "wo-6", date: ymd(4), category: "Legs", notes: null,
    sets: [...mkSets("ex-squat", 70, [8, 8, 7]), ...mkSets("ex-deadlift", 110, [5, 5, 5]), ...mkSets("ex-row", 55, [8, 8, 8])],
  },
];

/** Roll demo sessions up into one ExercisePerformance per exercise (mirrors buildPerformances). */
function buildDemoPerformances(): ExercisePerformance[] {
  const byEx = new Map<
    string,
    { name: string; mg: string | null; sessions: { date: string; sets: WorkoutSet[] }[] }
  >();
  for (const sess of workoutSessions) {
    const perEx = new Map<string, WorkoutSet[]>();
    for (const st of sess.sets) {
      const bucket = perEx.get(st.exerciseId) ?? [];
      bucket.push(st);
      perEx.set(st.exerciseId, bucket);
    }
    for (const [exId, sts] of perEx) {
      const e =
        byEx.get(exId) ??
        byEx.set(exId, { name: sts[0].exerciseName, mg: sts[0].muscleGroup, sessions: [] }).get(exId)!;
      e.sessions.push({ date: sess.date, sets: sts });
    }
  }
  const out: ExercisePerformance[] = [];
  for (const [exerciseId, e] of byEx) {
    const sessions = e.sessions.slice().sort((a, b) => a.date.localeCompare(b.date));
    const last = sessions[sessions.length - 1];
    out.push({
      exerciseId,
      exerciseName: e.name,
      muscleGroup: e.mg,
      lastDate: last?.date ?? null,
      lastSets: (last?.sets ?? [])
        .slice()
        .sort((a, b) => a.setIndex - b.setIndex)
        .map((s) => ({ weightKg: s.weightKg, reps: s.reps })),
      history: sessions.map((s) => Math.max(0, ...s.sets.map((x) => x.weightKg))),
    });
  }
  return out.sort((a, b) => (b.lastDate ?? "").localeCompare(a.lastDate ?? ""));
}

function delay<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), 120));
}

// --- demo data functions (mirror data/*.ts signatures) -----------------------
export function demoFetchTasks(filters: TaskFilters = {}): Promise<Task[]> {
  let list = tasks.slice();
  if (filters.status?.length) list = list.filter((t) => filters.status!.includes(t.status));
  if (filters.projectId) list = list.filter((t) => t.projectId === filters.projectId);
  if (filters.streamId) list = list.filter((t) => t.streamId === filters.streamId);
  if (filters.goalId) list = list.filter((t) => t.goalId === filters.goalId);
  if (filters.area) list = list.filter((t) => t.area === filters.area);
  if (filters.assignedToOthers) list = list.filter((t) => !!t.assigneeId);
  if (filters.backlog) list = list.filter((t) => !t.dueAt && t.status !== "done");
  if (filters.dueToday) list = list.filter((t) => isToday(t.dueAt));
  if (filters.overdue) list = list.filter((t) => isOverdue(t.dueAt) && t.status !== "done");
  return delay(list);
}

export function demoFetchTaskById(id: string): Promise<Task | null> {
  return delay(tasks.find((t) => t.id === id) ?? null);
}

export function demoFetchTaskEvents(taskId: string): Promise<TaskEvent[]> {
  return delay(events.filter((e) => e.taskId === taskId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
}

export function demoMutateTask(id: string, changes: TaskUpdate, eventType: string, note?: string): Promise<Task> {
  const idx = tasks.findIndex((t) => t.id === id);
  if (idx === -1) return Promise.reject(new Error("Task not found"));
  const updated = { ...tasks[idx] };
  if (changes.status) updated.status = DB_STATUS_TO_UI[changes.status];
  tasks[idx] = updated;
  events = [
    { id: nextId(), taskId: id, eventType, note: note ?? null, source: "pwa", createdAt: new Date().toISOString() },
    ...events,
  ];
  return delay(updated);
}

export function demoAddTaskNote(id: string, note: string): Promise<void> {
  events = [
    { id: nextId(), taskId: id, eventType: "note_added", note, source: "pwa", createdAt: new Date().toISOString() },
    ...events,
  ];
  return delay(undefined);
}

export function demoCreateTask(payload: CapturePayload): Promise<Task> {
  const dueAt =
    payload.dueAt ?? (payload.due === "backlog" ? null : payload.due === "tomorrow" ? at(1) : at(0));
  const stream = payload.area === "Work" ? streams.find((s) => s.id === payload.streamId) : undefined;
  const project = payload.projectId ? projects.find((p) => p.id === payload.projectId) : undefined;
  const goal = payload.goalId ? goals.find((g) => g.id === payload.goalId) : undefined;
  const task = mkTask({
    id: nextId(),
    title: payload.title.trim(),
    description: payload.description ?? null,
    status: "todo",
    priority: payload.priority ?? "Medium",
    dueAt,
    streamId: stream?.id ?? null,
    stream: stream?.name ?? "",
    projectId: project?.id ?? null,
    project: project?.name ?? "",
    goalId: goal?.id ?? null,
    goalPublicId: goal?.publicId ?? null,
    goal: goal?.title,
    effort: payload.effortMinutes ? formatEffort(payload.effortMinutes) : "",
  });
  tasks = [task, ...tasks];
  events = [
    { id: nextId(), taskId: task.id, eventType: "created", note: null, source: "pwa_chat", createdAt: new Date().toISOString() },
    ...events,
  ];
  return delay(task);
}

export const demoFetchGoals = (): Promise<Goal[]> => delay(goals.slice());
export const demoFetchStreams = (): Promise<Stream[]> => delay(streams.slice());
export const demoFetchProjects = (streamId?: string): Promise<Project[]> =>
  delay(streamId ? projects.filter((p) => p.streamId === streamId) : projects.slice());
export const demoFetchHabits = (): Promise<Habit[]> => delay(habits.slice());
export const demoFetchHabitLogs = (habitId: string): Promise<HabitLogRow[]> =>
  delay((habitLogs[habitId] ?? []).slice());
export function demoLogHabit(habitId: string, status: string, note?: string): Promise<void> {
  const today = ymd(0);
  const list = habitLogs[habitId] ?? (habitLogs[habitId] = []);
  const existing = list.find((l) => l.log_date === today);
  if (existing) {
    existing.status = status;
    existing.notes = note ?? null;
  } else {
    list.unshift(mkLog(nextId(), habitId, today, status));
  }
  return delay(undefined);
}
export const demoFetchPeople = (): Promise<Person[]> => delay(people.slice());
export const demoFetchNotes = (projectId?: string): Promise<Note[]> =>
  delay(projectId ? notes.filter((n) => n.projectId === projectId) : notes.slice());
export function demoFetchReviews(opts: { kind?: "daily" | "weekly"; limit?: number } = {}): Promise<Review[]> {
  let list = reviews.slice().sort((a, b) => b.periodStart.localeCompare(a.periodStart));
  if (opts.kind) list = list.filter((r) => r.kind === opts.kind);
  if (opts.limit) list = list.slice(0, opts.limit);
  return delay(list);
}
export function demoFetchProposals(opts: { status?: "pending" | "approved" | "rejected"; limit?: number } = {}): Promise<Proposal[]> {
  let list = proposals.slice();
  if (opts.status) list = list.filter((p) => p.status === opts.status);
  if (opts.limit) list = list.slice(0, opts.limit);
  return delay(list);
}
export function demoCreateProposal(input: { title: string; reason: string; changes?: ProposalChange[] }): Promise<Proposal> {
  const proposal: Proposal = { id: nextId(), title: input.title, reason: input.reason, changes: input.changes ?? [], status: "pending" };
  proposals = [proposal, ...proposals];
  return delay(proposal);
}
export function demoDecideProposal(id: string, decision: ProposalDecision): Promise<Proposal> {
  const idx = proposals.findIndex((p) => p.id === id);
  if (idx === -1) return Promise.reject(new Error("Proposal not found"));
  proposals[idx] = { ...proposals[idx], status: decision };
  return delay(proposals[idx]);
}

// --- gym (Phase 6B) ----------------------------------------------------------
export const demoFetchExercises = (): Promise<Exercise[]> => delay(exercises.slice());

export function demoFetchRecentSessions(limit = 8): Promise<WorkoutSession[]> {
  const list = workoutSessions.slice().sort((a, b) => b.date.localeCompare(a.date));
  return delay(list.slice(0, limit));
}

export const demoFetchExercisePerformances = (): Promise<ExercisePerformance[]> =>
  delay(buildDemoPerformances());

export function demoLogWorkout(payload: WorkoutPayload): Promise<WorkoutSession> {
  const entries = payload.entries.filter((e) => e.exerciseName.trim() && e.sets.length > 0);
  const sessionId = nextId();
  const sets: WorkoutSet[] = [];
  for (const entry of entries) {
    const name = entry.exerciseName.trim();
    let ex = exercises.find((e) => e.name.toLowerCase() === name.toLowerCase());
    if (!ex) {
      ex = { id: nextId(), name, muscleGroup: entry.muscleGroup ?? null };
      exercises.push(ex);
      exerciseById.set(ex.id, ex);
    }
    entry.sets.forEach((s, i) => {
      sets.push({
        id: nextId(),
        exerciseId: ex!.id,
        exerciseName: ex!.name,
        muscleGroup: ex!.muscleGroup,
        setIndex: i + 1,
        weightKg: s.weightKg,
        reps: s.reps,
        rpe: s.rpe ?? null,
      });
    });
  }
  const session: WorkoutSession = {
    id: sessionId,
    date: payload.date ?? ymd(0),
    category: payload.category ?? null,
    notes: payload.notes ?? null,
    sets,
  };
  workoutSessions = [session, ...workoutSessions];
  return delay(session);
}
