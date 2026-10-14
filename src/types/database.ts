/**
 * Supabase schema types — hand-authored to mirror `supabase/schema.sql`.
 *
 * REPLACE with the canonical generated file once the project exists:
 *   npm run db:types        (runs `supabase gen types typescript ...`)
 *
 * Only `src/data/mapper.ts` should import the Row/Insert/Update shapes from here.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type TaskStatusDB = "todo" | "in_progress" | "review" | "done" | "blocked" | "skipped";
export type SourceChannel = "pwa" | "pwa_chat" | "mcp" | "external_api" | "import" | "system";
export type ProposalStatusDB = "pending" | "approved" | "rejected";
export type WorkspaceProposalStatusDB = "needs_review" | "discussing" | "approved" | "rejected" | "converted";

export interface Database {
  public: {
    Tables: {
      areas: {
        Row: { id: string; owner_id: string; name: string; kind: string; created_at: string };
        Insert: { id?: string; owner_id: string; name: string; kind: string; created_at?: string };
        Update: { id?: string; owner_id?: string; name?: string; kind?: string; created_at?: string };
        Relationships: [];
      };
      profiles: {
        Row: { id: string; email: string | null; display_name: string; role: string; active: boolean; created_at: string; updated_at: string };
        Insert: { id: string; email?: string | null; display_name: string; role?: string; active?: boolean; created_at?: string; updated_at?: string };
        Update: { id?: string; email?: string | null; display_name?: string; role?: string; active?: boolean; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      team_members: {
        Row: { id: string; owner_id: string; user_id: string; role: string; can_write: boolean; active: boolean; task_scope: "assigned" | "all"; can_finalize_tasks: boolean; created_at: string };
        Insert: { id?: string; owner_id: string; user_id: string; role?: string; can_write?: boolean; active?: boolean; task_scope?: "assigned" | "all"; can_finalize_tasks?: boolean; created_at?: string };
        Update: { id?: string; owner_id?: string; user_id?: string; role?: string; can_write?: boolean; active?: boolean; task_scope?: "assigned" | "all"; can_finalize_tasks?: boolean; created_at?: string };
        Relationships: [];
      };
      chat_threads: {
        Row: { id: string; user_id: string; owner_id: string | null; title: string | null; scope: string; reference_kind: string | null; reference_id: string | null; visibility: string; created_at: string; updated_at: string };
        Insert: { id?: string; user_id: string; owner_id?: string | null; title?: string | null; scope?: string; reference_kind?: string | null; reference_id?: string | null; visibility?: string; created_at?: string; updated_at?: string };
        Update: { id?: string; user_id?: string; owner_id?: string | null; title?: string | null; scope?: string; reference_kind?: string | null; reference_id?: string | null; visibility?: string; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      chat_messages: {
        Row: { id: string; thread_id: string; user_id: string; role: string; content: string; metadata: Json; created_at: string };
        Insert: { id?: string; thread_id: string; user_id: string; role: string; content: string; metadata?: Json; created_at?: string };
        Update: { id?: string; thread_id?: string; user_id?: string; role?: string; content?: string; metadata?: Json; created_at?: string };
        Relationships: [];
      };
      streams: {
        Row: { id: string; owner_id: string; area_id: string; name: string; color: string | null; created_at: string };
        Insert: { id?: string; owner_id: string; area_id: string; name: string; color?: string | null; created_at?: string };
        Update: { id?: string; owner_id?: string; area_id?: string; name?: string; color?: string | null; created_at?: string };
        Relationships: [];
      };
      people: {
        Row: { id: string; owner_id: string; name: string; role: string | null; notes: string | null; follow_up_at: string | null; kind: "human" | "agent"; agent_key: string | null; status: "idle" | "working" | "blocked" | "offline"; capabilities: string[]; last_seen_at: string | null; created_at: string };
        Insert: { id?: string; owner_id: string; name: string; role?: string | null; notes?: string | null; follow_up_at?: string | null; kind?: "human" | "agent"; agent_key?: string | null; status?: "idle" | "working" | "blocked" | "offline"; capabilities?: string[]; last_seen_at?: string | null; created_at?: string };
        Update: { id?: string; owner_id?: string; name?: string; role?: string | null; notes?: string | null; follow_up_at?: string | null; kind?: "human" | "agent"; agent_key?: string | null; status?: "idle" | "working" | "blocked" | "offline"; capabilities?: string[]; last_seen_at?: string | null; created_at?: string };
        Relationships: [];
      };
      projects: {
        Row: { id: string; owner_id: string; stream_id: string; name: string; objective: string | null; current_focus: string | null; health: string; target_date: string | null; summary: string | null; embedding: string | null; created_at: string; updated_at: string };
        Insert: { id?: string; owner_id: string; stream_id: string; name: string; objective?: string | null; current_focus?: string | null; health?: string; target_date?: string | null; summary?: string | null; embedding?: string | null; created_at?: string; updated_at?: string };
        Update: { id?: string; owner_id?: string; stream_id?: string; name?: string; objective?: string | null; current_focus?: string | null; health?: string; target_date?: string | null; summary?: string | null; embedding?: string | null; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      goals: {
        Row: { id: string; public_id: string; owner_id: string; area_id: string; title: string; metric: string | null; current_value: number; target_value: number | null; target_date: string | null; tags: string[]; stream_id: string | null; project_id: string | null; status: "active" | "completed"; progress_mode: "metric" | "task"; completed_at: string | null; completed_by_user_id: string | null; created_at: string; updated_at: string };
        Insert: { id?: string; public_id?: string; owner_id: string; area_id: string; title: string; metric?: string | null; current_value?: number; target_value?: number | null; target_date?: string | null; tags?: string[]; stream_id?: string | null; project_id?: string | null; status?: "active" | "completed"; progress_mode?: "metric" | "task"; completed_at?: string | null; completed_by_user_id?: string | null; created_at?: string; updated_at?: string };
        Update: { id?: string; owner_id?: string; area_id?: string; title?: string; metric?: string | null; current_value?: number; target_value?: number | null; target_date?: string | null; tags?: string[]; stream_id?: string | null; project_id?: string | null; status?: "active" | "completed"; progress_mode?: "metric" | "task"; completed_at?: string | null; completed_by_user_id?: string | null; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      goal_events: {
        Row: { id: string; owner_id: string; goal_id: string; entity_public_id: string | null; event_type: string; note: string | null; before_value: Json | null; after_value: Json | null; actor_user_id: string | null; actor_agent_key: string | null; actor_name: string | null; actor_role: string | null; actor_source: SourceChannel | null; source: SourceChannel; created_at: string };
        Insert: { id?: string; owner_id: string; goal_id: string; entity_public_id?: string | null; event_type: string; note?: string | null; before_value?: Json | null; after_value?: Json | null; actor_user_id?: string | null; actor_agent_key?: string | null; actor_name?: string | null; actor_role?: string | null; actor_source?: SourceChannel | null; source?: SourceChannel; created_at?: string };
        Update: { id?: string; owner_id?: string; goal_id?: string; entity_public_id?: string | null; event_type?: string; note?: string | null; before_value?: Json | null; after_value?: Json | null; actor_user_id?: string | null; actor_agent_key?: string | null; actor_name?: string | null; actor_role?: string | null; actor_source?: SourceChannel | null; source?: SourceChannel; created_at?: string };
        Relationships: [];
      };
      workspace_entity_counters: {
        Row: { owner_id: string; entity_type: "task" | "goal"; last_value: number; updated_at: string };
        Insert: { owner_id: string; entity_type: "task" | "goal"; last_value?: number; updated_at?: string };
        Update: { owner_id?: string; entity_type?: "task" | "goal"; last_value?: number; updated_at?: string };
        Relationships: [];
      };
      milestones: {
        Row: { id: string; owner_id: string; project_id: string | null; goal_id: string | null; title: string; status: TaskStatusDB; target_date: string | null; created_at: string; updated_at: string };
        Insert: { id?: string; owner_id: string; project_id?: string | null; goal_id?: string | null; title: string; status?: TaskStatusDB; target_date?: string | null; created_at?: string; updated_at?: string };
        Update: { id?: string; owner_id?: string; project_id?: string | null; goal_id?: string | null; title?: string; status?: TaskStatusDB; target_date?: string | null; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      tasks: {
        Row: { id: string; public_id: string; owner_id: string; project_id: string | null; stream_id: string | null; goal_id: string | null; assignee_id: string | null; title: string; description: string | null; status: TaskStatusDB; priority: string; due_at: string | null; effort_minutes: number | null; recurrence: Json | null; flexibility: string; tags: string[]; embedding: string | null; contributes_to_goal: boolean; review_requested_action: string | null; review_note: string | null; review_requested_at: string | null; reviewed_at: string | null; reviewed_by_user_id: string | null; completed_by_person_id: string | null; completed_by_agent_key: string | null; created_at: string; updated_at: string };
        Insert: { id?: string; public_id?: string; owner_id: string; project_id?: string | null; stream_id?: string | null; goal_id?: string | null; assignee_id?: string | null; title: string; description?: string | null; status?: TaskStatusDB; priority?: string; due_at?: string | null; effort_minutes?: number | null; recurrence?: Json | null; flexibility?: string; tags?: string[]; embedding?: string | null; contributes_to_goal?: boolean; review_requested_action?: string | null; review_note?: string | null; review_requested_at?: string | null; reviewed_at?: string | null; reviewed_by_user_id?: string | null; completed_by_person_id?: string | null; completed_by_agent_key?: string | null; created_at?: string; updated_at?: string };
        Update: { id?: string; owner_id?: string; project_id?: string | null; stream_id?: string | null; goal_id?: string | null; assignee_id?: string | null; title?: string; description?: string | null; status?: TaskStatusDB; priority?: string; due_at?: string | null; effort_minutes?: number | null; recurrence?: Json | null; flexibility?: string; tags?: string[]; embedding?: string | null; contributes_to_goal?: boolean; review_requested_action?: string | null; review_note?: string | null; review_requested_at?: string | null; reviewed_at?: string | null; reviewed_by_user_id?: string | null; completed_by_person_id?: string | null; completed_by_agent_key?: string | null; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      habits: {
        Row: { id: string; owner_id: string; area_id: string; title: string; category: string | null; target_frequency: number; recurrence: Json; tags: string[]; created_at: string };
        Insert: { id?: string; owner_id: string; area_id: string; title: string; category?: string | null; target_frequency?: number; recurrence?: Json; tags?: string[]; created_at?: string };
        Update: { id?: string; owner_id?: string; area_id?: string; title?: string; category?: string | null; target_frequency?: number; recurrence?: Json; tags?: string[]; created_at?: string };
        Relationships: [];
      };
      habit_logs: {
        Row: { id: string; owner_id: string; habit_id: string; log_date: string; status: string; reason: string | null; notes: string | null; created_at: string };
        Insert: { id?: string; owner_id: string; habit_id: string; log_date: string; status: string; reason?: string | null; notes?: string | null; created_at?: string };
        Update: { id?: string; owner_id?: string; habit_id?: string; log_date?: string; status?: string; reason?: string | null; notes?: string | null; created_at?: string };
        Relationships: [];
      };
      notes: {
        Row: { id: string; owner_id: string; project_id: string | null; kind: string; title: string | null; content: string; tags: string[]; embedding: string | null; created_at: string };
        Insert: { id?: string; owner_id: string; project_id?: string | null; kind?: string; title?: string | null; content: string; tags?: string[]; embedding?: string | null; created_at?: string };
        Update: { id?: string; owner_id?: string; project_id?: string | null; kind?: string; title?: string | null; content?: string; tags?: string[]; embedding?: string | null; created_at?: string };
        Relationships: [];
      };
      decisions: {
        Row: { id: string; owner_id: string; project_id: string | null; decision: string; rationale: string | null; reconsider_at: string | null; embedding: string | null; created_at: string };
        Insert: { id?: string; owner_id: string; project_id?: string | null; decision: string; rationale?: string | null; reconsider_at?: string | null; embedding?: string | null; created_at?: string };
        Update: { id?: string; owner_id?: string; project_id?: string | null; decision?: string; rationale?: string | null; reconsider_at?: string | null; embedding?: string | null; created_at?: string };
        Relationships: [];
      };
      task_events: {
        Row: { id: string; owner_id: string; task_id: string; entity_public_id: string | null; event_type: string; note: string | null; before_value: Json | null; after_value: Json | null; source: SourceChannel; actor_user_id: string | null; actor_agent_key: string | null; actor_name: string | null; actor_role: string | null; actor_source: SourceChannel | null; created_at: string };
        Insert: { id?: string; owner_id: string; task_id: string; entity_public_id?: string | null; event_type: string; note?: string | null; before_value?: Json | null; after_value?: Json | null; source?: SourceChannel; actor_user_id?: string | null; actor_agent_key?: string | null; actor_name?: string | null; actor_role?: string | null; actor_source?: SourceChannel | null; created_at?: string };
        Update: { id?: string; owner_id?: string; task_id?: string; entity_public_id?: string | null; event_type?: string; note?: string | null; before_value?: Json | null; after_value?: Json | null; source?: SourceChannel; actor_user_id?: string | null; actor_agent_key?: string | null; actor_name?: string | null; actor_role?: string | null; actor_source?: SourceChannel | null; created_at?: string };
        Relationships: [];
      };
      reviews: {
        Row: { id: string; owner_id: string; kind: string; period_start: string; content: Json; approved_at: string | null; created_at: string };
        Insert: { id?: string; owner_id: string; kind: string; period_start: string; content?: Json; approved_at?: string | null; created_at?: string };
        Update: { id?: string; owner_id?: string; kind?: string; period_start?: string; content?: Json; approved_at?: string | null; created_at?: string };
        Relationships: [];
      };
      brain_proposals: {
        Row: { id: string; owner_id: string; title: string; reason: string; changes: Json; status: ProposalStatusDB; source: SourceChannel; decided_at: string | null; created_at: string };
        Insert: { id?: string; owner_id: string; title: string; reason: string; changes?: Json; status?: ProposalStatusDB; source?: SourceChannel; decided_at?: string | null; created_at?: string };
        Update: { id?: string; owner_id?: string; title?: string; reason?: string; changes?: Json; status?: ProposalStatusDB; source?: SourceChannel; decided_at?: string | null; created_at?: string };
        Relationships: [];
      };
      workspace_proposals: {
        Row: { id: string; owner_id: string; title: string; summary: string; status: WorkspaceProposalStatusDB; priority: string; source_agent_key: string | null; source_channel: SourceChannel; area: string; stream_id: string | null; project_id: string | null; client_name: string | null; product_name: string | null; impact: string | null; evidence: Json; risks: Json; plan_md: string | null; expected_outcome: string | null; metadata: Json; approved_at: string | null; rejected_at: string | null; converted_at: string | null; created_at: string; updated_at: string };
        Insert: { id?: string; owner_id: string; title: string; summary?: string; status?: WorkspaceProposalStatusDB; priority?: string; source_agent_key?: string | null; source_channel?: SourceChannel; area?: string; stream_id?: string | null; project_id?: string | null; client_name?: string | null; product_name?: string | null; impact?: string | null; evidence?: Json; risks?: Json; plan_md?: string | null; expected_outcome?: string | null; metadata?: Json; approved_at?: string | null; rejected_at?: string | null; converted_at?: string | null; created_at?: string; updated_at?: string };
        Update: { id?: string; owner_id?: string; title?: string; summary?: string; status?: WorkspaceProposalStatusDB; priority?: string; source_agent_key?: string | null; source_channel?: SourceChannel; area?: string; stream_id?: string | null; project_id?: string | null; client_name?: string | null; product_name?: string | null; impact?: string | null; evidence?: Json; risks?: Json; plan_md?: string | null; expected_outcome?: string | null; metadata?: Json; approved_at?: string | null; rejected_at?: string | null; converted_at?: string | null; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      workspace_proposal_items: {
        Row: { id: string; owner_id: string; proposal_id: string; title: string; description: string | null; priority: string; effort_minutes: number | null; suggested_assignee_id: string | null; suggested_agent_key: string | null; stream_id: string | null; project_id: string | null; goal_id: string | null; tags: string[]; sort_order: number; approved_at: string | null; converted_task_id: string | null; created_at: string; updated_at: string };
        Insert: { id?: string; owner_id: string; proposal_id: string; title: string; description?: string | null; priority?: string; effort_minutes?: number | null; suggested_assignee_id?: string | null; suggested_agent_key?: string | null; stream_id?: string | null; project_id?: string | null; goal_id?: string | null; tags?: string[]; sort_order?: number; approved_at?: string | null; converted_task_id?: string | null; created_at?: string; updated_at?: string };
        Update: { id?: string; owner_id?: string; proposal_id?: string; title?: string; description?: string | null; priority?: string; effort_minutes?: number | null; suggested_assignee_id?: string | null; suggested_agent_key?: string | null; stream_id?: string | null; project_id?: string | null; goal_id?: string | null; tags?: string[]; sort_order?: number; approved_at?: string | null; converted_task_id?: string | null; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      workspace_comments: {
        Row: { id: string; owner_id: string; proposal_id: string; author_user_id: string | null; author_agent_key: string | null; author_name: string | null; author_role: string | null; body: string; source: SourceChannel; created_at: string };
        Insert: { id?: string; owner_id: string; proposal_id: string; author_user_id?: string | null; author_agent_key?: string | null; author_name?: string | null; author_role?: string | null; body: string; source?: SourceChannel; created_at?: string };
        Update: { id?: string; owner_id?: string; proposal_id?: string; author_user_id?: string | null; author_agent_key?: string | null; author_name?: string | null; author_role?: string | null; body?: string; source?: SourceChannel; created_at?: string };
        Relationships: [];
      };
      workspace_events: {
        Row: { id: string; owner_id: string; proposal_id: string; event_type: string; note: string | null; before_value: Json | null; after_value: Json | null; source: SourceChannel; actor_user_id: string | null; actor_agent_key: string | null; actor_name: string | null; actor_role: string | null; actor_source: SourceChannel | null; created_at: string };
        Insert: { id?: string; owner_id: string; proposal_id: string; event_type: string; note?: string | null; before_value?: Json | null; after_value?: Json | null; source?: SourceChannel; actor_user_id?: string | null; actor_agent_key?: string | null; actor_name?: string | null; actor_role?: string | null; actor_source?: SourceChannel | null; created_at?: string };
        Update: { id?: string; owner_id?: string; proposal_id?: string; event_type?: string; note?: string | null; before_value?: Json | null; after_value?: Json | null; source?: SourceChannel; actor_user_id?: string | null; actor_agent_key?: string | null; actor_name?: string | null; actor_role?: string | null; actor_source?: SourceChannel | null; created_at?: string };
        Relationships: [];
      };
      stream_knowledge: {
        Row: { id: string; owner_id: string; stream_id: string; title: string; summary: string; body_md: string; version: number; source: SourceChannel; created_by_user_id: string | null; updated_by_user_id: string | null; updated_by_agent_key: string | null; created_at: string; updated_at: string };
        Insert: { id?: string; owner_id: string; stream_id: string; title?: string; summary?: string; body_md?: string; version?: number; source?: SourceChannel; created_by_user_id?: string | null; updated_by_user_id?: string | null; updated_by_agent_key?: string | null; created_at?: string; updated_at?: string };
        Update: { id?: string; owner_id?: string; stream_id?: string; title?: string; summary?: string; body_md?: string; version?: number; source?: SourceChannel; created_by_user_id?: string | null; updated_by_user_id?: string | null; updated_by_agent_key?: string | null; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      stream_knowledge_update_proposals: {
        Row: { id: string; owner_id: string; stream_id: string; knowledge_id: string | null; status: "pending" | "approved" | "rejected"; patch_md: string; reason: string; source: SourceChannel; source_task_id: string | null; source_proposal_id: string | null; author_user_id: string | null; author_agent_key: string | null; author_name: string | null; author_role: string | null; decided_by_user_id: string | null; decided_at: string | null; created_at: string; updated_at: string };
        Insert: { id?: string; owner_id: string; stream_id: string; knowledge_id?: string | null; status?: "pending" | "approved" | "rejected"; patch_md: string; reason: string; source?: SourceChannel; source_task_id?: string | null; source_proposal_id?: string | null; author_user_id?: string | null; author_agent_key?: string | null; author_name?: string | null; author_role?: string | null; decided_by_user_id?: string | null; decided_at?: string | null; created_at?: string; updated_at?: string };
        Update: { id?: string; owner_id?: string; stream_id?: string; knowledge_id?: string | null; status?: "pending" | "approved" | "rejected"; patch_md?: string; reason?: string; source?: SourceChannel; source_task_id?: string | null; source_proposal_id?: string | null; author_user_id?: string | null; author_agent_key?: string | null; author_name?: string | null; author_role?: string | null; decided_by_user_id?: string | null; decided_at?: string | null; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      stream_knowledge_events: {
        Row: { id: string; owner_id: string; stream_id: string; knowledge_id: string | null; update_proposal_id: string | null; event_type: string; note: string | null; patch_md: string | null; before_version: number | null; after_version: number | null; source: SourceChannel; source_task_id: string | null; source_proposal_id: string | null; author_user_id: string | null; author_agent_key: string | null; author_name: string | null; author_role: string | null; created_at: string };
        Insert: { id?: string; owner_id: string; stream_id: string; knowledge_id?: string | null; update_proposal_id?: string | null; event_type: string; note?: string | null; patch_md?: string | null; before_version?: number | null; after_version?: number | null; source?: SourceChannel; source_task_id?: string | null; source_proposal_id?: string | null; author_user_id?: string | null; author_agent_key?: string | null; author_name?: string | null; author_role?: string | null; created_at?: string };
        Update: { id?: string; owner_id?: string; stream_id?: string; knowledge_id?: string | null; update_proposal_id?: string | null; event_type?: string; note?: string | null; patch_md?: string | null; before_version?: number | null; after_version?: number | null; source?: SourceChannel; source_task_id?: string | null; source_proposal_id?: string | null; author_user_id?: string | null; author_agent_key?: string | null; author_name?: string | null; author_role?: string | null; created_at?: string };
        Relationships: [];
      };
      coach_notifications: {
        Row: { id: string; owner_id: string; kind: string; title: string; body: string | null; severity: string; status: string; area: string | null; entity_type: string | null; entity_id: string | null; action_url: string | null; fingerprint: string; metadata: Json; due_at: string | null; expires_at: string | null; created_at: string; updated_at: string };
        Insert: { id?: string; owner_id: string; kind: string; title: string; body?: string | null; severity?: string; status?: string; area?: string | null; entity_type?: string | null; entity_id?: string | null; action_url?: string | null; fingerprint: string; metadata?: Json; due_at?: string | null; expires_at?: string | null; created_at?: string; updated_at?: string };
        Update: { id?: string; owner_id?: string; kind?: string; title?: string; body?: string | null; severity?: string; status?: string; area?: string | null; entity_type?: string | null; entity_id?: string | null; action_url?: string | null; fingerprint?: string; metadata?: Json; due_at?: string | null; expires_at?: string | null; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      exercises: {
        Row: { id: string; owner_id: string; name: string; muscle_group: string | null; created_at: string };
        Insert: { id?: string; owner_id: string; name: string; muscle_group?: string | null; created_at?: string };
        Update: { id?: string; owner_id?: string; name?: string; muscle_group?: string | null; created_at?: string };
        Relationships: [];
      };
      workout_sessions: {
        Row: { id: string; owner_id: string; session_date: string; category: string | null; notes: string | null; created_at: string };
        Insert: { id?: string; owner_id: string; session_date?: string; category?: string | null; notes?: string | null; created_at?: string };
        Update: { id?: string; owner_id?: string; session_date?: string; category?: string | null; notes?: string | null; created_at?: string };
        Relationships: [];
      };
      workout_sets: {
        Row: { id: string; owner_id: string; session_id: string; exercise_id: string; set_index: number; weight_kg: number; reps: number; rpe: number | null; created_at: string };
        Insert: { id?: string; owner_id: string; session_id: string; exercise_id: string; set_index?: number; weight_kg?: number; reps?: number; rpe?: number | null; created_at?: string };
        Update: { id?: string; owner_id?: string; session_id?: string; exercise_id?: string; set_index?: number; weight_kg?: number; reps?: number; rpe?: number | null; created_at?: string };
        Relationships: [];
      };
      goal_plans: {
        Row: { id: string; owner_id: string; goal_id: string; content_md: string; created_at: string; updated_at: string };
        Insert: { id?: string; owner_id: string; goal_id: string; content_md: string; created_at?: string; updated_at?: string };
        Update: { id?: string; owner_id?: string; goal_id?: string; content_md?: string; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      goal_plan_revisions: {
        Row: { id: string; owner_id: string; goal_plan_id: string; goal_id: string; content_md: string; note: string | null; source: SourceChannel; actor_user_id: string | null; actor_agent_key: string | null; actor_name: string | null; actor_role: string | null; actor_source: SourceChannel | null; created_at: string };
        Insert: { id?: string; owner_id: string; goal_plan_id: string; goal_id: string; content_md: string; note?: string | null; source?: SourceChannel; actor_user_id?: string | null; actor_agent_key?: string | null; actor_name?: string | null; actor_role?: string | null; actor_source?: SourceChannel | null; created_at?: string };
        Update: { id?: string; owner_id?: string; goal_plan_id?: string; goal_id?: string; content_md?: string; note?: string | null; source?: SourceChannel; actor_user_id?: string | null; actor_agent_key?: string | null; actor_name?: string | null; actor_role?: string | null; actor_source?: SourceChannel | null; created_at?: string };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      task_status: TaskStatusDB;
      source_channel: SourceChannel;
      proposal_status: ProposalStatusDB;
      workspace_proposal_status: WorkspaceProposalStatusDB;
    };
    CompositeTypes: Record<string, never>;
  };
}

// Convenience row aliases.
export type TaskRow = Database["public"]["Tables"]["tasks"]["Row"];
export type TaskInsert = Database["public"]["Tables"]["tasks"]["Insert"];
export type TaskUpdate = Database["public"]["Tables"]["tasks"]["Update"];
export type TaskEventRow = Database["public"]["Tables"]["task_events"]["Row"];
export type TaskEventInsert = Database["public"]["Tables"]["task_events"]["Insert"];
export type GoalRow = Database["public"]["Tables"]["goals"]["Row"];
export type StreamRow = Database["public"]["Tables"]["streams"]["Row"];
export type ProjectRow = Database["public"]["Tables"]["projects"]["Row"];
export type HabitRow = Database["public"]["Tables"]["habits"]["Row"];
export type HabitLogRow = Database["public"]["Tables"]["habit_logs"]["Row"];
export type PersonRow = Database["public"]["Tables"]["people"]["Row"];
export type NoteRow = Database["public"]["Tables"]["notes"]["Row"];
export type ReviewRow = Database["public"]["Tables"]["reviews"]["Row"];
export type ProposalRow = Database["public"]["Tables"]["brain_proposals"]["Row"];
export type WorkspaceProposalRow = Database["public"]["Tables"]["workspace_proposals"]["Row"];
export type WorkspaceProposalInsert = Database["public"]["Tables"]["workspace_proposals"]["Insert"];
export type WorkspaceProposalUpdate = Database["public"]["Tables"]["workspace_proposals"]["Update"];
export type WorkspaceProposalItemRow = Database["public"]["Tables"]["workspace_proposal_items"]["Row"];
export type WorkspaceProposalItemInsert = Database["public"]["Tables"]["workspace_proposal_items"]["Insert"];
export type WorkspaceProposalItemUpdate = Database["public"]["Tables"]["workspace_proposal_items"]["Update"];
export type WorkspaceCommentRow = Database["public"]["Tables"]["workspace_comments"]["Row"];
export type WorkspaceEventRow = Database["public"]["Tables"]["workspace_events"]["Row"];
export type StreamKnowledgeRow = Database["public"]["Tables"]["stream_knowledge"]["Row"];
export type StreamKnowledgeInsert = Database["public"]["Tables"]["stream_knowledge"]["Insert"];
export type StreamKnowledgeUpdate = Database["public"]["Tables"]["stream_knowledge"]["Update"];
export type StreamKnowledgeUpdateProposalRow = Database["public"]["Tables"]["stream_knowledge_update_proposals"]["Row"];
export type StreamKnowledgeUpdateProposalInsert = Database["public"]["Tables"]["stream_knowledge_update_proposals"]["Insert"];
export type StreamKnowledgeEventRow = Database["public"]["Tables"]["stream_knowledge_events"]["Row"];
export type StreamKnowledgeEventInsert = Database["public"]["Tables"]["stream_knowledge_events"]["Insert"];
export type CoachNotificationRow = Database["public"]["Tables"]["coach_notifications"]["Row"];
export type CoachNotificationInsert = Database["public"]["Tables"]["coach_notifications"]["Insert"];
export type AreaRow = Database["public"]["Tables"]["areas"]["Row"];
export type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
export type TeamMemberRow = Database["public"]["Tables"]["team_members"]["Row"];
export type ChatThreadRow = Database["public"]["Tables"]["chat_threads"]["Row"];
export type ChatMessageRow = Database["public"]["Tables"]["chat_messages"]["Row"];
export type MilestoneRow = Database["public"]["Tables"]["milestones"]["Row"];
export type ExerciseRow = Database["public"]["Tables"]["exercises"]["Row"];
export type WorkoutSessionRow = Database["public"]["Tables"]["workout_sessions"]["Row"];
export type WorkoutSetRow = Database["public"]["Tables"]["workout_sets"]["Row"];
export type GoalPlanRow = Database["public"]["Tables"]["goal_plans"]["Row"];
export type GoalPlanInsert = Database["public"]["Tables"]["goal_plans"]["Insert"];
export type GoalPlanRevisionRow = Database["public"]["Tables"]["goal_plan_revisions"]["Row"];
export type GoalPlanRevisionInsert = Database["public"]["Tables"]["goal_plan_revisions"]["Insert"];
