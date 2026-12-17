CREATE TABLE `access_bans` (
	`id` int AUTO_INCREMENT NOT NULL,
	`kind` enum('ip','email') NOT NULL,
	`value` varchar(320) NOT NULL,
	`reason` varchar(240),
	`createdBy` varchar(320) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`expiresAt` timestamp,
	CONSTRAINT `access_bans_id` PRIMARY KEY(`id`)
);
