CREATE TABLE `security_agents` (
	`platform` varchar(16) NOT NULL,
	`pulls` int NOT NULL DEFAULT 0,
	`lastIp` varchar(45),
	`lastSeenAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `security_agents_platform` PRIMARY KEY(`platform`)
);
