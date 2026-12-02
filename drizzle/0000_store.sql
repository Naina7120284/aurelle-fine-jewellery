CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, image TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE products (id TEXT PRIMARY KEY, category TEXT NOT NULL REFERENCES categories(id), name TEXT NOT NULL, description TEXT NOT NULL, material TEXT NOT NULL, price INTEGER NOT NULL CHECK(price>0), images TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL DEFAULT (unixepoch()));
--> statement-breakpoint
CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, pass TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'customer', created INTEGER NOT NULL DEFAULT (unixepoch()));
--> statement-breakpoint
CREATE TABLE sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE logins (key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE wishlist (user_id TEXT NOT NULL REFERENCES users(id), product_id TEXT NOT NULL REFERENCES products(id), PRIMARY KEY(user_id,product_id));
--> statement-breakpoint
CREATE TABLE orders (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), cart TEXT NOT NULL, shipping TEXT NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'Awaiting payment', provider TEXT NOT NULL, gateway_id TEXT UNIQUE, payment_id TEXT UNIQUE, created INTEGER NOT NULL DEFAULT (unixepoch()));
--> statement-breakpoint
CREATE INDEX orders_customer ON orders(user_id,created);
--> statement-breakpoint
CREATE TABLE settings (key TEXT PRIMARY KEY);
