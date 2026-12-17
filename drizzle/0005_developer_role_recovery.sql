ALTER TABLE `admins` MODIFY COLUMN `role` enum('owner','developer','admin','staff') NOT NULL DEFAULT 'staff';--> statement-breakpoint
CREATE TABLE `admin_audit_log` (
	`id` int AUTO_INCREMENT NOT NULL,
	`actorEmail` varchar(320) NOT NULL,
	`actorRole` varchar(20) NOT NULL,
	`action` varchar(64) NOT NULL,
	`target` varchar(320),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `admin_audit_log_id` PRIMARY KEY(`id`)
);
