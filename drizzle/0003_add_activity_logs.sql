CREATE TABLE `activity_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`steps` integer,
	`sleep_minutes` integer,
	`resting_hr` integer,
	`created_at` integer NOT NULL
);
