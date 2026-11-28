CREATE TABLE `cases` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`difficulty` integer NOT NULL,
	`demographics` text NOT NULL,
	`voice` text,
	`backstory` text NOT NULL,
	`opening_line` text NOT NULL,
	`primary_diagnosis_id` text NOT NULL,
	`comorbidity_ids` text NOT NULL,
	`differential_ids` text NOT NULL,
	`next_steps` text NOT NULL,
	`challenge_questions` text NOT NULL,
	`hints` text NOT NULL,
	`excluded_mask_ids` text NOT NULL,
	`reviewed_by` text,
	FOREIGN KEY (`primary_diagnosis_id`) REFERENCES `diagnoses`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `clinical_features` (
	`id` text PRIMARY KEY NOT NULL,
	`diagnosis_id` text NOT NULL,
	`category` text NOT NULL,
	`topic` text NOT NULL,
	`clinical` text NOT NULL,
	`lay_example` text NOT NULL,
	`prevalence` text NOT NULL,
	`red_flag` integer NOT NULL,
	`default_tier` text NOT NULL,
	FOREIGN KEY (`diagnosis_id`) REFERENCES `diagnoses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `diagnoses` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`icd10` text,
	`block` text NOT NULL,
	`differential_ids` text NOT NULL,
	`next_steps` text NOT NULL,
	`reviewed_by` text
);
--> statement-breakpoint
CREATE TABLE `emotional_cues` (
	`id` text PRIMARY KEY NOT NULL,
	`case_id` text NOT NULL,
	`statement` text NOT NULL,
	`expected_response` text NOT NULL,
	FOREIGN KEY (`case_id`) REFERENCES `cases`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `facts` (
	`id` text PRIMARY KEY NOT NULL,
	`case_id` text NOT NULL,
	`feature_id` text,
	`category` text NOT NULL,
	`topic` text NOT NULL,
	`content` text NOT NULL,
	`present` integer NOT NULL,
	`tier` text NOT NULL,
	`red_flag` integer NOT NULL,
	`vague_answer` text,
	FOREIGN KEY (`case_id`) REFERENCES `cases`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`feature_id`) REFERENCES `clinical_features`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `grade_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`model` text NOT NULL,
	`created_at` text NOT NULL,
	`overall_band` text NOT NULL,
	`payload` text NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `grade_reports_session_id_unique` ON `grade_reports` (`session_id`);--> statement-breakpoint
CREATE TABLE `masks` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`difficulty` integer NOT NULL,
	`tone` text NOT NULL,
	`pace` text NOT NULL,
	`verbosity` text NOT NULL,
	`quirks` text NOT NULL,
	`fears` text NOT NULL,
	`start_state` text NOT NULL,
	`anxiety_sensitivity` real NOT NULL,
	`trust_sensitivity` real NOT NULL,
	`frustration_sensitivity` real NOT NULL,
	`understanding_sensitivity` real NOT NULL,
	`rapport_threshold` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`case_id` text NOT NULL,
	`mask_id` text NOT NULL,
	`block` text NOT NULL,
	`level` text NOT NULL,
	`mode` text NOT NULL,
	`status` text NOT NULL,
	`started_at` text NOT NULL,
	`live_at` text,
	`ended_at` text,
	`end_reason` text,
	`schema_version` integer NOT NULL,
	`case_snapshot` text NOT NULL,
	`mask_snapshot` text NOT NULL,
	`diagnosis_snapshot` text NOT NULL,
	`instructions` text NOT NULL,
	`transcript` text NOT NULL,
	`state_log` text NOT NULL,
	`report` text,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `students` (
	`id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`name_key` text NOT NULL,
	`birth_date` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `students_name_key_unique` ON `students` (`name_key`);