-- The retired voice names map to the built-in voices they used: marin played sarah, cedar played brian.
UPDATE `demographics` SET `voice` = 'sarah' WHERE `voice` = 'marin';
--> statement-breakpoint
UPDATE `demographics` SET `voice` = 'brian' WHERE `voice` = 'cedar';
