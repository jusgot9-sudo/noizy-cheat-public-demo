ALTER TABLE `products` ADD `availability` varchar(16) DEFAULT 'online' NOT NULL;
--> statement-breakpoint
UPDATE `products` SET `availability` = CASE WHEN `inStock` = 1 THEN 'online' ELSE 'offline' END;
