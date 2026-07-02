import { create } from "zustand";

import type { TaskAction } from "@/types/domain";

type SheetView = "details" | "action-form";

export type AssistantReference = {
  kind: "stream" | "project" | "task" | "goal" | "person";
  id: string;
  name: string;
  agentKey?: string | null;
  area?: "work" | "personal";
  streamId?: string | null;
  projectId?: string | null;
};

type UiState = {
  // Task detail bottom sheet
  selectedTaskId: string | null;
  sheetView: SheetView;
  activeAction: TaskAction | null;
  actionNote: string;
  openTask: (id: string) => void;
  closeSheet: () => void;
  beginAction: (action: TaskAction) => void;
  backToDetails: () => void;
  setActionNote: (note: string) => void;

  // Unified AI assistant (capture + Brain chat are one surface — Phase 6D)
  assistantOpen: boolean;
  assistantReference: AssistantReference | null;
  openAssistant: (reference?: AssistantReference | null) => void;
  closeAssistant: () => void;
  /** Back-compat aliases — ＋Capture and the Brain button both open the assistant. */
  openCapture: () => void;
  openChat: (reference?: AssistantReference | null) => void;
  clearAssistantReference: () => void;
};

export const useUiStore = create<UiState>((set) => ({
  selectedTaskId: null,
  sheetView: "details",
  activeAction: null,
  actionNote: "",
  openTask: (id) =>
    set({ selectedTaskId: id, sheetView: "details", activeAction: null, actionNote: "" }),
  closeSheet: () =>
    set({ selectedTaskId: null, sheetView: "details", activeAction: null, actionNote: "" }),
  beginAction: (action) => set({ sheetView: "action-form", activeAction: action, actionNote: "" }),
  backToDetails: () => set({ sheetView: "details", activeAction: null }),
  setActionNote: (note) => set({ actionNote: note }),

  assistantOpen: false,
  assistantReference: null,
  openAssistant: (reference = null) => set({ assistantOpen: true, assistantReference: reference }),
  closeAssistant: () => set({ assistantOpen: false }),
  openCapture: () => set({ assistantOpen: true, assistantReference: null }),
  openChat: (reference = null) => set({ assistantOpen: true, assistantReference: reference }),
  clearAssistantReference: () => set({ assistantReference: null }),
}));
