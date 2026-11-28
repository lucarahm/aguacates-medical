CREATE TABLE `case_findings` (
	`id` text PRIMARY KEY NOT NULL,
	`case_id` text NOT NULL,
	`examination_id` text NOT NULL,
	`result` text,
	`indicated` integer NOT NULL,
	FOREIGN KEY (`case_id`) REFERENCES `cases`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`examination_id`) REFERENCES `examinations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `examinations` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`cost` integer NOT NULL,
	`normal_male` text NOT NULL,
	`normal_female` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `sessions` ADD `examinations` text DEFAULT '[]' NOT NULL;