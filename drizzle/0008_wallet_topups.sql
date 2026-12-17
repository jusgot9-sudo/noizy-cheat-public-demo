ALTER TABLE `wallet_transactions` ADD `topupId` int;--> statement-breakpoint
ALTER TABLE `wallet_transactions` ADD `balanceAfterCents` int NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE `wallet_transactions` ADD `actor` varchar(320) NOT NULL DEFAULT '';--> statement-breakpoint
CREATE UNIQUE INDEX `wallet_transactions_topupId_unique` ON `wallet_transactions` (`topupId`);--> statement-breakpoint
CREATE INDEX `wallet_transactions_customer_idx` ON `wallet_transactions` (`customerId`,`id`);--> statement-breakpoint
CREATE TABLE `wallet_topups` (
	`id` int AUTO_INCREMENT NOT NULL,
	`customerId` int NOT NULL,
	`method` enum('bank_transfer','google_pay','paypal') NOT NULL,
	`amountCents` int NOT NULL,
	`reference` varchar(120) NOT NULL DEFAULT '',
	`referenceKey` varchar(120),
	`note` varchar(300) NOT NULL DEFAULT '',
	`receiptKey` varchar(300),
	`status` enum('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
	`reviewedBy` varchar(320),
	`reviewNote` varchar(300),
	`reviewedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `wallet_topups_id` PRIMARY KEY(`id`),
	CONSTRAINT `wallet_topups_referenceKey_unique` UNIQUE(`referenceKey`)
);
--> statement-breakpoint
CREATE INDEX `wallet_topups_status_idx` ON `wallet_topups` (`status`,`id`);--> statement-breakpoint
CREATE INDEX `wallet_topups_customer_idx` ON `wallet_topups` (`customerId`,`id`);
