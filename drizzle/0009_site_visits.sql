CREATE TABLE `site_visits` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ip` varchar(45) NOT NULL,
	`path` varchar(300) NOT NULL,
	`userAgent` varchar(300),
	`referrer` varchar(300),
	`country` varchar(8),
	`isBot` boolean NOT NULL DEFAULT false,
	`visitedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `site_visits_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `site_visits_visitedAt_idx` ON `site_visits` (`visitedAt`);
--> statement-breakpoint
CREATE INDEX `site_visits_ip_idx` ON `site_visits` (`ip`);
