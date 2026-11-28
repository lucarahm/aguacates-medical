CREATE TABLE `demographics` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`age` integer NOT NULL,
	`sex` text NOT NULL,
	`job` text NOT NULL,
	`country` text NOT NULL,
	`voice` text
);
--> statement-breakpoint
CREATE TABLE `patients` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`demographic_id` text NOT NULL,
	`case_id` text NOT NULL,
	`mask_id` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`demographic_id`) REFERENCES `demographics`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`case_id`) REFERENCES `cases`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`mask_id`) REFERENCES `masks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `patients_code_unique` ON `patients` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `patients_combination` ON `patients` (`demographic_id`,`case_id`,`mask_id`);--> statement-breakpoint
ALTER TABLE `cases` ADD `eligibility` text DEFAULT '{"sexes":["female","male"],"minAge":null,"maxAge":null}' NOT NULL;--> statement-breakpoint
ALTER TABLE `cases` DROP COLUMN `demographics`;--> statement-breakpoint
ALTER TABLE `cases` DROP COLUMN `voice`;--> statement-breakpoint
ALTER TABLE `cases` DROP COLUMN `excluded_mask_ids`;--> statement-breakpoint
ALTER TABLE `sessions` ADD `demographic_id` text;--> statement-breakpoint
ALTER TABLE `sessions` ADD `patient_id` text;--> statement-breakpoint
ALTER TABLE `students` ADD `role` text DEFAULT 'student' NOT NULL;