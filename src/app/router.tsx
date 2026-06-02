import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";

import { AppShell } from "@/app/shell/AppShell";
import { HomePage } from "@/features/home/HomePage";
import { TaskListSkeleton } from "@/components/shared/TaskCardSkeleton";

// Home loads eagerly (first paint); the rest are code-split per route.
const WorkPage = lazy(() => import("@/features/work/WorkPage").then((m) => ({ default: m.WorkPage })));
const PersonalPage = lazy(() =>
  import("@/features/personal/PersonalPage").then((m) => ({ default: m.PersonalPage })),
);
const GoalsPage = lazy(() => import("@/features/goals/GoalsPage").then((m) => ({ default: m.GoalsPage })));
const BacklogPage = lazy(() =>
  import("@/features/backlog/BacklogPage").then((m) => ({ default: m.BacklogPage })),
);
const PeoplePage = lazy(() => import("@/features/people/PeoplePage").then((m) => ({ default: m.PeoplePage })));
const ReviewsPage = lazy(() =>
  import("@/features/reviews/ReviewsPage").then((m) => ({ default: m.ReviewsPage })),
);
const BrainPage = lazy(() => import("@/features/brain/BrainPage").then((m) => ({ default: m.BrainPage })));

function lazyPage(node: ReactNode): ReactNode {
  return <Suspense fallback={<TaskListSkeleton count={5} />}>{node}</Suspense>;
}

export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "work", element: lazyPage(<WorkPage />) },
      { path: "personal", element: lazyPage(<PersonalPage />) },
      { path: "goals", element: lazyPage(<GoalsPage />) },
      { path: "backlog", element: lazyPage(<BacklogPage />) },
      { path: "people", element: lazyPage(<PeoplePage />) },
      { path: "reviews", element: lazyPage(<ReviewsPage />) },
      { path: "brain", element: lazyPage(<BrainPage />) },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
