-- 1. Create Users Table
CREATE TABLE users (
	id VARCHAR NOT NULL, 
	email VARCHAR NOT NULL, 
	phone VARCHAR NOT NULL, 
	full_name VARCHAR, 
	password_hash VARCHAR NOT NULL, 
	role VARCHAR NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now(), 
	PRIMARY KEY (id)
);

CREATE UNIQUE INDEX ix_users_email ON users (email);
CREATE UNIQUE INDEX ix_users_phone ON users (phone);

-- 2. Create Cases Table
CREATE TABLE cases (
	id VARCHAR NOT NULL, 
	user_id VARCHAR, 
	guest_id VARCHAR, 
	status VARCHAR NOT NULL, 
	platform VARCHAR NOT NULL, 
	content_url VARCHAR, 
	is_intimate BOOLEAN, 
	is_minor BOOLEAN, 
	description TEXT, 
	verdict VARCHAR, 
	confidence INTEGER, 
	consent_given BOOLEAN, 
	workflow_state TEXT, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now(), 
	updated_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE INDEX ix_cases_guest_id ON cases (guest_id);
