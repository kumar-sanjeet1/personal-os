import { create } from "zustand";

import type { TaskAction } from "@/types/domain";

type SheetView = "details" | "action-form";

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
  openAssistant: () => void;
  closeAssistant: () => void;
  /** Back-compat aliases — ＋Capture and the Brain button both open the assistant. */
  openCapture: () => void;
  openChat: () => void;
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
  openAssistant: () => set({ assistantOpen: true }),
  closeAssistant: () => set({ assistantOpen: false }),
  openCapture: () => set({ assistantOpen: true }),
  openChat: () => set({ assistantOpen: true }),
}));
