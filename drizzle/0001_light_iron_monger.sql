CREATE TABLE `admins` (
	`id` int AUTO_INCREMENT NOT NULL,
	`email` varchar(320) NOT NULL,
	`name` varchar(120),
	`role` enum('owner','admin','staff') NOT NULL DEFAULT 'staff',
	`active` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `admins_id` PRIMARY KEY(`id`),
	CONSTRAINT `admins_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `faqs` (
	`id` varchar(64) NOT NULL,
	`question` text NOT NULL,
	`answer` text NOT NULL,
	`hidden` boolean NOT NULL DEFAULT false,
	`sort` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `faqs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` varchar(64) NOT NULL,
	`productId` varchar(64) NOT NULL,
	`productName` varchar(140) NOT NULL,
	`packageLabel` varchar(80) NOT NULL,
	`price` int NOT NULL DEFAULT 0,
	`status` enum('new','contacted','done') NOT NULL DEFAULT 'new',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `orders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` varchar(64) NOT NULL,
	`slug` varchar(140) NOT NULL,
	`name` varchar(140) NOT NULL,
	`tag` varchar(60) NOT NULL,
	`description` text NOT NULL,
	`compatibility` varchar(140) NOT NULL DEFAULT '',
	`detail` text,
	`imageUrl` varchar(1024) NOT NULL DEFAULT '',
	`gallery` json NOT NULL,
	`packages` json NOT NULL,
	`featured` boolean NOT NULL DEFAULT false,
	`hidden` boolean NOT NULL DEFAULT false,
	`inStock` boolean NOT NULL DEFAULT true,
	`sort` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `products_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` varchar(64) NOT NULL,
	`author` varchar(80) NOT NULL,
	`productName` varchar(140) NOT NULL,
	`body` text NOT NULL,
	`stars` int NOT NULL DEFAULT 5,
	`hidden` boolean NOT NULL DEFAULT false,
	`sort` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `reviews_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `store_settings` (
	`id` int NOT NULL,
	`data` json NOT NULL,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `store_settings_id` PRIMARY KEY(`id`)
);
