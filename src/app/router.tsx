import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";

import { AppShell } from "@/app/shell/AppShell";
import { HomePage } from "@/features/home/HomePage";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";
import { useOrbitSession } from "@/hooks/useOrbitSession";

// Home loads eagerly (first paint); the rest are code-split per route.
const StreamDetail = lazy(() =>
  import("@/features/area/StreamDetail").then((m) => ({ default: m.StreamDetail })),
);
const ProjectDetail = lazy(() =>
  import("@/features/area/ProjectDetail").then((m) => ({ default: m.ProjectDetail })),
);
const StreamKnowledgePage = lazy(() =>
  import("@/features/area/StreamKnowledgePage").then((m) => ({ default: m.StreamKnowledgePage })),
);
const WorkPage = lazy(() => import("@/features/work/WorkPage").then((m) => ({ default: m.WorkPage })));
const PersonalPage = lazy(() =>
  import("@/features/personal/PersonalPage").then((m) => ({ default: m.PersonalPage })),
);
const GoalsPage = lazy(() => import("@/features/goals/GoalsPage").then((m) => ({ default: m.GoalsPage })));
const GoalDetail = lazy(() =>
  import("@/features/goals/GoalDetail").then((m) => ({ default: m.GoalDetail })),
);
const BacklogPage = lazy(() =>
  import("@/features/backlog/BacklogPage").then((m) => ({ default: m.BacklogPage })),
);
const CompletedPage = lazy(() =>
  import("@/features/completed/CompletedPage").then((m) => ({ default: m.CompletedPage })),
);
const PeoplePage = lazy(() => import("@/features/people/PeoplePage").then((m) => ({ default: m.PeoplePage })));
const ReviewsPage = lazy(() =>
  import("@/features/reviews/ReviewsPage").then((m) => ({ default: m.ReviewsPage })),
);
const BrainPage = lazy(() => import("@/features/brain/BrainPage").then((m) => ({ default: m.BrainPage })));
const TaskDeepLink = lazy(() => import("@/features/tasks/TaskDeepLink").then((m) => ({ default: m.TaskDeepLink })));
const WorkspacePage = lazy(() =>
  import("@/features/workspace/WorkspacePage").then((m) => ({ default: m.WorkspacePage })),
);
const WorkspaceDetail = lazy(() =>
  import("@/features/workspace/WorkspaceDetail").then((m) => ({ default: m.WorkspaceDetail })),
);

function lazyPage(node: ReactNode): ReactNode {
  return <Suspense fallback={<TaskListSkeleton count={5} />}>{node}</Suspense>;
}

function OwnerOnlyRoute({ children }: { children: ReactNode }) {
  const orbit = useOrbitSession();
  if (orbit.isLoading) return <TaskListSkeleton count={3} />;
  if (!orbit.data?.isWorkspaceOwner) return <Navigate to="/work" replace />;
  return <>{children}</>;
}

export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "work", element: lazyPage(<WorkPage />) },
      { path: "work/:streamId/knowledge", element: lazyPage(<StreamKnowledgePage />) },
      { path: "work/:streamId", element: lazyPage(<StreamDetail area="work" />) },
      { path: "work/:streamId/:projectId", element: lazyPage(<ProjectDetail area="work" />) },
      { path: "workspace", element: lazyPage(<OwnerOnlyRoute><WorkspacePage /></OwnerOnlyRoute>) },
      { path: "workspace/:proposalId", element: lazyPage(<OwnerOnlyRoute><WorkspaceDetail /></OwnerOnlyRoute>) },
      { path: "personal", element: lazyPage(<OwnerOnlyRoute><PersonalPage /></OwnerOnlyRoute>) },
      { path: "personal/:streamId", element: lazyPage(<OwnerOnlyRoute><StreamDetail area="personal" /></OwnerOnlyRoute>) },
      { path: "personal/:streamId/:projectId", element: lazyPage(<OwnerOnlyRoute><ProjectDetail area="personal" /></OwnerOnlyRoute>) },
      { path: "goals", element: lazyPage(<GoalsPage />) },
      { path: "goals/:goalId", element: lazyPage(<GoalDetail />) },
      { path: "tasks/:taskRef", element: lazyPage(<TaskDeepLink />) },
      { path: "backlog", element: lazyPage(<BacklogPage />) },
      { path: "completed", element: lazyPage(<CompletedPage />) },
      { path: "people", element: lazyPage(<PeoplePage />) },
      { path: "reviews", element: lazyPage(<OwnerOnlyRoute><ReviewsPage /></OwnerOnlyRoute>) },
      { path: "brain", element: lazyPage(<BrainPage />) },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
