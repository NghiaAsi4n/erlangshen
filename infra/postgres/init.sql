-- Runs once, on an empty data volume. Each service owns one schema and cannot read the others.
\set ON_ERROR_STOP on
\getenv auth_password AUTH_DB_PASSWORD
\getenv license_password LICENSE_DB_PASSWORD
\getenv catalog_password CATALOG_DB_PASSWORD

CREATE ROLE auth_service LOGIN PASSWORD :'auth_password';
CREATE ROLE license_service LOGIN PASSWORD :'license_password';
CREATE ROLE catalog_service LOGIN PASSWORD :'catalog_password';

CREATE SCHEMA auth_db AUTHORIZATION auth_service;
CREATE SCHEMA license_db AUTHORIZATION license_service;
CREATE SCHEMA catalog_db AUTHORIZATION catalog_service;
